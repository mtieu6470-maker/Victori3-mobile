// TREATY-01: treaties with articles (V3 1.8 reference: one treaty, several articles, a binding term; CG-54 design
// input). Original article set, values and rules. A pact holds articles between two countries for a number of
// years; articles take effect through modifiers (mods.ts via Country.pactMods), payments or existing treaty records.
// Breaking a pact before its term costs relations and infamy. AI countries weigh each proposal by its value to them.
import { frontTargets } from './military';
import { sharesBorder } from './politics';
import { chargeInfluence, influenceBlocker, influenceTable } from './influence';
import { OBLIG, callInIfNeeded, owes } from './obligations';
import { addRel, clamp, getRel, log, newId } from '../core';
import type { Country, GameState } from '../types';
import { allied, greatPowers, guarantee, rivals } from './diplomacy';
import { FORM, formedBy, homelandOf, unificationOf } from './formation';
import { coreNationOf } from './population';
import { interestedIn } from './interests';

export type ArticleType = 'trade_privilege' | 'most_favoured_nation' | 'technology_sharing' | 'investment_rights' | 'money_transfer' | 'guarantee_independence' | 'defensive_pact' | 'non_aggression' | 'military_access' | 'unification_support';
/** `from` grants or pays; `to` benefits. Mutual articles have from = a, to = b and apply both ways. */
export interface Article { type: ArticleType; from: string; to: string; amount?: number }
export interface Pact { id: string; a: string; b: string; articles: Article[]; start: number; until: number; source?: string }

export const ARTICLES: Record<ArticleType, { vi: string; mutual: boolean; desc: string }> = {
  trade_privilege: { vi: 'Ưu đãi thương mại', mutual: false, desc: 'Bên nhận được ưu đãi thương mại (+5% thương mại).' },
  most_favoured_nation: { vi: 'Tối huệ quốc', mutual: true, desc: 'Hai bên dành cho nhau thuế quan ưu đãi nhất (+3% thương mại mỗi bên).' },
  technology_sharing: { vi: 'Chia sẻ công nghệ', mutual: false, desc: 'Bên nhận tiếp thu công nghệ nhanh hơn (+10%).' },
  investment_rights: { vi: 'Quyền đầu tư', mutual: false, desc: 'Bên cấp quyền nhận vốn đầu tư (xây dựng +5%); nhà đầu tư bên nhận được xây nhà máy tại đó và hưởng cổ tức.' },
  money_transfer: { vi: 'Chuyển tiền', mutual: false, desc: 'Bên trả chuyển một phần thu nhập mỗi tháng cho bên nhận.' },
  guarantee_independence: { vi: 'Bảo đảm độc lập', mutual: false, desc: 'Bên cấp cam kết bảo vệ bên nhận nếu bị tấn công.' },
  defensive_pact: { vi: 'Hiệp ước phòng thủ', mutual: true, desc: 'Hai bên bảo vệ nhau nếu bị tấn công.' },
  military_access: { vi: 'Quyền đi qua lãnh thổ', mutual: false, desc: 'Quân của bên nhận được đi qua lãnh thổ bên cấp: trong chiến tranh, bên nhận đánh được kẻ thù giáp với bên cấp.' }, // MILACC-01
  non_aggression: { vi: 'Không xâm lược', mutual: true, desc: 'Hai bên không được tuyên chiến hay mở khủng hoảng với nhau trong thời hạn.' },
  unification_support: { vi: 'Ủng hộ thống nhất', mutual: false, desc: 'Bên cấp đứng về phía bên nhận (nước dẫn dắt thống nhất dân tộc) khi bên nhận đòi một nước cùng dân tộc hoặc đất của dân tộc do nước khác nắm, và được chia uy tín khi nước thống nhất ra đời.' },
};
export const PACT = { minYears: 5, maxYears: 25, transferShareMax: 0.2, breakRelation: 40, breakInfamy: 5, aiProposalChance: 0.04 } as const;

const pacts = (st: GameState) => (st.pacts ??= []);
export const pactsOf = (st: GameState, c: string) => (st.pacts ?? []).filter((p) => p.a === c || p.b === c);
/** True if a non-aggression article binds the two countries now. */
export const nonAggression = (st: GameState, x: string, y: string) => (st.pacts ?? []).some((p) => ((p.a === x && p.b === y) || (p.a === y && p.b === x)) && p.until > st.tick && p.articles.some((ar) => ar.type === 'non_aggression'));

