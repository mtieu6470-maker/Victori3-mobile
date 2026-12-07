// DIPLO-PLAY-01: diplomatic plays — a staged crisis before a war of conquest (V3 mechanics reference; original
// rules and numbers). Design input: docs/research/design/CG53_DIPLOMATIC_PLAY_SPEC_INPUT.md; design record:
// docs/design/DIPLOMATIC_PLAYS_VI.md.
//
// Lifecycle (monthly cadence, like the war resolver): opening (sides form from treaties) → maneuvering (both leaders
// sway third parties with promised war goals; uncommitted states lean in by their own interests) → countdown
// (sides locked) → war. At any point after the opening a leader may back down: the target concedes the PRIMARY
// demand (enforced without a war; secondary demands are not), or the initiator withdraws (prestige loss).
import { confederationOf } from './blocs';
import { unificationDemand, unifyBlocker } from './formation';
import { nationVi } from '../data/nationsVi';
import { releasableNations } from './independence';
import { hasInterest, strategicRegionOf } from './interests';
import { OBLIG, giftCost, giftMoney, grantObligation, owes, spendObligation } from './obligations';
import { clamp, addRel, count, getRel, log, newId, relKey } from '../core';
import { data } from '../data/db';
import type { GameState, WarGoal } from '../types';
import { armyStrength, atWar, enforceGoal } from './military';
import { allied, declareWar, greatPowers, powerScore, rivals, warInfamy, warSides } from './diplomacy';
import { sharesBorder } from './politics';
import { ATTITUDES, attitude } from './attitudes';
import { nonAggression, unificationSupporters } from './pacts';

export type PlayPhase = 'opening' | 'maneuvering' | 'countdown';
export interface SwayOffer { to: string; side: 'a' | 'd'; goal: WarGoal; tick: number }
export interface DiplomaticPlay {
  id: string; name: string;
  initiator: string; target: string;
  /** goals[0] is the primary demand (enforced on a back-down); the rest are secondary (war only). */
  goals: WarGoal[];
  /** Committed participants (leaders first). */
  attackers: string[]; defenders: string[];
  phase: PlayPhase; phaseEnd: number; start: number;
  /** 0–100: 100 = war. */
  escalation: number;
  /** Accepted sway deals (the promised goal joins the war's goals; paid only if that side wins). */
  sways: SwayOffer[];
  infamy: number;
  kind: 'conquest' | 'colonial';
}

/** Design parameters (months, ratios). Original tuning, see the design record. */
export const PLAY = {
  openingMonths: 1, maneuveringMonths: 2, countdownMonths: 1,
  /** Target concedes when the other side is this many times stronger (scaled by the demand's severity). */
  concedeRatio: { conquer: 2.2, annex_region: 2.2, subjugate: 3.2, force_open_market: 1.6, humiliate: 1.3, treaty_port: 1.8, reparations: 1.7, regime_change: 3.5, make_protectorate: 3, make_dominion: 3, make_tributary: 2.2, transfer_subject: 2.4, liberate_subject: 2.4, liberate_nation: 2.6, unify_state: 3, cut_down_to_size: 2.5, ban_slavery: 2, contain_threat: 2 } as Record<string, number>,
  /** Initiator withdraws when its side has less than this share of the other side's strength. */
  withdrawRatio: 0.8,
  /** A third party commits when its interest plus the offer's value passes this threshold. */
  swayThreshold: 0.9, leanThreshold: 1.6,
  /** Value of a promised region (per region, capped) and of a humiliation goal. */
  regionValue: 0.9, humiliateValue: 0.35,
  prestige: { concede: 12, win: 8, withdraw: 10 },
  maxSwaysPerMonth: 1,
} as const;

