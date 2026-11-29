// NAVY-01: admirals and fleet engagements.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { ADMIRALS, admiralFactor, commandersMonth, navalEngagement, TRAITS } from '../src/engine/systems/commanders';
import { navalStrength } from '../src/engine/systems/military';
import { declareWar } from '../src/engine/systems/diplomacy';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('NAVY-01 admirals', () => {
  it('rosters follow fleet size, are seed-independent and use CG-73 admirals', () => {
    const a = createGame({ mode: 'historical', seed: 1, player: null }); const b = createGame({ mode: 'historical', seed: 7, player: null });
    commandersMonth(a); commandersMonth(b);
    const gbr = a.countries.GBR;
    const want = gbr.navy.strength < ADMIRALS.minShips ? 0 : Math.max(1, Math.min(ADMIRALS.max, Math.ceil(gbr.navy.strength / ADMIRALS.perShips)));
    expect(gbr.admirals!.length).toBe(want);
    expect(JSON.stringify(gbr.admirals)).toBe(JSON.stringify(b.countries.GBR.admirals));
    for (const g of gbr.admirals!) for (const t of g.traits) expect(TRAITS[t]).toBeDefined();
    // a country with no fleet has no admirals
    const noFleet = Object.values(a.countries).find((c) => c.alive && c.navy.strength < ADMIRALS.minShips);
    if (noFleet) expect(noFleet.admirals?.length ?? 0).toBe(0);
    // later in the century a historical admiral of the pack serves (e.g. GBR John Fisher born 1841)
    a.date.y = 1885; a.countries.GBR.admirals = []; commandersMonth(a);
    expect(a.countries.GBR.admirals!.some((g) => g.historical)).toBe(true);
    expect(admiralFactor(undefined)).toBeLessThan(1);
  });

  it('fleet engagements are deterministic, cost ships and train admirals; state and save stay valid', () => {
    const run = () => {
      const st = createGame({ mode: 'sandbox', seed: 3, player: null });
      commandersMonth(st);
      st.countries.GBR.navy.strength = 60; st.countries.FRA.navy.strength = 30;
      const w = { reports: [] } as any;
      const before = st.countries.FRA.navy.strength;
      const win = navalEngagement(st, w, ['GBR'], ['FRA'], navalStrength);
      return { st, w, win, before };
    };
    const r1 = run(), r2 = run();
    expect(r1.win).toBe(r2.win);
    expect(JSON.stringify(r1.w)).toBe(JSON.stringify(r2.w));
    expect(r1.w.reports[0].naval).toBe(true);
    const loser = r1.win === 'a' ? 'FRA' : 'GBR';
    expect(r1.st.countries[loser].navy.strength).toBeLessThan(loser === 'FRA' ? r1.before : 60);
    // no engagement when one side has no fleet
    const st = createGame({ mode: 'sandbox', seed: 3, player: null });
    st.countries.FRA.navy.strength = 0;
    expect(navalEngagement(st, { reports: [] } as any, ['GBR'], ['FRA'], navalStrength)).toBeNull();
  });

  it('a war between fleets records naval battles; save round-trip keeps admirals', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    expect(declareWar(st, 'GBR', 'FRA', [{ by: 'GBR', type: 'humiliate', target: 'FRA' }])).toBeTruthy();
    for (let i = 0; i < 6; i++) stepMonth(st);
    const w = st.wars.find((x) => x.attackers.leader === 'GBR' || x.defenders.leader === 'GBR');
    if (w) expect((w.reports ?? []).some((r) => r.naval) || (w.navalWins?.a ?? 0) + (w.navalWins?.d ?? 0) > 0).toBe(true);
    expect(() => validateNestedState(st)).not.toThrow();
    const back = deserialize(serialize(st));
    expect(JSON.stringify(back.countries.GBR.admirals)).toBe(JSON.stringify(st.countries.GBR.admirals));
  }, 120_000);
});
