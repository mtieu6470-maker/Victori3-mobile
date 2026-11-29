// CG72-S1: six industries unlocked by technology (clothing, furniture, paper, chemicals, engines, electricity).
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { canBuild, eraRamp, RECIPES, NEW_INDUSTRY_TECH } from '../src/engine/systems/economy';
import { serialize, deserialize } from '../src/engine/save';
import { BUILDINGS, GOODS } from '../src/engine/types';

loadNodeData();

describe('CG72-S1 new industries', () => {
  it('every new industry has a recipe, an enabling invention and starts at zero in 1836', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    for (const b of Object.keys(NEW_INDUSTRY_TECH)) {
      expect(RECIPES[b as keyof typeof RECIPES], b).toBeDefined();
      expect(st.regions.every((r) => r.buildings[b as (typeof BUILDINGS)[number]] === 0)).toBe(true);
    }
    expect(eraRamp(1836, 1850)).toBe(0); expect(eraRamp(1865, 1850)).toBeCloseTo(0.5); expect(eraRamp(1900, 1850)).toBe(1);
  });

  it('a new industry needs its invention', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    const c = st.countries.GBR; const r = st.regions.find((x) => x.owner === 'GBR' && x.controller === 'GBR')!;
    c.techs = c.techs.filter((t) => t !== 'electricity');
    expect(canBuild(st, c, r, 'power_plant')).toBe(false);
    c.techs.push('electricity');
    expect(canBuild(st, c, r, 'power_plant')).toBe(true);
  });

  it('a save without the new goods and buildings loads with zero levels and base prices', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    for (const r of st.regions) for (const b of Object.keys(NEW_INDUSTRY_TECH)) delete (r.buildings as Record<string, number>)[b];
    for (const g of ['clothes', 'furniture', 'paper', 'chemicals', 'engines', 'electricity']) delete (st.worldPrices as Record<string, number>)[g];
    const back = deserialize(serialize(st));
    expect(back.regions[0].buildings.power_plant).toBe(0);
    for (const g of GOODS) expect(Number.isFinite(back.worldPrices[g])).toBe(true);
  });
});