const plays = (st: GameState) => (st.plays ??= []);
export const playOf = (st: GameState, id: string) => (st.plays ?? []).find((p) => p.id === id);
/** The play a country takes part in, if any. */
export const playOfCountry = (st: GameState, c: string) => (st.plays ?? []).find((p) => p.attackers.includes(c) || p.defenders.includes(c));
export const inPlay = (st: GameState, c: string) => !!playOfCountry(st, c);
const sideStr = (st: GameState, ids: string[]) => ids.reduce((s, x) => s + (st.countries[x]?.alive ? armyStrength(st, st.countries[x]) : 0), 0);
export const playStrength = (st: GameState, p: DiplomaticPlay) => ({ a: sideStr(st, p.attackers), d: sideStr(st, p.defenders) });

/** Starts a play (replaces an immediate declaration of war). Returns the play, or a reason. */
export function startPlay(st: GameState, initiator: string, target: string, goals: WarGoal[], kind: 'conquest' | 'colonial' = 'conquest'): DiplomaticPlay | string {
  const a = st.countries[initiator], t = st.countries[target];
  if (!a?.alive || !t?.alive || initiator === target) return 'Invalid countries';
  if (!goals.length) return 'No demand';
  // WARGOAL-LIB: a nation can be liberated only from regions the target holds
  if (goals.some((g) => g.type === 'liberate_nation' && (!g.nation || !releasableNations(st, g.target).some((x) => x.nation === g.nation)))) return 'No such nation to liberate';
  // CONFED-01: an AI member of a recorded confederation may not make war on a fellow member
  if (initiator !== st.player && confederationOf(st, initiator, target)) return 'Confederation members may not make war on each other';
  // FORM-02: only the leader of a unification may demand a whole state of its nation
  if (goals.some((g) => g.type === 'unify_state' && unifyBlocker(st, g.by, g.target))) return 'Not a unification target';
  if (inPlay(st, initiator)) return 'Already in a diplomatic play';
  if (inPlay(st, target)) return 'The target is already in a diplomatic play';
  if (st.wars.some((w) => (w.attackers.members.includes(initiator) && w.defenders.members.includes(target)) || (w.attackers.members.includes(target) && w.defenders.members.includes(initiator)))) return 'Already at war';
  for (const [x, y] of [[a, t], [t, a]] as const) if (x.truce && x.truce.with === y.id && x.truce.until > st.tick) return 'Truce in force';
  if (a.bloc && a.bloc === t.bloc && a.blocMods?.noInternalWar) return 'Same power bloc';
  if (nonAggression(st, initiator, target)) return 'Non-aggression treaty in force';
  const defLeader = t.overlord && st.countries[t.overlord]?.alive && t.subjectType !== 'tributary' ? t.overlord : target;
  const infamy = warInfamy(st, goals, target);
  a.infamy += infamy * (1 - (a.blocMods?.infamy ?? 0));
  const p: DiplomaticPlay = {
    id: newId(st, 'play'), name: `${a.name}–${t.name} crisis`, initiator, target: defLeader, goals: goals.map((g) => ({ ...g })),
    attackers: [initiator], defenders: [...new Set([defLeader, target])],
    phase: 'opening', phaseEnd: st.tick + PLAY.openingMonths, start: st.tick, escalation: 0, sways: [], infamy, kind,
  };
  plays(st).push(p);
  addRel(st, initiator, target, -25);
  log(st, { type: 'diplomacy', text: `${a.name} opens a diplomatic play against ${t.name}: ${goalText(st, goals[0])}.`, textVi: `${a.nameVi} mở khủng hoảng ngoại giao với ${t.nameVi}: ${goalTextVi(st, goals[0])}.`, actors: [initiator, target, defLeader] });
  return p;
}

