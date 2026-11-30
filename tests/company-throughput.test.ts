// CO-4: V3-style company bonus: sites a company owns produce more, more when it prospers.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { computeEconomy, COMPANY_THROUGHPUT, orderBookOf } from '../src/engine/systems/economy';
import { COMPANY_V3, companiesMonth, makesPrestigeGoods } from '../src/engine/systems/companies';
import type { Company } from '../src/engine/types';

loadNodeData();
const company = (site: string, prosperity: number): Company => ({ id: 'co_t', kind: 'textile', name: 'Test', home: 'GBR', hq: site.split('|')[0], founded: 0, sites: [site], prosperity, lastRevenue: 0, lastCost: 0, lossMonths: 0, cash: 0, lastProfit: 0, lastDividend: 0, lastRetained: 0, invested: 0 });
const millOutput = (prosperity: number | null, hqElsewhere = true) => {
  const st = createGame({ mode: 'sandbox', seed: 1, player: null });
  const ms = st.regions.filter((x) => x.owner === 'GBR' && x.buildings.textile_mill > 0).sort((a, b) => b.buildings.textile_mill - a.buildings.textile_mill); const r = ms[0];
  const co = company(`${r.id}|textile_mill`, prosperity ?? 0); co.kind = 'coal_mining_company'; if (hqElsewhere) co.hq = st.regions.find((x) => x.owner === 'GBR' && x.buildings.textile_mill === 0)!.id;
  st.companies = prosperity === null ? {} : { co_t: co };
  computeEconomy(st);
  return orderBookOf(st, 'GBR', 'textiles')!.sell.textile_mill!;
};

describe('CO-4 company throughput', () => {
  it('owned sites produce more, rising with prosperity, capped at base + prosperity bonus', () => {
    const none = millOutput(null), poor = millOutput(-0.5), rich = millOutput(1);
    expect(poor).toBeGreaterThan(none); expect(rich).toBeGreaterThan(poor);
    expect(rich / none).toBeLessThanOrEqual(1 + COMPANY_THROUGHPUT.base + COMPANY_THROUGHPUT.prosperity + 1e-9);
  });

  it('CO-5: the headquarters region and, for a prosperous company, every building of its kind at home work better', () => {
    const base = millOutput(-0.5), atHq = millOutput(-0.5, false);
    // market-wide mill sales: only the HQ region gains, so the market total rises by less than the bonus
    expect(atHq).toBeGreaterThan(base); expect(atHq / base).toBeLessThanOrEqual(1 + COMPANY_V3.hqBonus + 1e-9);
    // kind bonus: a prosperous textile company lifts all British mills, owned or not
    const run = (p: number) => { const st = createGame({ mode: 'sandbox', seed: 1, player: null });
      const ms = st.regions.filter((x) => x.owner === 'GBR' && x.buildings.textile_mill > 0).sort((a, b) => b.buildings.textile_mill - a.buildings.textile_mill);
      const k = st.regions.find((x) => x.owner === 'GBR' && x.buildings.textile_mill === 0)!.id;
      const co = company(`${ms[0].id}|textile_mill`, p); co.kind = 'mechanised_textile_mill'; co.hq = k; st.companies = { co_t: co }; computeEconomy(st);
      return orderBookOf(st, 'GBR', 'textiles')!.sell.textile_mill!; };
    expect(run(COMPANY_V3.kindBonusAt)).toBeGreaterThan(run(COMPANY_V3.kindBonusAt - 0.01) * (1 + COMPANY_V3.kindBonus * 0.5));
  });
  it('CO-5: sustained prosperity makes prestige goods, which raise the home country\'s prestige', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    const r = st.regions.filter((x) => x.owner === 'GBR' && x.buildings.textile_mill > 0)[0];
    const co = company(`${r.id}|textile_mill`, 0.9); st.companies = { co_t: co };
    co.prosperSince = st.tick - COMPANY_V3.prestigeMonths; expect(makesPrestigeGoods(st, co)).toBe(true);
    co.prosperSince = st.tick - 1; expect(makesPrestigeGoods(st, co)).toBe(false);
    co.prosperSince = st.tick - COMPANY_V3.prestigeMonths; const p0 = st.countries.GBR.prestige;
    st.industry = { ...(st.industry ?? {}), [co.sites[0]]: { ...(st.industry?.[co.sites[0]] ?? {} as any), revenue: 200, cost: 100 } } as any;
    companiesMonth(st);
    expect(st.companies.co_t).toBeDefined(); expect(st.countries.GBR.prestige).toBeGreaterThan(p0);
  });
});
