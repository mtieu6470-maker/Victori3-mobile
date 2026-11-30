// CAL-COTTON-01: the 1836 cotton trade with India inside the British market (MARKET-02). Evidence: CG-22 (Britain's
// raw cotton ≈61 % from the USA in 1836), CG-23 (Woodbury: world crop ≈900 M lb; British mills ≈1/3 of it).
// Hand-loom spinning and weaving in cotton-growing regions use their own cotton, so India's crop does not all go
// to British mills. Tolerances are wide: these guard the structure, not exact figures.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { orderBookOf, marketOf, subjectMarketAccess, SUBJECT_ACCESS } from '../src/engine/systems/economy';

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

  it('CAL-COTTON-02: market access keeps Indian cotton from swamping Lancashire before the railways (10 years)', () => {
    const s2 = createGame({ mode: 'historical', seed: 1, player: null }); stepMonth(s2);
    const india0 = orderBookOf(s2, 'GBR', 'cotton')!.sell.plantation!;
    const ben = s2.regions.find((r) => r.id === 'EIC_BEN')!; expect(subjectMarketAccess(s2, s2.countries.EIC, ben)).toBeCloseTo(SUBJECT_ACCESS.base, 6);
    expect(subjectMarketAccess(s2, s2.countries.GBR, ben)).toBe(1); // not a subject
    for (let i = 0; i < 120; i++) stepMonth(s2);
    const ob = orderBookOf(s2, 'GBR', 'cotton')!; const mills = ob.buy.textile_mill!;
    expect(ob.sell.plantation! / india0).toBeLessThan(1.3); // before: about x2 by 1846
    expect(s2.marketStats.GBR.cotton.imports / mills).toBeGreaterThan(0.5); // before: about 0.15
  }, 600_000);
});
