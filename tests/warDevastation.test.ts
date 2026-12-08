// WAR-DEV-01: every battle devastates the region where it is fought, and devastation destroys part of the crop of
// those who eat what they grow, so long fighting over a region starves its farmers.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { dateToTick, tickToDate } from '../src/engine/core';
import { computeEconomy } from '../src/engine/systems/economy';
import { militaryMonth } from '../src/engine/systems/military';
import { risingMilestone, risingWar, startRecordedRising } from '../src/engine/systems/risings';
import { WARDEV, battleDevastationOf, devastateByBattle, devastatedHarvest } from '../src/engine/systems/devastation';
import { SOL_SHOCK, subsistenceFamine, subsistenceShare } from '../src/engine/systems/hardship';
import { S, STRATA, type GameState, type Region } from '../src/engine/types';

const d = loadNodeData();
const game = (mode: 'historical' | 'sandbox' = 'historical'): GameState => createGame({ mode, seed: 1, player: null as unknown as string });
const region = (st: GameState, id: string) => st.regions[d.regionIndex.get(id)!];
const at = (st: GameState, iso: string) => { st.tick = dateToTick(iso); st.date = tickToDate(st.tick); };
const famineOf = (r: Region) => (r as Region & { famine?: number }).famine ?? 0;

describe('WAR-DEV-01 battle devastation', () => {
  it('every battle devastates its region, more when the losses are large for the region, within the caps', () => {
    expect(battleDevastationOf({ pop: 1e6 }, 0)).toBe(WARDEV.battle);
    expect(battleDevastationOf({ pop: 1e6 }, 1000)).toBeCloseTo(WARDEV.battle + WARDEV.losses * 0.001, 12);
    expect(battleDevastationOf({ pop: 1e5 }, 1e5)).toBe(WARDEV.maxBattle);
    const r = { pop: 1e6, devastation: WARDEV.cap - 0.005 } as Region;
    expect(devastateByBattle(r, 1000)).toBeCloseTo(0.005, 12);
    expect(r.devastation).toBe(WARDEV.cap);
    expect(devastateByBattle(r, 1000)).toBe(0);
  });

  it('a battle that does not take the region still devastates it (the Taiping capital under siege)', () => {
    const st = game(); at(st, '1851-01-11');
    const id = startRecordedRising(st, d.db.risings!.find((x) => x.id === 'rising_taiping')!)!;
    const x = d.db.risings![0];
    at(st, x.milestones![0].date); risingMilestone(st, x, x.milestones![0]);
    for (const r of st.regions) r.devastation = 0;
    at(st, '1860-01-01');
    const w = risingWar(st, 'rising_taiping')!.w;
    const before = w.battles;
    militaryMonth(st);
    const fought = (w.reports ?? []).filter((rep) => rep.tick === st.tick);
    expect(w.battles - before).toBe(fought.length);
    expect(fought.length).toBeGreaterThan(0);
    for (const rep of fought) expect(region(st, rep.region).devastation).toBeGreaterThanOrEqual(WARDEV.battle - 1e-12);
    // Nanjing holds as recorded, yet is devastated by the battles fought for it
    const js = region(st, 'QNG_JSU');
    expect(js.controller).toBe(id);
    if (fought.some((rep) => rep.region === 'QNG_JSU')) expect(js.devastation).toBeGreaterThan(0);
  });
});

describe('WAR-DEV-01 devastation starves subsistence farmers', () => {
  it('destroys part of their crop; a worse blight counts instead', () => {
    const strata = new Array(STRATA.length).fill(0); strata[S.peasants] = 0.5; strata[S.laborers] = 0.2; strata[S.workers] = 0.3;
    const share = subsistenceShare({ strata });
    expect(devastatedHarvest({ devastation: 0.4 })).toBeCloseTo(0.4 * WARDEV.harvest, 12);
    expect(subsistenceFamine({ strata, blight: null, devastation: 0.4 }, 5)).toBeCloseTo(0.4 * WARDEV.harvest * share * SOL_SHOCK.subsistence, 12);
    expect(subsistenceFamine({ strata, blight: { until: 10, severity: 0.6 }, devastation: 0.4 }, 5)).toBeCloseTo(0.6 * share * SOL_SHOCK.subsistence, 12);
    expect(subsistenceFamine({ strata, blight: null, devastation: 0 }, 5)).toBe(0);
    expect(subsistenceFamine({ strata, blight: null }, 5)).toBe(0); // no devastation field (older callers)
  });

  it('brings famine to a devastated farming region with good market access (Jiangsu)', () => {
    const st = game();
    computeEconomy(st);
    const js = region(st, 'QNG_JSU');
    const without = famineOf(js);
    js.devastation = WARDEV.cap;
    computeEconomy(st);
    const c = st.countries.QNG;
    expect(famineOf(js)).toBeGreaterThanOrEqual(WARDEV.cap * WARDEV.harvest * subsistenceShare(js) - c.budget.health * 0.5 - 1e-9);
    expect(famineOf(js)).toBeGreaterThan(without + 0.1);
  });
});
