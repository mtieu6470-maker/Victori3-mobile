// CG72-S2: ports and shipyards.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { buildingReturn, canBuild, shipyardEffect, PORT } from '../src/engine/systems/economy';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('CG72-S2 ports and shipyards', () => {
  it('only coastal regions take them; shipyards need steamships; Historical AI never builds them', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const c = st.countries.GBR; const coast = st.regions.find((r) => r.owner === 'GBR' && r.coastal)!;
    const inland = st.regions.find((r) => r.owner === 'RUS' && !r.coastal)!;
    expect(canBuild(st, c, coast, 'port')).toBe(true);
    expect(canBuild(st, st.countries.RUS, inland, 'port')).toBe(false);
    expect(canBuild(st, c, coast, 'shipyard')).toBe(c.techs.includes('steamships'));
    expect(buildingReturn(st, st.countries.FRA, st.regions.find((r) => r.owner === 'FRA' && r.coastal)!, 'port')).toBe(-1);
    expect(buildingReturn(st, c, coast, 'port')).toBeGreaterThan(0);
    for (let i = 0; i < 6; i++) stepMonth(st);
    expect(st.regions.some((r) => r.owner !== 'GBR' && ((r.buildings.port ?? 0) > 0 || (r.buildings.shipyard ?? 0) > 0))).toBe(false);
  }, 120_000);

  it('shipyard levels speed the navy and cut its upkeep (capped); old saves get zero levels', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'GBR' });
    const c = st.countries.GBR; expect(shipyardEffect(st, c)).toEqual({ growth: 0, cost: 0 });
    const coast = st.regions.filter((r) => r.owner === 'GBR' && r.coastal);
    for (const r of coast) r.buildings.shipyard = PORT.max;
    const e = shipyardEffect(st, c);
    expect(e.growth).toBeLessThanOrEqual(PORT.yardGrowthCap); expect(e.cost).toBeLessThanOrEqual(PORT.yardCostCap); expect(e.cost).toBeGreaterThan(0);
    const raw = JSON.parse(serialize(st)); // simulate an old save without the new keys
    const text = serialize(st).replace(/"port":0,?/g, '');
    expect(deserialize(text).regions.every((r) => typeof r.buildings.port === 'number')).toBe(true);
    void raw;
  });
});