/** WARGOAL-02: names of goal types (Vietnamese, English). */
export const GOAL_NAMES: Record<string, [string, string]> = {
  conquer: ['Chiếm vùng', 'Conquer state'], annex_region: ['Sáp nhập vùng', 'Annex state'], colonize: ['Thuộc địa hóa', 'Colonize'],
  subjugate: ['Biến thành chư hầu', 'Make vassal'], make_protectorate: ['Biến thành xứ bảo hộ', 'Make protectorate'], make_dominion: ['Biến thành tự trị lĩnh', 'Make dominion'], make_tributary: ['Bắt triều cống', 'Make tributary'],
  force_open_market: ['Mở cửa thị trường', 'Open market'], treaty_port: ['Cảng hiệp ước', 'Treaty port'], reparations: ['Bồi thường chiến tranh', 'War reparations'],
  regime_change: ['Thay đổi chế độ', 'Regime change'], transfer_subject: ['Chuyển chư hầu', 'Transfer subject'], liberate_subject: ['Giải phóng chư hầu', 'Liberate subject'], liberate_nation: ['Giải phóng dân tộc', 'Liberate nation'], unify_state: ['Thống nhất dân tộc (sáp nhập cả nước)', 'Unification (annex the state)'],
  cut_down_to_size: ['Hạn chế quân bị', 'Cut down to size'], ban_slavery: ['Cấm chế độ nô lệ', 'Ban slavery'], contain_threat: ['Kiềm chế mối đe dọa', 'Contain threat'],
  humiliate: ['Làm nhục', 'Humiliate'], independence: ['Độc lập', 'Independence'], overthrow: ['Lật đổ', 'Overthrow'],
};
export function goalText(st: GameState, g: WarGoal): string {
  const tn = st.countries[g.target]?.name ?? g.target; const sn = g.subject ? st.countries[g.subject]?.name ?? g.subject : '';
  const n = GOAL_NAMES[g.type]?.[1] ?? g.type;
  if (g.nation) return `${n}: ${g.nation} (${tn})`;
  return g.regions?.length ? `${n}: ${g.regions.join(', ')}` : sn ? `${n}: ${sn}` : `${n} (${tn})`;
}
export function goalTextVi(st: GameState, g: WarGoal): string {
  const tn = st.countries[g.target]?.nameVi ?? g.target; const sn = g.subject ? st.countries[g.subject]?.nameVi ?? g.subject : '';
  const rn = (id: string) => data().region.get(id)?.name ?? id;
  const n = GOAL_NAMES[g.type]?.[0] ?? g.type;
  if (g.nation) return `${n}: ${nationVi(g.nation)} (${tn})`;
  return g.regions?.length ? `${n}: ${g.regions.map(rn).join(', ')}` : sn ? `${n}: ${sn}` : `${n} (${tn})`;
}

/** A leader backs down. The target concedes the primary demand; the initiator withdraws. */
export function backDown(st: GameState, playId: string, who: string): string | null {
  const p = playOf(st, playId); if (!p) return 'No such crisis';
  if (who !== p.initiator && who !== p.target) return 'Only a crisis leader can back down';
  if (p.phase === 'opening') return 'Wait until the opening moves are over';
  resolve(st, p, who === p.target ? 'concede' : 'withdraw');
  return null;
}

function resolve(st: GameState, p: DiplomaticPlay, how: 'concede' | 'withdraw' | 'cancel'): void {
  st.plays = plays(st).filter((x) => x !== p);
  const a = st.countries[p.initiator], t = st.countries[p.target];
  if (how === 'cancel' || !a || !t) return;
  if (how === 'concede') {
    // only the primary demand is enforced on a back-down (CG-53 §3)
    enforceGoal(st, p.name, p.attackers, p.goals[0], true);
    a.prestige += PLAY.prestige.win; t.prestige -= PLAY.prestige.concede;
    addRel(st, p.initiator, p.target, -20);
    log(st, { type: 'diplomacy', text: `${t.name} backs down and accepts ${a.name}'s demand: ${goalText(st, p.goals[0])}.`, textVi: `${t.nameVi} nhượng bộ và chấp nhận yêu cầu của ${a.nameVi}: ${goalTextVi(st, p.goals[0])}.`, actors: [p.target, p.initiator] });
  } else {
    a.prestige -= PLAY.prestige.withdraw; t.prestige += PLAY.prestige.win / 2;
    log(st, { type: 'diplomacy', text: `${a.name} backs down in the crisis with ${t.name}.`, textVi: `${a.nameVi} lùi bước trong khủng hoảng với ${t.nameVi}.`, actors: [p.initiator, p.target] });
  }
  // the initiator does not start another crisis at once
  a.ai.cooldowns.war = st.tick + 24;
}

