// WAVE-01: flagships, gunboat diplomacy (forced market opening), selling warships.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';
import { getRel } from '../src/engine/core';
import { goodOpenness, marketOf } from '../src/engine/systems/economy';
import { fleetPower } from '../src/engine/systems/fleets';
import { shipCostAt } from '../src/engine/systems/fleet';
import { WAVE, flagshipCost, greatWaveMonth } from '../src/engine/systems/greatWave';

loadNodeData();
const fresh = () => { const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' }); const c = st.countries.GBR; c.treasury = 1e10; execute(st, { type: 'fleet_create', name: 'Home Fleet' }); return { st, c, fleet: c.fleets![0] }; };

describe('WAVE-01 The Great Wave', () => {
  it('a flagship costs several ships, takes two years, then strengthens its fleet and brings prestige', () => {
    const { st, c, fleet } = fresh();
    const t0 = c.treasury, cost = flagshipCost(st);
    expect(cost).toBeCloseTo(WAVE.flagshipShips * shipCostAt(st));
    expect(execute(st, { type: 'flagship_order', name: 'HMS Victoria' }).ok).toBe(true);
    expect(c.treasury).toBeCloseTo(t0 - cost);
    const f = c.flagships![0]; expect(f.cls).toBe('ship_of_the_line');
    expect(execute(st, { type: 'flagship_assign', id: f.id, fleet: fleet.id }).ok).toBe(true);
    const p0 = fleetPower(st, c, fleet, 'blockade');
    st.tick = f.ready; const pr = c.prestige; greatWaveMonth(st);
    expect(fleetPower(st, c, fleet, 'blockade')).toBeCloseTo(p0 * (1 + WAVE.fleetBonus));
    expect(c.prestige).toBeCloseTo(pr + WAVE.prestige);
    execute(st, { type: 'flagship_order', name: 'B' });
    expect(execute(st, { type: 'flagship_order', name: 'C' }).ok).toBe(false); // at most two
    execute(st, { type: 'fleet_delete', id: fleet.id }); greatWaveMonth(st);
    expect(c.flagships![0].fleet).toBeUndefined();
  });

  it('a show of force opens a weaker coastal market for five years, at a price in relations, legitimacy and infamy', () => {
    const { st, c, fleet } = fresh(); const jap = st.countries.JAP;
    const openBefore = goodOpenness(st, marketOf(st, jap), jap, true, 'textiles');
    const rel = getRel(st, 'GBR', 'JAP'), inf = c.infamy, leg = jap.legitimacy;
    expect(execute(st, { type: 'show_of_force', fleet: fleet.id, target: 'JAP' }).ok).toBe(true);
    expect(jap.forcedOpen?.by).toBe('GBR');
    expect(goodOpenness(st, marketOf(st, jap), jap, true, 'textiles')).toBeGreaterThanOrEqual(Math.max(openBefore, WAVE.openFloor));
    expect(getRel(st, 'GBR', 'JAP')).toBeLessThan(rel); expect(c.infamy).toBe(inf + WAVE.infamy); expect(jap.legitimacy).toBeLessThan(leg);
    expect(execute(st, { type: 'show_of_force', fleet: fleet.id, target: 'QNG' }).ok).toBe(false); // rest period
    st.tick = jap.forcedOpen!.until; greatWaveMonth(st); expect(jap.forcedOpen).toBeUndefined();
    // a navy at least as strong is not cowed; a landlocked or subject country cannot be targeted
    const { st: s2, fleet: f2 } = fresh(); s2.countries.FRA.navy.strength = s2.countries.GBR.navy.strength * 2;
    expect(execute(s2, { type: 'show_of_force', fleet: f2.id, target: 'FRA' }).ok).toBe(false);
    expect(execute(s2, { type: 'show_of_force', fleet: f2.id, target: 'SWI' }).ok).toBe(false);
    const tribe = Object.values(s2.countries).find((x) => x.alive && x.decentralized && s2.regions.some((r) => r.owner === x.id && r.coastal))!;
    expect(execute(s2, { type: 'show_of_force', fleet: f2.id, target: tribe.id }).reason).toMatch(/tập trung/);
  });

  it('warships are sold to a peaceful buyer that wants them and can pay; money and ships are conserved', () => {
    const { st, c } = fresh(); const b = st.countries.POR;
    b.navy.target = b.navy.strength + 10; b.treasury = 1e10;
    const ships = c.navy.strength + b.navy.strength, money = c.treasury + b.treasury;
    expect(execute(st, { type: 'sell_ships', to: 'POR', n: 3 }).ok).toBe(true);
    expect(c.navy.strength + b.navy.strength).toBeCloseTo(ships); expect(c.treasury + b.treasury).toBeCloseTo(money);
    b.navy.target = b.navy.strength; // no longer wants ships
    expect(execute(st, { type: 'sell_ships', to: 'POR', n: 1 }).ok).toBe(false);
    expect(execute(st, { type: 'sell_ships', to: 'POR', n: 0 }).ok).toBe(false);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('state contract and save round trip keep the new fields', () => {
    const { st, fleet } = fresh();
    execute(st, { type: 'flagship_order', name: 'X' }); execute(st, { type: 'show_of_force', fleet: fleet.id, target: 'JAP' });
    expect(() => validateNestedState(st)).not.toThrow();
    const back = deserialize(serialize(st));
    expect(back.countries.GBR.flagships?.[0].name).toBe('X'); expect(back.countries.JAP.forcedOpen?.by).toBe('GBR');
  });
});
