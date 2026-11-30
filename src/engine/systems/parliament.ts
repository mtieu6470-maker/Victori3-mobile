// PARL-01 / PARL-01b: parliament, electoral systems and votes on laws (V3 reference: parties formed by interest groups
// win seats at elections and the parliament is shown seat by seat; interest groups endorse, accept or oppose each law.
// Original rules and numbers: the readings below are our design built on those V3 parts, because the V3 wiki cannot
// be read from here).
// - Size: the cube-root law of assembly size (Taagepera 1972), seats ≈ population^(1/3), kept in [50, 700].
// - PARL-01c (ChatGPT CG-154 audit): the table now holds CG-154's sourced rows (src/engine/data/electoralHistory.ts,
//   generated); ballot and franchise are separate (a class/curia franchise is not a ballot); indirect, mixed and
//   preferential ballots and mixed upper houses exist; the votes → seats exponents are fitted to real results.
// - Electoral system (PARL-01b, owner: each country its own kind, by regime): from the historical table
//   `ELECTORAL_HISTORY` when the country and year are listed, else from its laws. Seats per party follow the system:
//   first past the post magnifies the largest party (seat share ∝ votes^n, the cube law of Kendall and Stuart 1950;
//   Taagepera's seat-product form gives n ≈ log(voters)/log(seats) ≈ 2 for 19th-century electorates, used here),
//   two-round runoffs less (votes^1.5), the single non-transferable vote a little (votes^1.2), proportional
//   representation not at all; class/curia franchises (Prussia's three classes, Austria's curiae, the Swedish estates)
//   weigh the propertied groups' votes up; in a one-party state all seats go to the ruling groups.
// - Upper house (by the table or the form of state): hereditary peers (landowners, clergy, officers), members
//   appointed by the government, or senators chosen indirectly by regional assemblies / elected (rural weight).
// - Seats are fixed at each election until the next one, even if clout moves in between.
// - Vote: a reform at 100 % under an electoral law goes to a reading. A group's members vote for if the law raises
//   the group's approval, against if it lowers it; unaffected groups follow the government whip in government (unless
//   furious, approval ≤ −5) and abstain otherwise. A majority passes a house. Owner: an opposed bill must not be
//   blocked outright — a defeated bill still passes the lower house with a small chance (3 % × its share of the
//   decided votes ÷ ½ × the number of readings so far), and an upper house yields more readily (12 %) to a bill
//   the lower house keeps sending, as the Lords did in 1832 and 1911. A defeated bill goes back to debate (50 %);
//   after five defeats it fails. Under a parliament a reform may run ten years.
// - Legitimacy: a minority government loses legitimacy, a broad majority gains a little.
// Votes apply where movements bite (Sandbox and the player's own country) so Historical Mode AI keeps its calibrated
// law timeline, as with coups (POL-03) and movements (POL-04). Chances use a hash of seed, month, country and
// reading, not the game's random stream.
import { clamp, log } from '../core';
import { IGS, type Country, type GameState, type IG } from '../types';
import type { LawGroup } from '../data/dbTypes';
import { movementsBite } from './politicalMovements';
import { ELECTORAL, partyName, partyOfIG } from './government';
import { igApproval } from './politics';
import { ELECTORAL_HISTORY } from '../data/electoralHistory';

/** PARL-01c (CG-154): how the lower house is chosen. `curial` survives only in saves from PARL-01b (now a franchise). */
export type Ballot = 'fptp' | 'two_round' | 'sntv' | 'pr' | 'indirect' | 'mixed' | 'preferential' | 'single_party' | 'curial';
export type ElectoralSystem = Ballot;
export type UpperKind = 'hereditary' | 'appointed' | 'indirect' | 'elected' | 'mixed';
export const BALLOTS: readonly Ballot[] = ['fptp', 'two_round', 'sntv', 'pr', 'indirect', 'mixed', 'preferential', 'single_party', 'curial'];
export const UPPER_KINDS: readonly UpperKind[] = ['hereditary', 'appointed', 'indirect', 'elected', 'mixed'];
export interface Chamber { total: number; seats: Partial<Record<IG, number>> }
export interface Parliament extends Chamber {
  party: Partial<Record<IG, string>>; electedAt: number;
  /** PARL-01b: the ballot the lower house was elected by (absent in saves before it: proportional). */
  system?: Ballot;
  /** PARL-02: party vote shares at the election that chose this chamber. */
  votes?: Record<string, number>;
  /** PARL-01c: a class or curia franchise weighed the propertied groups' votes. */
  franchise?: 'curial';
  /** PARL-01b: the upper house, when the country has one. */
  upper?: Chamber & { kind: UpperKind };
}
export interface ReformVote { tick: number; yes: number; no: number; abstain: number; passed: boolean; upper?: { yes: number; no: number; abstain: number; passed: boolean } }
export interface HouseTally { yes: number; no: number; abstain: number; majority: boolean; byIG: Partial<Record<IG, { seats: number; vote: 'yes' | 'no' | 'abstain' }>> }
export interface VoteTally extends HouseTally { passes: boolean; byParty: Record<string, { yes: number; no: number; abstain: number }>; upper?: HouseTally }

