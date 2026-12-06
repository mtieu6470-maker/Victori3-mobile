// OBLIG-01: diplomatic obligations (V3 reference: a country that helps another — by coming to its defence or by a
// gift — is owed an obligation, which it can call in to have a proposal accepted or to be joined in a war).
// Original rules: obligations are counted per (debtor → creditor) pair, at most OBLIG.max. They are earned when a
// country joins a war in defence of another, is swayed to a side in a crisis, or receives a gift; an obligation is called in (spent) only when it
// is what turns a refusal into acceptance (alliance, treaty) or when the debtor joins its creditor's defence.
import { addRel, log } from '../core';
import type { GameState } from '../types';

export const OBLIG = { max: 3, ally: 6, pact: 3, join: 1.5, sway: 1.5, giftMonths: 6, giftRel: 10, /** OBLIG-02: an AI gives a gift only with this many gifts' worth in the treasury. */ aiGiftReserve: 3 } as const;

const key = (debtor: string, creditor: string) => `${debtor}>${creditor}`;
/** How many obligations `debtor` owes `creditor`. */
export const owes = (st: GameState, debtor: string, creditor: string) => st.obligations?.[key(debtor, creditor)] ?? 0;

export function grantObligation(st: GameState, debtor: string, creditor: string): void {
  if (debtor === creditor) return;
  const k = key(debtor, creditor);
  (st.obligations ??= {})[k] = Math.min(OBLIG.max, (st.obligations[k] ?? 0) + 1);
}
export function spendObligation(st: GameState, debtor: string, creditor: string): boolean {
  const k = key(debtor, creditor); const n = st.obligations?.[k] ?? 0;
  if (n <= 0) return false;
  if (n === 1) delete st.obligations![k]; else st.obligations![k] = n - 1;
  if (!Object.keys(st.obligations!).length) delete st.obligations;
  return true;
}

/** Cost of a gift: OBLIG.giftMonths of the giver's monthly income. */
export const giftCost = (st: GameState, from: string) => Math.max(0, (st.countries[from]?.income ?? 0) * OBLIG.giftMonths);
export function giftMoney(st: GameState, from: string, to: string): string | null {
  const a = st.countries[from], b = st.countries[to];
  if (!a?.alive || !b?.alive || from === to) return 'Invalid countries';
  const cost = giftCost(st, from);
  if (cost <= 0 || a.treasury < cost) return 'Not enough money in the treasury';
  if (owes(st, to, from) >= OBLIG.max) return 'They already owe us as much as they can';
  a.treasury -= cost; b.treasury += cost;
  addRel(st, from, to, OBLIG.giftRel);
  grantObligation(st, to, from);
  if (from === st.player || to === st.player) log(st, { type: 'diplomacy', text: `${a.name} makes a gift to ${b.name}, who now owes it an obligation.`, textVi: `${a.nameVi} tặng tiền cho ${b.nameVi}; ${b.nameVi} nợ ${a.nameVi} một ân tình.`, actors: [from, to] });
  return null;
}

/** Called in by the creditor when the debtor accepted only thanks to the obligation (`score` includes `bonus`). */
export function callInIfNeeded(st: GameState, debtor: string, creditor: string, score: number, bonus: number): void {
  if (score >= 0 && score - bonus < 0) spendObligation(st, debtor, creditor);
}
