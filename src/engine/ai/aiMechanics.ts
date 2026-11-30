// AI-MECH-01: Sandbox AI uses decrees and consumption taxes (the player's V3-style tools, AUTH-01 / TAX-01).
// Historical Mode AI never does, so its calibrated history is unchanged. Deterministic: plain rules ordered by
// region index and good order, no random draws.
import { toolOk } from '../unlocks';
import type { Country, GameState, Good } from '../types';
import { GOODS } from '../types';
import { regionsOf } from '../cache';
import { DECREES, authorityFree, issueDecree, revokeDecree } from '../systems/decrees';
import { setConsumptionTax, taxedGoods, CONSUMPTION_TAX } from '../systems/consumptionTax';
import { RECIPES, marketOf, marketOwner } from '../systems/economy';
import { goodTariff, setGoodTariff } from '../systems/tariffs';
import { homePressure } from '../systems/pacts';

/** Design parameters: radicalism that calls for relief / suppression and when it is over; debt (months of
 * income) that calls for consumption taxes and when they are lifted; goods the AI taxes first (non-staples). */
export const AI_MECH = { relief: 0.3, suppress: 0.45, calm: 0.15, debtTax: 8, debtUntax: 2, taxable: ['luxury', 'opium', 'furniture', 'paper', 'engines', 'tools'] as Good[] } as const;

const FACTORIES = ['textile_mill', 'ironworks', 'tool_works', 'arms_works', 'luxury_workshop'] as const;

export function aiMechanicsMonth(st: GameState, c: Country): void {
  if (st.mode !== 'sandbox' || c.id === st.player || c.decentralized || !c.alive) return;
  const regs = regionsOf(st, c.id);
  const has = (id: string, r: string) => (c.decrees ?? []).some((d) => d.id === id && d.region === r);
  // lift decrees whose reason is gone
  for (const d of [...(c.decrees ?? [])]) {
    const r = regs.find((x) => x.id === d.region); if (!r) continue;
    if ((d.id === 'emergency_relief' || d.id === 'violent_suppression') && r.radical < AI_MECH.calm) revokeDecree(c, d.id, d.region);
  }
  // unrest first: the most radical populous regions
  const restless = regs.filter((r) => r.radical >= AI_MECH.relief && r.pop > 0).sort((a, b) => b.radical * b.pop - a.radical * a.pop || a.id.localeCompare(b.id));
  for (const r of restless.slice(0, 3)) {
    const id = r.radical >= AI_MECH.suppress && (c.laws.power === 'autocracy' || c.laws.power === 'one_party_state') ? 'violent_suppression' : 'emergency_relief';
    if (!has(id, r.id) && authorityFree(c) >= DECREES[id].cost) issueDecree(st, c, id, r.id);
  }
  // then growth: the largest industrial and agricultural regions
  const ind = [...regs].sort((a, b) => FACTORIES.reduce((s, k) => s + b.buildings[k], 0) - FACTORIES.reduce((s, k) => s + a.buildings[k], 0) || a.id.localeCompare(b.id))[0];
  if (ind && FACTORIES.reduce((s, k) => s + ind.buildings[k], 0) > 0 && !has('encourage_manufacturing', ind.id) && authorityFree(c) >= DECREES.encourage_manufacturing.cost + 40) issueDecree(st, c, 'encourage_manufacturing', ind.id);
  const farm = [...regs].sort((a, b) => b.pop - a.pop || a.id.localeCompare(b.id))[0];
  if (farm && !has('encourage_agriculture', farm.id) && authorityFree(c) >= DECREES.encourage_agriculture.cost + 80) issueDecree(st, c, 'encourage_agriculture', farm.id);
  // consumption taxes against a debt crisis
  const months = c.debt / Math.max(1, c.income);
  if (months > AI_MECH.debtTax && c.income < c.expense) {
    const g = AI_MECH.taxable.find((x) => (GOODS as readonly string[]).includes(x) && !taxedGoods(c).includes(x));
    if (g && authorityFree(c) >= CONSUMPTION_TAX.authority) setConsumptionTax(c, g, true, authorityFree(c), toolOk(st, c, 'consumption_tax'));
  } else if (months < AI_MECH.debtUntax && taxedGoods(c).length) {
    setConsumptionTax(c, taxedGoods(c)[taxedGoods(c).length - 1], false, authorityFree(c));
  }
  aiGoodTariffs(st, c); // MARKET-01 / TARIFF-03
}

/**
 * TARIFF-03: design parameters for the AI owner of a market (national or common) setting per-good tariffs.
 * protect: an industrial good the market already makes (supply >= `made` x demand) while imports take >= `flood`
 * of demand gets `protect` (+`isolation` under isolationism; at most `freeCap` under free trade).
 * relieve: a good short by >= `short` with supply < `made` x demand gets `subsidy` when the budget is not strained.
 * Otherwise the rate returns to 0 (the trade law alone). Moves one step (5 %) per review so policy changes slowly.
 */
export const AI_TARIFF = { made: 0.5, flood: 0.15, protect: 0.15, isolation: 0.1, freeCap: 0.05, short: 0.25, subsidy: -0.05, strain: 0.5 } as const;
const INDUSTRIAL = new Set(Object.values(RECIPES).map((r) => r!.out));

/** The AI owner of a market sets per-good tariffs from last month's market stats, for the whole common market. */
export function aiGoodTariffs(st: GameState, c: Country): void {
  if (st.mode !== 'sandbox' || c.id === st.player || !c.alive || c.decentralized) return;
  const mk = marketOf(st, c); if (marketOwner(st, mk) !== c.id) return; // members of a common market follow the owner
  const ms = st.marketStats?.[mk]; if (!ms) return;
  const strained = homePressure(st, c.id).fiscal >= AI_TARIFF.strain;
  for (const g of GOODS) {
    const s = ms[g]; if (!s || s.demand <= 0) continue;
    const made = s.supply >= AI_TARIFF.made * s.demand;
    let target = 0;
    if (INDUSTRIAL.has(g) && made && s.imports >= AI_TARIFF.flood * s.demand) {
      target = AI_TARIFF.protect + (c.laws.trade === 'isolationism' ? AI_TARIFF.isolation : 0);
      if (c.laws.trade === 'free_trade') target = Math.min(target, AI_TARIFF.freeCap);
    } else if (!made && s.short >= AI_TARIFF.short && !strained) target = AI_TARIFF.subsidy;
    const now = goodTariff(c, g); if (Math.abs(target - now) < 1e-9) continue;
    setGoodTariff(c, g, now + Math.sign(target - now) * 0.05);
  }
}
