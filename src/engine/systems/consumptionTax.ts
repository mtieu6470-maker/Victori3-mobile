// TAX-01: consumption taxes by good (V3 reference: a government adds consumption taxes on chosen goods; each one
// raises revenue, makes the good dearer for households and takes authority; original rates and numbers).
// Player only (the AI never sets them), so Historical Mode is unchanged. Deterministic, no RNG.
import { marketOf } from './economy';
import { TOOL_REQ } from '../unlocks';
import type { Country, GameState, Good } from '../types';
import { GOODS } from '../types';

/** Design parameters: tax rate on the taxed good's consumption value, authority per taxed good, and the
 * standard-of-living cost (0–1 scale) per taxed good — staples weigh more. */
export const CONSUMPTION_TAX = { rate: 0.1, authority: 25, solCost: 0.008, staple: { grain: 0.02, clothes: 0.015, textiles: 0.012 } as Partial<Record<Good, number>> } as const;

export const taxedGoods = (c: Country): Good[] => (c.consumptionTaxes ?? []).filter((g): g is Good => (GOODS as readonly string[]).includes(g));
export const consumptionTaxAuthority = (c: Country) => taxedGoods(c).length * CONSUMPTION_TAX.authority;
export const consumptionSolCost = (c: Country) => taxedGoods(c).reduce((s, g) => s + (CONSUMPTION_TAX.staple[g] ?? CONSUMPTION_TAX.solCost), 0);

/** Monthly revenue: the rate on the value of the country's share (by population) of its market's demand. */
export function consumptionTaxIncome(st: GameState, c: Country, market: string): number {
  const goods = taxedGoods(c); if (!goods.length) return 0;
  const stats = st.marketStats?.[market]; if (!stats) return 0;
  const members = Object.values(st.countries).filter((x) => x.alive && marketOf(st, x) === marketOf(st, c));
  const mPop = members.reduce((s, x) => s + (x.stats.pop || 0), 0) || c.stats.pop || 1;
  const share = Math.min(1, (c.stats.pop || 0) / mPop);
  const prices = st.marketPrices?.[market] ?? st.worldPrices;
  let v = 0; for (const g of goods) { const d = stats[g]?.demand ?? 0; v += (Number.isFinite(d) ? d : 0) * share * (prices[g] ?? 1); }
  return (v * CONSUMPTION_TAX.rate) / 12;
}

/** Player command: add or remove a consumption tax on a good. */
export function setConsumptionTax(c: Country, good: string, on: boolean, authorityFree: number, unlocked = true): string | null {
  if (!(GOODS as readonly string[]).includes(good)) return 'Unknown good';
  if (on && !unlocked) return TOOL_REQ.consumption_tax.vi; // UNLOCK-01
  const cur = new Set(c.consumptionTaxes ?? []);
  if (on) { if (cur.has(good)) return 'Already taxed'; if (authorityFree < CONSUMPTION_TAX.authority) return 'Not enough authority'; cur.add(good); }
  else if (!cur.delete(good)) return 'Not taxed';
  if (cur.size) c.consumptionTaxes = [...cur].sort(); else delete c.consumptionTaxes;
  return null;
}
