// TREATY-01: treaties with articles (V3 1.8 reference: one treaty, several articles, a binding term; CG-54 design
// input). Original article set, values and rules. A pact holds articles between two countries for a number of
// years; articles take effect through modifiers (mods.ts via Country.pactMods), payments or existing treaty records.
// Breaking a pact before its term costs relations and infamy. AI countries weigh each proposal by its value to them.
import { addRel, clamp, getRel, log, newId } from '../core';
import type { Country, GameState } from '../types';
import { allied, guarantee, rivals } from './diplomacy';

export type ArticleType = 'trade_privilege' | 'most_favoured_nation' | 'technology_sharing' | 'investment_rights' | 'money_transfer' | 'guarantee_independence' | 'defensive_pact' | 'non_aggression';
/** `from` grants or pays; `to` benefits. Mutual articles have from = a, to = b and apply both ways. */
export interface Article { type: ArticleType; from: string; to: string; amount?: number }
export interface Pact { id: string; a: string; b: string; articles: Article[]; start: number; until: number; source?: string }

export const ARTICLES: Record<ArticleType, { vi: string; mutual: boolean; desc: string }> = {
  trade_privilege: { vi: 'Ưu đãi thương mại', mutual: false, desc: 'Bên nhận được ưu đãi thương mại (+5% thương mại).' },
  most_favoured_nation: { vi: 'Tối huệ quốc', mutual: true, desc: 'Hai bên dành cho nhau thuế quan ưu đãi nhất (+3% thương mại mỗi bên).' },
  technology_sharing: { vi: 'Chia sẻ công nghệ', mutual: false, desc: 'Bên nhận tiếp thu công nghệ nhanh hơn (+10%).' },
  investment_rights: { vi: 'Quyền đầu tư', mutual: false, desc: 'Bên cấp quyền nhận vốn đầu tư: xây dựng +5%.' },
  money_transfer: { vi: 'Chuyển tiền', mutual: false, desc: 'Bên trả chuyển một phần thu nhập mỗi tháng cho bên nhận.' },
  guarantee_independence: { vi: 'Bảo đảm độc lập', mutual: false, desc: 'Bên cấp cam kết bảo vệ bên nhận nếu bị tấn công.' },
  defensive_pact: { vi: 'Hiệp ước phòng thủ', mutual: true, desc: 'Hai bên bảo vệ nhau nếu bị tấn công.' },
  non_aggression: { vi: 'Không xâm lược', mutual: true, desc: 'Hai bên không được tuyên chiến hay mở khủng hoảng với nhau trong thời hạn.' },
};
export const PACT = { minYears: 5, maxYears: 25, transferShareMax: 0.2, breakRelation: 40, breakInfamy: 5, aiProposalChance: 0.04 } as const;

const pacts = (st: GameState) => (st.pacts ??= []);
export const pactsOf = (st: GameState, c: string) => (st.pacts ?? []).filter((p) => p.a === c || p.b === c);
/** True if a non-aggression article binds the two countries now. */
export const nonAggression = (st: GameState, x: string, y: string) => (st.pacts ?? []).some((p) => ((p.a === x && p.b === y) || (p.a === y && p.b === x)) && p.until > st.tick && p.articles.some((ar) => ar.type === 'non_aggression'));

/**
 * TREATY-02b: what is pressing on a country at home. fiscal 0..2 (deficit against income, empty treasury), unrest 0..3
 * (low legitimacy, radicals), war 0/1 (any war now). They tilt how much a country values each article (see articleValue).
 */
export function homePressure(st: GameState, who: string): { fiscal: number; unrest: number; war: number } {
  const c = st.countries[who]; if (!c) return { fiscal: 0, unrest: 0, war: 0 };
  const fiscal = clamp(Math.max(0, c.expense - c.income) / Math.max(1, Math.abs(c.income)) * 5 + (c.treasury < 0 ? 1 : 0), 0, 2);
  const unrest = clamp(Math.max(0, 50 - c.legitimacy) / 25 + c.radicalism * 4, 0, 3);
  return { fiscal, unrest, war: st.wars.some((w) => w.attackers.members.includes(who) || w.defenders.members.includes(who)) ? 1 : 0 };
}