/** A third party commits to a side (player command, or an AI that leans in). */
export function joinPlay(st: GameState, playId: string, who: string, side: 'a' | 'd', goal?: WarGoal): string | null {
  const p = playOf(st, playId); if (!p) return 'No such crisis';
  if (p.phase === 'countdown') return 'Sides are locked during the countdown';
  if (p.attackers.includes(who) || p.defenders.includes(who)) return 'Already in this crisis';
  if (inPlay(st, who)) return 'Already in another crisis';
  const c = st.countries[who]; if (!c?.alive || c.decentralized) return 'Invalid country';
  // CONFED-01: an AI member of a recorded confederation may not back a side against a fellow member
  if (who !== st.player && (side === 'a' ? p.defenders : p.attackers).some((m) => confederationOf(st, who, m))) return 'Confederation members may not make war on each other';
  (side === 'a' ? p.attackers : p.defenders).push(who);
  if (goal) { p.goals.push({ ...goal }); p.sways.push({ to: who, side, goal: { ...goal }, tick: st.tick }); }
  const leader = side === 'a' ? p.initiator : p.target;
  addRel(st, who, side === 'a' ? p.target : p.initiator, -15); addRel(st, who, leader, 5);
  log(st, { type: 'diplomacy', text: `${c.name} backs ${st.countries[leader].name} in the ${p.name}${goal ? ` (promised: ${goalText(st, goal)})` : ''}.`, textVi: `${c.nameVi} đứng về phía ${st.countries[leader].nameVi} trong ${p.name}${goal ? ` (được hứa: ${goalTextVi(st, goal)})` : ''}.`, actors: [who, leader] });
  return null;
}

/** The best offer `leader` can make to `who`: a region of the opposing side bordering `who`, else a humiliation. */
export function swayOffer(st: GameState, p: DiplomaticPlay, side: 'a' | 'd', who: string): { goal: WarGoal; value: number } {
  const d = data(); const enemy = side === 'a' ? p.defenders : p.attackers;
  const enemyLeader = side === 'a' ? p.target : p.initiator;
  const taken = new Set(p.goals.flatMap((g) => g.regions ?? []));
  let best: { id: string; owner: string; pop: number } | null = null;
  // only land in the theatre of the crisis is promised (not a distant colony that happens to border `who`)
  for (const i of disputeZone(st, p, 4)) {
    const r = st.regions[i]; if (!enemy.includes(r.owner) || taken.has(r.id) || st.countries[r.owner]?.capital === r.id) continue;
    if (!d.landNeighbors[i].some((n) => st.regions[d.regionIndex.get(n)!].owner === who)) continue;
    if (!best || r.pop > best.pop) best = { id: r.id, owner: r.owner, pop: r.pop };
  }
  if (best) return { goal: { by: who, type: 'conquer', target: best.owner, regions: [best.id] }, value: PLAY.regionValue };
  return { goal: { by: who, type: 'humiliate', target: enemyLeader }, value: PLAY.humiliateValue };
}
/**
 * How willing `who` is to back `side` — its own interests, no dice, no bandwagoning on raw strength: relations with
 * both leaders, rivalries, alliances, bloc and subject ties, a threatening neighbour to contain, distance, and its
 * own wars and exhaustion. A state far from both leaders stays out unless it is a great power with a stake.
 */