/** Design parameters. */
export const PARLIAMENT = {
  minSeats: 50, maxSeats: 700, upperShare: 0.5, upperMin: 30, recommit: 0.5, maxVotes: 5, deadlineMonths: 120, angryRebel: -5,
  lowerUpset: 0.03, upperYield: 0.12, maxChance: 0.6, legitPerShare: 20, legitMin: -10, legitMax: 5, reshuffleMonths: 6,
} as const;
/**
 * PARL-01c: exponent of votes → seats per ballot, fitted to CG-154's real results
 * (docs/research/parliament/CG154_ELECTION_BENCHMARKS_2026-11-30.csv; tests/parliament.test.ts checks the fit):
 * UK plurality 1835/1841 best n ≈ 1.15–1.2 (multi-member seats and uncontested seats damp the plurality bonus);
 * German runoffs 1871 + 1912 jointly best at n = 1.2 with socialists × 0.7 (parties grouped by family);
 * Belgian district PR 1900 n ≈ 1.4 and French list majority 1849 n ≈ 1.55.
 * Indirect, preferential and mixed have no benchmark yet (design values between those).
 */
export const SEAT_EXPONENT: Record<Ballot, number> = { fptp: 1.2, two_round: 1.2, sntv: 1.1, pr: 1.1, indirect: 1.5, mixed: 1.2, preferential: 1.3, curial: 1.0, single_party: 1 };
/** Under runoffs the other parties combine against the socialists in the second round (Reichstag 1871: SPD 3.2 % of
 * votes, 0.5 % of seats; 1912: 34.8 % and 27.7 %); their votes count × this in the seat formula. */
export const RUNOFF_LEFT = 0.7;
const LEFT = new Set(['social_democrat', 'communist']);
/** Weight of each group's votes under a class or curia franchise. */
const CURIA: Record<IG, number> = { landowners: 2.5, industrialists: 2.5, clergy: 1.5, intelligentsia: 1.2, petty_bourgeoisie: 1, armed_forces: 1, rural_folk: 0.4, trade_unions: 0.4 };
const PEERS: Record<IG, number> = { landowners: 4, clergy: 2, armed_forces: 1.5, industrialists: 1, intelligentsia: 0.2, petty_bourgeoisie: 0.1, rural_folk: 0.05, trade_unions: 0.02 };
const RURAL: Record<IG, number> = { landowners: 1.5, industrialists: 1, clergy: 1, intelligentsia: 1, petty_bourgeoisie: 1, armed_forces: 1, rural_folk: 1.5, trade_unions: 0.8 };

export { ELECTORAL_HISTORY } from '../data/electoralHistory';

/** The lower-house ballot, franchise and upper house of a country now (table first, else from its laws). */
export function electoralSystemOf(st: GameState, c: Country): { lower: Ballot; franchise?: 'curial'; upper: UpperKind | null; note?: string; verified?: boolean } {
  if (c.laws.power === 'one_party_state') return { lower: 'single_party', upper: null };
  const y = st.date.y;
  // a single-list period in the table applies only when the country's own laws are those of a one-party state
  const h = ELECTORAL_HISTORY.find((e) => e.country === c.id && e.from <= y && y < e.to && e.lower !== 'single_party');
  if (h) return { lower: h.lower, ...(h.franchise ? { franchise: h.franchise } : {}), upper: h.upper, note: h.note, verified: h.verified };
  const universal = c.laws.power === 'universal_suffrage' || c.laws.power === 'universal_male_suffrage';
  const lower: Ballot = y >= 1919 && universal ? 'pr' : 'two_round';
  const upper: UpperKind | null = c.laws.governance === 'monarchy' ? (c.laws.power === 'census_suffrage' || c.laws.power === 'oligarchy' ? 'hereditary' : 'appointed') : c.laws.governance === 'theocracy' ? 'appointed' : 'indirect';
  return { lower, upper };
}

