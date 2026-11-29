// WMKT-01: world market views (V3 reference: the World Market panel lists every good with its traded volume,
// balance, price and leading exporter / importer, and every market with its imports and exports; original layout
// and rules). Read-only: derived from the monthly market statistics (`st.marketStats`) and world prices; it changes
// no state and draws no random numbers.
import type { GameState, Good } from '../types';
import { GOODS } from '../types';

export interface WorldGoodRow {
  good: Good;
  /** Units traded between markets this month (exports = imports by the ledger). */
  exports: number; imports: number;
  /** World supply minus world demand (units); negative = shortage. */
  balance: number;
  supply: number; demand: number;
  /** World price (base 1) and its deviation from the base price. */
  price: number; vsBase: number;
  topExporter: { market: string; units: number } | null;
  topImporter: { market: string; units: number } | null;
}

export interface MarketParticipantRow {
  market: string;
  /** Monthly value at world prices. */
  importsValue: number; exportsValue: number;
  /** Members (countries whose market this is). */
  members: string[];
  /** Up to three goods with the largest import / export value. */
  topImports: Good[]; topExports: Good[];
}

const fin = (x: number | undefined) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

/** One row per good, from all markets' statistics. Goods nobody produces or uses are left out. */
export function worldMarketGoods(st: GameState): WorldGoodRow[] {
  const stats = st.marketStats ?? {};
  const out: WorldGoodRow[] = [];
  for (const good of GOODS) {
    let exp = 0, imp = 0, sup = 0, dem = 0;
    let te: WorldGoodRow['topExporter'] = null, ti: WorldGoodRow['topImporter'] = null;
    for (const mk of Object.keys(stats).sort()) {
      const s = stats[mk]?.[good]; if (!s) continue;
      const e = fin(s.exports), i = fin(s.imports);
      exp += e; imp += i; sup += fin(s.supply); dem += fin(s.demand);
      if (e > 0 && (!te || e > te.units)) te = { market: mk, units: e };
      if (i > 0 && (!ti || i > ti.units)) ti = { market: mk, units: i };
    }
    if (sup <= 0 && dem <= 0) continue;
    const price = fin(st.worldPrices[good]) || 1;
    out.push({ good, exports: exp, imports: imp, balance: sup - dem, supply: sup, demand: dem, price, vsBase: price - 1, topExporter: te, topImporter: ti });
  }
  return out;
}

/** One row per market with its traded value at world prices (largest total trade first). */
export function worldMarketParticipants(st: GameState, memberOf: (countryId: string) => string): MarketParticipantRow[] {
  const stats = st.marketStats ?? {};
  const members: Record<string, string[]> = {};
  for (const c of Object.values(st.countries)) if (c.alive) (members[memberOf(c.id)] ??= []).push(c.id);
  const rows: MarketParticipantRow[] = [];
  for (const mk of Object.keys(stats)) {
    const byGood = GOODS.map((g) => {
      const s = stats[mk]?.[g]; const p = fin(st.worldPrices[g]) || 1;
      return { g, iv: fin(s?.imports) * p, ev: fin(s?.exports) * p };
    });
    const importsValue = byGood.reduce((t, x) => t + x.iv, 0), exportsValue = byGood.reduce((t, x) => t + x.ev, 0);
    if (importsValue <= 0 && exportsValue <= 0) continue;
    rows.push({
      market: mk, importsValue, exportsValue, members: (members[mk] ?? []).sort(),
      topImports: byGood.filter((x) => x.iv > 0).sort((a, b) => b.iv - a.iv || a.g.localeCompare(b.g)).slice(0, 3).map((x) => x.g),
      topExports: byGood.filter((x) => x.ev > 0).sort((a, b) => b.ev - a.ev || a.g.localeCompare(b.g)).slice(0, 3).map((x) => x.g),
    });
  }
  return rows.sort((a, b) => b.importsValue + b.exportsValue - (a.importsValue + a.exportsValue) || a.market.localeCompare(b.market));
}
