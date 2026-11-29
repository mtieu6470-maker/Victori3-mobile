// MIL-04: more unit types, a chosen default unit type per arm, naval classes and doctrine technologies.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { armyFactors, fieldedUnit, shipClasses, unitType, unlockedUnits, UNIT_TYPES, SHIP_CLASSES } from '../src/engine/systems/armyComposition';
import { execute } from '../src/engine/commands';
import { data } from '../src/engine/data/db';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('MIL-04 military units and doctrine technologies', () => {
  it('without a choice nothing changes; an older unit type is weaker and cheaper', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' });
    const c = st.countries.PRU;
    c.techs.push('rifled_muskets');
    const f0 = armyFactors(c);
    expect(fieldedUnit(c, 'infantry').id).toBe(unitType(c, 'infantry').id);
    expect(execute(st, { type: 'set_unit_type', arm: 'infantry', unit: 'line_infantry' }).ok).toBe(true);
    const f1 = armyFactors(c);
    expect(f1.off).toBeLessThan(f0.off); expect(f1.cost).toBeLessThan(f0.cost);
    expect(execute(st, { type: 'set_unit_type', arm: 'infantry', unit: 'mechanized_infantry' }).ok).toBe(false); // locked
    expect(deserialize(serialize(st)).countries.PRU.army.unitChoice).toEqual({ infantry: 'line_infantry' });
    expect(execute(st, { type: 'set_unit_type', arm: 'infantry', unit: null }).ok).toBe(true);
    expect(c.army.unitChoice).toBeUndefined();
    expect(armyFactors(c)).toEqual(f0);
  });

  it('every unit type and doctrine technology exists in the data; types per arm grow to 2026', () => {
    for (const arm of ['infantry', 'artillery', 'cavalry'] as const) {
      expect(UNIT_TYPES[arm].length).toBeGreaterThanOrEqual(6);
      for (const u of UNIT_TYPES[arm]) if (u.tech) expect(data().tech.get(u.tech), u.tech).toBeDefined();
    }
    const doctrine = data().db.technologies.filter((t) => t.track === 'doctrine');
    expect(doctrine.length).toBeGreaterThanOrEqual(16);
    for (const t of doctrine) expect(t.tree).toBe('military');
    const all = { techs: data().db.technologies.map((t) => t.id) };
    expect(shipClasses(all).length).toBe(SHIP_CLASSES.length); // every class is reachable (was 10 fixed; MIL-06 added 12)
    expect(SHIP_CLASSES.length).toBeGreaterThanOrEqual(22);
    expect(unlockedUnits(all, 'cavalry').length).toBe(UNIT_TYPES.cavalry.length);
  });

  it('Historical AI adopts doctrine technologies on their year and never researches them', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    for (let i = 0; i < 12 * 6; i++) { stepMonth(st); for (const c of Object.values(st.countries)) if (c.research.current) expect(data().tech.get(c.research.current)?.track).not.toBe('doctrine'); }
    const gbr = st.countries.GBR;
    expect(gbr.techs).toContain('military_statistics'); // 1840, prerequisite general_staff known
    expect(gbr.techs).not.toContain('main_battle_tanks');
  }, 120_000);
});
