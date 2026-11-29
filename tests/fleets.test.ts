// FLEET-03: fleets and naval missions — blockade lowers the enemy's market openness, raids cut its convoys, escorts protect.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { execute } from '../src/engine/commands';
import { declareWar } from '../src/engine/systems/diplomacy';
import { BLOCKADE, fleetPower, fleetsMonth } from '../src/engine/systems/fleets';
import { goodOpenness, marketOf } from '../src/engine/systems/economy';
import { convoyEfficiency } from '../src/engine/systems/tradeRoutes';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();
function war() {
  const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
  // a coastal enemy with a small navy
  const foe = Object.values(st.countries).filter((c) => c.alive && !c.decentralized && !c.overlord && c.id !== 'GBR' && c.navy.strength > 0 && st.regions.some((r) => r.owner === c.id && r.coastal)).sort((a, b) => a.navy.strength - b.navy.strength || a.id.localeCompare(b.id))[0];
  expect(declareWar(st, 'GBR', foe.id, [{ by: 'GBR', type: 'humiliate', target: foe.id }])).toBeTruthy();
  expect(execute(st, { type: 'fleet_create', name: 'Home Fleet' }).ok).toBe(true);
  return { st, foe: foe.id, fleet: st.countries.GBR.fleets![0].id };
}

describe('FLEET-03 fleets and missions', () => {
  it('blockade and raid need a war; a strong blockade lowers the enemy market openness', () => {
    const { st, foe, fleet } = war();
    const neutral = Object.keys(st.countries).find((id) => id !== 'GBR' && id !== foe && st.countries[id].alive)!;
    expect(execute(st, { type: 'fleet_update', id: fleet, mission: 'blockade', target: neutral }).ok).toBe(false);
    expect(execute(st, { type: 'fleet_update', id: fleet, mission: 'blockade', target: foe }).ok).toBe(true);
    const c = st.countries[foe]; const before = goodOpenness(st, marketOf(st, c), c, true, 'grain');
    fleetsMonth(st);
    expect(c.blockaded).toBeGreaterThan(0); expect(c.blockaded).toBeLessThanOrEqual(BLOCKADE.max);
    expect(goodOpenness(st, marketOf(st, c), c, true, 'grain')).toBeLessThan(before);
    expect(fleetPower(st, st.countries.GBR, st.countries.GBR.fleets![0], 'blockade')).toBeGreaterThan(0);
    const back = deserialize(serialize(st)); expect(back.countries.GBR.fleets![0].mission).toBe('blockade');
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('a raid cuts the enemy convoys unless its escorts outweigh the raiders; peace ends missions', () => {
    const { st, foe, fleet } = war();
    st.countries.GBR.techs.push('diesel_electric_submarines'); // submarines make up part of the fleet
    st.date = { y: 1920, m: 1 };
    expect(execute(st, { type: 'fleet_update', id: fleet, mission: 'raid', target: foe }).ok).toBe(true);
    fleetsMonth(st);
    const c = st.countries[foe]; expect(c.raided).toBeGreaterThan(0);
    expect(convoyEfficiency(st, c)).toBeLessThan(1);
    const raided = c.raided!;
    c.navy.strength = st.countries.GBR.navy.strength * 2; c.fleets = [{ id: `${foe}_n1`, name: 'Escort', share: 1, mission: 'escort' }]; // a strong escort
    fleetsMonth(st);
    expect(c.raided ?? 0).toBeLessThan(raided);
    st.wars = st.wars.filter((w) => !(w.attackers.members.includes('GBR') && w.defenders.members.includes(foe)));
    fleetsMonth(st);
    expect(st.countries.GBR.fleets![0].mission).toBe('patrol'); expect(c.raided).toBeUndefined();
  });

  it('the AI never creates fleets', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    for (let i = 0; i < 4; i++) stepMonth(st);
    expect(Object.values(st.countries).some((c) => c.fleets || c.blockaded || c.raided)).toBe(false);
  }, 120_000);
});
