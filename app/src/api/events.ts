export type CalaEvent = {
  id: string; name: string; slogan: string; date: string; city: string; venue: string;
  participantData: 'cala' | 'none';
};

const makeEvent = (id: string, name: string, slogan: string, date: string, city: string, venue: string): CalaEvent => ({
  id, name, slogan, date, city, venue, participantData: id === 'slush-2026' ? 'cala' : 'none',
});
// The real events endpoint (PR #114 contract) does not exist yet.
export const EVENTS_CATALOG: CalaEvent[] = [
  makeEvent('slush-2026', 'Slush 2026', 'Founder-focused venture gathering in the Nordics', 'Nov 18–19, 2026', 'Helsinki', 'Messukeskus Helsinki'),
  makeEvent('arctic15-helsinki', 'Arctic15 Helsinki', 'Deal-making summit built around pre-booked 1-on-1s', 'Jun 4–5, 2026', 'Helsinki', 'Cable Factory'),
  makeEvent('techarena-stockholm', 'Techarena Stockholm', 'Nordic growth & climate capital forum', 'Feb 19–20, 2026', 'Stockholm', 'Strawberry Arena'),
  makeEvent('sifted-summit-london', 'Sifted Summit', 'European B2B SaaS & seed-to-scaleup briefing', 'Oct 7–8, 2026', 'London', 'Magazine London'),
  makeEvent('bits-pretzels-munich', 'Bits & Pretzels', 'Founders & B2B software leads table sessions', 'Sep 28–30, 2026', 'Munich', 'ICM Munich'),
  makeEvent('south-summit-madrid', 'South Summit Madrid', 'Southern European hospitality, fintech & SaaS arena', 'Jun 3–5, 2026', 'Madrid', 'La Nave'),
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
