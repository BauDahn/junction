import pymupdf as fitz
import asyncio
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from fastapi.testclient import TestClient

import app as backend_app
from api.catalog_port import MemoryCatalog, get_catalog
from api.graph_port import MemoryGraph, get_graph
from api.routes import get_cala, get_report_llm
from api import routes as api_routes
from api.favorites_report import action_plan, render_pdf, _render_rows, _round_rows, _source_catalog


class FakeLLM:
    def __init__(self, result=None, error=False):
        self.result = result or {"steps": ["Review the available information", "Prepare an introduction", "Contact the company"]}
        self.error = error
        self.inputs = []
        self.systems = []

    async def complete_json(self, system, user, schema):
        self.inputs.append(user)
        self.systems.append(system)
        if self.error:
            raise RuntimeError("model unavailable")
        return self.result


def setup_client(monkeypatch, features=(), llm=None, tmp_path=None):
    from fastapi.testclient import TestClient
    monkeypatch.setenv("CHAT_DB_PATH", ":memory:")
    if tmp_path is not None:
        monkeypatch.setenv("APP_DB_PATH", str(tmp_path / "report-accounts.db"))
    backend_app.app.dependency_overrides[get_catalog] = lambda: MemoryCatalog(list(features))
    backend_app.app.dependency_overrides[get_graph] = lambda: MemoryGraph()
    backend_app.app.dependency_overrides[get_cala] = lambda: None
    backend_app.app.dependency_overrides[get_report_llm] = lambda: llm or FakeLLM()
    client = TestClient(backend_app.app)
    return client


def test_favorites_report_pdf_and_missing_ids(monkeypatch):
    feature = {"id": "acme", "name": "Acme <&>", "kinds": ["investor"], "description": "Fintech",
               "sectors": ["Fintech"], "sources": [{"name": "Cala", "url": "https://cala.test"}]}
    client = setup_client(monkeypatch, [feature])
    try:
        response = client.post("/api/favorites/report", json={"entity_ids": ["acme", "missing"]})
        assert response.status_code == 200
        assert response.content.startswith(b"%PDF")
        assert response.headers["content-disposition"] == 'attachment; filename="calado-favoritos.pdf"'
        assert response.headers["x-favorites-not-included"] == "missing"
        doc = fitz.open(stream=response.content, filetype="pdf")
        text = "\n".join(page.get_text() for page in doc)
        assert all(term in text for term in ("Acme <&>", "Informe de favoritos", "Plan de acción propuesto",
                                               "Generado por Gemini a partir de los datos de Cala de arriba. No son datos de Cala.", "Datos: Cala", "Sin incluir", "Página 1 de"))
        assert len(doc) >= 2
    finally:
        client.close()
        backend_app.app.dependency_overrides.clear()

def test_favorites_report_validation_and_all_missing(monkeypatch):
    client = setup_client(monkeypatch)
    try:
        for ids in ([], [str(i) for i in range(11)], [""]):
            assert client.post("/api/favorites/report", json={"entity_ids": ids}).status_code == 422
        assert client.post("/api/favorites/report", json={"entity_ids": [" "]}).status_code == 422
        assert client.post("/api/favorites/report", json={"entity_ids": ["nope"], "session_id": "missing"}).status_code == 404
        assert client.post("/api/favorites/report", json={"entity_ids": ["nope"]}).status_code == 404
    finally:
        client.close()
        backend_app.app.dependency_overrides.clear()


def test_gemini_failure_keeps_cala_data_and_invented_numbers_rejected(monkeypatch):
    feature = {"id": "a", "name": "A", "kinds": ["investor"], "sectors": ["Fintech"],
               "sources": [{"name": "Cala", "url": "https://cala.test"}]}
    llm = FakeLLM(error=True)
    client = setup_client(monkeypatch, [feature], llm)
    try:
        response = client.post("/api/favorites/report", json={"entity_ids": ["a"]})
        text = "\n".join(p.get_text() for p in fitz.open(stream=response.content, filetype="pdf"))
        assert response.status_code == 200 and "Plan de acción no disponible" in text and "A" in text
    finally:
        client.close()
        backend_app.app.dependency_overrides.clear()

    llm = FakeLLM({"steps": ["Do 7 things", "Prepare an introduction", "Contact the company"]})
    client = setup_client(monkeypatch, [feature], llm)
    try:
        response = client.post("/api/favorites/report", json={"entity_ids": ["a"]})
        text = "\n".join(p.get_text() for p in fitz.open(stream=response.content, filetype="pdf"))
        assert "Plan de acción no disponible" in text and "Do 7 things" not in text
    finally:
        client.close()
        backend_app.app.dependency_overrides.clear()


