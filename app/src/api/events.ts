export type CalaEvent = {
  id: string; name: string; slogan: string; date: string; city: string; venue: string;
  participantData: 'cala' | 'none';
};

const makeEvent = (id: string, name: string, slogan: string, date: string, city: string, venue: string): CalaEvent => ({
  id, name, slogan, date, city, venue, participantData: id === 'slush-2026' ? 'cala' : 'none',
});
// The real events endpoint (PR #114 contract) does not exist yet.
export const EVENTS_CATALOG: CalaEvent[] = [
  makeEvent('slush-2026', 'Slush 2026', 'El encuentro nórdico de capital riesgo para fundadores', '18–19 nov 2026', 'Helsinki', 'Messukeskus Helsinki'),
  makeEvent('arctic15-helsinki', 'Arctic15 Helsinki', 'Cumbre de negocio con reuniones 1 a 1 reservadas', '4–5 jun 2026', 'Helsinki', 'Cable Factory'),
  makeEvent('techarena-stockholm', 'Techarena Stockholm', 'Foro nórdico de capital de crecimiento y clima', '19–20 feb 2026', 'Estocolmo', 'Strawberry Arena'),
  makeEvent('sifted-summit-london', 'Sifted Summit', 'Jornadas europeas de SaaS B2B, de seed a scaleup', '7–8 oct 2026', 'Londres', 'Magazine London'),
  makeEvent('bits-pretzels-munich', 'Bits & Pretzels', 'Mesas de fundadores y líderes de software B2B', '28–30 sep 2026', 'Múnich', 'ICM Munich'),
  makeEvent('south-summit-madrid', 'South Summit Madrid', 'Turismo, fintech y SaaS del sur de Europa', '3–5 jun 2026', 'Madrid', 'La Nave'),
];
export function getEventById(id: string): CalaEvent | undefined { return EVENTS_CATALOG.find((event) => event.id === id); }
export function findEventByQuery(query: string): CalaEvent | undefined {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return undefined;
  const primaryTokens: Record<string, string[]> = {
    'slush-2026': ['slush'],
    'arctic15-helsinki': ['arctic15'],
    'techarena-stockholm': ['techarena'],
    'sifted-summit-london': ['sifted'],
    'bits-pretzels-munich': ['bits', 'pretzels'],
    'south-summit-madrid': ['south summit'],
  };
  return EVENTS_CATALOG.find((event) => {
    const searchableTerms = [event.id, event.name, event.city, ...(primaryTokens[event.id] ?? [])];
    return searchableTerms.some((term) => normalized.includes(term.toLowerCase()));
  });
}