export function stance(st: GameState, p: DiplomaticPlay, side: 'a' | 'd', who: string): number {
  const leader = side === 'a' ? p.initiator : p.target, enemy = side === 'a' ? p.target : p.initiator;
  const c = st.countries[who], L = st.countries[leader], E = st.countries[enemy];
  if (!c?.alive || c.decentralized || !L || !E) return -9;
  let s = getRel(st, who, leader) / 30 - getRel(st, who, enemy) / 30;
  if (rivals(st, who, enemy)) s += 1.5;
  if (rivals(st, who, leader)) s -= 1.5;
  if (allied(st, who, leader)) s += 1.5;
  if (allied(st, who, enemy)) s -= 2;
  if (c.bloc && c.bloc === L.bloc) s += 1; if (c.bloc && c.bloc === E.bloc) s -= 1;
  if (L.overlord === who || c.overlord === leader) s += 3;
  if (E.overlord === who || c.overlord === enemy) s -= 3;
  // a strong neighbour on the other side is a threat to contain
  if (sharesBorder(st, who, enemy) && powerScore(st, E) > powerScore(st, c) * 0.7) s += 0.6;
  const gp = greatPowers(st).includes(who);
  // only states near the disputed land (or great powers) have a stake; colonial borders far away do not count
  // INTEREST-01: a great power with an interest in the disputed strategic region is not a distant bystander
  if (!nearDispute(st, p, who)) s -= gp ? (hasInterest(st, who, strategicRegionOf(st.countries[p.goals[0].target]?.capital ?? '')) ? 0 : 1) : 3;
  // minor states keep out of the quarrels of much larger ones
  if (!gp && powerScore(st, c) < 0.1 * Math.min(powerScore(st, L), powerScore(st, E))) s -= 0.8;
  if (atWar(st, who)) s -= 2;
  s -= c.warExhaustion / 30;
  // DIPLO-ATT-01: attitudes towards the side's leader and its enemy
  s += ATTITUDES[attitude(st, who, leader)].sway / 2 - ATTITUDES[attitude(st, who, enemy)].sway / 2;
  return s;
}
/** A leader offers `who` a promised war goal to join its side; the AI accepts by interest + value. */
export function sway(st: GameState, playId: string, by: string, who: string): string | null {
  const p = playOf(st, playId); if (!p) return 'No such crisis';
  if (p.phase !== 'maneuvering') return 'Sway offers are made during maneuvering';
  const side = by === p.initiator ? 'a' : by === p.target ? 'd' : null; if (!side) return 'Only a crisis leader can sway';
  if (who === st.player) return 'The player decides for itself';
  const offer = swayOffer(st, p, side, who);
  // OBLIG-01: an obligation owed to the crisis leader is called in if it is needed; a sway won without one leaves the
  // leader owing the country that came over
  const debt = owes(st, who, by) ? OBLIG.sway : 0;
  const s = stance(st, p, side, who) + offer.value;
  if (s + debt < PLAY.swayThreshold) { addRel(st, by, who, -3); return 'Refused'; }
  const why = joinPlay(st, playId, who, side, offer.goal);
  if (!why) { if (s < PLAY.swayThreshold) spendObligation(st, who, by); else grantObligation(st, by, who); }
  return why;
}

/** Region indices within `steps` land steps of the disputed regions (and of the target's capital). */
export function disputeZone(st: GameState, p: DiplomaticPlay, steps = 2): Set<number> {
  const d = data();
  const seeds = [...p.goals.flatMap((g) => g.regions ?? []), st.countries[p.goals[0].target]?.capital].filter((x): x is string => !!x);
  const seen = new Set<number>(); let frontier = seeds.map((r) => d.regionIndex.get(r)).filter((i): i is number => i !== undefined);
  for (let step = 0; step <= steps; step++) {
    const next: number[] = [];
    for (const i of frontier) { if (seen.has(i)) continue; seen.add(i); for (const n of d.landNeighbors[i]) next.push(d.regionIndex.get(n)!); }
    frontier = next;
  }
  return seen;
}
/** Owns land within two land steps of a disputed region (or of the target's capital). */
export function nearDispute(st: GameState, p: DiplomaticPlay, who: string): boolean {
  for (const i of disputeZone(st, p)) if (st.regions[i].owner === who) return true;
  return false;
}