def test_rounds_and_other_sections_are_rendered_as_readable_text():
    details = {"name": "Readable", "type": "startup", "description": "Clear facts", "score": 90,
               "facts": [{"label": "Stage", "value": "Seed", "sources": [{"name": "Cala", "url": "https://cala.test", "date": "2026-11-14"}]}],
               "rounds": [{"round_type": "Seed", "amount": "€2m", "date": "2025", "leads": ["A"],
                           "investors": ["B"], "sources": [{"name": "Round source", "url": "https://cala.test/r"}]}],
               "people": [{"name": "Alex", "role": "Founder", "since": "2020", "sources": []}],
               "portfolio": [{"name": "Portfolio Co", "sources": []}],
               "why_match": [{"signal": "internal_sector", "text": "Sector match", "sources": [{"name": "Duplicate source", "url": "https://cala.test"}, {"name": "Why source", "url": "https://cala.test/w"}]}]}
    pdf = render_pdf([{"detail": details, "plan": ["Review the company"] * 3}], [], "raising",
                     datetime(2026, 11, 15, tzinfo=timezone.utc))
    text = "\n".join(page.get_text() for page in fitz.open(stream=pdf, filetype="pdf"))
    assert "15 de noviembre de 2026" in text
    assert "Buscas inversión (inversores a contactar)" in text
    assert all(term in text for term in ("Seed", "€2m", "2025", "Lideran", "Otros inversores"))
    assert "Alex — Founder" in text and "Portfolio Co" in text and "Sector match" in text
    assert "internal_sector" not in text and "{" not in text
    assert "Round source" in text and "Why source" in text
    assert "[1]" in text and "Round source" in text and "Why source" in text
    assert "https://cala.test" not in text
    links = {link.get("uri") for page in fitz.open(stream=pdf, filetype="pdf") for link in page.get_links() if link.get("uri")}
    assert {"https://cala.test", "https://cala.test/r", "https://cala.test/w"} <= links
    assert "[1]" in text and "[2]" in text and "[3]" in text
    assert text.index("Fuentes") > text.index("Generado por Gemini a partir de los datos de Cala de arriba. No son datos de Cala.")
    assert text.index("Review the company") > text.index("Generado por Gemini a partir de los datos de Cala de arriba. No son datos de Cala.")
    assert "14 de noviembre de 2026" in text
    assert "Duplicate source" not in text


def test_cover_summarizes_entities_and_lists_omissions_only_once():
    entries = [{"detail": {"name": "Northstar", "type": "startup", "score": 82,
                           "facts": [], "rounds": [], "people": [], "portfolio": [], "why_match": []},
                "plan": ["Consider Northstar"]}]
    omitted = [{"id": "missing-1", "reason": "Cala request failed"}]
    pdf = render_pdf(entries, omitted, "investing", datetime(2026, 11, 15, tzinfo=timezone.utc))
    text = "\n".join(page.get_text() for page in fitz.open(stream=pdf, filetype="pdf"))
    text = " ".join(text.split())
    assert "Northstar" in text and "startup" in text and "82" in text
    assert "Inviertes (startups a valorar)" in text
    assert "cada número enlaza a su fuente" in text
    assert "missing-1: Cala request failed" in text
    assert text.count("Sin incluir") == 1


