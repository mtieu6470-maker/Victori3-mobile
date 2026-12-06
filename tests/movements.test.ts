// MOVE-01: political movements demand the next step of a law; strength speeds that reform, sways the AI and,
// when ignored, adds radicalism.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { MOVE, movementFrustration, movementPush, movementsMonth, movementsOf } from '../src/engine/systems/movements';
import { politicsMonth } from '../src/engine/systems/politics';
import { reformUtility } from '../src/engine/ai/ai';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('MOVE-01 political movements', () => {
  it('movements arise from unmet demands, follow the law ladder and vanish when the law passes', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'RUS' });
    const rus = st.countries.RUS;
    rus.laws.labor = 'serfdom';
    const ms = movementsOf(st, rus);
    const land = ms.find((m) => m.id === 'land_reform')!;
    expect(land).toMatchObject({ group: 'labor', value: 'traditional_tenancy' });
    expect(land.support).toBeGreaterThan(0);
    expect(land.strength).toBeGreaterThan(0);
    expect(land.strength).toBeLessThanOrEqual(1);
    // the press ladder: censorship → limited press
    rus.laws.press = 'censorship';
    expect(movementsOf(st, rus).find((m) => m.id === 'liberal')).toMatchObject({ group: 'press', value: 'limited_press' });
    // the demand is met: the land reform movement disappears
    rus.laws.labor = 'traditional_tenancy';
    expect(movementsOf(st, rus).some((m) => m.id === 'land_reform')).toBe(false);
    // the labour movement needs socialist thought
    rus.techs = rus.techs.filter((t) => t !== 'socialist_thought');
    expect(movementsOf(st, rus).some((m) => m.id === 'labour')).toBe(false);
  });

  it('a strong movement speeds its reform, sways the AI and radicalises when ignored; deterministic and saved', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const rus = st.countries.RUS;
    rus.laws.labor = 'serfdom';
    const rng0 = JSON.stringify(st.rng);
    movementsMonth(st);
    expect(JSON.stringify(st.rng)).toBe(rng0);
    const land = rus.lawMovements!.find((m) => m.id === 'land_reform')!;
    land.strength = 1;
    expect(movementPush(rus, 'labor', 'traditional_tenancy')).toBe(1);
    expect(movementPush(rus, 'labor', 'free_labor')).toBe(0);
    // AI utility grows by the movement's weight
    const with_ = reformUtility(st, rus, 'labor', 'traditional_tenancy');
    const saved = rus.lawMovements; rus.lawMovements = [];
    expect(with_ - reformUtility(st, rus, 'labor', 'traditional_tenancy')).toBeCloseTo(MOVE.utility, 9);
    rus.lawMovements = saved;
    // frustration while not debated, none while debated
    rus.reform = null;
    expect(movementFrustration(rus)).toBeGreaterThan(0);
    rus.reform = { group: 'labor', value: 'traditional_tenancy', progress: 0, startedTick: st.tick };
    const others = (rus.lawMovements ?? []).filter((m) => m.id !== 'land_reform' && m.strength > MOVE.radicalAt).length;
    if (!others) expect(movementFrustration(rus)).toBe(0);
    // the reform progresses faster with the movement
    const run = (push: boolean) => {
      const s = deserialize(serialize(st)); const r = s.countries.RUS;
      if (!push) r.lawMovements = [];
      r.reform = { group: 'labor', value: 'traditional_tenancy', progress: 0, startedTick: s.tick };
      politicsMonth(s);
      return r.reform?.progress ?? 1;
    };
    expect(run(true)).toBeGreaterThan(run(false));
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).countries.RUS.lawMovements).toEqual(rus.lawMovements);
  });
});
