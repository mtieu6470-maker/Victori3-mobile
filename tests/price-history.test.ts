// ECON-PRICE-01: UI-side monthly price recorder for the goods chart.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { PriceHistory, PRICE_MONTHS, WORLD, monthLabel } from '../src/ui/game/priceHistory';

loadNodeData();

describe('ECON-PRICE-01 price history', () => {
  it('samples once a month from the real simulation; values equal the state prices; the world line is recorded', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'GBR' }); const h = new PriceHistory();
    const want: number[] = [], world: number[] = [];
    for (let i = 0; i < 4; i++) { stepMonth(st); expect(h.record(st)).toBe(true); expect(h.record(st)).toBe(false); want.push(st.marketPrices.GBR.grain); world.push(st.worldPrices.grain); }
    const s = h.series('GBR', 'grain'); expect(s.ticks).toEqual([1, 2, 3, 4]);
    s.values.forEach((v, k) => expect(v).toBeCloseTo(want[k], 5));
    const p = h.paired('GBR', 'grain'); expect(p.ticks.length).toBe(4); p.world.forEach((v, k) => expect(v).toBeCloseTo(world[k], 5));
    expect(h.series(WORLD, 'grain').values.length).toBe(4);
    expect(h.series('NOPE', 'grain').values).toEqual([]);
  });
  it('keeps the last PRICE_MONTHS months in order; a market that disappears shows a gap; time going back or another game resets', () => {
    const h = new PriceHistory(); const base = { seed: 1, mode: 'sandbox' as const, player: 'GBR' };
    for (let t = 0; t < PRICE_MONTHS + 10; t++) h.record({ ...base, tick: t, marketPrices: t % 2 ? { A: { grain: t } } as any : { A: { grain: t }, B: { grain: -t } } as any, worldPrices: { grain: 1 } as any });
    const a = h.series('A', 'grain'); expect(a.values.length).toBe(PRICE_MONTHS); expect(a.ticks[0]).toBe(10); expect(a.ticks[PRICE_MONTHS - 1]).toBe(PRICE_MONTHS + 9);
    for (let k = 1; k < a.ticks.length; k++) expect(a.ticks[k]).toBe(a.ticks[k - 1] + 1);
    expect(h.series('B', 'grain').values.length).toBe(PRICE_MONTHS / 2); // only the months it existed
    h.record({ ...base, tick: 3, marketPrices: { A: { grain: 1 } } as any, worldPrices: { grain: 1 } as any }); expect(h.samples).toBe(1);
    h.record({ ...base, player: 'FRA', tick: 4, marketPrices: { A: { grain: 1 } } as any, worldPrices: { grain: 1 } as any }); expect(h.samples).toBe(1);
  });
  it('labels months from 1/1836', () => { expect(monthLabel(0)).toBe('1/1836'); expect(monthLabel(13)).toBe('2/1837'); });
});