def test_redesigned_report_has_summary_entity_pages_pagination_and_source_links():
    sources = [{"name": f"Source {i}", "url": f"https://source{i}.test/report", "date": "2026-11-14"} for i in range(15)]
    many = {"name": "Many Data Fund", "type": "investor", "score": 88, "confidence": .9,
            "description": "Early stage climate investor.",
            "facts": [{"label": f"Fact {i}", "value": f"Value {i}", "sources": [sources[i]]} for i in range(12)],
            "rounds": [{"date": "2026", "round_type": "Seed", "amount": "€2m", "leads": ["Lead"], "investors": ["Fund"], "sources": [sources[12]]}],
            "people": [{"name": f"Person {i}", "role": "Partner", "sources": [sources[i % 15]]} for i in range(12)],
            "portfolio": [{"name": f"Portfolio {i}", "sources": [sources[(i+1) % 15]]} for i in range(12)],
            "why_match": [{"text": "Matches climate focus", "sources": [sources[13]]}]}
    few = {"name": "Few Data Startup", "type": "startup", "score": 61, "confidence": .3,
           "description": "One available signal.", "facts": [{"label": "Stage", "value": "Seed", "sources": [sources[14]]}],
           "rounds": [], "people": [], "portfolio": [], "why_match": []}
    empty = {"name": "No Data Co", "type": "startup", "score": None, "attempted": "No Data Co",
             "facts": [], "rounds": [], "people": [], "portfolio": [], "why_match": []}
    pdf = render_pdf([{"detail": many, "plan": ["Contact Person 1 about climate focus"]},
                      {"detail": few, "plan": None}, {"detail": empty, "plan": None}], [], "raising",
                     datetime(2026, 11, 15, tzinfo=timezone.utc), {"company": "Demo Startup"})
    doc = fitz.open(stream=pdf, filetype="pdf")
    text = "\n".join(page.get_text() for page in doc)
    assert len(doc) >= 4
    assert all(name in text for name in ("Many Data Fund", "Few Data Startup", "No Data Co"))
    assert "Demo Startup" in text and "Datos parciales" in text and "Cala no tiene datos" in text
    assert "Página 1 de" in text and "Página 2 de" in text
    links = {link.get("uri") for page in doc for link in page.get_links() if link.get("uri")}
    assert {source["url"] for source in sources} <= links


def test_rounds_filter_entity_and_collapse_or_limit_rows():
    rounds = [{"round_type": "Series A", "amount": f"€{n}m", "date": str(2015 + n),
               "leads": ["Acme", "Lead Fund"], "investors": ["ACME", "Other Fund"],
               "sources": [{"name": f"Round {n}", "url": f"https://cala.test/round/{n}"}]}
              for n in range(1, 11)]
    rounds.append({"leads": ["ACME"], "investors": ["Acme"],
                   "sources": [{"name": "Private round", "url": "https://cala.test/private"}]})
    detail = {"name": "Acme", "type": "startup", "rounds": rounds, "facts": [], "people": [],
              "portfolio": [], "why_match": []}
    pdf = render_pdf([{"detail": detail, "plan": None}], [], "raising", datetime(2026, 11, 15, tzinfo=timezone.utc))
    text = "\n".join(page.get_text() for page in fitz.open(stream=pdf, filetype="pdf"))
    round_section = text.split("Rondas de inversión", 1)[1].split("Portafolio", 1)[0]
    assert "Other Fund" in round_section and "Lead Fund" in round_section
    assert "1 round on record in Cala, without public details" not in round_section
    assert "y 2 más" in round_section
    assert "€10m" in round_section and "€3m" in round_section
    assert "€2m" not in round_section and "€1m" not in round_section


def test_real_bii_fixture_sources_are_normalized_and_linked():
    fixture = Path(__file__).parent / "fixtures_entity_real_bii.json"
    detail = json.loads(fixture.read_text(encoding="utf-8"))
    pdf = render_pdf([{"detail": detail, "plan": None}], [], "raising", datetime(2026, 11, 15, tzinfo=timezone.utc))
    doc = fitz.open(stream=pdf, filetype="pdf")
    text = "\n".join(page.get_text() for page in doc)
    links = {link.get("uri") for page in doc for link in page.get_links() if link.get("uri")}
    assert "[1]" in text
    assert "Rounds in the last 24 months" in text
    assert "https://bii.dk" not in text and "https://bii.dk" in links
    assert len(links) >= 10
    assert "Fuentes" in text