/**
 * PARL-02 (owner: votes need not be detailed, only adjustable and not against history): weight of each group's vote
 * in seat elections under each distribution-of-power law — who could vote and whose patronage carried seats (after
 * 1832 the British county and small-borough seats still followed the landed interest). Governments are still formed
 * from `electionVotes` (POL-03), so Historical Mode law timelines are unchanged. Design values, tuned so that Britain
 * 1836 opens near its 1835 result (Conservatives ~42 % of seats); edit here, or per country in ELECTORATE_COUNTRY.
 */
export const ELECTORATE: Record<string, Partial<Record<IG, number>>> = {
  census_suffrage: { landowners: 2.2, clergy: 1.2, industrialists: 0.6, intelligentsia: 0.8, petty_bourgeoisie: 1, armed_forces: 0.5, rural_folk: 1, trade_unions: 0.2 },
  universal_male_suffrage: { landowners: 1.3, clergy: 1.1, armed_forces: 0.5 },
  universal_suffrage: { armed_forces: 0.5 },
};
/**
 * Per-country multipliers for a period [from, to) on top of ELECTORATE, where the general weights would give a chamber
 * against the historical record (owner: AI countries follow history; adjust freely otherwise). Design values.
 */
export const ELECTORATE_COUNTRY: { country: string; from: number; to: number; w: Partial<Record<IG, number>>; why: string }[] = [
  { country: 'FRA', from: 1830, to: 1848, w: { landowners: 0.6 }, why: 'July Monarchy: an Orleanist government majority of about 53 % (1837), not a landed landslide' },
  { country: 'SPA', from: 1836, to: 1844, w: { landowners: 0.3, clergy: 0.4, petty_bourgeoisie: 1.8, intelligentsia: 1.8 }, why: 'Progressives win after the La Granja mutiny (1836); Espartero era' },
  { country: 'BRA', from: 1831, to: 1837, w: { landowners: 0.2, clergy: 0.3 }, why: 'Regency: moderate liberals hold the Chamber until the Regresso (1837)' },
  { country: 'NOR', from: 1833, to: 1884, w: { rural_folk: 18 }, why: 'farmers\' Storting from 1833 (bondestortinget)' },
];
/** Vote shares that elect the chamber: the groups' vote shares × the electorate weights, normalised. */
export function seatVoteShares(c: Country, shares: Partial<Record<IG, number>>, year = 0): Partial<Record<IG, number>> {
  const w = ELECTORATE[c.laws.power] ?? {}; const o = ELECTORATE_COUNTRY.find((e) => e.country === c.id && e.from <= year && year < e.to)?.w ?? {};
  const v: Partial<Record<IG, number>> = {}; let t = 0;
  for (const ig of IGS) { v[ig] = Math.max(0, shares[ig] ?? 0) * (w[ig] ?? 1) * (o[ig] ?? 1); t += v[ig]!; }
  if (t > 0) for (const ig of IGS) v[ig] = v[ig]! / t;
  return v;
}

/** Cube-root law: seats ≈ population^(1/3) (UK 1836, about 25 M people → about 290 seats). */
export const parliamentSize = (pop: number) => clamp(Math.round(Math.cbrt(Math.max(0, pop))), PARLIAMENT.minSeats, PARLIAMENT.maxSeats);

/** Seats by largest remainder over keys in the given order (ties by that order). */
function apportionKeys<K extends string>(order: readonly K[], w: Partial<Record<K, number>>, total: number): Partial<Record<K, number>> {
  const sum = order.reduce((s, k) => s + Math.max(0, w[k] ?? 0), 0);
  const seats: Partial<Record<K, number>> = {};
  if (sum <= 0 || total <= 0) return seats;
  const rem: [K, number][] = []; let given = 0;
  for (const k of order) { const q = (Math.max(0, w[k] ?? 0) / sum) * total; const f = Math.floor(q); if (f > 0) seats[k] = f; given += f; rem.push([k, q - f]); }
  rem.sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]));
  for (let i = 0; i < total - given; i++) { const k = rem[i % rem.length][0]; seats[k] = (seats[k] ?? 0) + 1; }
  return seats;
}
/** Seats by largest remainder from vote shares (ties broken by the interest-group order). */
export const apportion = (shares: Partial<Record<IG, number>>, total: number) => apportionKeys(IGS, shares, total);

