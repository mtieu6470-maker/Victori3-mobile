// ECON-ORDERS-01: sell / buy orders by source per market and good (report only, not saved).
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { orderBookOf, marketOf } from '../src/engine/systems/economy';
import { serialize, deserialize } from '../src/engine/save';
import { GOODS } from '../src/engine/types';

loadNodeData();

describe('ECON-ORDERS-01 order book', () => {
  it('sellers add up to supply plus imports; buyers stay within demand plus exports; not saved', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    stepMonth(st);
    const mk = marketOf(st, st.countries.GBR); let checked = 0;
    for (const g of GOODS) {
      const s = st.marketStats[mk][g]; const ob = orderBookOf(st, mk, g); if (!ob) continue; checked++;
      const sell = Object.values(ob.sell).reduce((a, b) => a + b, 0), buy = Object.values(ob.buy).reduce((a, b) => a + b, 0);
      expect(sell).toBeGreaterThanOrEqual((s.supply + s.imports) * 0.999 - 1e-6);
      expect(buy).toBeLessThanOrEqual((s.demand + (s.exports ?? 0)) * 1.001 + 1e-6);
    }
    expect(checked).toBeGreaterThan(5);
    expect(orderBookOf(st, mk, 'textiles')?.sell.textile_mill ?? 0).toBeGreaterThan(0); // British mills sell cloth
    expect(serialize(st)).not.toContain('small_producers');
    expect(orderBookOf(deserialize(serialize(st)), mk, 'grain')).toBeNull();
  }, 120_000);
});

describe('ECON-ORDERS-01 through the simulation host', () => {
  it('the UI copy of a snapshot carries the order book; the simulation state does not', async () => {
    const { InlineSimHost } = await import('../src/ui/game/simHost');
    const host = new InlineSimHost();
    const a = await host.request({ kind: 'newGame', gen: 1, opts: { mode: 'historical', seed: 1, player: 'GBR' } } as never);
    expect(a.ok).toBe(true);
    const b = await host.request({ kind: 'stepMonth', gen: 1 } as never) as { ok: boolean; snapshot?: { orderBook?: Record<string, unknown> } };
    expect(b.ok).toBe(true);
    expect(Object.keys(b.snapshot?.orderBook ?? {}).length).toBeGreaterThan(0);
    expect((host.core.state as { orderBook?: unknown }).orderBook).toBeUndefined();
    host.dispose();
  }, 120_000);
});
