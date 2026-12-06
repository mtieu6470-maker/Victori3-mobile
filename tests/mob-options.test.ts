// MOB-02: mobilisation options (rations, field hospitals, rail transport): effects only while mobilised, at a cost.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { MOB, MOB_OPTIONS, aiMobOptions, mobActive, mobCasualties, mobCostShare } from '../src/engine/systems/armyComposition';
import { militaryMonth } from '../src/engine/systems/military';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('MOB-02 mobilisation options', () => {
  it('options need their technology and work only while mobilised; they add to the army cost', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const c = st.countries.GBR;
    c.techs = c.techs.filter((t) => t !== 'anesthesia' && t !== 'antiseptic_surgery' && t !== 'railway_mobilization');
    expect(execute(st, { type: 'mob_option', option: 'field_hospitals', on: true }).ok).toBe(false); // needs anesthesia
    expect(execute(st, { type: 'mob_option', option: 'nonsense', on: true }).ok).toBe(false);
    expect(execute(st, { type: 'mob_option', option: 'rations', on: true }).ok).toBe(true);
    expect(mobActive(c, 'rations')).toBe(false); // not mobilised
    expect(mobCostShare(c)).toBe(0);
    c.techs.push('anesthesia', 'railway_mobilization');
    expect(execute(st, { type: 'mob_option', option: 'field_hospitals', on: true }).ok).toBe(true);
    expect(execute(st, { type: 'mob_option', option: 'rail_transport', on: true }).ok).toBe(true);
    militaryMonth(st);
    const supply0 = c.army.supply;
    expect(execute(st, { type: 'mobilize', on: true }).ok).toBe(true);
    const we = c.warExhaustion; // morale is computed before this month's battles change it
    militaryMonth(st);
    expect(c.army.mobOptions).toEqual(['rations', 'field_hospitals', 'rail_transport']); // the AI does not touch the player's choice
    expect(c.army.supply).toBeCloseTo(supply0 + MOB.supply, 9);
    expect(c.army.morale).toBeCloseTo(Math.min(1, Math.max(0.2, 0.45 + c.legitimacy / 200 - we / 250 + MOB.morale)), 9);
    expect(mobCasualties(c)).toBe(MOB.casualties);
    c.techs.push('antiseptic_surgery');
    expect(mobCasualties(c)).toBe(MOB.casualtiesAntiseptic);
    expect(mobCostShare(c)).toBeCloseTo(MOB_OPTIONS.rations.cost + MOB_OPTIONS.field_hospitals.cost + MOB_OPTIONS.rail_transport.cost, 12);
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).countries.GBR.army.mobOptions).toEqual(['rations', 'field_hospitals', 'rail_transport']);
    expect(execute(st, { type: 'mob_option', option: 'rations', on: false }).ok).toBe(true);
    expect(c.army.mobOptions).toEqual(['field_hospitals', 'rail_transport']);
    (c.army as { mobOptions?: string[] }).mobOptions = ['bogus'];
    expect(() => validateNestedState(st)).toThrow();
  });

  it('the AI takes options only while mobilised and with money to spare', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const c = st.countries.FRA;
    c.techs = c.techs.filter((t) => t !== 'anesthesia' && t !== 'railway_mobilization');
    c.treasury = c.income * (MOB.aiRichMonths + 1);
    expect(aiMobOptions(c)).toBeUndefined(); // not mobilised
    c.army.mobilized = true;
    expect(aiMobOptions(c)).toEqual(['rations']); // hospitals and rail need technology
    c.techs.push('anesthesia');
    expect(aiMobOptions(c)).toEqual(['field_hospitals', 'rations']);
    c.treasury = c.income * (MOB.aiMonths + 1);
    expect(aiMobOptions(c)).toEqual(['field_hospitals']);
    c.treasury = 0;
    expect(aiMobOptions(c)).toBeUndefined();
  });
});
