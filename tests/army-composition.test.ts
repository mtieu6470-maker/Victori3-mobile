// MIL-03: doctrines, unit types by era, mobilisation.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { armyFactors, unitType, MOBILIZE } from '../src/engine/systems/armyComposition';
import { armyStrength } from '../src/engine/systems/military';
import { startPlay } from '../src/engine/systems/diplomaticPlays';
import { stepMonth } from '../src/engine/simulation';

loadNodeData();

describe('MIL-03 army composition and mobilisation', () => {
  it('the balanced doctrine changes nothing; others trade cost for punch', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'FRA' });
    const c = st.countries.FRA;
    const f0 = armyFactors(c); expect(f0.off).toBeCloseTo(1); expect(f0.def).toBeCloseTo(1); expect(f0.cost).toBeCloseTo(1);
    expect(execute(st, { type: 'set_doctrine', doctrine: 'artillery' }).ok).toBe(true);
    const f1 = armyFactors(c); expect(f1.off).toBeGreaterThan(1); expect(f1.cost).toBeGreaterThan(1);
    expect(execute(st, { type: 'set_doctrine', doctrine: 'nonsense' }).ok).toBe(false);
  });

  it('unit types advance with technology', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    const c = st.countries.FRA; c.techs = c.techs.filter((t) => t !== 'machine_guns' && t !== 'tanks');
    const before = unitType(c, 'infantry').id;
    c.techs.push('machine_guns');
    expect(unitType(c, 'infantry').id).not.toBe(before);
    expect(unitType(c, 'infantry').id).toBe('trench_infantry');
  });

  it('mobilising raises strength; AI crisis leaders mobilise and stand down', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'FRA' });
    const s0 = armyStrength(st, st.countries.FRA);
    expect(execute(st, { type: 'mobilize', on: true }).ok).toBe(true);
    expect(armyStrength(st, st.countries.FRA)).toBeCloseTo(s0 * MOBILIZE.strength);
    startPlay(st, 'PRU', 'BAV', [{ by: 'PRU', type: 'humiliate', target: 'BAV' }]);
    stepMonth(st);
    expect(st.countries.PRU.army.mobilized).toBe(true);
    expect(st.countries.FRA.army.mobilized).toBe(true); // the player's choice stands
  });
});
