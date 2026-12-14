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
    id: 'nordleaf', name: 'Aino Demo', company: 'Nordleaf', role: 'raiser', summary: 'Climate startup in Helsinki raising a €2M seed.',
    context: 'Nordleaf builds energy efficiency software for commercial buildings. ClimateTech, B2B SaaS. Based in Helsinki, Nordics. Raising a €2M seed round.',
    sectors: ['ClimateTech', 'B2B SaaS'], stages: ['Seed'], regions: ['Nordics'], ticket: [2, 2], events: ['slush-2026'], favorites: ['demo-fund-fjordlight'],
  },
  {
    id: 'ledgerly', name: 'Jonas Demo', company: 'Ledgerly', role: 'raiser', summary: 'Fintech in Stockholm raising an €8M Series A.',
    context: 'Ledgerly automates reconciliation for finance teams. Fintech, B2B SaaS. Based in Stockholm, Nordics, selling across Europe. Raising an €8M Series A.',
    sectors: ['Fintech', 'B2B SaaS'], stages: ['Series A'], regions: ['Nordics'], ticket: [8, 8], events: ['slush-2026', 'techarena-stockholm'], favorites: ['demo-fund-harbour'],
  },
  {
    id: 'birchline', name: 'Sofia Demo', company: 'Birchline Demo Capital', role: 'investor', summary: 'Seed investor in Nordic climate and software.',
    context: 'We invest €0.5M to €3M in pre-seed and seed rounds. ClimateTech and B2B SaaS. Nordics.',
    sectors: ['ClimateTech', 'B2B SaaS'], stages: ['Pre-seed', 'Seed'], regions: ['Nordics'], ticket: [0.5, 3], events: ['slush-2026'], favorites: ['demo-startup-nordleaf'],
  },
];

const FUNDS: Company[] = [
  { id: 'demo-fund-fjordlight', name: 'Fjordlight Demo Ventures', about: 'Early-stage fund for climate and energy software in the Nordics.', sectors: ['ClimateTech', 'B2B SaaS'], stages: ['Pre-seed', 'Seed'], regions: ['Nordics'], ticket: [0.5, 3], backed: ['demo-startup-nordleaf', 'demo-startup-tidegrid'] },
  { id: 'demo-fund-pinecrest', name: 'Pinecrest Demo Partners', about: 'Generalist seed fund investing across Europe.', sectors: ['B2B SaaS', 'Healthtech'], stages: ['Seed', 'Series A'], regions: ['Europe'], ticket: [1, 5], backed: ['demo-startup-medvia'] },
  { id: 'demo-fund-harbour', name: 'Harbour Ledger Demo Fund', about: 'Fintech specialist that leads Series A rounds.', sectors: ['Fintech'], stages: ['Series A', 'Series B'], regions: ['Europe'], ticket: [5, 15], backed: ['demo-startup-ledgerly'] },
  { id: 'demo-fund-aurora', name: 'Aurora Demo Seed', about: 'Small first cheques for Finnish and Baltic founders.', sectors: ['ClimateTech', 'Applied AI'], stages: ['Pre-seed'], regions: ['Nordics'], ticket: [0.1, 0.8], backed: ['demo-startup-sprout'] },
  { id: 'demo-fund-meridian', name: 'Meridian Demo Growth', about: 'Growth fund for software companies with recurring revenue.', sectors: ['B2B SaaS', 'Fintech'], stages: ['Series B'], regions: ['Europe'], ticket: [10, 30] },
  { id: 'demo-fund-kestrel', name: 'Kestrel Demo Health', about: 'Health and biotech fund based in London.', sectors: ['Healthtech'], stages: ['Seed', 'Series A'], regions: ['UK'], ticket: [1, 8] },
];

