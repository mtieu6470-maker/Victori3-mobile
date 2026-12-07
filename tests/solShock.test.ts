// SOL-SHOCK-01: a failed harvest starves those who eat their own crop; a living standard below the accustomed one
// makes people radical and angers the interest groups whose members suffer.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { computeEconomy } from '../src/engine/systems/economy';
import { updatePolitics } from '../src/engine/systems/politics';
import { SOL_SHOCK, adaptSolRef, hardship, igHardship, subsistenceFamine, subsistenceShare } from '../src/engine/systems/hardship';
import { regionsOf } from '../src/engine/cache';
import { mod } from '../src/engine/mods';
import { validateRegionRecord } from '../src/engine/stateContract';
import { S, STRATA, type GameState, type Region } from '../src/engine/types';

const d = loadNodeData();
const game = (mode: 'historical' | 'sandbox' = 'sandbox'): GameState => createGame({ mode, seed: 1, player: null as unknown as string });
const region = (st: GameState, id: string) => st.regions.find((r) => r.id === id)!;
const famineOf = (r: Region) => (r as Region & { famine?: number }).famine ?? 0;

describe('SOL-SHOCK-01 subsistence famine', () => {
  it('counts the crop lost by those who eat their own harvest, only while the blight lasts', () => {
    const strata = new Array(STRATA.length).fill(0); strata[S.peasants] = 0.5; strata[S.laborers] = 0.2; strata[S.workers] = 0.3;
    const r = { strata, blight: { until: 10, severity: 0.6 } };
    expect(subsistenceShare(r)).toBeCloseTo(0.56, 9);
    expect(subsistenceFamine(r, 5)).toBeCloseTo(0.6 * 0.56 * SOL_SHOCK.subsistence, 9);
    expect(subsistenceFamine(r, 10)).toBe(0);
    expect(subsistenceFamine({ strata, blight: null }, 5)).toBe(0);
  });

  it('turns the recorded potato blight into famine in Connacht, a surplus region with good market access', () => {
    const st = game('historical');
    computeEconomy(st);
    const con = region(st, 'GBR_CON');
    const without = famineOf(con);
    const blight = d.db.exogenous.find((x) => x.id === 'exo_potato_blight')!;
    const sev = blight.severity_by_region!.GBR_CON;
    con.blight = { until: st.tick + 12, severity: sev };
    computeEconomy(st);
    const c = st.countries.GBR;
    // before SOL-SHOCK-01 the market's grain hid the loss: famine in Connacht was 0 through 1845-49
    expect(famineOf(con)).toBeGreaterThanOrEqual(sev * subsistenceShare(con) - c.budget.health * 0.5 - 1e-9);
    expect(famineOf(con)).toBeGreaterThan(without + 0.05);
  });
});

describe('SOL-SHOCK-01 hardship', () => {
  it('is the fall below the accustomed living standard, which follows the actual one over the memory', () => {
    expect(hardship({ sol: 0.7, solRef: 0.8 })).toBeCloseTo(0.1, 9);
    expect(hardship({ sol: 0.8, solRef: 0.7 })).toBe(0);
    expect(hardship({ sol: 0.8 })).toBe(0);
    const r: Pick<Region, 'sol' | 'solRef'> = { sol: 0.6 };
    adaptSolRef(r);
    expect(r.solRef).toBe(0.6);
    r.solRef = 0.9; adaptSolRef(r);
    expect(r.solRef).toBeCloseTo(0.9 - 0.3 / SOL_SHOCK.memory, 9);
    adaptSolRef(r, true);
    expect(r.solRef).toBe(0.6);
  });

  it('falls on each interest group where its members live', () => {
    const peasants = new Array(STRATA.length).fill(0); peasants[S.peasants] = 1;
    const workers = new Array(STRATA.length).fill(0); workers[S.workers] = 1;
    const h = igHardship([
      { pop: 1e6, literacy: 0.2, strata: peasants, sol: 0.6, solRef: 0.8 },
      { pop: 1e6, literacy: 0.5, strata: workers, sol: 0.7, solRef: 0.7 },
    ]);
    expect(h.rural_folk).toBeCloseTo(0.2, 9);
    expect(h.trade_unions).toBe(0);
    expect(h.landowners).toBeCloseTo(0.2, 9); // their peasant clientele (no aristocrats here)
    expect(h.armed_forces).toBeUndefined();
  });

  it('makes regions more radical and the groups of their people angrier; the army does not feel it', () => {
    const base = game('sandbox');
    const a = structuredClone(base), b = structuredClone(base);
    const id = 'FRA';
    for (const r of regionsOf(b, id)) r.solRef = r.sol + 0.1;
    updatePolitics(a, a.countries[id]); updatePolitics(b, b.countries[id]);
    const ra = regionsOf(a, id), rb = regionsOf(b, id);
    // radicalism moves 4% a month toward a target raised by SOL_SHOCK.radical × hardship
    const i = ra.findIndex((r) => r.radical < 0.5);
    expect(rb[i].radical - ra[i].radical).toBeCloseTo(0.04 * SOL_SHOCK.radical * 0.1 * (1 - mod(b.countries[id], 'police')), 6);
    // approval moves 20% a month toward a target lowered by SOL_SHOCK.approval × the members' hardship
    for (const g of ['rural_folk', 'petty_bourgeoisie', 'intelligentsia'] as const) {
      expect(b.countries[id].igs[g].approval - a.countries[id].igs[g].approval).toBeCloseTo(-0.2 * SOL_SHOCK.approval * 0.1, 6);
    }
    expect(b.countries[id].igs.armed_forces.approval).toBeCloseTo(a.countries[id].igs.armed_forces.approval, 9);
    // the accustomed level then moves toward the actual one
    const r0 = regionsOf(base, id)[i];
    expect(rb[i].solRef).toBeCloseTo(r0.sol + 0.1 - 0.1 / SOL_SHOCK.memory, 9);
  });

  it('is part of the save contract and optional for older saves', () => {
    const st = game('sandbox');
    const r = structuredClone(st.regions[0]);
    delete r.solRef;
    expect(() => validateRegionRecord(r, 'r')).not.toThrow();
    r.solRef = 0.7;
    expect(() => validateRegionRecord(r, 'r')).not.toThrow();
    r.solRef = 1.5;
    expect(() => validateRegionRecord(r, 'r')).toThrow(/solRef/);
  });
});