def test_every_fact_round_and_reason_line_has_at_most_three_references():
    detail = json.loads((Path(__file__).parent / "fixtures_entity_real_bii.json").read_text(encoding="utf-8"))
    sources, by_url = _source_catalog(detail)
    fact_html = _render_rows(detail["facts"], "data", by_url, sources)
    round_html = _round_rows(detail["rounds"], detail["name"], by_url, sources)
    why_html = _render_rows([{"text": "Affinity reason", "sources": detail["facts"][2]["sources"]}],
                            "why", by_url, sources)
    for row in re.findall(r"<li>(.*?)</li>", fact_html + round_html + why_html):
        assert len(re.findall(r"\[\d+\]", row)) <= 3
    assert all(re.search(r"\[\d+\]", content) for content in (fact_html, round_html, why_html))


def test_action_plan_block_is_kept_whole_after_long_entity_content():
    facts = [{"label": f"Fact {index}", "value": ("Detailed Cala data " * 35) + str(index), "sources": []}
             for index in range(24)]
    detail = {"name": "Long report entity", "type": "investor", "facts": facts, "rounds": [],
              "people": [], "portfolio": [], "why_match": []}
    steps = ["Discuss Fact 1 with the company", "Use Fact 2 to prepare an introduction", "Ask about Fact 3"]
    pdf = render_pdf([{"detail": detail, "plan": steps}], [], "raising", datetime(2026, 11, 15, tzinfo=timezone.utc))
    doc = fitz.open(stream=pdf, filetype="pdf")
    pages_with_label = [page.get_text() for page in doc if "Generado por Gemini a partir de los datos de Cala de arriba. No son datos de Cala." in page.get_text()]
    assert len(pages_with_label) == 1
    plan_page = pages_with_label[0]
    assert "Plan de acción propuesto" in plan_page
    assert all(step in plan_page for step in steps)


def test_numeric_guard_compares_tokens_not_substrings():
    class NumberLLM(FakeLLM):
        async def complete_json(self, system, user, schema):
            return {"steps": ["Use 5 years of data", "Review the supplied evidence", "Prepare an introduction"]}

    assert asyncio.run(action_plan(NumberLLM(), {"name": "Startup", "description": "Founded in 2025"}, {}, "raising")) is None


def test_action_plan_prompt_contains_mode_and_concrete_requirements():
    llm = FakeLLM()
    asyncio.run(action_plan(llm, {"name": "Startup"}, {"sector": "Fintech"}, "raising"))
    assert '"mode": "raising"' in llm.inputs[0]
    assert "startup seeking investment" in llm.systems[0]
    assert "citing its name exactly as shown" in llm.systems[0]


def test_report_preserves_request_order_and_catches_generic_load_errors(monkeypatch):
    client = setup_client(monkeypatch)
    async def fake_entity(entity_id, mode, session_id, request, authorization, catalog, graph, cala):
        if entity_id == "broken":
            raise RuntimeError("unexpected detail failure")
        await asyncio.sleep(0.03 if entity_id == "first" else 0)
        return {"id": entity_id, "name": entity_id.title(), "type": "startup", "facts": [], "rounds": [],
                "people": [], "portfolio": [], "why_match": []}
    original = api_routes.entity
    api_routes.entity = fake_entity
    try:
        response = client.post("/api/favorites/report", json={"entity_ids": ["first", "broken", "second"]})
        text = "\n".join(page.get_text() for page in fitz.open(stream=response.content, filetype="pdf"))
        assert response.status_code == 200
        assert text.index("First") < text.index("Second") < text.index("Sin incluir")
        assert "broken: La petición a Cala ha fallado" in text
        assert response.headers["x-favorites-not-included"] == "broken"
    finally:
        api_routes.entity = original
        client.close()
        backend_app.app.dependency_overrides.clear()