const STARTUPS: Company[] = [
  { id: 'demo-startup-nordleaf', name: 'Nordleaf', about: 'Energy efficiency software for commercial buildings.', sectors: ['ClimateTech', 'B2B SaaS'], stages: ['Seed'], regions: ['Nordics'], ticket: [2, 2] },
  { id: 'demo-startup-tidegrid', name: 'Tidegrid Demo', about: 'Forecasting for flexible electricity demand.', sectors: ['ClimateTech'], stages: ['Pre-seed'], regions: ['Nordics'], ticket: [0.8, 0.8] },
  { id: 'demo-startup-ledgerly', name: 'Ledgerly', about: 'Automated reconciliation for finance teams.', sectors: ['Fintech', 'B2B SaaS'], stages: ['Series A'], regions: ['Nordics'], ticket: [8, 8] },
  { id: 'demo-startup-medvia', name: 'Medvia Demo', about: 'Scheduling software for private clinics.', sectors: ['Healthtech', 'B2B SaaS'], stages: ['Seed'], regions: ['DACH'], ticket: [2.5, 2.5] },
  { id: 'demo-startup-sprout', name: 'Sproutline Demo', about: 'AI crop planning for greenhouse growers.', sectors: ['Applied AI', 'ClimateTech'], stages: ['Pre-seed'], regions: ['Nordics'], ticket: [0.5, 0.5] },
];

const SECTORS: [string, RegExp][] = [
  ['ClimateTech', /\b(climate\w*|energy)\b/i], ['Fintech', /\b(fintech|finance|payments?)\b/i], ['B2B SaaS', /\b(saas|b2b)\b/i],
  ['Healthtech', /\b(health\w*|biotech|medtech)\b/i], ['Applied AI', /\b(ai|machine learning)\b/i],
];
const STAGES: [string, RegExp][] = [
  ['Pre-seed', /\bpre-?seed\b/i], ['Seed', /(?<!pre-?)\bseed\b/i], ['Series A', /\bseries a\b/i], ['Series B', /\bseries b\b/i],
];
const REGIONS: [string, RegExp][] = [
  ['Nordics', /\b(nordics?|finland|helsinki|sweden|stockholm|norway|denmark)\b/i], ['DACH', /\b(dach|germany|berlin|munich|austria|switzerland)\b/i],
  ['UK', /\b(uk|london|united kingdom)\b/i],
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
  return { id: `demo-${profile.id}`, demoId: profile.id, email: 'Demo profile, no account', name: profile.name, company: profile.company, role: profile.role, session_id: `demo-${profile.id}`, created_at: '' };
}

const range = ([min, max]: Ticket) => min === max ? `€${min}M` : `€${min}M – €${max}M`;

/** Money amounts in a line ("€2M", "500k"), in EUR millions. */
const readAmounts = (line: string) => Array.from(line.matchAll(/(\d+(?:\.\d+)?)\s?(k|m|million)\b/gi), (found) => Number(found[1]) / (found[2].toLowerCase() === 'k' ? 1000 : 1));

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
  const region = company.regions.includes('Europe') ? 'Europe' : company.regions.find((item) => want.regions.includes(item));
  const ticketFits = company.ticket[0] <= want.ticket[1] && company.ticket[1] >= want.ticket[0];
  const why = [
    sectors.length ? { signal: 'sector', weight: 0.3 * sectors.length / want.sectors.length, text: `Shared sector: ${sectors.join(', ')}` } : null,
    stages.length ? { signal: 'stage', weight: 0.2, text: `Stage fits: ${stages.join(', ')}` } : null,
    region ? { signal: 'region', weight: 0.15, text: `Region fits: ${region}` } : null,
    ticketFits ? { signal: 'ticket', weight: 0.15, text: `Ticket fits: ${range(company.ticket)}` } : null,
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
      fact('Sectors', company.sectors.join(', ')), fact('Stages', company.stages.join(', ')), fact('Region', company.regions.join(', ')),
      fact(kindOf(company) === 'investor' ? 'Typical ticket' : 'Raising', range(company.ticket)),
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
    : /\b(best|top|match\w*|recommend\w*|who|investors?|startups?|funds?)\b/i.test(text)
      ? `Your best matches right now: ${top}.`
      : 'In the demo I can tell you about your best matches or a company in the list. Try "Who are my best matches?".';
  const stamp = Date.now();
  const created_at = new Date(stamp).toISOString();
  const message: Message = { id: `demo-q-${stamp}`, role: 'user', text, created_at };
  const reply: Message = { id: `demo-a-${stamp}`, role: 'assistant', text: `${answer}\n\nDemo answer from fictional sample data, not from Cala.`, created_at };
  history = [...history, message, reply];
  return { message, reply, profile_updated: false, recommendations_status: 'ready' };
}