/** Value of an article to `who` (positive: wants it). Transparent, deterministic. */
export function articleValue(st: GameState, ar: Article, who: string): number {
  const me = st.countries[who]; const other = st.countries[ar.from === who ? ar.to : ar.from];
  if (!me || !other) return -99;
  const gets = ar.to === who; const mutual = ARTICLES[ar.type].mutual;
  switch (ar.type) {
    case 'trade_privilege': return gets ? 1.5 : -1;
    case 'most_favoured_nation': return 1 + (me.laws.trade === 'free_trade' ? 0.5 : me.laws.trade === 'isolationism' ? -2 : 0);
    case 'technology_sharing': return gets ? 2 : -0.5 - (rivals(st, who, other.id) ? 3 : 0);
    case 'investment_rights': return gets ? 1 : 0.5; // FDI-01: the investor gains access and dividends; the host gains capital but remits profits
    case 'money_transfer': { const share = (ar.amount ?? 0) / Math.max(1, (gets ? me : st.countries[ar.from]).income); return gets ? share * 40 : -share * 60; }
    case 'guarantee_independence': return gets ? 3 : -1.5 + (getRel(st, who, other.id) > 50 ? 1 : 0);
    case 'defensive_pact': return mutual ? 1 + (getRel(st, who, other.id) - 30) / 30 : 0;
    case 'non_aggression': return 1 + (st.countries[other.id] && other.army.manpower > me.army.manpower ? 1 : 0);
    // MILACC-01: the receiver gains a route; the grantor risks being drawn in, unless the two are close
    case 'military_access': return gets ? 1.5 : -1.5 + (getRel(st, who, other.id) > 60 ? 1 : 0) + (allied(st, who, other.id) ? 1 : 0);
    case 'unification_support': return gets ? 3 : supportValue(st, who, ar.to);
  }
}

/**
 * FORM-03 (V3 reference: a unifier seeks a great power's backing against the powers that hold or guard its nation's
 * lands). Original rule for the giver: backing costs 1 (risk of war); it is worth 3 if a rival of the giver holds part
 * of the homeland; it costs 3 if the united nation would rival the giver in size (homeland above FORM.backerThreat of
 * the giver's population). A power without an interest in the leader's strategic region (INTEREST-01), a state of the
 * nation, a holder of the homeland, or a power already backing another leader of the nation will not back it.
 */
export function supportValue(st: GameState, giver: string, leader: string): number {
  const g = st.countries[giver], l = st.countries[leader]; if (!g || !l) return -99;
  const f = unificationOf(st, l); if (!f) return -99;
  if (supportBlocker(st, giver, leader)) return -5;
  const h = homelandOf(st, leader, f.nation);
  const rivalHolds = h.holders.some((x) => rivals(st, giver, x.id));
  const threat = h.total > FORM.backerThreat * Math.max(1, g.stats.pop);
  return -1 + (rivalHolds ? 3 : 0) - (threat ? 3 : 0);
}
/** FORM-03: why `giver` will not back `leader`'s unification at any price (null when it may). */
export function supportBlocker(st: GameState, giver: string, leader: string): 'Not leading a unification' | 'A state of the nation' | 'No interest in the region' | 'Holds lands of the nation' | 'Backs another leader' | null {
  const g = st.countries[giver], l = st.countries[leader]; const f = l ? unificationOf(st, l) : null;
  if (!g || !f) return 'Not leading a unification';
  if (coreNationOf(st, g) === f.nation) return 'A state of the nation';
  if (homelandOf(st, leader, f.nation).holders.some((x) => x.id === giver)) return 'Holds lands of the nation';
  if (backsOtherLeader(st, giver, leader, f.nation)) return 'Backs another leader';
  if (!interestedIn(st, giver, leader)) return 'No interest in the region'; // the one a power can change (INTEREST-01)
  return null;
}
/** FORM-03: the countries backing `leader`'s unification (pacts in force). */
export const unificationSupporters = (st: GameState, leader: string): string[] =>
  (st.pacts ?? []).filter((p) => p.until > st.tick).flatMap((p) => p.articles.filter((ar) => ar.type === 'unification_support' && ar.to === leader).map((ar) => ar.from)).filter((id) => st.countries[id]?.alive).sort();
