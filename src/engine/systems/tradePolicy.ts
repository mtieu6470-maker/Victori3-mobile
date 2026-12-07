// TARIFF-01: per-good trade policy (V3 reference: a state can raise or waive tariffs on individual goods to protect
// a domestic industry or to let in cheaper imports). Original rules and numbers.
// - 'protect': import openness for the good × TRADE_POLICY.protect (domestic producers face less import competition,
//   so local prices rise toward the domestic balance);
// - 'open': import openness × TRADE_POLICY.open (cheaper imports; capped by the usual openness ceiling).
// The market leader's policy applies to the whole market (as with the trade law). At most TRADE_POLICY.slots goods.
// Free trade forbids protection; isolationism forbids opening. Player-set; the AI does not use it yet.
import type { Country, Good } from '../types';
import { GOODS } from '../types';

export type TradeStance = 'protect' | 'open';
export const TRADE_POLICY = { protect: 0.5, open: 1.5, slots: 4 } as const;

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