def test_report_invalid_ids_are_not_included_and_never_call_cala(monkeypatch):
    valid_id = "11111111-1111-4111-8111-111111111111"
    invalid_id = "not-a-cala-id"
    calls = []
    graph = MemoryGraph()
    class Cala:
        pass
    cala = Cala()
    client = setup_client(monkeypatch, [{"id": valid_id, "name": "Valid company", "kinds": ["startup"], "sources": []}])
    backend_app.app.dependency_overrides[api_routes.get_graph] = lambda: graph
    backend_app.app.dependency_overrides[get_cala] = lambda: cala

    async def fake_expand(store, client, entity_id, stats, **kwargs):
        calls.append(entity_id)
        store.add_node({"id": entity_id, "name": "Valid company", "props": {}})
        return entity_id

    monkeypatch.setattr("graph.loader.expand_node", fake_expand)
    try:
        response = client.post("/api/favorites/report", json={"entity_ids": [invalid_id, valid_id]})
        assert response.status_code == 200
        assert response.headers["x-favorites-not-included"] == invalid_id
        assert "no válido (no es de Cala)" in " ".join(" ".join(p.get_text() for p in fitz.open(stream=response.content, filetype="pdf")).split())
        assert calls == [valid_id]
        all_invalid = client.post("/api/favorites/report", json={"entity_ids": [invalid_id]})
        assert all_invalid.status_code == 422
        assert all_invalid.json()["error"]["message"] == "El identificador debe ser un UUID."
        assert calls == [valid_id]
    finally:
        client.close()
        backend_app.app.dependency_overrides.clear()


def test_report_requires_auth_even_when_entity_is_local(monkeypatch, tmp_path):
    monkeypatch.setenv("CALA_REQUIRE_AUTH", "1")
    feature = {"id": "local-only", "name": "Local", "kinds": ["investor"], "sources": []}
    client = setup_client(monkeypatch, [feature], tmp_path=tmp_path)
    try:
        denied = client.post("/api/favorites/report", json={"entity_ids": ["local-only"]})
        assert denied.status_code == 401
        registered = client.post("/api/auth/register", json={"email": "report@example.test", "password": "secret-pass-123",
            "name": "Report User", "company": "Acme", "role": "raiser"})
        assert registered.status_code == 201
        token = registered.json()["token"]
        allowed = client.post("/api/favorites/report", headers={"Authorization": f"Bearer {token}"},
                              json={"entity_ids": ["local-only"]})
        assert allowed.status_code == 200
    finally:
        client.close()
        backend_app.app.dependency_overrides.clear()


def test_entity_unauthenticated_uses_local_catalog_or_graph_but_requires_auth_for_remote(monkeypatch, tmp_path):
    monkeypatch.setenv("CALA_REQUIRE_AUTH", "1")
    local_id = "11111111-1111-4111-8111-111111111111"
    absent_id = "22222222-2222-4222-8222-222222222222"
    remote_id = "33333333-3333-4333-8333-333333333333"
    graph = MemoryGraph()
    graph.add_node({"id": absent_id, "name": "Graph local", "props": {}})
    calls = []
    class Cala:
        pass
    client = setup_client(monkeypatch, [{"id": local_id, "name": "Catalog local", "kinds": ["startup"], "sources": []}], tmp_path=tmp_path)
    backend_app.app.dependency_overrides[api_routes.get_graph] = lambda: graph
    backend_app.app.dependency_overrides[get_cala] = lambda: Cala()

    async def fake_expand(store, cala, entity_id, stats, **kwargs):
        calls.append(entity_id)
        store.add_node({"id": entity_id, "name": "Remote", "props": {}})
        return entity_id

    monkeypatch.setattr("graph.loader.expand_node", fake_expand)
    try:
        catalog_response = client.get(f"/api/entities/{local_id}")
        graph_response = client.get(f"/api/entities/{absent_id}")
        assert catalog_response.status_code == 200
        assert graph_response.status_code == 200
        assert client.get(f"/api/entities/{remote_id}").status_code == 401
        assert calls == []

        registered = client.post("/api/auth/register", json={"email": "entity@example.test", "password": "secret-pass-123",
            "name": "Entity User", "company": "Acme", "role": "raiser"})
        token = registered.json()["token"]
        remote_response = client.get(f"/api/entities/{remote_id}", headers={"Authorization": f"Bearer {token}"})
        assert remote_response.status_code == 200
        assert calls == [remote_id]
    finally:
        client.close()
        backend_app.app.dependency_overrides.clear()


