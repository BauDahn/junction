/**
 * Demo mode: ready-made profiles that open the app without an account or a backend.
 * Every company and figure here is fictional; nothing comes from Cala.
 */
import type { AuthUser } from '../api/auth';
import type { Message, SendTextResponse } from '../api';
import type { EntityDetail } from '../api/entities';
import type { FeedCard, FeedResponse } from '../api/feed';
import type { MatchMode } from '../mode';

type Ticket = [min: number, max: number]; // EUR millions
type Company = { id: string; name: string; about: string; sectors: string[]; stages: string[]; regions: string[]; ticket: Ticket; backed?: string[] };
export type DemoProfile = {
  id: string; name: string; company: string; role: 'raiser' | 'investor'; summary: string; context: string;
  sectors: string[]; stages: string[]; regions: string[]; ticket: Ticket; events: string[]; favorites: string[];
};

export const DEMO_PROFILES: DemoProfile[] = [
  {
    id: 'nordleaf', name: 'Aino Demo', company: 'Nordleaf', role: 'raiser', summary: 'Startup climática de Helsinki que levanta una seed de 2 M€.',
    context: 'Nordleaf hace software de eficiencia energética para edificios comerciales. ClimateTech, B2B SaaS. Con sede en Helsinki, países nórdicos. Levanta una ronda seed de 2 M€.',
    sectors: ['ClimateTech', 'B2B SaaS'], stages: ['Seed'], regions: ['Nórdicos'], ticket: [2, 2], events: ['slush-2026'], favorites: ['demo-fund-fjordlight'],
  },
  {
    id: 'ledgerly', name: 'Jonas Demo', company: 'Ledgerly', role: 'raiser', summary: 'Fintech de Estocolmo que levanta una Series A de 8 M€.',
    context: 'Ledgerly automatiza la conciliación para equipos financieros. Fintech, B2B SaaS. Con sede en Estocolmo, países nórdicos, vende en toda Europa. Levanta una Series A de 8 M€.',
    sectors: ['Fintech', 'B2B SaaS'], stages: ['Series A'], regions: ['Nórdicos'], ticket: [8, 8], events: ['slush-2026', 'techarena-stockholm'], favorites: ['demo-fund-harbour'],
  },
  {
    id: 'birchline', name: 'Sofia Demo', company: 'Birchline Demo Capital', role: 'investor', summary: 'Inversora seed en clima y software de los países nórdicos.',
    context: 'Invertimos entre 0,5 M€ y 3 M€ en rondas pre-seed y seed. ClimateTech y B2B SaaS. Países nórdicos.',
    sectors: ['ClimateTech', 'B2B SaaS'], stages: ['Pre-seed', 'Seed'], regions: ['Nórdicos'], ticket: [0.5, 3], events: ['slush-2026'], favorites: ['demo-startup-nordleaf'],
  },
];

const FUNDS: Company[] = [
  { id: 'demo-fund-fjordlight', name: 'Fjordlight Demo Ventures', about: 'Fondo de fase inicial para software de clima y energía en los países nórdicos.', sectors: ['ClimateTech', 'B2B SaaS'], stages: ['Pre-seed', 'Seed'], regions: ['Nórdicos'], ticket: [0.5, 3], backed: ['demo-startup-nordleaf', 'demo-startup-tidegrid'] },
  { id: 'demo-fund-pinecrest', name: 'Pinecrest Demo Partners', about: 'Fondo seed generalista que invierte en toda Europa.', sectors: ['B2B SaaS', 'Healthtech'], stages: ['Seed', 'Series A'], regions: ['Europa'], ticket: [1, 5], backed: ['demo-startup-medvia'] },
  { id: 'demo-fund-harbour', name: 'Harbour Ledger Demo Fund', about: 'Especialista en fintech que lidera rondas Series A.', sectors: ['Fintech'], stages: ['Series A', 'Series B'], regions: ['Europa'], ticket: [5, 15], backed: ['demo-startup-ledgerly'] },
  { id: 'demo-fund-aurora', name: 'Aurora Demo Seed', about: 'Primeros cheques pequeños para fundadores finlandeses y bálticos.', sectors: ['ClimateTech', 'Applied AI'], stages: ['Pre-seed'], regions: ['Nórdicos'], ticket: [0.1, 0.8], backed: ['demo-startup-sprout'] },
  { id: 'demo-fund-meridian', name: 'Meridian Demo Growth', about: 'Fondo de crecimiento para software con ingresos recurrentes.', sectors: ['B2B SaaS', 'Fintech'], stages: ['Series B'], regions: ['Europa'], ticket: [10, 30] },
  { id: 'demo-fund-kestrel', name: 'Kestrel Demo Health', about: 'Fondo de salud y biotecnología con sede en Londres.', sectors: ['Healthtech'], stages: ['Seed', 'Series A'], regions: ['Reino Unido'], ticket: [1, 8] },
];