/** Value of an article to `who` (positive: wants it): its terms plus what is pressing on `who` at home. Deterministic. */
export function articleValue(st: GameState, ar: Article, who: string): number {
  const v = articleBase(st, ar, who); if (v <= -99) return v;
  const { fiscal: f, unrest: u, war: w } = homePressure(st, who); const gets = ar.to === who;
  switch (ar.type) {
    case 'money_transfer': return v + (gets ? f * 2 : -(f * 2 + u * 0.5));            // a country in deficit cannot pay and welcomes money
    case 'trade_privilege': return v + (gets ? f * 0.5 : 0);                           // trade revenue helps a strained budget
    case 'most_favoured_nation': return v + f * 0.5;
    case 'investment_rights': return v + (gets ? f * 0.5 : -f * 0.5);                  // the host wants capital, the investor keeps it at home
    case 'technology_sharing': return v - (gets ? 0 : u * 0.3);                        // unrest: no appetite to give away advantages
    case 'guarantee_independence': return v - (gets ? 0 : u * 0.6 + f * 0.4 + w * 1.5); // commitments are unaffordable in crisis or war
    case 'defensive_pact': return v - (u * 0.6 + f * 0.4);
    case 'non_aggression': return v + w * 0.5;                                         // at war: wants quiet elsewhere
  }
}
function articleBase(st: GameState, ar: Article, who: string): number {
  const me = st.countries[who]; const other = st.countries[ar.from === who ? ar.to : ar.from];
  if (!me || !other) return -99;
  const gets = ar.to === who; const mutual = ARTICLES[ar.type].mutual;
  switch (ar.type) {
    case 'trade_privilege': return gets ? 1.5 : -1;
    case 'most_favoured_nation': return 1 + (me.laws.trade === 'free_trade' ? 0.5 : me.laws.trade === 'isolationism' ? -2 : 0);
    case 'technology_sharing': return gets ? 2 : -0.5 - (rivals(st, who, other.id) ? 3 : 0);
    case 'investment_rights': return gets ? -0.3 : 1; // the host gains capital; the investor gains access
    case 'money_transfer': { const share = (ar.amount ?? 0) / Math.max(1, (gets ? me : st.countries[ar.from]).income); return gets ? share * 40 : -share * 60; }
    case 'guarantee_independence': return gets ? 3 : -1.5 + (getRel(st, who, other.id) > 50 ? 1 : 0);
    case 'defensive_pact': return mutual ? 1 + (getRel(st, who, other.id) - 30) / 30 : 0;
    case 'non_aggression': return 1 + (st.countries[other.id] && other.army.manpower > me.army.manpower ? 1 : 0);
  }
}
/** The AI's acceptance score for a whole proposal (≥ 0 accepts). */
export function acceptance(st: GameState, from: string, to: string, articles: Article[], years: number): number {
  let s = getRel(st, from, to) / 20 - 1.5 + (rivals(st, from, to) ? -6 : 0) + (allied(st, from, to) ? 1 : 0);
  for (const ar of articles) s += articleValue(st, ar, to);
  return s - Math.max(0, years - 10) * 0.05;
}

function validate(st: GameState, from: string, to: string, articles: Article[], years: number): string | null {
  if (!st.countries[from]?.alive || !st.countries[to]?.alive || from === to) return 'Invalid countries';
  if (!articles.length) return 'No articles';
  if (!Number.isFinite(years) || years < PACT.minYears || years > PACT.maxYears) return `Term must be ${PACT.minYears}–${PACT.maxYears} years`;
  const seen = new Set<string>();
  for (const ar of articles) {
    if (!(ar.type in ARTICLES)) return 'Unknown article';
    if (![from, to].includes(ar.from) || ![from, to].includes(ar.to) || ar.from === ar.to) return 'Article parties must be the two signatories';
    const k = `${ar.type}|${ARTICLES[ar.type].mutual ? '' : ar.from}`; if (seen.has(k)) return 'Duplicate article'; seen.add(k);
    if (ar.type === 'money_transfer' && !(Number.isFinite(ar.amount) && (ar.amount ?? 0) > 0 && (ar.amount ?? 0) <= Math.max(0, st.countries[ar.from].income) * PACT.transferShareMax)) return `Transfer must be at most ${PACT.transferShareMax * 100}% of the payer's income`;
  }
  if (pactsOf(st, from).some((p) => (p.a === to || p.b === to) && p.until > st.tick)) return 'A treaty with this country is already in force';
  return null;
}