def test_report_has_three_requests_per_minute(monkeypatch):
    monkeypatch.setenv("REPORT_LIMIT", "3")
    feature = {"id": "local-only", "name": "Local", "kinds": ["investor"], "sources": []}
    client = setup_client(monkeypatch, [feature])
    try:
        for _ in range(3):
            assert client.post("/api/favorites/report", json={"entity_ids": ["local-only"]}).status_code == 200
        limited = client.post("/api/favorites/report", json={"entity_ids": ["local-only"]})
        assert limited.status_code == 429
        assert "Retry-After" in limited.headers
    finally:
        client.close()
        backend_app.app.dependency_overrides.clear()


def test_ten_report_ids_use_same_cala_expansions_as_ten_entity_gets(monkeypatch):
    ids = [f"10000000-0000-4000-8000-{index:012d}" for index in range(1, 11)]

    def run_gets():
        counts = []
        graph = MemoryGraph()
        class Cala:
            pass
        client = setup_client(monkeypatch, [{"id": ident, "name": f"Company {index}", "kinds": ["startup"], "sources": []}
                                             for index, ident in enumerate(ids)])
        backend_app.app.dependency_overrides[api_routes.get_graph] = lambda: graph
        backend_app.app.dependency_overrides[get_cala] = lambda: Cala()

        async def fake_expand(store, cala, entity_id, stats, **kwargs):
            counts.append(entity_id)
            store.add_node({"id": entity_id, "name": "Company", "props": {}})
            return entity_id

        monkeypatch.setattr("graph.loader.expand_node", fake_expand)
        try:
            responses = [client.get(f"/api/entities/{ident}") for ident in ids]
            assert all(response.status_code == 200 for response in responses)
            return counts
        finally:
            client.close()
            backend_app.app.dependency_overrides.clear()

    get_counts = run_gets()
    report_counts = []
    graph = MemoryGraph()
    class Cala:
        pass
    client = setup_client(monkeypatch, [{"id": ident, "name": f"Company {index}", "kinds": ["startup"], "sources": []}
                                         for index, ident in enumerate(ids)])
    backend_app.app.dependency_overrides[api_routes.get_graph] = lambda: graph
    backend_app.app.dependency_overrides[get_cala] = lambda: Cala()

    async def fake_expand(store, cala, entity_id, stats, **kwargs):
        report_counts.append(entity_id)
        store.add_node({"id": entity_id, "name": "Company", "props": {}})
        return entity_id

    monkeypatch.setattr("graph.loader.expand_node", fake_expand)
    try:
        response = client.post("/api/favorites/report", json={"entity_ids": ids})
        assert response.status_code == 200
        assert report_counts == get_counts == ids
    finally:
        client.close()
        backend_app.app.dependency_overrides.clear()



def test_action_plan_box_never_splits_across_pages_with_several_entities():
    steps = [f"Step {i} " + "long detail " * 12 for i in range(8)]
    for extra in range(0, 30, 3):
        facts = [{"label": f"Fact {i}", "value": "data " * 60, "sources": []} for i in range(extra)]
        detail = {"name": "E", "type": "investor", "facts": facts, "rounds": [], "people": [],
                  "portfolio": [], "why_match": []}
        entries = [{"detail": detail, "plan": steps}, {"detail": detail, "plan": steps}]
        doc = fitz.open(stream=render_pdf(entries, [], "raising", datetime(2026, 11, 15, tzinfo=timezone.utc)), filetype="pdf")
        pages = [p.get_text() for p in doc]
        head = [i for i, t in enumerate(pages) if "Plan de acción propuesto" in t]
        last = [i for i, t in enumerate(pages) if "Step 7 " in t]
        assert head == last and len(head) == 2
