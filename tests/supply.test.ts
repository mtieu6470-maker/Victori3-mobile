// MIL-SUPPLY-01: an army fights at full strength only near its own country's land; its strength falls with the
// distance it must be supplied over (sea lanes count at a quarter when its side has the sea).
// MIL-SUPPLY-02: only the side with the upper hand at sea uses sea lanes; ice-bound routes are closed before their year.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { SUPPLY, armyStrength, frontTargets, militaryMonth, seaHeld, seaUpperHand, sideStrengthAt, supplyKm, supplyReach } from '../src/engine/systems/military';
import { declareWar } from '../src/engine/systems/diplomacy';
import { data } from '../src/engine/data/db';
import type { GameState, War } from '../src/engine/types';

loadNodeData();
const fresh = (): GameState => {
  const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
  st.wars = []; st.plays = []; st.pacts = [];
  for (const c of Object.values(st.countries)) delete c.truce;
  return st;
};
const idx = (id: string) => data().regionIndex.get(id)!;

describe('MIL-SUPPLY-01 supply reach', () => {
  it('own land is fully supplied; reach falls with distance and never below the floor; sea lanes help a naval side', () => {
    const st = fresh();
    expect(supplyKm(st, 'RUS', idx('RUS_MOS'), false)).toBe(0);
    expect(supplyReach(st, 'RUS', idx('RUS_MOS'), false)).toBe(1);
    // a neighbour's border province is mostly within reach, its heartland thousands of kilometres away is not
    const near = supplyReach(st, 'QNG', idx('RUS_TOM'), false), far = supplyReach(st, 'QNG', idx('RUS_MOS'), false);
    expect(near).toBeGreaterThan(0.5);
    expect(far).toBeLessThan(0.2);
    expect(supplyReach(st, 'QNG', idx('RUS_MIN'), false)).toBe(SUPPLY.floor);
    // a Central Asian war is far from Berlin and Vienna, not from Russia
    expect(supplyReach(st, 'PRU', idx('BUK_BUK'), false)).toBeLessThan(0.2);
    expect(supplyReach(st, 'RUS', idx('BUK_BUK'), false)).toBeGreaterThan(0.4);
    // the Crimea by sea from Britain's Mediterranean stations, not overland
    expect(supplyReach(st, 'GBR', idx('RUS_CRI'), true)).toBeGreaterThan(0.8);
    expect(supplyReach(st, 'GBR', idx('RUS_CRI'), false)).toBe(SUPPLY.floor);
  });

  it('a side fights with the armies it can supply at the region', () => {
    const st = fresh();
    const one = () => 1;
    const ru = armyStrength(st, st.countries.RUS), pr = armyStrength(st, st.countries.PRU);
    expect(sideStrengthAt(st, ['RUS'], one, idx('RUS_MOS'), false)).toBeCloseTo(ru, 6);
    // at Bukhara, Prussia's army adds little to Russia's
    const atBuk = sideStrengthAt(st, ['RUS', 'PRU'], one, idx('BUK_BUK'), false);
    expect(atBuk).toBeLessThan(ru * supplyReach(st, 'RUS', idx('BUK_BUK'), false) + pr * 0.2);
    // an army split between two wars brings half of it
    expect(sideStrengthAt(st, ['RUS'], () => 2, idx('RUS_MOS'), false)).toBeCloseTo(ru / 2, 6);
  });

  it('a larger army cannot march deep into a neighbour it cannot supply', () => {
    // the Qing against a Russia at half strength, without allies on either side
    const deepest = (floor: number) => {
      const keep = SUPPLY.floor; SUPPLY.floor = floor;
      try {
        const st = fresh();
        st.treaties = [];
        st.countries.RUS.army.manpower *= 0.5; st.countries.RUS.army.target *= 0.5;
        const w = declareWar(st, 'QNG', 'RUS', [{ by: 'QNG', type: 'conquer', target: 'RUS', regions: ['RUS_TOM'] }])!;
        expect(w.defenders.members).toEqual(['RUS']);
        let max = 0;
        for (let m = 0; m < 36 && st.wars.length; m++) {
          militaryMonth(st); st.tick++;
          for (let i = 0; i < st.regions.length; i++) {
            const r = st.regions[i];
            if (r.controller === 'QNG' && r.owner !== 'QNG') max = Math.max(max, supplyKm(st, 'QNG', i, false));
          }
        }
        return max;
      } finally { SUPPLY.floor = keep; }
    };
    const supplied = deepest(SUPPLY.floor);
    expect(supplied).toBeLessThan(2500); // Siberia, not European Russia
    // without the supply limit (the previous model) the same army reaches Moscow and beyond
    expect(deepest(1)).toBeGreaterThan(3500);
  });
});

describe('MIL-SUPPLY-02 sea lanes', () => {
  it('the Northern Sea Route carries no supply and no landings before 1933', () => {
    const d = data();
    expect(d.seaNeighbors[idx('RUS_NOR')].find((s) => s.r === 'RUS_IRK')?.until).toBe(1933);
    expect(d.seaNeighbors[idx('RUS_IRK')].find((s) => s.r === 'RUS_NOR')?.until).toBe(1933);
    // every closure names a link of the map
    expect(d.db.sea_closures?.length).toBeGreaterThan(0);
    for (const c of d.db.sea_closures ?? []) expect(d.seaNeighbors[idx(c.a)].some((s) => s.r === c.b), c.id).toBe(true);
    const st = fresh();
    // the Qing cannot supply an army at St Petersburg through the Arctic seas
    expect(supplyReach(st, 'QNG', idx('RUS_STP'), true)).toBeLessThan(0.2);
    // nor land in the Russian North from a Siberia they hold
    st.regions[idx('RUS_IRK')].controller = 'QNG';
    expect(frontTargets(st, ['QNG'], ['RUS'], true)).not.toContain(idx('RUS_NOR'));
    // from 1933 the route is open (the supply cache is per month)
    st.date = { y: 1940, m: 1 }; st.tick += 1;
    expect(supplyReach(st, 'QNG', idx('RUS_STP'), true)).toBeGreaterThan(0.3);
    expect(frontTargets(st, ['QNG'], ['RUS'], true)).toContain(idx('RUS_NOR'));
  });

  it('only the side with the upper hand at sea supplies over sea lanes', () => {
    // once the war at sea has begun, its sea control decides
    const w = { naval: { control: 0.2, battles: 0 } } as unknown as War;
    expect(seaHeld(w, 'a', 1, 100)).toBe(true);
    expect(seaHeld(w, 'd', 100, 1)).toBe(false);
    w.naval!.control = -0.1;
    expect([seaHeld(w, 'a', 2, 1), seaHeld(w, 'd', 1, 2)]).toEqual([false, true]);
    w.naval!.control = 0;
    expect([seaHeld(w, 'a', 5, 1), seaHeld(w, 'd', 5, 1)]).toEqual([false, false]);
    // before the first month at sea: the larger navy, if it is a navy at all
    const w0 = {} as War;
    expect([seaHeld(w0, 'a', 10, 6), seaHeld(w0, 'd', 6, 10)]).toEqual([true, false]);
    expect(seaHeld(w0, 'a', 0.4, 0)).toBe(false);
    expect(seaUpperHand(5, 5)).toBe(false); // an even contest gives the sea to neither side
  });
});
