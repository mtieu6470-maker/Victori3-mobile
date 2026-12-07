// TARIFF-01: per-good trade policy changes the market's import openness for that good; law limits; slots; saved.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { goodOpenness } from '../src/engine/systems/economy';
import { TRADE_POLICY, tradePolicyMonth } from '../src/engine/systems/tradePolicy';
import { stepMonth } from '../src/engine/simulation';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('TARIFF-01 per-good trade policy', () => {
  it('protect lowers and open raises the import openness of that good only; law and slot limits; saved and validated', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    const c = st.countries.FRA;
    c.laws.trade = 'protectionism';
    const base = goodOpenness(st, 'FRA', c, true, 'textiles'), other = goodOpenness(st, 'FRA', c, true, 'steel');
    expect(execute(st, { type: 'trade_policy', good: 'textiles', stance: 'protect' }).ok).toBe(true);
    expect(goodOpenness(st, 'FRA', c, true, 'textiles')).toBeCloseTo(Math.max(0.01, base * TRADE_POLICY.protect), 12);
    expect(goodOpenness(st, 'FRA', c, true, 'steel')).toBe(other);
    expect(execute(st, { type: 'trade_policy', good: 'textiles', stance: 'open' }).ok).toBe(true);
    expect(goodOpenness(st, 'FRA', c, true, 'textiles')).toBeCloseTo(Math.min(0.92, base * TRADE_POLICY.open), 12);
    expect(execute(st, { type: 'trade_policy', good: 'nonsense', stance: 'open' }).ok).toBe(false);
    for (const g of ['steel', 'tools', 'arms']) expect(execute(st, { type: 'trade_policy', good: g, stance: 'protect' }).ok).toBe(true);
    expect(execute(st, { type: 'trade_policy', good: 'coal', stance: 'protect' }).ok).toBe(false); // 4 slots used
    expect(execute(st, { type: 'trade_policy', good: 'arms', stance: null }).ok).toBe(true);
    expect(c.tradePolicy?.arms).toBeUndefined();
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).countries.FRA.tradePolicy).toEqual(c.tradePolicy);
    // free trade forbids protection: the command is refused and an existing stance lapses
    c.laws.trade = 'free_trade';
    expect(execute(st, { type: 'trade_policy', good: 'coal', stance: 'protect' }).ok).toBe(false);
    tradePolicyMonth(Object.values(st.countries));
    expect(c.tradePolicy).toEqual({ textiles: 'open' });
    (c as { tradePolicy?: Record<string, string> }).tradePolicy = { textiles: 'bogus' };
    expect(() => validateNestedState(st)).toThrow();
  });

  it('protection reduces the imports of the good in the market; deterministic', () => {
    const run = (stance: 'protect' | null) => {
      const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
      stepMonth(st);
      const g = (Object.keys(st.marketStats.GBR) as (keyof typeof st.marketStats.GBR)[]).filter((x) => st.marketStats.GBR[x].imports > 0).sort((a, b) => st.marketStats.GBR[b].imports - st.marketStats.GBR[a].imports)[0];
      st.countries.GBR.laws.trade = 'protectionism';
      if (stance) expect(execute(st, { type: 'trade_policy', good: g, stance }).ok).toBe(true);
      stepMonth(st);
      return { g, imports: st.marketStats.GBR[g].imports };
    };
    const a = run(null), b = run('protect');
    expect(b.g).toBe(a.g);
    expect(b.imports).toBeLessThan(a.imports);
    expect(run('protect')).toEqual(b);
  });
});
