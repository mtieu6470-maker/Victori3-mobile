// PRICE-01: supply and demand set prices; a glut makes a good cheap, a shortage dear.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { PRICE_CURVE, localPriceIndex, worldPriceIndex } from '../src/engine/systems/economy';

loadNodeData();
describe('PRICE-01 price curve', () => {
  it('balanced is 1; gluts fall to the floor, shortages rise to the cap; monotonic', () => {
    expect(localPriceIndex(1e6, 1e6)).toBeCloseTo(1, 6);
    expect(localPriceIndex(1e6, 2e6)).toBeLessThan(0.7); expect(localPriceIndex(1e6, 10e6)).toBeLessThan(0.26); expect(localPriceIndex(1e6, 20e6)).toBe(PRICE_CURVE.localMin);
    expect(localPriceIndex(2e6, 1e6)).toBeGreaterThan(1.45); expect(localPriceIndex(100e6, 1e6)).toBe(PRICE_CURVE.localMax);
    let last = 0; for (const k of [0.05, 0.2, 0.5, 1, 2, 5, 20]) { const p = localPriceIndex(k * 1e6, 1e6); expect(p).toBeGreaterThanOrEqual(last); last = p; }
    expect(worldPriceIndex(0, 1e9)).toBe(PRICE_CURVE.worldMin); expect(worldPriceIndex(1e9, 0)).toBe(PRICE_CURVE.worldMax);
  });
  it('in the running game, a market glutted with a good prices it well below one, a short one above', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null }); for (let i = 0; i < 6; i++) stepMonth(st);
    const rows = Object.entries(st.marketStats).flatMap(([m, g]) => Object.entries(g).map(([k, s]) => ({ m, k, s, p: st.marketPrices[m][k as keyof typeof g] })));
    const glut = rows.filter((x) => x.s.demand > 0 && x.s.supply > 4 * x.s.demand && x.s.supply > 1e6);
    const short = rows.filter((x) => x.s.short > 0.4 && x.s.demand > 1e6);
    expect(glut.length).toBeGreaterThan(0); expect(short.length).toBeGreaterThan(0);
    expect(glut.reduce((t, x) => t + x.p, 0) / glut.length).toBeLessThan(0.8);
    expect(short.reduce((t, x) => t + x.p, 0) / short.length).toBeGreaterThan(1.1);
  });
});
