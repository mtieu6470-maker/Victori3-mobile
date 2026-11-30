// NEEDS-01 (V3 plan item 3.2): population needs (V3 reference: pops have needs — basic food, clothing, heating,
// household items, luxury drinks, luxury items… — each met by several goods that substitute for one another by price,
// and their standard of living follows what their income buys of those needs). Original rules and numbers.
// - Needs group the household demand the economy already computes. Within a need, goods substitute by price with a
//   constant elasticity: share_g ∝ base_g · p_g^(−σ). Total units of the need are kept, so at 1836 base prices
//   (every price index = 1) demand is exactly what it was and the starting calibration is unchanged.
// - The standard-of-living basket is the cost of the needs: food 200, clothing 8, heating fuel 2.5, colonial goods
//   1.5 per person-year. Each need is priced by its CES price index over its goods. At base prices the basket equals
//   the old one (200 grain + 12 textiles = 212), so starting standards of living are unchanged.
// - Standard of living by stratum (display): the region's level moved by each stratum's income relative to the
//   average, on the same log scale as the regional rule (an estimate; the simulation still uses the regional level).
// Pure functions; no state is added to saves.
import { clamp } from '../core';
import { STRATA, type Good, type Region } from '../types';

export interface NeedDef { id: string; vi: string; goods: Good[]; sigma: number; basket: number; strata?: string }
/** Needs (display order). `basket` is the weight of the need in the standard-of-living basket (0 = not in it). */
export const NEEDS: NeedDef[] = [
  { id: 'food', vi: 'Lương thực cơ bản', goods: ['grain'], sigma: 0, basket: 200 },
  { id: 'clothing', vi: 'Quần áo', goods: ['textiles', 'clothes'], sigma: 1.5, basket: 8 },
  { id: 'heating', vi: 'Chất đốt sưởi ấm', goods: ['coal'], sigma: 0, basket: 2.5 },
  { id: 'colonial', vi: 'Đồ uống, thuốc lá, chất kích thích', goods: ['cash_crops', 'opium'], sigma: 0.5, basket: 1.5 },
  { id: 'comfort', vi: 'Đồ gia dụng và xa xỉ phẩm', goods: ['furniture', 'luxury'], sigma: 0.8, basket: 0, strata: 'chủ yếu tầng lớp trên' },
  { id: 'reading', vi: 'Sách báo', goods: ['paper'], sigma: 0, basket: 0 },
  { id: 'energy', vi: 'Điện năng', goods: ['electricity'], sigma: 0, basket: 0 },
];
export const NEED_OF: Partial<Record<Good, string>> = Object.fromEntries(NEEDS.flatMap((n) => n.goods.map((g) => [g, n.id])));

/** Re-split a need's units among its goods by price: share ∝ base quantity × price^(−σ); total units unchanged. */
export function substitute(base: Partial<Record<Good, number>>, prices: Partial<Record<Good, number>> | undefined, sigma: number): Partial<Record<Good, number>> {
  const goods = Object.keys(base) as Good[];
  const total = goods.reduce((s, g) => s + Math.max(0, base[g] ?? 0), 0);
  if (!prices || sigma <= 0 || total <= 0 || goods.length < 2) return base;
  const w: Partial<Record<Good, number>> = {}; let sw = 0;
  for (const g of goods) { w[g] = Math.max(0, base[g] ?? 0) * Math.pow(Math.max(0.05, prices[g] ?? 1), -sigma); sw += w[g]!; }
  const out: Partial<Record<Good, number>> = {};
  for (const g of goods) out[g] = sw > 0 ? (total * w[g]!) / sw : 0;
  return out;
}

/** CES price index of a need (1 at base prices), weighted by base shares. */
export function needPrice(need: NeedDef, shares: Partial<Record<Good, number>>, prices: Partial<Record<Good, number>>): number {
  const goods = need.goods; const tot = goods.reduce((s, g) => s + Math.max(0, shares[g] ?? 0), 0);
  if (tot <= 0) return prices[goods[0]] ?? 1;
  if (need.sigma <= 0 || goods.length < 2) return goods.reduce((s, g) => s + (Math.max(0, shares[g] ?? 0) / tot) * (prices[g] ?? 1), 0);
  const e = 1 - need.sigma;
  if (Math.abs(e) < 1e-6) return Math.exp(goods.reduce((s, g) => s + (Math.max(0, shares[g] ?? 0) / tot) * Math.log(Math.max(0.05, prices[g] ?? 1)), 0));
  return Math.pow(goods.reduce((s, g) => s + (Math.max(0, shares[g] ?? 0) / tot) * Math.pow(Math.max(0.05, prices[g] ?? 1), e), 0), 1 / e);
}

/**
 * SOL-CAL-01: share of the raw good in what households pay. Bread, cloth, coal and tea reach households through
 * millers, bakers, carriers and shops, whose costs do not follow the wholesale price; grain was roughly half the price
 * of a loaf in 19th-century Britain. Consumer price = (1 − share) + share × wholesale price (1 at base prices; markets
 * whose 1836 prices differ from 1 start slightly different, e.g. GBR 0.818 → 0.785). Design values from that rule of
 * thumb, not a fitted series.
 */
export const RAW_SHARE: Record<string, number> = { food: 0.5, clothing: 0.6, heating: 0.5, colonial: 0.6 };
export const consumerPrice = (needId: string, wholesale: number) => { const k = RAW_SHARE[needId] ?? 1; return 1 - k + k * wholesale; };
/** Yearly cost per person of the standard-of-living basket (212 at base prices). `shares` = household units per good. */
export function basketCost(prices: Partial<Record<Good, number>>, shares: Partial<Record<Good, number>>): number {
  let s = 0;
  for (const n of NEEDS) if (n.basket > 0) s += n.basket * consumerPrice(n.id, needPrice(n, shares, prices));
  return s;
}

/** Share of a market's demand for the need's goods that was met this month (0..1), from market statistics. */
export function needMet(need: NeedDef, stats: Partial<Record<Good, { demand: number; used?: number; short: number }>> | undefined): number | null {
  if (!stats) return null;
  let d = 0, u = 0;
  for (const g of need.goods) { const x = stats[g]; if (!x || x.demand <= 0) continue; d += x.demand; u += x.used ?? x.demand * (1 - x.short); }
  return d > 0 ? clamp(u / d, 0, 1) : null;
}

/** Income multiple of strata without recorded wages (owners and clergy), relative to the average wage (design). */
const OWNER_INCOME: Record<string, number> = { aristocrats: 8, capitalists: 6, clergy: 1.3 };
/** Estimated standard of living of each stratum present in a region (display only). */
export function strataSol(r: Pick<Region, 'sol' | 'strata' | 'wages' | 'employment'>): (number | null)[] {
  let mass = 0, n = 0;
  for (let i = 0; i < STRATA.length; i++) { const e = Math.max(0, r.employment?.[i] ?? 0); mass += e * Math.max(0, r.wages?.[i] ?? 0); n += e; }
  const avg = n > 0 ? mass / n : 0;
  return STRATA.map((s, i) => {
    if ((r.strata[i] ?? 0) <= 0) return null;
    const rel = OWNER_INCOME[s] ?? (avg > 0 && (r.wages?.[i] ?? 0) > 0 ? (r.wages![i] / avg) : null);
    return rel === null ? null : clamp(r.sol + 0.33 * Math.log(Math.max(0.05, rel)), 0, 1);
  });
}
