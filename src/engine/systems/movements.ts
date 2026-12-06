// MOVE-01: political movements (V3 reference: movements gather the pops who want a law changed; their support and
// activism push the government to enact it, and a strong movement that is ignored radicalises its supporters).
// Original rules: each movement demands the next step of one law, drawn from a fixed catalogue; its support is the
// literacy-weighted share of the strata that back it; strength = support scaled to 0..1. Effects:
//   - the reform of a demanded law progresses faster (player and AI alike);
//   - the AI values the demanded reform more;
//   - while a strong movement's demand is not being debated, its frustration adds radicalism.
// Derived each month (stored on the country for the UI and the radicalism term); no RNG draws.
import { regionsOf } from '../cache';
import { hash, makeCommander } from './commanders';
import { isReformableLaw, lawUnlocked } from '../laws';
import { S, type Country, type GameState, type Stratum } from '../types';
import type { LawGroup } from '../data/dbTypes';

export interface Movement { id: string; group: LawGroup; value: string; support: number; strength: number }
/** AGIT-01: an agitator leading a movement (generated character). */
export interface Agitator { id: string; name: string; movement: string; born: number; since: number }
/** AGIT-01: an exiled agitator, who can be invited by a country where the movement exists. */
export interface Exile extends Agitator { from: string }

interface MovementDef {
  vi: string; en: string;
  /** Strata that back the movement (weight per head) and how much literacy amplifies them (0..1). */
  strata: Partial<Record<Stratum, number>>; lit: number;
  tech?: string;
  /** The law step the movement demands now, or null if it has nothing to ask for. */
  demand: (c: Country) => [LawGroup, string] | null;
}

const laws = (c: Country) => c.laws as Record<string, string>;
/** The step after the current law on a path (or null when the current law is not on it or at its end). */
const stepOn = (c: Country, g: string, path: string[]): [LawGroup, string] | null => {
  const i = path.indexOf(laws(c)[g]);
  return i >= 0 && i < path.length - 1 ? [g as LawGroup, path[i + 1]] : null;
};
const first = (...xs: ([LawGroup, string] | null)[]) => xs.find((x) => x) ?? null;

export const MOVEMENTS: Record<string, MovementDef> = {
  liberal: { vi: 'Phong trào Tự do', en: 'Liberal movement', strata: { middle: 1, capitalists: 0.8, artisans: 0.3 }, lit: 1,
    demand: (c) => first(stepOn(c, 'press', ['censorship', 'limited_press', 'free_press']), stepOn(c, 'church', ['state_religion', 'freedom_of_conscience'])) },
  abolitionist: { vi: 'Phong trào Bãi nô', en: 'Abolitionist movement', strata: { slaves: 1, middle: 0.6, clergy: 0.5, workers: 0.2 }, lit: 0.6,
    demand: (c) => (laws(c).labor === 'slavery' ? ['labor', 'free_labor'] : null) },
  land_reform: { vi: 'Phong trào Cải cách ruộng đất', en: 'Land reform movement', strata: { peasants: 1, middle: 0.3 }, lit: 0.3,
    demand: (c) => (laws(c).labor === 'serfdom' ? ['labor', 'traditional_tenancy'] : null) },
  public_education: { vi: 'Phong trào Giáo dục công', en: 'Public education movement', strata: { middle: 0.8, artisans: 0.3, workers: 0.3 }, lit: 1,
    demand: (c) => stepOn(c, 'education', ['no_schools', 'religious_schools', 'public_schools']) },
  labour: { vi: 'Phong trào Lao động', en: 'Labour movement', strata: { workers: 1, laborers: 0.5, artisans: 0.2 }, lit: 0.5, tech: 'socialist_thought',
    demand: (c) => first(stepOn(c, 'welfare', ['no_social_security', 'poor_laws', 'wage_subsidies', 'old_age_pension']), stepOn(c, 'children', ['child_labor_allowed', 'restricted_child_labor', 'compulsory_primary_school'])) },
  clerical: { vi: 'Phong trào Giáo hội', en: 'Clerical movement', strata: { clergy: 3, peasants: 0.1 }, lit: 0.2,
    demand: (c) => first(stepOn(c, 'church', ['secularism', 'freedom_of_conscience']), stepOn(c, 'education', ['public_schools', 'religious_schools'])) },
  reactionary: { vi: 'Phong trào Bảo thủ', en: 'Reactionary movement', strata: { aristocrats: 3, clergy: 0.5 }, lit: 0.2,
    demand: (c) => stepOn(c, 'press', ['free_press', 'limited_press']) },
};

/** Design parameters: support → strength scale, reform progress and AI utility at full strength, frustration. */
export const MOVE = { scale: 4, progress: 0.1, utility: 1.5, radicalAt: 0.5, radical: 0.04 } as const;
/**
 * AGIT-01 (design parameters): an agitator appears for a movement of strength `appearAt` (a yearly chance of 1 in
 * `odds`, hash-gated); it multiplies the movement's support by `boost`, more under a free press and less under
 * censorship. Exiling costs legitimacy; at most `maxExiles` exiles are kept worldwide.
 */