function backsOtherLeader(st: GameState, giver: string, leader: string, nation: string): boolean {
  return (st.pacts ?? []).some((p) => p.until > st.tick && p.articles.some((ar) => ar.type === 'unification_support' && ar.from === giver && ar.to !== leader && !!st.countries[ar.to]?.alive && coreNationOf(st, st.countries[ar.to]) === nation));
}
/** The AI's acceptance score for a whole proposal (≥ 0 accepts). */
export function acceptance(st: GameState, from: string, to: string, articles: Article[], years: number): number {
  let s = getRel(st, from, to) / 20 - 1.5 + (rivals(st, from, to) ? -6 : 0) + (allied(st, from, to) ? 1 : 0);
  for (const ar of articles) s += articleValue(st, ar, to);
  if (owes(st, to, from)) s += OBLIG.pact; // OBLIG-01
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
    if (ar.type === 'unification_support' && st.countries[ar.to] && !unificationOf(st, st.countries[ar.to])) return 'Not leading a unification'; // FORM-03
    const k = `${ar.type}|${ARTICLES[ar.type].mutual ? '' : ar.from}`; if (seen.has(k)) return 'Duplicate article'; seen.add(k);
    if (ar.type === 'money_transfer' && !(Number.isFinite(ar.amount) && (ar.amount ?? 0) > 0 && (ar.amount ?? 0) <= Math.max(0, st.countries[ar.from].income) * PACT.transferShareMax)) return `Transfer must be at most ${PACT.transferShareMax * 100}% of the payer's income`;
  }
  if (pactsOf(st, from).some((p) => (p.a === to || p.b === to) && p.until > st.tick)) return 'A treaty with this country is already in force';
  return null;
}

/** Propose a pact; the AI decides at once (the player's own proposals to the AI). Returns null when signed. */
export function proposePact(st: GameState, from: string, to: string, articles: Article[], years: number): string | null {
  const why = validate(st, from, to, articles, years); if (why) return why;
  const inf = influenceBlocker(st, from, 'pact') ?? influenceBlocker(st, to, 'pact'); if (inf) return inf; // INFLUENCE-01
  const acc = to === st.player ? 0 : acceptance(st, from, to, articles, years);
  if (to !== st.player && acc < 0) { addRel(st, from, to, -2); return 'Refused'; }
  if (to !== st.player && owes(st, to, from)) callInIfNeeded(st, to, from, acc, OBLIG.pact); // OBLIG-01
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
  if (st.tick % 6 !== 0) return;
  // AI: friendly neighbours and partners conclude simple treaties (deterministic choice; no RNG)
  const inf = influenceTable(st); // INFLUENCE-01: both parties need room
  accessRequests(st, inf); // MILACC-01
  supportRequests(st, inf); // FORM-03
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized || c.id === st.player || pactsOf(st, c.id).length >= 3 || influenceBlocker(st, c.id, 'pact', inf)) continue;
    let best: { o: Country; arts: Article[]; v: number } | null = null;
    for (const o of Object.values(st.countries)) {
      if (!o.alive || o.decentralized || o.id === c.id || o.id === st.player || getRel(st, c.id, o.id) < 50 || pactsOf(st, o.id).some((p) => p.a === c.id || p.b === c.id) || influenceBlocker(st, o.id, 'pact', inf)) continue;
      const arts: Article[] = [{ type: 'most_favoured_nation', from: c.id, to: o.id }];
      if (c.techs.length + 5 < o.techs.length) arts.push({ type: 'technology_sharing', from: o.id, to: c.id });
      // FDI-01: a markedly richer partner's investors ask for access to the poorer economy
      // MILACC-01: access through a partner that borders a rival which c itself does not border
      if (st.rivalries.some((k) => { const [x, y] = k.split('|'); const riv = x === c.id ? y : y === c.id ? x : null; return !!riv && st.countries[riv]?.alive && sharesBorder(st, o.id, riv) && !sharesBorder(st, c.id, riv); })) arts.push({ type: 'military_access', from: o.id, to: c.id });
      if (c.productivity > 1.3 * o.productivity) arts.push({ type: 'investment_rights', from: o.id, to: c.id });
      else if (o.productivity > 1.3 * c.productivity) arts.push({ type: 'investment_rights', from: c.id, to: o.id });
      let v = Math.min(acceptance(st, c.id, o.id, arts, 10), acceptance(st, o.id, c.id, arts, 10));
      // MILACC-01: if the partner will not grant access, the treaty is proposed without that article
      if (v < 0 && arts.some((a) => a.type === 'military_access')) { arts.splice(arts.findIndex((a) => a.type === 'military_access'), 1); v = Math.min(acceptance(st, c.id, o.id, arts, 10), acceptance(st, o.id, c.id, arts, 10)); }
      if (v >= 0 && (!best || v > best.v || (v === best.v && o.id < best.o.id))) best = { o, arts, v };
    }
    if (best) { signPact(st, c.id, best.o.id, best.arts, 10, 'ai'); chargeInfluence(inf, c.id, 'pact'); chargeInfluence(inf, best.o.id, 'pact'); }
  }
}
/** MILACC-01: an AI war leader whose side has no land front asks a neutral neighbour of the enemy for military
 *  access (5 years), choosing the most willing; the neighbour accepts on the usual article values. */