/** Countries worth courting: great powers and neighbours of either leader not yet committed. */
/**
 * OBLIG-02: whom an AI crisis leader courts this month. An obligation already owed counts towards the sway; if nobody
 * would agree, but one country would with one more obligation, a leader with money to spare buys it with a gift.
 */
export function aiSwayChoice(st: GameState, p: DiplomaticPlay, side: 'a' | 'd', leader: string, cands: string[]): { who: string; gift: boolean } | null {
  let best: { who: string; s: number } | null = null, gift: { who: string; s: number } | null = null;
  for (const who of cands) {
    if (who === st.player) continue;
    const owed = owes(st, who, leader) > 0;
    const s = stance(st, p, side, who) + swayOffer(st, p, side, who).value + (owed ? OBLIG.sway : 0);
    if (s >= PLAY.swayThreshold) { if (!best || s > best.s) best = { who, s }; }
    else if (!owed && s + OBLIG.sway >= PLAY.swayThreshold && (!gift || s > gift.s)) gift = { who, s };
  }
  if (best) return { who: best.who, gift: false };
  const l = st.countries[leader];
  if (gift && l && giftCost(st, leader) > 0 && l.treasury > OBLIG.aiGiftReserve * giftCost(st, leader)) return { who: gift.who, gift: true };
  return null;
}

export function swayCandidates(st: GameState, p: DiplomaticPlay): string[] {
  const out = new Set<string>(greatPowers(st));
  for (const c of Object.values(st.countries)) if (c.alive && !c.decentralized && (sharesBorder(st, c.id, p.initiator) || sharesBorder(st, c.id, p.target)) && nearDispute(st, p, c.id)) out.add(c.id);
  return [...out].filter((x) => st.countries[x]?.alive && !p.attackers.includes(x) && !p.defenders.includes(x) && !inPlay(st, x) && !atWar(st, x) && !st.countries[x].decentralized).sort();
}

/** AI leader decision: back down if clearly outmatched (the player decides for itself). */
function aiBackDown(st: GameState, p: DiplomaticPlay): boolean {
  const { a, d } = playStrength(st, p);
  if (p.target !== st.player) {
    const need = PLAY.concedeRatio[p.goals[0].type] ?? 2.5;
    const t = st.countries[p.target];
    const pride = 1 + clamp(t.legitimacy - 50, -40, 40) / 200;
    if (a > d * need * pride) { resolve(st, p, 'concede'); return true; }
  }
  if (p.initiator !== st.player && a < d * PLAY.withdrawRatio) { resolve(st, p, 'withdraw'); return true; }
  return false;
}

function toWar(st: GameState, p: DiplomaticPlay): void {
  st.plays = plays(st).filter((x) => x !== p);
  const a = st.countries[p.initiator];
  const before = a.infamy;
  const w = declareWar(st, p.initiator, p.goals[0].target, p.goals.filter((g) => g.by === p.initiator), p.name.replace(/ crisis$/, ' War'), p.kind);
  a.infamy = before; // infamy was paid when the play opened
  if (!w) return;
  for (const g of p.goals) if (g.by !== p.initiator && !w.goals.includes(g)) w.goals.push(g);
  // committed participants of the crisis fight (a country cannot be on both sides)
  for (const m of p.attackers) if (st.countries[m]?.alive && !w.attackers.members.includes(m) && !w.defenders.members.includes(m)) w.attackers.members.push(m);
  for (const m of p.defenders) if (st.countries[m]?.alive && !w.defenders.members.includes(m) && !w.attackers.members.includes(m)) w.defenders.members.push(m);
  for (const x of w.attackers.members) for (const y of w.defenders.members) st.relations[relKey(x, y)] = Math.min(st.relations[relKey(x, y)] ?? 0, -60);
}

