// MOVE-01: political movements (V3 reference: movements gather the pops who want a law changed; their support and
// activism push the government to enact it, and a strong movement that is ignored radicalises its supporters).
// Original rules: each movement demands the next step of one law, drawn from a fixed catalogue; its support is the
// literacy-weighted share of the strata that back it; strength = support scaled to 0..1. Effects:
//   - the reform of a demanded law progresses faster (player and AI alike);
//   - the AI values the demanded reform more;
//   - while a strong movement's demand is not being debated, its frustration adds radicalism.
// Derived each month (stored on the country for the UI and the radicalism term); no RNG draws.
import { regionsOf } from '../cache';
import { isReformableLaw, lawUnlocked } from '../laws';
import { S, type Country, type GameState, type Stratum } from '../types';
import type { LawGroup } from '../data/dbTypes';

export interface Movement { id: string; group: LawGroup; value: string; support: number; strength: number }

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
    const support = Math.min(1, w / pop);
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
  }
}