function accessRequests(st: GameState, inf: ReturnType<typeof influenceTable>): void {
  for (const w of st.wars) for (const side of ['a', 'd'] as const) {
    const leader = side === 'a' ? w.attackers.leader : w.defenders.leader;
    const ours = side === 'a' ? w.attackers.members : w.defenders.members, foes = side === 'a' ? w.defenders.members : w.attackers.members;
    const c = st.countries[leader];
    if (!c?.alive || c.decentralized || c.id === st.player || influenceBlocker(st, c.id, 'pact', inf) || frontTargets(st, ours, foes, false).length) continue;
    let best: { o: string; v: number } | null = null;
    for (const o of Object.values(st.countries)) {
      if (!o.alive || o.decentralized || o.id === st.player || ours.includes(o.id) || foes.includes(o.id) || (o.overlord && o.subjectType !== 'tributary')) continue;
      if (pactsOf(st, o.id).some((p) => (p.a === c.id || p.b === c.id) && p.until > st.tick) || influenceBlocker(st, o.id, 'pact', inf)) continue;
      if (!frontTargets(st, [o.id], foes, false).length) continue; // must border the enemy
      const v = acceptance(st, c.id, o.id, [{ type: 'military_access', from: o.id, to: c.id }], 5);
      if (v >= 0 && (!best || v > best.v || (v === best.v && o.id < best.o))) best = { o: o.id, v };
    }
    if (best) { signPact(st, best.o, c.id, [{ type: 'military_access', from: best.o, to: c.id }], 5, 'ai'); chargeInfluence(inf, c.id, 'pact'); chargeInfluence(inf, best.o, 'pact'); }
  }
}
/** FORM-03 (Sandbox; the record drives AI unifications in Historical Mode): an AI leader of a unification not yet
 *  achieved, without a backer, asks a great power to back it for 10 years. Offers are settled from the most willing
 *  pair down, so a power picks the leader it favours most and backs only one leader of a nation. */
function supportRequests(st: GameState, inf: ReturnType<typeof influenceTable>): void {
  if (st.mode !== 'sandbox') return;
  const gps = greatPowers(st); const offers: { c: string; o: string; v: number }[] = [];
  const ask = (c: string, o: string): Article[] => [{ type: 'unification_support', from: o, to: c }];
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized || c.id === st.player || unificationSupporters(st, c.id).length || influenceBlocker(st, c.id, 'pact', inf)) continue;
    const f = unificationOf(st, c); if (!f || formedBy(st, f)) continue;
    for (const o of gps) {
      if (o === c.id || o === st.player || !st.countries[o]?.alive || influenceBlocker(st, o, 'pact', inf)) continue;
      if (pactsOf(st, o).some((p) => (p.a === c.id || p.b === c.id) && p.until > st.tick)) continue;
      const v = acceptance(st, c.id, o, ask(c.id, o), 10);
      if (v >= 0) offers.push({ c: c.id, o, v });
    }
  }
  offers.sort((x, y) => y.v - x.v || x.c.localeCompare(y.c) || x.o.localeCompare(y.o));
  const done = new Set<string>();
  for (const x of offers) {
    if (done.has(x.c) || influenceBlocker(st, x.c, 'pact', inf) || influenceBlocker(st, x.o, 'pact', inf) || acceptance(st, x.c, x.o, ask(x.c, x.o), 10) < 0) continue;
    signPact(st, x.o, x.c, ask(x.c, x.o), 10, 'ai'); chargeInfluence(inf, x.c, 'pact'); chargeInfluence(inf, x.o, 'pact'); done.add(x.c);
  }
}
export const clampYears = (y: number) => clamp(Math.round(y), PACT.minYears, PACT.maxYears);
