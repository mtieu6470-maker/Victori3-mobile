// POL-OVERVIEW-01: read-only summary for the one-page Politics overview (V3 style: head of state, loyalists and
// radicals, interest groups, movements, lobbies, election). Pure function of the state; nothing here changes the simulation.
import type { Country, GameState, IG } from '../types';
import { IGS } from '../types';
import { movementSupport } from './politicalMovements';
import { lobbyAngry } from './lobbies';

export interface PoliticalOverview {
  /** Share of the population that is radical (the simulated value). */
  radicals: number;
  /** Estimate: clout-weighted satisfaction of the groups (approval above 0 counts, full at +10), capped by 1 - radicals. */
  loyalists: number;
  /** Everyone else. */
  neutral: number;
  /** Groups by clout, with their mood. */
  groups: { ig: IG; clout: number; approval: number; inGovernment: boolean }[];
  /** Movements by support, top first. */
  movements: { id: string; support: number; suppressed: boolean }[];
  angryLobbies: number;
  /** Months until the next election, or null when there are none. */
  electionIn: number | null;
}

export function loyalistShare(c: Country): number {
  let s = 0;
  for (const g of IGS) s += c.igs[g].clout * Math.min(1, Math.max(0, c.igs[g].approval / 10));
  return Math.max(0, Math.min(s, 1 - c.radicalism));
}

export function politicalOverview(st: GameState, c: Country): PoliticalOverview {
  const gov = c.government; const inGov = new Set<IG>(gov?.igs ?? []);
  const radicals = Math.max(0, Math.min(1, c.radicalism)); const loyalists = loyalistShare(c);
  return {
    radicals, loyalists, neutral: Math.max(0, 1 - radicals - loyalists),
    groups: [...IGS].sort((a, b) => c.igs[b].clout - c.igs[a].clout).map((ig) => ({ ig, clout: c.igs[ig].clout, approval: c.igs[ig].approval, inGovernment: inGov.has(ig) })),
    movements: Object.entries(c.polMovements ?? {}).map(([id, m]) => ({ id, support: movementSupport(st, c, id), suppressed: m.suppressedUntil !== undefined && st.tick < m.suppressedUntil })).sort((a, b) => b.support - a.support),
    angryLobbies: (c.lobbies ?? []).filter((l) => lobbyAngry(st, c, l)).length,
    electionIn: gov?.elections ? Math.max(0, gov.nextElection - st.tick) : null,
  };
}
