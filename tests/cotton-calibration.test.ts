// CAL-COTTON-01: the 1836 cotton trade with India inside the British market (MARKET-02). Evidence: CG-22 (Britain's
// raw cotton ≈61 % from the USA in 1836), CG-23 (Woodbury: world crop ≈900 M lb; British mills ≈1/3 of it).
// Hand-loom spinning and weaving in cotton-growing regions use their own cotton, so India's crop does not all go
// to British mills. Tolerances are wide: these guard the structure, not exact figures.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { orderBookOf, marketOf } from '../src/engine/systems/economy';

loadNodeData();
const st = createGame({ mode: 'historical', seed: 1, player: null }); for (let i = 0; i < 3; i++) stepMonth(st);
const markets = Object.values(st.marketStats);

describe('CAL-COTTON-01 cotton 1836', () => {
  it('India is in the British market, yet British mills buy most of their cotton abroad (India 10-35 %)', () => {
    expect(marketOf(st, st.countries.EIC)).toBe('GBR');
    const mills = orderBookOf(st, 'GBR', 'cotton')!.buy.textile_mill!;
    const g = st.marketStats.GBR.cotton;
    expect(g.imports / mills).toBeGreaterThan(0.65); expect(g.imports / mills).toBeLessThan(0.9);
    expect(g.short).toBeLessThan(0.1);
  });
  it('the world uses about its whole crop; the United States is the main exporter', () => {
    const crop = markets.reduce((s, m) => s + m.cotton.supply, 0), use = markets.reduce((s, m) => s + m.cotton.demand, 0);
    expect(use / crop).toBeGreaterThan(0.85); expect(use / crop).toBeLessThan(1.15);
    const ex = Object.entries(st.marketStats).map(([id, m]) => [id, m.cotton.exports ?? 0] as const).sort((a, b) => b[1] - a[1]);
    const tot = ex.reduce((s, [, v]) => s + v, 0);
    expect(ex[0][0]).toBe('USA'); expect(ex[0][1] / tot).toBeGreaterThan(0.55);
    expect(st.worldPrices.cotton).toBeGreaterThan(0.8); expect(st.worldPrices.cotton).toBeLessThan(1.3);
  });
});