/** Monthly: advance every crisis. */
export function diplomaticPlaysMonth(st: GameState): void {
  for (const p of [...(st.plays ?? [])]) {
    const a = st.countries[p.initiator], t = st.countries[p.target];
    if (!a?.alive || !t?.alive || !st.countries[p.goals[0].target]?.alive) { resolve(st, p, 'cancel'); continue; }
    p.attackers = p.attackers.filter((m) => st.countries[m]?.alive); p.defenders = p.defenders.filter((m) => st.countries[m]?.alive);
    if (p.phase === 'opening') {
      p.escalation = 20;
      if (st.tick < p.phaseEnd) continue;
      // treaty obligations: the defenders' allies and guarantors, the initiator's subjects (the war rule itself)
      const sides = warSides(st, p.initiator, p.goals[0].target, p.goals);
      for (const m of sides.attackers) if (!p.attackers.includes(m) && !p.defenders.includes(m) && !inPlay(st, m)) p.attackers.push(m);
      for (const m of sides.defenders) if (!p.defenders.includes(m) && !p.attackers.includes(m) && !inPlay(st, m)) p.defenders.push(m);
      // FORM-03: the player promised to back this unification
      if (st.player && unificationDemand(st, p.initiator, p.goals) && !p.attackers.includes(st.player) && !p.defenders.includes(st.player) && unificationSupporters(st, p.initiator).includes(st.player)) log(st, { type: 'decision', text: `${a.name}, whose unification you promised to back, opens a crisis against ${t.name}. Back it (Diplomacy › Crises)?`, textVi: `${a.nameVi}, nước bạn hứa ủng hộ thống nhất, mở khủng hoảng với ${t.nameVi}. Đứng về phía họ (Ngoại giao › Khủng hoảng)?`, actors: [st.player, p.initiator, p.target] });
      for (const m of sides.called) log(st, { type: 'decision', text: `${t.name}, your ally, is threatened by ${a.name}. Back it in the crisis (Diplomacy › Crises)?`, textVi: `${t.nameVi}, đồng minh của bạn, bị ${a.nameVi} đe dọa. Đứng về phía họ trong khủng hoảng (Ngoại giao › Khủng hoảng)?`, actors: [m, p.target, p.initiator] });
      p.phase = 'maneuvering'; p.phaseEnd = st.tick + PLAY.maneuveringMonths;
      continue;
    }
    if (p.phase === 'maneuvering') {
      p.escalation = clamp(p.escalation + 25, 0, 75);
      // AI leaders court one third party each per month; others lean in on their own interests
      const cands = swayCandidates(st, p);
      for (const [side, leader] of [['a', p.initiator], ['d', p.target]] as const) {
        if (leader === st.player) continue;
        const pick = aiSwayChoice(st, p, side, leader, cands);
        if (pick?.gift) { if (giftMoney(st, leader, pick.who)) continue; count(st, 'gift', leader); }
        if (pick) sway(st, p.id, leader, pick.who);
      }
      for (const who of swayCandidates(st, p)) {
        if (who === st.player) continue;
        const sa = stance(st, p, 'a', who), sd = stance(st, p, 'd', who);
        if (Math.max(sa, sd) >= PLAY.leanThreshold) joinPlay(st, p.id, who, sd >= sa ? 'd' : 'a');
      }
      if (aiBackDown(st, p)) continue;
      if (st.tick >= p.phaseEnd) { p.phase = 'countdown'; p.phaseEnd = st.tick + PLAY.countdownMonths; p.escalation = 80; }
      continue;
    }
    // countdown: sides locked; last chance to back down
    if (aiBackDown(st, p)) continue;
    p.escalation = clamp(p.escalation + 20, 0, 100);
    if (st.tick >= p.phaseEnd) toWar(st, p);
  }
}
