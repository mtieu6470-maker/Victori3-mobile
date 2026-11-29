// TRADE-01: trade routes raise the openness of one good in both markets; convoys, authority, closures; player only.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { execute } from '../src/engine/commands';
import { marketOf } from '../src/engine/systems/economy';
import { TRADE_ROUTE, convoyEfficiency, routeOpenBonus, tradeRoutesMonth } from '../src/engine/systems/tradeRoutes';
import { authorityFree } from '../src/engine/systems/decrees';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';
import { GOODS, type GameState, type Good } from '../src/engine/types';

loadNodeData();
const mo = (st: GameState) => (c: GameState['countries'][string]) => marketOf(st, c);

/** A protectionist player market with a deficit good and a partner market that has a surplus of it. */
function setup() {
  const st = createGame({ mode: 'historical', seed: 1, player: null });
  stepMonth(st); // market statistics exist after one month
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized || c.overlord || c.laws.trade !== 'protectionism' || marketOf(st, c) !== c.id) continue;
    const mine = st.marketStats[c.id]; if (!mine) continue;
    for (const g of GOODS) {
      const s = mine[g]; if (!s || s.demand <= s.supply * 1.2 || s.demand < 1000) continue;
      const partner = Object.keys(st.marketStats).filter((mk) => mk !== c.id && st.countries[mk]?.alive && st.marketStats[mk][g] && st.marketStats[mk][g].supply > st.marketStats[mk][g].demand * 1.5).sort()[0];
      if (partner) { st.player = c.id; return { st, id: c.id, g: g as Good, partner }; }
    }
  }
  throw new Error('no protectionist market with a deficit good found');
}

describe('TRADE-01 trade routes', () => {
  it('opens a route, takes authority, raises imports of the good against a control game', () => {
    const { st, id, g, partner } = setup();
    const control = deserialize(serialize(st));
    const a0 = authorityFree(st.countries[id]);
    expect(execute(st, { type: 'trade_route_open', good: g, partner, dir: 'import' }).ok).toBe(true);
    expect(authorityFree(st.countries[id])).toBe(a0 - TRADE_ROUTE.authority);
    expect(execute(st, { type: 'trade_route_open', good: g, partner, dir: 'import' }).ok).toBe(false); // duplicate
    expect(execute(st, { type: 'trade_route_level', good: g, partner, level: TRADE_ROUTE.maxLevel }).ok).toBe(true);
    expect(execute(st, { type: 'trade_route_level', good: g, partner, level: TRADE_ROUTE.maxLevel + 1 }).ok).toBe(false);
    st.countries[id].navy.strength = Math.max(st.countries[id].navy.strength, 100); control.countries[id].navy.strength = st.countries[id].navy.strength;
    const b = routeOpenBonus(st, mo(st));
    expect(b.get(id)?.[g]).toBeCloseTo(Math.min(TRADE_ROUTE.maxBonus, TRADE_ROUTE.maxLevel * TRADE_ROUTE.openPerLevel), 9);
    expect(b.get(partner)?.[g]).toBeGreaterThan(0);
    stepMonth(st); stepMonth(control);
    expect(st.marketStats[id][g].imports).toBeGreaterThan(control.marketStats[id][g].imports);
    expect(deserialize(serialize(st)).countries[id].tradeRoutes?.length).toBe(1);
    expect(() => validateNestedState(st)).not.toThrow();
  }, 120_000);

  it('convoys carry the effect: no ships and no ports, no effect', () => {
    const { st, id, g, partner } = setup();
    expect(execute(st, { type: 'trade_route_open', good: g, partner, dir: 'import' }).ok).toBe(true);
    st.countries[id].navy.strength = 0; for (const r of st.regions) if (r.owner === id) r.buildings.port = 0;
    expect(convoyEfficiency(st, st.countries[id])).toBe(0);
    expect(routeOpenBonus(st, mo(st)).get(id)?.[g] ?? 0).toBe(0);
  }, 120_000);

  it('isolationism blocks and closes routes; the AI never opens any', () => {
    const { st, id, g, partner } = setup();
    expect(execute(st, { type: 'trade_route_open', good: g, partner, dir: 'import' }).ok).toBe(true);
    (st.countries[id].laws as Record<string, string>).trade = 'isolationism';
    expect(execute(st, { type: 'trade_route_close', good: 'grain', partner: 'NOPE' }).ok).toBe(false);
    stepMonth(st);
    expect(st.countries[id].tradeRoutes).toBeUndefined();
    expect(execute(st, { type: 'trade_route_open', good: g, partner, dir: 'import' }).ok).toBe(false);
    for (let i = 0; i < 3; i++) stepMonth(st);
    expect(Object.values(st.countries).some((c) => c.tradeRoutes)).toBe(false);
  }, 120_000);

  it('a war with the partner market closes the route', () => {
    const { st, id, g, partner } = setup();
    expect(execute(st, { type: 'trade_route_open', good: g, partner, dir: 'import' }).ok).toBe(true);
    st.wars.push({ ...(JSON.parse(JSON.stringify(st.wars[0] ?? {})) as object), id: 'test-war', attackers: { leader: id, members: [id] }, defenders: { leader: partner, members: [partner] } } as never);
    tradeRoutesMonth(st, mo(st));
    expect(st.countries[id].tradeRoutes).toBeUndefined();
  }, 120_000);
});
