// LAW-02: law enactment checkpoints (V3 reference: a law under debate reaches checkpoints where it may advance, stall
// or simply continue to be debated; the odds follow the support of the interest groups). Original rules and numbers.
// Every ENACT.period months after a reform starts, the reform reaches a checkpoint. Net support (reformSupport) sets
// the chances; the outcome is drawn from a hash of the country, the law and the month, so the simulation RNG is
// untouched and the outcome is reproducible. Advance adds ENACT.step to the progress, stall removes it, debate
// changes nothing. The monthly progress rule (politics.ts) is unchanged; checkpoints add swings around it.
import type { Country, GameState } from '../types';
import { clamp } from '../core';
import { hash } from './commanders';

export type Checkpoint = 'advance' | 'stall' | 'debate';
export const ENACT = { period: 6, base: 0.25, perSupport: 0.3, min: 0.05, max: 0.6, step: 0.1 } as const;

/** Chances of advance and stall at the next checkpoint for a given net support (debate is the rest). */
export function checkpointOdds(support: number): { advance: number; stall: number; debate: number } {
  const s = Number.isFinite(support) ? support : 0;
  const advance = clamp(ENACT.base + ENACT.perSupport * s, ENACT.min, ENACT.max);
  const stall = clamp(ENACT.base - ENACT.perSupport * s, ENACT.min, ENACT.max);
  return { advance, stall, debate: 1 - advance - stall };
}
export const isCheckpoint = (st: GameState, c: Country) => !!c.reform && st.tick > c.reform.startedTick && (st.tick - c.reform.startedTick) % ENACT.period === 0;
/** The tick of the reform's next checkpoint (null without a reform). */
export const nextCheckpoint = (st: GameState, c: Country) => (c.reform ? st.tick + ENACT.period - (Math.max(0, st.tick - c.reform.startedTick) % ENACT.period) : null);

function mix(x: number): number {
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}

/** At a checkpoint: the outcome, applied to the reform's progress (null when this month is not a checkpoint). */
export function lawCheckpoint(st: GameState, c: Country, support: number): Checkpoint | null {
  const r = c.reform; if (!r || !isCheckpoint(st, c)) return null;
  const o = checkpointOdds(support);
  const u = mix(hash(`${c.id}|${r.group}|${r.value}|${r.startedTick}|${st.tick}|enact`)) / 4294967296;
  const out: Checkpoint = u < o.advance ? 'advance' : u < o.advance + o.stall ? 'stall' : 'debate';
  if (out === 'advance') r.progress += ENACT.step;
  if (out === 'stall') r.progress -= ENACT.step;
  r.lastCheck = out;
  return out;
}