/** Seats per party from party votes under a ballot: ∝ votes^n, socialists discounted under runoffs. */
export function seatsFromVotes(sys: Ballot, votes: Record<string, number>, total: number): Record<string, number> {
  const parties = Object.keys(votes).sort(); const k = SEAT_EXPONENT[sys] ?? 1; const tw: Record<string, number> = {};
  for (const p of parties) tw[p] = Math.pow(Math.max(0, votes[p]) * (sys === 'two_round' && LEFT.has(p) ? RUNOFF_LEFT : 1), k);
  return apportionKeys(parties, tw, total) as Record<string, number>;
}

/** Lower-house seats per group: parties get seats from their votes under the ballot, then share them by votes. */
export function lowerSeats(sys: Ballot, shares: Partial<Record<IG, number>>, partyOf: Partial<Record<IG, string>>, govIGs: readonly IG[], clout: (ig: IG) => number, total: number, franchise?: 'curial'): Partial<Record<IG, number>> {
  const curial = franchise === 'curial' || sys === 'curial';
  const w: Partial<Record<IG, number>> = {};
  for (const ig of IGS) w[ig] = sys === 'single_party' ? (govIGs.includes(ig) ? clout(ig) : 0) : Math.max(0, shares[ig] ?? 0) * (curial ? CURIA[ig] : 1);
  const votes: Record<string, number> = {};
  for (const ig of IGS) { const p = partyOf[ig] ?? 'none'; votes[p] = (votes[p] ?? 0) + (w[ig] ?? 0); }
  const ps = seatsFromVotes(sys, votes, total);
  const seats: Partial<Record<IG, number>> = {};
  for (const p of Object.keys(votes).sort()) {
    const members = IGS.filter((ig) => (partyOf[ig] ?? 'none') === p);
    const s = apportionKeys(members, w, ps[p] ?? 0);
    for (const ig of members) if (s[ig]) seats[ig] = s[ig];
  }
  return seats;
}

/** Upper-house seats per group for its kind. */
export function upperSeats(kind: UpperKind, shares: Partial<Record<IG, number>>, govIGs: readonly IG[], clout: (ig: IG) => number, total: number): Partial<Record<IG, number>> {
  const w: Partial<Record<IG, number>> = {};
  const peers = (ig: IG) => clout(ig) * PEERS[ig], rural = (ig: IG) => Math.max(0, shares[ig] ?? 0) * RURAL[ig];
  const sum = (f: (ig: IG) => number) => IGS.reduce((a, ig) => a + f(ig), 0) || 1;
  const sp = sum(peers), sr = sum(rural);
  // mixed (CG-154: Lords with bishops and life peers, Herrenhaus, House of Peers, State Council): half peers and
  // appointees, half chosen by elected bodies
  for (const ig of IGS) w[ig] = kind === 'hereditary' ? peers(ig) : kind === 'appointed' ? clout(ig) * (govIGs.includes(ig) ? 3 : 1) : kind === 'mixed' ? 0.5 * peers(ig) / sp + 0.5 * rural(ig) / sr : rural(ig);
  return apportion(w, total);
}

/** A parliament elected from these vote shares under the country's system. */
export function electParliament(st: GameState, c: Country, groupShares: Partial<Record<IG, number>>, govIGs: readonly IG[] = []): Parliament {
  const total = parliamentSize(c.stats.pop);
  const shares = seatVoteShares(c, groupShares, st.date.y); // PARL-02
  const party: Partial<Record<IG, string>> = {};
  for (const ig of IGS) party[ig] = partyOfIG(c, ig);
  const sys = electoralSystemOf(st, c); const clout = (ig: IG) => c.igs[ig].clout;
  const p: Parliament = { total, seats: lowerSeats(sys.lower, shares, party, govIGs, clout, total, sys.franchise), party, electedAt: st.tick, system: sys.lower };
  if (sys.franchise) p.franchise = sys.franchise;
  if (sys.lower !== 'single_party') { const v: Record<string, number> = {}; for (const ig of IGS) { const pt = party[ig]!; v[pt] = (v[pt] ?? 0) + (shares[ig] ?? 0); } p.votes = v; } // PARL-02: the vote that elected it
  if (sys.upper) { const ut = Math.max(PARLIAMENT.upperMin, Math.round(total * PARLIAMENT.upperShare)); p.upper = { kind: sys.upper, total: ut, seats: upperSeats(sys.upper, shares, govIGs, clout, ut) }; }
  return p;
}

