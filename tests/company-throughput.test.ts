// CO-4: V3-style company bonus: sites a company owns produce more, more when it prospers.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { computeEconomy, COMPANY_THROUGHPUT, orderBookOf } from '../src/engine/systems/economy';
import type { Company } from '../src/engine/types';

loadNodeData();
const company = (site: string, prosperity: number): Company => ({ id: 'co_t', kind: 'textile', name: 'Test', home: 'GBR', hq: site.split('|')[0], founded: 0, sites: [site], prosperity, lastRevenue: 0, lastCost: 0, lossMonths: 0, cash: 0, lastProfit: 0, lastDividend: 0, lastRetained: 0, invested: 0 });
const millOutput = (prosperity: number | null) => {
  const st = createGame({ mode: 'sandbox', seed: 1, player: null });
  const r = st.regions.filter((x) => x.owner === 'GBR' && x.buildings.textile_mill > 0).sort((a, b) => b.buildings.textile_mill - a.buildings.textile_mill)[0];
  st.companies = prosperity === null ? {} : { co_t: company(`${r.id}|textile_mill`, prosperity) };
  computeEconomy(st);
  return orderBookOf(st, 'GBR', 'textiles')!.sell.textile_mill!;
};

describe('CO-4 company throughput', () => {
  it('owned sites produce more, rising with prosperity, capped at base + prosperity bonus', () => {
    const none = millOutput(null), poor = millOutput(-0.5), rich = millOutput(1);
    expect(poor).toBeGreaterThan(none); expect(rich).toBeGreaterThan(poor);
    expect(rich / none).toBeLessThanOrEqual(1 + COMPANY_THROUGHPUT.base + COMPANY_THROUGHPUT.prosperity + 1e-9);
  });
});
