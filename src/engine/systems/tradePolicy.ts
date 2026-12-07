// TARIFF-01: per-good trade policy (V3 reference: a state can raise or waive tariffs on individual goods to protect
// a domestic industry or to let in cheaper imports). Original rules and numbers.
// - 'protect': import openness for the good × TRADE_POLICY.protect (domestic producers face less import competition,
//   so local prices rise toward the domestic balance);
// - 'open': import openness × TRADE_POLICY.open (cheaper imports; capped by the usual openness ceiling).
// The market leader's policy applies to the whole market (as with the trade law). At most TRADE_POLICY.slots goods.
// Free trade forbids protection; isolationism forbids opening.
// TARIFF-02 (AI, yearly, staggered): a market leader protects goods its own factories make when imports cover more than
// TRADE_POLICY.aiProtectShare of demand, and opens goods it does not make when the market is short of them by more than
// TRADE_POLICY.aiOpenShort; the strongest cases first, within the slots.
import type { Country, GameState, Good } from '../types';
import { GOODS } from '../types';
import { RECIPES, marketOf } from './economy';
import { regionsOf } from '../cache';
import { hash } from './commanders';

export type TradeStance = 'protect' | 'open';
export const TRADE_POLICY = { protect: 0.5, open: 1.5, slots: 4, aiProtectShare: 0.25, aiOpenShort: 0.25 } as const;

export const tradeStanceFactor = (leader: Country | undefined, good: Good): number => {
  const s = leader?.tradePolicy?.[good];
  return s === 'protect' ? TRADE_POLICY.protect : s === 'open' ? TRADE_POLICY.open : 1;
};

/** Why `c` cannot set this stance on this good (null when allowed). `stance` null clears it. */
export function tradePolicyBlocker(c: Country, good: string, stance: TradeStance | null): string | null {
  if (!(GOODS as readonly string[]).includes(good)) return 'Unknown good';
  if (stance === null) return null;
  if (stance !== 'protect' && stance !== 'open') return 'Invalid trade stance';
  if (stance === 'protect' && c.laws.trade === 'free_trade') return 'Free trade forbids protective tariffs';
  if (stance === 'open' && c.laws.trade === 'isolationism') return 'Isolationism forbids opening the market';
  const cur = c.tradePolicy ?? {};
  if (!(good in cur) && Object.keys(cur).length >= TRADE_POLICY.slots) return 'No free trade-policy slot';
  return null;
}
export function setTradePolicy(c: Country, good: Good, stance: TradeStance | null): void {
  const cur = { ...(c.tradePolicy ?? {}) };
  if (stance === null) delete cur[good]; else cur[good] = stance;
  if (Object.keys(cur).length) c.tradePolicy = cur; else delete c.tradePolicy;
}
/** A law change can make a stance illegal; drop those (monthly, cheap). */
export function tradePolicyMonth(countries: Iterable<Country>): void {
  for (const c of countries) if (c.tradePolicy) for (const [g, s] of Object.entries(c.tradePolicy)) {
    if ((s === 'protect' && c.laws.trade === 'free_trade') || (s === 'open' && c.laws.trade === 'isolationism') || !c.alive) setTradePolicy(c, g as Good, null);
  }
}

/** TARIFF-02: the AI's per-good policy for a market leader (null when it should hold none). */
export function aiTradePolicy(st: GameState, c: Country): Partial<Record<Good, TradeStance>> | null {
  const ms = st.marketStats?.[c.id]; if (!ms || marketOf(st, c) !== c.id) return null;
  const made = new Set<Good>();
  for (const r of regionsOf(st, c.id)) for (const [b, rec] of Object.entries(RECIPES)) if (rec && (r.buildings as Record<string, number>)[b] > 0) made.add(rec.out);
  const cand: { g: Good; s: TradeStance; v: number }[] = [];
  for (const g of GOODS) {
    const x = ms[g]; if (!x || x.demand <= 0) continue;
    const importShare = x.imports / x.demand;
    if (made.has(g) && c.laws.trade !== 'free_trade' && importShare > TRADE_POLICY.aiProtectShare) cand.push({ g, s: 'protect', v: importShare });
    else if (!made.has(g) && c.laws.trade !== 'isolationism' && x.short > TRADE_POLICY.aiOpenShort) cand.push({ g, s: 'open', v: x.short });
  }
  if (!cand.length) return null;
  cand.sort((a, b) => b.v - a.v || a.g.localeCompare(b.g));
  return Object.fromEntries(cand.slice(0, TRADE_POLICY.slots).map((x) => [x.g, x.s])) as Partial<Record<Good, TradeStance>>;
}
/** TARIFF-02: yearly (staggered) AI review of per-good trade policy. */
export function aiTradePolicyMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized || c.id === st.player || (st.tick + hash(`${c.id}|tariff`)) % 12 !== 0) continue;
    const p = aiTradePolicy(st, c);
    if (p) c.tradePolicy = p; else delete c.tradePolicy;
  }
}