/** Whether bills go to a parliamentary vote in this country. */
export const parliamentBites = (st: GameState, c: Country) => movementsBite(st, c) && !!c.government?.elections && !!c.government.parliament && ELECTORAL.has(c.laws.power);

function houseTally(c: Country, seats: Partial<Record<IG, number>>, next: Record<string, string>): HouseTally {
  const t: HouseTally = { yes: 0, no: 0, abstain: 0, majority: false, byIG: {} };
  for (const ig of IGS) {
    const n = seats[ig] ?? 0; if (n <= 0) continue;
    const d = igApproval(c, ig, next as Country['laws']) - igApproval(c, ig);
    const inGov = c.government!.igs.includes(ig);
    const vote: 'yes' | 'no' | 'abstain' = d > 0 ? 'yes' : d < 0 ? 'no' : inGov && c.igs[ig].approval > PARLIAMENT.angryRebel ? 'yes' : 'abstain';
    t[vote] += n; t.byIG[ig] = { seats: n, vote };
  }
  t.majority = t.yes > t.no || t.yes + t.no === 0;
  return t;
}

/** How each group's members in both houses would vote on changing `group` to `value` today. */
export function parliamentVote(c: Country, group: LawGroup, value: string): VoteTally | null {
  const p = c.government?.parliament; if (!p) return null;
  const next = { ...c.laws, [group]: value };
  const low = houseTally(c, p.seats, next);
  const t: VoteTally = { ...low, passes: low.majority, byParty: {} };
  for (const [ig, v] of Object.entries(low.byIG) as [IG, { seats: number; vote: 'yes' | 'no' | 'abstain' }][]) {
    const party = p.party[ig] ?? partyOfIG(c, ig);
    const b = t.byParty[party] ?? (t.byParty[party] = { yes: 0, no: 0, abstain: 0 });
    b[v.vote] += v.seats;
  }
  if (p.upper) { t.upper = houseTally(c, p.upper.seats, next); t.passes &&= t.upper.majority; }
  return t;
}

