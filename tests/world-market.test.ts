// WMKT-01: world market views are consistent with the market ledger and read-only.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { marketOf } from '../src/engine/systems/economy';
import { worldMarketGoods, worldMarketParticipants } from '../src/engine/systems/worldMarket';

loadNodeData();

describe('WMKT-01 world market', () => {
  it('goods rows match the ledger; participants sum to the same trade; nothing is mutated', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    for (let i = 0; i < 3; i++) stepMonth(st);
    const before = JSON.stringify(st);
    const goods = worldMarketGoods(st);
    const parts = worldMarketParticipants(st, (id) => marketOf(st, st.countries[id]));
    expect(JSON.stringify(st)).toBe(before);
    expect(goods.length).toBeGreaterThan(8);
    for (const r of goods) {
      // ECON-01a ledger: world exports equal world imports
      expect(Math.abs(r.exports - r.imports)).toBeLessThanOrEqual(1e-6 * Math.max(1, r.imports));
      expect(Number.isFinite(r.price) && Number.isFinite(r.balance)).toBe(true);
      if (r.exports > 0) expect(r.topExporter).not.toBeNull();
    }
    const valGoods = goods.reduce((t, r) => t + r.imports * r.price, 0);
    const valParts = parts.reduce((t, p) => t + p.importsValue, 0);
    expect(valParts).toBeCloseTo(valGoods, 3);
    expect(parts[0].importsValue + parts[0].exportsValue).toBeGreaterThanOrEqual(parts[parts.length - 1].importsValue + parts[parts.length - 1].exportsValue);
    expect(parts.some((p) => p.members.includes('GBR'))).toBe(true);
  });
});
