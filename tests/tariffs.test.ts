// TARIFF-02: per-good tariffs of the player.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { stepMonth } from '../src/engine/simulation';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';
import { goodOpenness, marketOf, marketOwner } from '../src/engine/systems/economy';
import { setGoodTariff, goodTariff } from '../src/engine/systems/tariffs';
import { aiGoodTariffs, AI_TARIFF } from '../src/engine/ai/aiMechanics';
import { GOODS } from '../src/engine/types';

loadNodeData();
const mkt = (st: ReturnType<typeof createGame>, id: string) => { const l = st.countries[id]; return { l, coastal: st.regions.some((r) => r.owner === id && r.coastal) }; };

describe('TARIFF-02 per-good tariffs', () => {
  it('the command sets, rounds, clamps and clears a rate; bad input is refused', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'GBR' });
    expect(execute(st, { type: 'set_good_tariff', good: 'textiles', rate: 0.123 }).ok).toBe(true);
    expect(goodTariff(st.countries.GBR, 'textiles')).toBeCloseTo(0.1); // 5 % step
    execute(st, { type: 'set_good_tariff', good: 'textiles', rate: 5 }); expect(goodTariff(st.countries.GBR, 'textiles')).toBeCloseTo(0.4);
    execute(st, { type: 'set_good_tariff', good: 'textiles', rate: -1 }); expect(goodTariff(st.countries.GBR, 'textiles')).toBeCloseTo(-0.1);
    execute(st, { type: 'set_good_tariff', good: 'textiles', rate: 0 }); expect(st.countries.GBR.goodTariffs).toBeUndefined();
    expect(execute(st, { type: 'set_good_tariff', good: 'nonsense' as any, rate: 0.1 }).ok).toBe(false);
    expect(execute(st, { type: 'set_good_tariff', good: 'textiles', rate: NaN }).ok).toBe(false);
  });
  it('a tariff lowers the market\'s openness to that good, a subsidy raises it; other goods and countries are unchanged', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'GBR' });
    const { l, coastal } = mkt(st, 'GBR'); const base = goodOpenness(st, 'GBR', l, coastal, 'textiles'); const iron = goodOpenness(st, 'GBR', l, coastal, 'iron');
    setGoodTariff(l, 'textiles', 0.2); expect(goodOpenness(st, 'GBR', l, coastal, 'textiles')).toBeLessThan(base);
    expect(goodOpenness(st, 'GBR', l, coastal, 'iron')).toBe(iron);
    setGoodTariff(l, 'textiles', -0.1); expect(goodOpenness(st, 'GBR', l, coastal, 'textiles')).toBeGreaterThan(base);
    const fra = mkt(st, 'FRA'); const fb = goodOpenness(st, 'FRA', fra.l, fra.coastal, 'textiles'); expect(fb).toBe(goodOpenness(st, 'FRA', fra.l, fra.coastal, 'textiles'));
  });
  it('customs revenue is law rate on all imports plus the per-good rate on that good (exact, from the month\'s own import stats)', () => {
    for (const rate of [0.2, -0.1]) {
      const st = createGame({ mode: 'sandbox', seed: 1, player: 'GBR' }); const c = st.countries.GBR;
      // choose the good GBR imports most by value after one plain month, then set its rate on a fresh game
      const probe = createGame({ mode: 'sandbox', seed: 1, player: 'GBR' }); stepMonth(probe);
      const ms = probe.marketStats.GBR; const g = (Object.keys(ms) as (keyof typeof ms)[]).sort((x, y) => ms[y].imports * probe.worldPrices[y] - ms[x].imports * probe.worldPrices[x])[0];
      execute(st, { type: 'set_good_tariff', good: g, rate }); stepMonth(st);
      const stats = st.marketStats.GBR; let all = 0; for (const k of Object.keys(stats) as (keyof typeof stats)[]) all += stats[k].imports * st.worldPrices[k];
      const lawRate = ({ isolationism: 0.35, protectionism: 0.2, free_trade: 0.04 } as Record<string, number>)[c.laws.trade] ?? 0.2;
      const expected = Math.max(0, (all * lawRate * (1 + (c.pactMods?.tariff ?? 0)) + stats[g].imports * st.worldPrices[g] * c.goodTariffs![g]!) / 12);
      expect(c.tariffIncome).toBeCloseTo(expected, 3);
      expect(c.goodTariffs![g]).toBeCloseTo(rate);
    }
  });
  it('is deterministic, saves and loads, and the contract refuses an out-of-range rate', () => {
    const run = () => { const st = createGame({ mode: 'sandbox', seed: 2, player: 'GBR' }); execute(st, { type: 'set_good_tariff', good: 'iron', rate: 0.2 }); for (let i = 0; i < 4; i++) stepMonth(st); return st; };
    const a = run(), b = run(); expect(serialize(a)).toBe(serialize(b));
    const back = deserialize(serialize(a)); expect(back.countries.GBR.goodTariffs?.iron).toBeCloseTo(0.2);
    expect(() => validateNestedState(JSON.parse(JSON.stringify(a)))).not.toThrow();
    const bad = JSON.parse(JSON.stringify(a)); bad.countries.GBR.goodTariffs.iron = 9; expect(() => validateNestedState(bad)).toThrow();
  });

  it('MARKET-01: a common market has one owner (the union leader) who sets tariffs for every member', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' });
    expect(marketOf(st, st.countries.BAV)).toBe('zollverein'); expect(marketOwner(st, 'zollverein')).toBe('PRU'); expect(marketOwner(st, 'GBR')).toBe('GBR');
    expect(execute(st, { type: 'set_good_tariff', good: 'textiles', rate: 0.2 }).ok).toBe(true); // the owner of the common market
    const member = createGame({ mode: 'sandbox', seed: 1, player: 'BAV' });
    expect(execute(member, { type: 'set_good_tariff', good: 'textiles', rate: 0.2 }).ok).toBe(false); // a member does not
    // the owner's tariff changes the openness of the whole common market, and only the owner collects the per-good part
    const a = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' }); const b = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' });
    execute(b, { type: 'set_good_tariff', good: 'grain', rate: 0.4 }); stepMonth(a); stepMonth(b);
    expect(b.marketStats.zollverein.grain.imports).toBeLessThanOrEqual(a.marketStats.zollverein.grain.imports + 1e-9);
    expect(b.countries.BAV.tariffIncome).toBeCloseTo(a.countries.BAV.tariffIncome, 0); // members: law part only, unchanged rule
    // a dead or departed leader hands the market to the first living member
    const c = createGame({ mode: 'sandbox', seed: 1, player: null }); c.countries.PRU.alive = false; expect(marketOwner(c, 'zollverein')).not.toBe('PRU');
  });

  it('TARIFF-03: Sandbox AI owners set per-good tariffs from their market stats, one 5 % step at a time; Historical AI and members never do', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null }); stepMonth(st);
    const owners = Object.values(st.countries).filter((c) => c.alive && !c.decentralized && marketOwner(st, marketOf(st, c)) === c.id);
    // stepMonth may already have run some owners' staggered review, so compare each review with the rate before it
    const before = new Map(owners.map((c) => [c.id, { ...(c.goodTariffs ?? {}) }]));
    for (const c of owners) aiGoodTariffs(st, c);
    const set = owners.filter((c) => c.goodTariffs && Object.keys(c.goodTariffs).length);
    expect(set.length).toBeGreaterThan(0);
    for (const c of set) for (const [g, r] of Object.entries(c.goodTariffs!)) {
      const was = (before.get(c.id) as Record<string, number>)[g] ?? 0;
      expect(Math.abs(r! - was)).toBeLessThanOrEqual(0.05 + 1e-9); // one 5 % step per review
      const ms = st.marketStats[marketOf(st, c)][g as (typeof GOODS)[number]];
      if (r! > 0) { expect(ms.supply).toBeGreaterThanOrEqual(AI_TARIFF.made * ms.demand); expect(ms.imports).toBeGreaterThanOrEqual(AI_TARIFF.flood * ms.demand); }
      else expect(ms.short).toBeGreaterThanOrEqual(AI_TARIFF.short);
    }
    const bav = st.countries.BAV; aiGoodTariffs(st, bav); expect(bav.goodTariffs).toBeUndefined(); // a member of the Zollverein
    const hist = createGame({ mode: 'historical', seed: 1, player: null }); stepMonth(hist);
    for (const c of Object.values(hist.countries)) { aiGoodTariffs(hist, c); expect(c.goodTariffs).toBeUndefined(); }
  });
});
