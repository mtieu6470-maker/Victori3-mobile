// MIL-SUPPLY-01: an army fights at full strength only near its own country's land; its strength falls with the
// distance it must be supplied over (sea lanes count at a quarter when its side commands the sea).
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { SUPPLY, armyStrength, militaryMonth, sideStrengthAt, supplyKm, supplyReach } from '../src/engine/systems/military';
import { declareWar } from '../src/engine/systems/diplomacy';
import { data } from '../src/engine/data/db';
import type { GameState } from '../src/engine/types';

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