/** Propose a pact; the AI decides at once (the player's own proposals to the AI). Returns null when signed. */
export function proposePact(st: GameState, from: string, to: string, articles: Article[], years: number): string | null {
  const why = validate(st, from, to, articles, years); if (why) return why;
  if (to !== st.player && acceptance(st, from, to, articles, years) < 0) { addRel(st, from, to, -2); return 'Refused'; }
  signPact(st, from, to, articles, years, 'negotiated');
  return null;
}
export function signPact(st: GameState, a: string, b: string, articles: Article[], years: number, source?: string): Pact {
  const p: Pact = { id: newId(st, 'pact'), a, b, articles: articles.map((x) => ({ ...x })), start: st.tick, until: st.tick + Math.round(years * 12), ...(source ? { source } : {}) };
  pacts(st).push(p);
  addRel(st, a, b, 10);
  for (const ar of p.articles) {
    if (ar.type === 'guarantee_independence') guarantee(st, ar.from, ar.to);
    if (ar.type === 'defensive_pact') { guarantee(st, a, b); guarantee(st, b, a); }
  }
  refreshPactMods(st);
  if (source !== 'ai' || a === st.player || b === st.player) log(st, { type: 'diplomacy', text: `${st.countries[a].name} and ${st.countries[b].name} sign a treaty (${p.articles.map((x) => x.type.replace(/_/g, ' ')).join(', ')}; ${years} years).`, textVi: `${st.countries[a].nameVi} và ${st.countries[b].nameVi} ký hiệp ước (${p.articles.map((x) => ARTICLES[x.type].vi).join(', ')}; ${years} năm).`, actors: [a, b] });
  return p;
}

/** Break (denounce) a pact. Before its term: relations and infamy cost. */
export function breakPact(st: GameState, pactId: string, who: string): string | null {
  const p = (st.pacts ?? []).find((x) => x.id === pactId); if (!p || (p.a !== who && p.b !== who)) return 'No such treaty';
  end(st, p);
  const other = p.a === who ? p.b : p.a;
  if (p.until > st.tick) { addRel(st, who, other, -PACT.breakRelation); const c = st.countries[who]; if (c) c.infamy += PACT.breakInfamy; }
  log(st, { type: 'diplomacy', text: `${st.countries[who]?.name} breaks its treaty with ${st.countries[other]?.name}.`, textVi: `${st.countries[who]?.nameVi} phá vỡ hiệp ước với ${st.countries[other]?.nameVi}.`, actors: [who, other] });
  return null;
}
function end(st: GameState, p: Pact): void {
  st.pacts = (st.pacts ?? []).filter((x) => x !== p);
  for (const ar of p.articles) {
    const drop = (g: string, h: string) => { st.treaties = st.treaties.filter((t) => !(t.type === 'guarantee' && t.members[0] === g && t.members[1] === h && !t.source)); };
    if (ar.type === 'guarantee_independence') drop(ar.from, ar.to);
    if (ar.type === 'defensive_pact') { drop(p.a, p.b); drop(p.b, p.a); }
  }
  refreshPactMods(st);
}

/** Modifier contributions of all pacts (Country.pactMods), read by mods.ts. */
export function refreshPactMods(st: GameState): void {
  for (const c of Object.values(st.countries)) if (c.pactMods) delete c.pactMods;
  const add = (id: string, k: string, v: number) => { const c = st.countries[id]; if (!c) return; (c.pactMods ??= {})[k] = (c.pactMods[k] ?? 0) + v; };
  for (const p of st.pacts ?? []) for (const ar of p.articles) {
    if (ar.type === 'trade_privilege') add(ar.to, 'trade', 0.05);
    if (ar.type === 'most_favoured_nation') { add(p.a, 'trade', 0.03); add(p.b, 'trade', 0.03); }
    if (ar.type === 'technology_sharing') add(ar.to, 'research', 0.1);
    if (ar.type === 'investment_rights') add(ar.from, 'construction', 0.05);
  }
}