const STARTUPS: Company[] = [
  { id: 'demo-startup-nordleaf', name: 'Nordleaf', about: 'Software de eficiencia energética para edificios comerciales.', sectors: ['ClimateTech', 'B2B SaaS'], stages: ['Seed'], regions: ['Nórdicos'], ticket: [2, 2] },
  { id: 'demo-startup-tidegrid', name: 'Tidegrid Demo', about: 'Predicción de demanda eléctrica flexible.', sectors: ['ClimateTech'], stages: ['Pre-seed'], regions: ['Nórdicos'], ticket: [0.8, 0.8] },
  { id: 'demo-startup-ledgerly', name: 'Ledgerly', about: 'Conciliación automática para equipos financieros.', sectors: ['Fintech', 'B2B SaaS'], stages: ['Series A'], regions: ['Nórdicos'], ticket: [8, 8] },
  { id: 'demo-startup-medvia', name: 'Medvia Demo', about: 'Software de citas para clínicas privadas.', sectors: ['Healthtech', 'B2B SaaS'], stages: ['Seed'], regions: ['DACH'], ticket: [2.5, 2.5] },
  { id: 'demo-startup-sprout', name: 'Sproutline Demo', about: 'Planificación de cultivos con IA para invernaderos.', sectors: ['Applied AI', 'ClimateTech'], stages: ['Pre-seed'], regions: ['Nórdicos'], ticket: [0.5, 0.5] },
];

const SECTORS: [string, RegExp][] = [
  ['ClimateTech', /\b(climate\w*|clima\w*|energy|energ[ée]tic\w*|energ[íi]a)(?![a-záéíóúñ])/i], ['Fintech', /\b(fintech|finance|payments?|finanzas|financier\w*|pagos)\b/i], ['B2B SaaS', /\b(saas|b2b)\b/i],
  ['Healthtech', /\b(health\w*|biotech\w*|medtech|salud|biotecnolog\w*)/i], ['Applied AI', /\b(ai|ia|machine learning|inteligencia artificial)\b/i],
];
const STAGES: [string, RegExp][] = [
  ['Pre-seed', /\bpre-?seed\b/i], ['Seed', /(?<!pre-?)\bseed\b/i], ['Series A', /\bseries a\b/i], ['Series B', /\bseries b\b/i],
];
const REGIONS: [string, RegExp][] = [
  ['Nórdicos', /\b(nordics?|n[óo]rdic\w*|finland\w*|helsinki|sweden|suecia|stockholm|estocolmo|norway|noruega|denmark|dinamarca)(?![a-záéíóúñ])/i], ['DACH', /\b(dach|germany|alemania|berl[íi]n|munich|m[úu]nich|austria|switzerland|suiza)(?![a-záéíóúñ])/i],
  ['Reino Unido', /\b(uk|london|londres|united kingdom|reino unido)\b/i],
];

let activeId: string | null = null;
let contextText = '';
let history: Message[] = [];

const profileById = (id: string | null) => DEMO_PROFILES.find((profile) => profile.id === id);
export const isDemo = () => activeId !== null;
export const activeDemoProfile = () => profileById(activeId);
export const demoSessionId = () => `demo-${activeId}`;
export const demoContext = () => contextText;
export function setDemoContext(text: string) { contextText = text; }

/** Called on every render of the account provider; keeps local demo state while the profile does not change. */
export function setActiveDemo(id: string | null) {
  if (id === activeId) return;
  activeId = profileById(id)?.id ?? null;
  contextText = profileById(id)?.context ?? '';
  history = [];
}

export function demoUser(profile: DemoProfile): AuthUser {
  return { id: `demo-${profile.id}`, demoId: profile.id, email: 'Perfil de demo, sin cuenta', name: profile.name, company: profile.company, role: profile.role, session_id: `demo-${profile.id}`, created_at: '' };
}

const amount = (value: number) => `${String(value).replace('.', ',')} M€`;
const range = ([min, max]: Ticket) => min === max ? amount(min) : `${amount(min)} – ${amount(max)}`;

/** Money amounts in a line ("2 M€", "€2M", "500k"), in EUR millions. */
const readAmounts = (line: string) => Array.from(line.matchAll(/(\d+(?:[.,]\d+)?)\s?(k|m|million|mill[óo]n|millones)\b/gi), (found) => Number(found[1].replace(',', '.')) / (found[2].toLowerCase() === 'k' ? 1000 : 1));

/** What the profile is looking for: the context text wins over the preset when it says something. */
function wanted() {
  const profile = activeDemoProfile() ?? DEMO_PROFILES[0];
  // Notes are appended as new lines, so the newest line that mentions something replaces the older ones.
  const newestFirst = contextText.split('\n').reverse();
  const latest = <T,>(read: (line: string) => T[], fallback: T[]) => newestFirst.map(read).find((found) => found.length) ?? fallback;
  const pick = (table: [string, RegExp][], fallback: string[]) =>
    latest((line) => table.filter(([, pattern]) => pattern.test(line)).map(([label]) => label), fallback);
  const amounts = latest(readAmounts, profile.ticket);
  const ticket: Ticket = [Math.min(...amounts), Math.max(...amounts)];
  return { profile, sectors: pick(SECTORS, profile.sectors), stages: pick(STAGES, profile.stages), regions: pick(REGIONS, profile.regions), ticket };
}

