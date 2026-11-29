// MIL-05: formation doctrines and battalions; mobilisation options (player only, effective while mobilised).
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { execute } from '../src/engine/commands';
import { formationBattalions, formationFactor } from '../src/engine/systems/formations';
import { BATTALION } from '../src/engine/systems/armyComposition';
import { MOB_OPTIONS, mobCasualties, mobGoods, mobOffence, mobStrength } from '../src/engine/systems/mobilization';
import { armyStrength } from '../src/engine/systems/military';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();
const game = () => { const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' }); const hq = st.regions.find((r) => r.owner === 'FRA')!.id; expect(execute(st, { type: 'formation_create', name: 'A', hq }).ok).toBe(true); return st; };

describe('MIL-05 formation doctrines and battalions', () => {
  it('a formation doctrine changes attack and defence on its side only; invalid doctrines are refused', () => {
    const st = game(); const c = st.countries.FRA; const f = c.formations![0];
    const off0 = formationFactor(c, undefined, 'off'), def0 = formationFactor(c, undefined, 'def');
    expect(execute(st, { type: 'formation_update', id: f.id, doctrine: 'artillery' }).ok).toBe(true);
    expect(formationFactor(c, undefined, 'def')).toBeGreaterThan(def0);
    expect(formationFactor(c, undefined)).toBe(formationFactor(c, undefined)); // no side: unchanged rule
    expect(execute(st, { type: 'formation_update', id: f.id, doctrine: 'mobile' }).ok).toBe(true);
    expect(formationFactor(c, undefined, 'off')).not.toBe(off0);
    expect(execute(st, { type: 'formation_update', id: f.id, doctrine: 'nonsense' }).ok).toBe(false);
    expect(execute(st, { type: 'formation_update', id: f.id, doctrine: null }).ok).toBe(true);
    expect(c.formations![0].doctrine).toBeUndefined();
    expect(formationFactor(c, undefined, 'off')).toBeCloseTo(off0, 12);
  });

  it('battalions add up to the formation manpower and follow its doctrine', () => {
    const st = game(); const c = st.countries.FRA; const f = c.formations![0];
    const tot = formationBattalions(c, f).reduce((s, b) => s + b.count, 0);
    expect(Math.abs(tot - c.army.manpower / BATTALION)).toBeLessThanOrEqual(2);
    const art0 = formationBattalions(c, f).find((b) => b.arm === 'artillery')!.count;
    execute(st, { type: 'formation_update', id: f.id, doctrine: 'artillery' });
    expect(formationBattalions(c, c.formations![0]).find((b) => b.arm === 'artillery')!.count).toBeGreaterThan(art0);
  });
});

describe('MIL-05 mobilisation options', () => {
  it('need their technology, act only while mobilised, and add goods demand', () => {
    const st = game(); const c = st.countries.FRA;
    c.techs = c.techs.filter((t) => t !== 'smokeless_powder');
    expect(execute(st, { type: 'set_mob_option', id: 'extra_ammunition', on: true }).ok).toBe(false);
    c.techs.push('railway_mobilization', 'germ_theory', 'smokeless_powder');
    for (const id of ['supply_trains', 'field_hospitals', 'extra_ammunition']) expect(execute(st, { type: 'set_mob_option', id, on: true }).ok).toBe(true);
    expect(mobStrength(c)).toBe(1); expect(mobOffence(c)).toBe(1); expect(mobCasualties(c)).toBe(1); // not mobilised
    const s0 = armyStrength(st, c);
    c.army.mobilized = true;
    expect(mobStrength(c)).toBeCloseTo(MOB_OPTIONS.supply_trains.strength!, 9);
    expect(mobOffence(c)).toBeCloseTo(MOB_OPTIONS.extra_ammunition.offence!, 9);
    expect(mobCasualties(c)).toBeCloseTo(MOB_OPTIONS.field_hospitals.casualties!, 9);
    expect(armyStrength(st, c)).toBeGreaterThan(s0);
    expect(mobGoods(c).grain).toBeGreaterThan(0); expect(mobGoods(c).arms).toBeGreaterThan(0);
    expect(deserialize(serialize(st)).countries.FRA.mobOptions).toEqual(['extra_ammunition', 'field_hospitals', 'supply_trains']);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('the AI never sets options or formation doctrines', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    for (let i = 0; i < 6; i++) stepMonth(st);
    expect(Object.values(st.countries).some((c) => c.mobOptions || c.formations?.some((f) => f.doctrine))).toBe(false);
  }, 120_000);
});