export const AGIT = { appearAt: 0.4, odds: 3, boost: 1.3, press: { censorship: 0.8, limited_press: 1, free_press: 1.15 } as Record<string, number>, exileLegitimacy: 3, maxExiles: 24 } as const;
export const agitatorBoost = (c: Country, movement: string) => (c.agitators?.some((a) => a.movement === movement) ? AGIT.boost * (AGIT.press[c.laws.press] ?? 1) : 1);

export function movementsOf(st: GameState, c: Country): Movement[] {
  if (c.decentralized) return [];
  const regs = regionsOf(st, c.id);
  const pop = regs.reduce((s, r) => s + r.pop, 0);
  if (pop <= 0) return [];
  const out: Movement[] = [];
  for (const [id, m] of Object.entries(MOVEMENTS)) {
    if (m.tech && !c.techs.includes(m.tech)) continue;
    const d = m.demand(c);
    if (!d || !isReformableLaw(d[0], d[1]) || !lawUnlocked(c, d[1])) continue;
    let w = 0;
    for (const r of regs) {
      let k = 0; for (const [s, x] of Object.entries(m.strata)) k += r.strata[S[s as Stratum]] * (x as number);
      w += r.pop * k * (1 - m.lit + m.lit * 2 * r.literacy);
    }
    const support = Math.min(1, (w / pop) * agitatorBoost(c, id));
    out.push({ id, group: d[0], value: d[1], support, strength: Math.min(1, support * MOVE.scale) });
  }
  return out.sort((a, b) => b.strength - a.strength);
}

/** Strength of the movements demanding exactly this reform (0..1). */
export function movementPush(c: Country, group: string, value: string): number {
  let s = 0; for (const m of c.lawMovements ?? []) if (m.group === group && m.value === value) s += m.strength;
  return Math.min(1, s);
}

/** Radicalism added by strong movements whose demand is not under debate. */
export function movementFrustration(c: Country): number {
  let f = 0;
  for (const m of c.lawMovements ?? []) if (m.strength > MOVE.radicalAt && !(c.reform && c.reform.group === m.group && c.reform.value === m.value)) f += (m.strength - MOVE.radicalAt) / (1 - MOVE.radicalAt);
  return MOVE.radical * Math.min(1, f);
}

export function movementsMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive) continue;
    const ms = movementsOf(st, c);
    if (ms.length) c.lawMovements = ms; else delete c.lawMovements;
    if (st.date.m === 1) agitatorsYear(st, c);
  }
}

/** AGIT-01: yearly — agitators of vanished movements leave (into exile); strong movements may find a new one. */
function agitatorsYear(st: GameState, c: Country): void {
  for (const a of [...(c.agitators ?? [])]) if (!c.lawMovements?.some((m) => m.id === a.movement)) exileAgitator(st, c, a.id, false);
  spawnAgitators(st, c);
  if (c.id === st.player) return;
  // AI: a censoring government exiles agitators of movements it opposes (no legitimacy check: it is the AI's choice)
  if (c.laws.press === 'censorship') for (const a of [...(c.agitators ?? [])]) {
    const m = c.lawMovements?.find((x) => x.id === a.movement);
    if (m && hash(`${c.id}|exile|${a.id}|${st.date.y}`) % 2 === 0) exileAgitator(st, c, a.id, true);
  }
}

export function spawnAgitators(st: GameState, c: Country): void {
  for (const m of c.lawMovements ?? []) {
    if (m.strength < AGIT.appearAt || c.agitators?.some((a) => a.movement === m.id)) continue;
    if (hash(`${c.id}|agit|${m.id}|${st.date.y}`) % AGIT.odds !== 0) continue;
    const id = `${c.id}-agit-${m.id}-${st.date.y}`;
    const g = makeCommander(st, c, id, id);
    (c.agitators ??= []).push({ id, name: g.name, movement: m.id, born: g.born + 8, since: st.date.y });
  }
}

/** Sends an agitator into exile; `cost` applies the legitimacy cost of a deliberate exile. */
export function exileAgitator(st: GameState, c: Country, id: string, cost: boolean): string | null {
  const a = c.agitators?.find((x) => x.id === id);
  if (!a) return 'No such agitator';
  c.agitators = c.agitators!.filter((x) => x !== a);
  if (!c.agitators.length) delete c.agitators;
  if (cost) c.legitimacy = Math.max(0, c.legitimacy - AGIT.exileLegitimacy);
  (st.exiles ??= []).push({ ...a, from: c.id });
  if (st.exiles.length > AGIT.maxExiles) st.exiles.shift();
  return null;
}

/** Invites an exile to lead the same movement here (the movement must exist and have no agitator). */
export function inviteAgitator(st: GameState, c: Country, id: string): string | null {
  const e = st.exiles?.find((x) => x.id === id);
  if (!e) return 'No such exile';
  if (e.from === c.id) return 'An exile cannot return to the country that banished them';
  if (!c.lawMovements?.some((m) => m.id === e.movement)) return 'That movement does not exist here';
  if (c.agitators?.some((a) => a.movement === e.movement)) return 'That movement already has an agitator';
  st.exiles = st.exiles!.filter((x) => x !== e);
  const { from: _from, ...a } = e;
  (c.agitators ??= []).push({ ...a, since: st.date.y });
  return null;
}