const candidates = () => wanted().profile.role === 'investor' ? STARTUPS : FUNDS;
const kindOf = (company: Company): FeedCard['type'] => FUNDS.includes(company) ? 'investor' : 'startup';

function score(company: Company) {
  const want = wanted();
  const sectors = company.sectors.filter((item) => want.sectors.includes(item));
  const stages = company.stages.filter((item) => want.stages.includes(item));
  const region = company.regions.includes('Europa') ? 'Europa' : company.regions.find((item) => want.regions.includes(item));
  const ticketFits = company.ticket[0] <= want.ticket[1] && company.ticket[1] >= want.ticket[0];
  const why = [
    sectors.length ? { signal: 'sector', weight: 0.3 * sectors.length / want.sectors.length, text: `Sector en común: ${sectors.join(', ')}` } : null,
    stages.length ? { signal: 'stage', weight: 0.2, text: `Encaja la etapa: ${stages.join(', ')}` } : null,
    region ? { signal: 'region', weight: 0.15, text: `Encaja la región: ${region}` } : null,
    ticketFits ? { signal: 'ticket', weight: 0.15, text: `Encaja el ticket: ${range(company.ticket)}` } : null,
  ].filter((item): item is { signal: string; weight: number; text: string } => item !== null);
  // Same weights as the live engine; recent activity and graph closeness do not exist in the demo.
  return { score: Math.round(why.reduce((sum, item) => sum + item.weight, 0) / 0.8 * 100), why };
}

const ranked = () => candidates().map((company) => ({ company, ...score(company) })).sort((a, b) => b.score - a.score);

export function demoFeed(mode: MatchMode): FeedResponse {
  return {
    mode,
    items: ranked().filter((row) => row.score > 0).map(({ company, score: value, why }) => ({
      id: company.id, type: kindOf(company), name: company.name, one_liner: company.about,
      tags: [...company.sectors.slice(0, 2), company.stages[0]], score: value, confidence: 0.8,
      why_match: why.map((item) => item.text), sources: [],
    })),
  };
}

export function demoEntity(id: string): EntityDetail | null {
  const company = [...FUNDS, ...STARTUPS].find((item) => item.id === id);
  if (!company) return null;
  const match = candidates().includes(company) ? score(company) : null;
  const fact = (label: string, value: string) => ({ label, value, sources: [] });
  return {
    id: company.id, type: kindOf(company), name: company.name, description: company.about,
    ...(match ? { score: match.score, confidence: 0.8 } : {}),
    why_match: (match?.why ?? []).map((item) => ({ signal: item.signal, text: item.text, sources: [] })),
    facts: [
      fact('Sectores', company.sectors.join(', ')), fact('Etapas', company.stages.join(', ')), fact('Región', company.regions.join(', ')),
      fact(kindOf(company) === 'investor' ? 'Ticket habitual' : 'Levanta', range(company.ticket)),
    ],
    rounds: [],
    portfolio: (company.backed ?? []).flatMap((backed) => STARTUPS.filter((item) => item.id === backed).map((item) => ({ id: item.id, name: item.name }))),
    people: [],
    loaded_at: '',
  };
}

/** Names the assistant's "save" shortcut can recognize, as [keyword, id, name]. */
export const demoShortcuts = (): [string, string, string][] => candidates().map((item) => [item.name.split(' ')[0].toLowerCase(), item.id, item.name]);

export const demoMessages = () => [...history];

export function demoReply(text: string): SendTextResponse {
  const lower = text.toLowerCase();
  // Naming your own company ("investors for Ledgerly") is not a question about it.
  const named = [...FUNDS, ...STARTUPS].find((item) => item.name !== activeDemoProfile()?.company && lower.includes(item.name.split(' ')[0].toLowerCase()));
  const top = ranked().slice(0, 3).map((row) => `${row.company.name} (${row.score})`).join(', ');
  const answer = named
    ? `${named.name}: ${named.about} ${named.sectors.join(', ')}; ${named.stages.join(', ')}; ${named.regions.join(', ')}; ${range(named.ticket)}.`
    : /\b(best|top|match\w*|recommend\w*|who|investors?|startups?|funds?|mejor\w*|encaj\w*|recomiend\w*|qui[ée]n\w*|inversor\w*|fondos?)(?![a-záéíóúñ])/i.test(text)
      ? `Tus mejores coincidencias ahora: ${top}.`
      : 'En la demo puedo contarte con quién encajas mejor o hablarte de una empresa de la lista. Prueba «¿Con quién encajo mejor?».';
  const stamp = Date.now();
  const created_at = new Date(stamp).toISOString();
  const message: Message = { id: `demo-q-${stamp}`, role: 'user', text, created_at };
  const reply: Message = { id: `demo-a-${stamp}`, role: 'assistant', text: `${answer}\n\nRespuesta de demo con datos inventados, no de Cala.`, created_at };
  history = [...history, message, reply];
  return { message, reply, profile_updated: false, recommendations_status: 'ready' };
}
