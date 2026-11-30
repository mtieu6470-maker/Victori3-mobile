// AGRI-01 / POP-INEQ-01 / FAMINE-01: 1836 food balance, regional income, the Irish famine as an entitlement famine.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { LAND_ELASTICITY, WORLD_DEPTH, computeEconomy, landLimit, worldPriceIndex } from '../src/engine/systems/economy';
import type { GameState } from '../src/engine/types';

loadNodeData();
const food = (st: GameState) => { const m = new Map<string, [number, number]>(); computeEconomy(st, true, 0, (r, l, n) => m.set(r.id, [l, n])); return m; };
const ratio = (st: GameState, m: Map<string, [number, number]>, pick: (id: string, owner: string) => boolean) => { let l = 0, n = 0; for (const r of st.regions) { const f = m.get(r.id); if (f && pick(r.id, r.owner)) { l += f[0]; n += f[1]; } } return l / n; };
const IRL = ['GBR_CON', 'GBR_MUN', 'GBR_DUB', 'GBR_ULS'];

describe('AGRI-01 food balance and FAMINE-01', () => {
  it('AGRI-02 diminishing returns and ECON-DEPTH-01 market depth', () => {
    expect(landLimit(100, 100)).toBe(1); expect(landLimit(200, 100) * 200).toBeCloseTo(100 * Math.pow(2, LAND_ELASTICITY));
    expect(landLimit(50, undefined)).toBe(1);
    const T = 200e9; // a small imbalance next to world demand barely moves the price
    expect(worldPriceIndex(0.1e9, 6e9)).toBe(0.5); expect(worldPriceIndex(0.1e9, 6e9, WORLD_DEPTH * T)).toBeGreaterThan(0.85);
  });

  it('the 1836 world feeds itself without a glut; Ireland and the USA export, Britain imports', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null }); const m = food(st);
    const world = ratio(st, m, () => true);
    expect(world).toBeGreaterThan(0.95); expect(world).toBeLessThan(1.1); // was 1.34
    expect(ratio(st, m, (id) => IRL.includes(id))).toBeGreaterThan(1.15);
    expect(ratio(st, m, (_, o) => o === 'USA')).toBeGreaterThan(1.03);
    const britain = new Set(st.regions.filter((r) => r.owner === 'GBR' && ['english', 'scottish', 'welsh'].includes(r.culture)).map((r) => r.id));
    expect(ratio(st, m, (id) => britain.has(id))).toBeLessThan(0.95);
  });

  it('regions start poorer or richer than their country by the CG-156 figures', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null }); const R = (id: string) => st.regions.find((r) => r.id === id)!.prodRel ?? 1;
    expect(R('GBR_CON')).toBeCloseTo(0.5 * 3.69 / 4.19); expect(R('GBR_LON')).toBe(1); // Ireland ~½ of Britain; Britain and colonies unchanged
    expect(R('GBR_CON')).toBeLessThan(R('GBR_DUB'));
    expect(R('PRU_BRA')).toBeGreaterThan(R('PRU_POS')); expect(R('USA_NYS')).toBeGreaterThan(R('USA_OHI')); expect(R('SAR_LIG')).toBeGreaterThan(R('SAR_SAR'));
  });

  it('the potato blight of 1845 starves the poor west of Ireland, not Britain, and there are no false famines in Asia', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    const pop = (id: string) => st.regions.find((r) => r.id === id)!.pop; const fam = (id: string) => (st.regions.find((r) => r.id === id) as unknown as { famine?: number }).famine ?? 0;
    let maxQng = 0, con45 = 0, conFam = 0, lonFam = 0, minWorldGrain = 9;
    while (st.date.y < 1850) {
      stepMonth(st);
      if (st.date.y === 1845 && st.date.m === 1) con45 = pop('GBR_CON');
      if (st.date.y === 1847 && st.date.m === 6) { conFam = fam('GBR_CON'); lonFam = fam('GBR_LON'); }
      minWorldGrain = Math.min(minWorldGrain, st.worldPrices.grain);
      for (const r of st.regions) if (r.owner === 'QNG') maxQng = Math.max(maxQng, (r as unknown as { famine?: number }).famine ?? 0);
    }
    expect(conFam).toBeGreaterThan(0.1); expect(lonFam).toBeLessThan(0.03);
    expect(pop('GBR_CON')).toBeLessThan(con45 * 0.92); // Connacht lost ~29 % in 1841–51 (the model: less; see AI_HANDOFF)
    // no worse than before FAMINE-01 (the old rule already gave the Tarim basin 0.23 in 1837 without any blight)
    expect(maxQng).toBeLessThan(0.2);
    expect(minWorldGrain).toBeGreaterThan(0.7); // ECON-DEPTH-01: no longer on the 0.50 floor from 1841
  }, 600_000);
});