/** Monthly: payments, expiry, and AI proposals between friendly states. */
export function pactsMonth(st: GameState): void {
  for (const p of [...(st.pacts ?? [])]) {
    if (!st.countries[p.a]?.alive || !st.countries[p.b]?.alive) { end(st, p); continue; }
    if (st.tick >= p.until) { end(st, p); if (p.a === st.player || p.b === st.player) log(st, { type: 'diplomacy', text: `The treaty between ${st.countries[p.a].name} and ${st.countries[p.b].name} expires.`, textVi: `Hiệp ước giữa ${st.countries[p.a].nameVi} và ${st.countries[p.b].nameVi} hết hạn.`, actors: [p.a, p.b] }); continue; }
    for (const ar of p.articles) if (ar.type === 'money_transfer') { const payer = st.countries[ar.from], payee = st.countries[ar.to]; const pay = Math.min(payer.treasury, ar.amount ?? 0); payer.treasury -= pay; payee.treasury += pay; }
  }
  // TREATY-02: a treaty is bilateral. Warring sides void it at once (no penalty); otherwise an AI side that no longer
  // wants it (relations fell, a rivalry, a bad article) denounces it and pays the usual cost, even if the other still does.
  for (const p of [...(st.pacts ?? [])]) {
    if (warring(st, p.a, p.b)) { end(st, p); log(st, { type: 'diplomacy', text: `War voids the treaty between ${st.countries[p.a].name} and ${st.countries[p.b].name}.`, textVi: `Chiến tranh làm vô hiệu hiệp ước giữa ${st.countries[p.a].nameVi} và ${st.countries[p.b].nameVi}.`, actors: [p.a, p.b] }); continue; }
    const leaver = pactLeaver(st, p); if (leaver) breakPact(st, p.id, leaver);
  }
  if (st.tick % 6 !== 0) return;
  // AI: friendly neighbours and partners conclude simple treaties (deterministic choice; no RNG)
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized || c.id === st.player || pactsOf(st, c.id).length >= 3) continue;
    let best: { o: Country; arts: Article[]; v: number } | null = null;
    for (const o of Object.values(st.countries)) {
      if (!o.alive || o.decentralized || o.id === c.id || o.id === st.player || getRel(st, c.id, o.id) < 50 || pactsOf(st, o.id).some((p) => p.a === c.id || p.b === c.id)) continue;
      const arts: Article[] = [{ type: 'most_favoured_nation', from: c.id, to: o.id }];
      if (c.techs.length + 5 < o.techs.length) arts.push({ type: 'technology_sharing', from: o.id, to: c.id });
      const v = Math.min(acceptance(st, c.id, o.id, arts, 10), acceptance(st, o.id, c.id, arts, 10));
      if (v >= 0 && (!best || v > best.v || (v === best.v && o.id < best.o.id))) best = { o, arts, v };
    }
    if (best) signPact(st, c.id, best.o.id, best.arts, 10, 'ai');
  }
}
/**
 * TREATY-02: a treaty binds two sides who each have to want it. This is how much `who` still wants it now: the same
 * terms as `acceptance` (relations, rivalry, alliance, each article's value to that side) without the term penalty.
 * Staying is worth it down to the cost of leaving, so the threshold is that cost expressed in the same units.
 */
export function pactStanding(st: GameState, p: Pact, who: string): number {
  const other = p.a === who ? p.b : p.a;
  let s = getRel(st, who, other) / 20 - 1.5 + (rivals(st, who, other) ? -6 : 0) + (allied(st, who, other) ? 1 : 0);
  for (const ar of p.articles) s += articleValue(st, ar, who);
  return s;
}
/** Leaving costs relations and infamy (see breakPact); an AI side leaves when staying is worse than that. */
export const PACT_LEAVE_AT = -(PACT.breakRelation / 20 + PACT.breakInfamy * 0.2);
const warring = (st: GameState, a: string, b: string) => st.wars.some((w) => (w.attackers.members.includes(a) && w.defenders.members.includes(b)) || (w.attackers.members.includes(b) && w.defenders.members.includes(a)));
/** The AI side (never the player) that would leave this treaty now: the one that wants it least, below the threshold. */
export function pactLeaver(st: GameState, p: Pact): string | null {
  let who: string | null = null, low = PACT_LEAVE_AT;
  for (const c of [p.a, p.b]) { if (c === st.player || !st.countries[c]?.alive) continue; const v = pactStanding(st, p, c); if (v < low) { low = v; who = c; } }
  return who;
}

export const clampYears = (y: number) => clamp(Math.round(y), PACT.minYears, PACT.maxYears);