/** Chance that a house without a majority still passes the bill at this reading. */
const upset = (h: HouseTally, base: number, readings: number) => (h.majority ? 1 : clamp(base * (h.yes / Math.max(1, h.yes + h.no) / 0.5) * (1 + readings), 0, PARLIAMENT.maxChance));
/** Chance the bill passes both houses at a reading after `readings` earlier defeats. */
export function passChance(t: VoteTally, readings: number): number {
  return upset(t, PARLIAMENT.lowerUpset, readings) * (t.upper ? upset(t.upper, PARLIAMENT.upperYield, readings) : 1);
}
/** Deterministic roll in [0, 1) from seed, month, country and reading (no game random stream). */
export function readingRoll(seed: number, tick: number, id: string, salt: number): number {
  let h = (2166136261 ^ seed) >>> 0;
  for (const ch of `${tick}|${id}|${salt}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 15; h = Math.imul(h, 2246822507) >>> 0; h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Share of lower-house seats held by the groups in government (0..1). */
export function governmentSeatShare(c: Country): number {
  const p = c.government?.parliament; if (!p || p.total <= 0) return 0;
  return c.government!.igs.reduce((s, ig) => s + (p.seats[ig] ?? 0), 0) / p.total;
}

/** Legitimacy from the government's seats (0 where there is no parliament vote). */
export const parliamentLegitimacy = (st: GameState, c: Country) => (parliamentBites(st, c) ? clamp((governmentSeatShare(c) - 0.5) * PARLIAMENT.legitPerShare, PARLIAMENT.legitMin, PARLIAMENT.legitMax) : 0);
/** Months a reform may run before it lapses (longer when it must pass a parliament). */
export const reformDeadline = (st: GameState, c: Country) => (parliamentBites(st, c) ? PARLIAMENT.deadlineMonths : 48);

/** A reading of the reform in progress. Returns 'passed', 'recommitted' (back to debate) or 'failed'. */
export function finalReading(st: GameState, c: Country): 'passed' | 'recommitted' | 'failed' {
  const r = c.reform!; const n = r.votes ?? 0;
  const v = parliamentVote(c, r.group, r.value)!;
  const lowOk = v.majority || readingRoll(st.seed, st.tick, c.id, n * 2) < upset(v, PARLIAMENT.lowerUpset, n);
  const upOk = !v.upper || (lowOk && (v.upper.majority || readingRoll(st.seed, st.tick, c.id, n * 2 + 1) < upset(v.upper, PARLIAMENT.upperYield, n)));
  const passed = lowOk && upOk;
  r.lastVote = { tick: st.tick, yes: v.yes, no: v.no, abstain: v.abstain, passed: lowOk };
  if (v.upper && lowOk) r.lastVote.upper = { yes: v.upper.yes, no: v.upper.no, abstain: v.upper.abstain, passed: upOk };
  const nums = (h: { yes: number; no: number; abstain: number }) => `${h.yes} thuận, ${h.no} chống, ${h.abstain} trắng`;
  const numsEn = (h: { yes: number; no: number; abstain: number }) => `${h.yes} for, ${h.no} against, ${h.abstain} abstaining`;
  const say = (vi: string, en: string) => log(st, { type: 'politics', text: `${c.name} parliament: ${en} (lower house ${numsEn(v)}${v.upper && lowOk ? `; upper house ${numsEn(v.upper)}` : ''}).`, textVi: `Nghị viện ${c.nameVi}: ${vi} (hạ viện ${nums(v)}${v.upper && lowOk ? `; thượng viện ${nums(v.upper)}` : ''}).`, actors: [c.id] });
  if (passed) { say(`thông qua luật ${r.value}${v.passes ? '' : ' dù đa số phản đối'}`, `the ${r.value} bill passes${v.passes ? '' : ' against the majority'}`); return 'passed'; }
  r.votes = n + 1;
  const where = lowOk ? 'thượng viện bác' : 'hạ viện bác'; const whereEn = lowOk ? 'the upper house rejects' : 'the lower house rejects';
  if (r.votes >= PARLIAMENT.maxVotes) { say(`${where} dự luật ${r.value} lần thứ ${r.votes}, cải cách thất bại`, `${whereEn} the ${r.value} bill for the ${r.votes}th time; the reform fails`); return 'failed'; }
  r.progress = PARLIAMENT.recommit;
  say(`${where} dự luật ${r.value}, gửi lại để tranh luận (${r.votes}/${PARLIAMENT.maxVotes})`, `${whereEn} the ${r.value} bill; it goes back to debate`);
  return 'recommitted';
}

/** Player: add a group to the government or drop one (at least one stays; one change every few months). */
export function reshuffleGovernment(st: GameState, c: Country, ig: IG, add: boolean): string | null {
  const g = c.government; if (!g) return 'No government';
  if (g.reshuffledAt !== undefined && st.tick - g.reshuffledAt < PARLIAMENT.reshuffleMonths) return 'The government was reshuffled recently';
  if (add) {
    if (g.igs.includes(ig)) return 'Already in government';
    if (c.igs[ig].clout <= 0.02) return 'This group has too little clout';
    g.igs = IGS.filter((x) => x === ig || g.igs.includes(x));
  } else {
    if (!g.igs.includes(ig)) return 'Not in government';
    if (g.igs.length <= 1) return 'The government needs at least one group';
    g.igs = g.igs.filter((x) => x !== ig);
  }
  g.reshuffledAt = st.tick;
  log(st, { type: 'politics', text: `${c.name}: the government ${add ? 'takes in' : 'drops'} ${ig}.`, textVi: `${c.nameVi}: chính phủ ${add ? 'mời' : 'loại'} ${ig} ${add ? 'vào' : 'khỏi'} nội các.`, actors: [c.id] });
  return null;
}

/** Party seat totals for display, largest first. */
export function partySeats(st: GameState, c: Country): { party: string; name: string; seats: number; inGov: boolean }[] {
  const p = c.government?.parliament; if (!p) return [];
  const m = new Map<string, { seats: number; inGov: boolean }>();
  for (const ig of IGS) {
    const s = p.seats[ig] ?? 0; if (s <= 0) continue;
    const party = p.party[ig] ?? partyOfIG(c, ig);
    const e = m.get(party) ?? { seats: 0, inGov: false };
    e.seats += s; e.inGov ||= c.government!.igs.includes(ig); m.set(party, e);
  }
  return [...m.entries()].map(([party, e]) => ({ party, name: partyName(st, c, party), ...e })).sort((a, b) => b.seats - a.seats || a.party.localeCompare(b.party));
}
