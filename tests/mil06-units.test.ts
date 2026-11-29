// MIL-06: more ship classes and unit types behind doctrine-track technologies (adopted on their year by the Historical AI).
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { technologyMonth } from '../src/engine/systems/technology';
import { SHIP_CLASSES, UNIT_TYPES, shipClasses, unitType, unlockedUnits } from '../src/engine/systems/armyComposition';
import { CLASS_ROLE } from '../src/engine/systems/fleet';
import { data } from '../src/engine/data/db';

loadNodeData();
const NEW_TECH = ['monitors', 'protected_cruisers', 'pre_dreadnought_battleships', 'torpedo_boat_destroyers', 'early_submarines', 'battlecruisers', 'light_cruisers', 'seaplane_tenders', 'airborne_operations', 'amphibious_warfare', 'self_propelled_guns', 'underway_replenishment', 'supercarriers', 'ballistic_missile_submarines'];

describe('MIL-06 ship classes and unit types', () => {
  it('every new technology is a doctrine technology that unlocks a class or a unit type', () => {
    const unlocking = new Set([...SHIP_CLASSES.map((k) => k.tech), ...Object.values(UNIT_TYPES).flat().map((u) => u.tech)]);
    for (const id of NEW_TECH) { const t = data().tech.get(id)!; expect(t, id).toBeTruthy(); expect(t.track).toBe('doctrine'); expect(unlocking.has(id), id).toBe(true); }
    for (const k of SHIP_CLASSES) expect(CLASS_ROLE[k.id], k.id).toBeTruthy();
    expect(SHIP_CLASSES.length).toBeGreaterThanOrEqual(22);
  });

  it('the Historical AI adopts them on their year; the player must research them', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    for (const id of ['GBR', 'FRA']) st.countries[id].techs.push('steamships', 'ironclads');
    st.date = { y: 1861, m: 1 }; technologyMonth(st, () => null);
    expect(st.countries.GBR.techs).not.toContain('monitors');
    st.date = { y: 1862, m: 1 }; technologyMonth(st, () => null);
    expect(st.countries.GBR.techs).toContain('monitors');
    expect(st.countries.FRA.techs).not.toContain('monitors');
    expect(shipClasses(st.countries.GBR).some((k) => k.id === 'monitor')).toBe(true);
  });

  it('airborne and marine infantry are optional choices that never replace the default infantry', () => {
    const c = { techs: ['tanks', 'airborne_operations', 'amphibious_warfare', 'military_aviation', 'motorized_logistics'] };
    expect(unlockedUnits(c, 'infantry').map((u) => u.id)).toEqual(expect.arrayContaining(['airborne_infantry', 'marine_infantry']));
    expect(unitType(c, 'infantry').id).toBe('squad_infantry');
    expect(unitType({ techs: ['self_propelled_guns', 'high_speed_steel'] }, 'artillery').id).toBe('self_propelled_artillery');
  });
});
