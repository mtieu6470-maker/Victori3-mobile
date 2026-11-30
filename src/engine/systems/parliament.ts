// PARL-01 / PARL-01b: parliament, electoral systems and votes on laws (V3 reference: parties formed by interest groups
// win seats at elections and the parliament is shown seat by seat; interest groups endorse, accept or oppose each law.
// Original rules and numbers: the readings below are our design built on those V3 parts, because the V3 wiki cannot
// be read from here).
// - Size: the cube-root law of assembly size (Taagepera 1972), seats ≈ population^(1/3), kept in [50, 700].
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

export type ElectoralSystem = 'fptp' | 'two_round' | 'sntv' | 'pr' | 'curial' | 'single_party';
export type UpperKind = 'hereditary' | 'appointed' | 'indirect' | 'elected';
export interface Chamber { total: number; seats: Partial<Record<IG, number>> }
export interface Parliament extends Chamber {
  party: Partial<Record<IG, string>>; electedAt: number;
  /** PARL-01b: the electoral system the lower house was elected by (absent in saves before it: proportional). */
  system?: ElectoralSystem;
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
/** Exponent of votes → seats per system (plurality magnifies the largest party; 1 = proportional). */
export const SEAT_EXPONENT: Record<ElectoralSystem, number> = { fptp: 2, two_round: 1.5, sntv: 1.2, pr: 1, curial: 1, single_party: 1 };
/** Weight of each group's votes under a class or curia franchise. */
const CURIA: Record<IG, number> = { landowners: 2.5, industrialists: 2.5, clergy: 1.5, intelligentsia: 1.2, petty_bourgeoisie: 1, armed_forces: 1, rural_folk: 0.4, trade_unions: 0.4 };
const PEERS: Record<IG, number> = { landowners: 4, clergy: 2, armed_forces: 1.5, industrialists: 1, intelligentsia: 0.2, petty_bourgeoisie: 0.1, rural_folk: 0.05, trade_unions: 0.02 };
const RURAL: Record<IG, number> = { landowners: 1.5, industrialists: 1, clergy: 1, intelligentsia: 1, petty_bourgeoisie: 1, armed_forces: 1, rural_folk: 1.5, trade_unions: 0.8 };

/**
 * PARL-01b: electoral systems and upper houses by country and period, [from, to). From general reference works
 * (Nohlen & Stöver, Elections in Europe: A Data Handbook, 2010; Colomer ed., Handbook of Electoral System Choice,
 * 2004; Nohlen ed., Elections in the Americas, 2005; Elections in Asia and the Pacific, 2001), written from Claude's
 * knowledge of them and not yet checked line by line against the books (ChatGPT task CG-154, AI_MESSAGE_BOARD MSG-155).
 * Simplifications: multi-member plurality and list-majority systems count as `fptp` / `two_round`; indirect
 * elections without class weighting as `two_round`.
 */
export const ELECTORAL_HISTORY: { country: string; from: number; to: number; lower: ElectoralSystem; upper: UpperKind | null; note: string }[] = [
  { country: 'GBR', from: 1800, to: 2100, lower: 'fptp', upper: 'hereditary', note: 'Commons by plurality; House of Lords' },
  { country: 'USA', from: 1789, to: 1913, lower: 'fptp', upper: 'indirect', note: 'House by plurality; Senate chosen by state legislatures' },
  { country: 'USA', from: 1913, to: 2100, lower: 'fptp', upper: 'elected', note: '17th Amendment: Senate elected, two per state' },
  { country: 'FRA', from: 1830, to: 1848, lower: 'two_round', upper: 'appointed', note: 'July Monarchy census suffrage; life peers from 1831' },
  { country: 'FRA', from: 1848, to: 1852, lower: 'two_round', upper: null, note: 'Second Republic: list majority by département, one chamber' },
  { country: 'FRA', from: 1852, to: 1871, lower: 'two_round', upper: 'appointed', note: 'Second Empire: single-member runoffs; appointed Senate' },
  { country: 'FRA', from: 1871, to: 1919, lower: 'two_round', upper: 'indirect', note: 'Third Republic; Senate indirectly elected from 1875' },
  { country: 'FRA', from: 1919, to: 1928, lower: 'pr', upper: 'indirect', note: 'mixed list system of 1919' },
  { country: 'FRA', from: 1928, to: 1945, lower: 'two_round', upper: 'indirect', note: 'return to single-member runoffs' },
  { country: 'FRA', from: 1945, to: 1958, lower: 'pr', upper: 'indirect', note: 'Fourth Republic lists' },
  { country: 'FRA', from: 1958, to: 2100, lower: 'two_round', upper: 'indirect', note: 'Fifth Republic' },
  { country: 'BEL', from: 1831, to: 1899, lower: 'two_round', upper: 'elected', note: 'majority in multi-member districts' },
  { country: 'BEL', from: 1899, to: 2100, lower: 'pr', upper: 'elected', note: 'first national list PR (D\'Hondt)' },
  { country: 'NED', from: 1848, to: 1918, lower: 'two_round', upper: 'indirect', note: 'district runoffs; First Chamber chosen by the provinces' },
  { country: 'NED', from: 1918, to: 2100, lower: 'pr', upper: 'indirect', note: 'national list PR' },
  { country: 'PRU', from: 1849, to: 1919, lower: 'curial', upper: 'hereditary', note: 'three-class franchise; Herrenhaus' },
  { country: 'GER', from: 1871, to: 1919, lower: 'two_round', upper: 'appointed', note: 'Reichstag runoffs; Bundesrat of state delegates' },
  { country: 'GER', from: 1919, to: 2100, lower: 'pr', upper: 'appointed', note: 'Weimar lists; Reichsrat / Bundesrat of the states' },
  { country: 'SWE', from: 1800, to: 1866, lower: 'curial', upper: null, note: 'Riksdag of the four Estates' },
  { country: 'SWE', from: 1866, to: 1909, lower: 'fptp', upper: 'indirect', note: 'bicameral Riksdag; First Chamber chosen by county councils' },
  { country: 'SWE', from: 1909, to: 2100, lower: 'pr', upper: 'indirect', note: 'PR from the 1909 reform' },
  { country: 'NOR', from: 1814, to: 1921, lower: 'two_round', upper: null, note: 'indirect, then single-member runoffs from 1906' },
  { country: 'NOR', from: 1921, to: 2100, lower: 'pr', upper: null, note: 'list PR' },
  { country: 'DEN', from: 1849, to: 1918, lower: 'fptp', upper: 'indirect', note: 'Folketing by plurality; Landsting' },
  { country: 'DEN', from: 1918, to: 1953, lower: 'pr', upper: 'indirect', note: 'PR' },
  { country: 'DEN', from: 1953, to: 2100, lower: 'pr', upper: null, note: 'unicameral' },
  { country: 'SWI', from: 1848, to: 1919, lower: 'two_round', upper: 'indirect', note: 'majority in multi-member districts; Council of States' },
  { country: 'SWI', from: 1919, to: 2100, lower: 'pr', upper: 'elected', note: 'list PR' },
  { country: 'SAR', from: 1848, to: 1862, lower: 'two_round', upper: 'appointed', note: 'Statuto Albertino; appointed Senate' },
  { country: 'ITA', from: 1861, to: 1919, lower: 'two_round', upper: 'appointed', note: 'single-member runoffs; appointed Senate' },
  { country: 'ITA', from: 1919, to: 1924, lower: 'pr', upper: 'appointed', note: 'list PR' },
  { country: 'ITA', from: 1946, to: 2100, lower: 'pr', upper: 'elected', note: 'Republic' },
  { country: 'SPA', from: 1834, to: 1923, lower: 'fptp', upper: 'appointed', note: 'plurality; Senate partly appointed' },
  { country: 'SPA', from: 1931, to: 1937, lower: 'fptp', upper: null, note: 'Second Republic: majority-bonus lists, one chamber' },
  { country: 'SPA', from: 1977, to: 2100, lower: 'pr', upper: 'elected', note: 'list PR' },
  { country: 'POR', from: 1834, to: 1911, lower: 'fptp', upper: 'hereditary', note: 'Chamber of Peers' },
  { country: 'POR', from: 1911, to: 1926, lower: 'fptp', upper: 'indirect', note: 'First Republic' },
  { country: 'AUS', from: 1861, to: 1907, lower: 'curial', upper: 'hereditary', note: 'Reichsrat curiae; Herrenhaus' },
  { country: 'AUS', from: 1907, to: 1919, lower: 'two_round', upper: 'hereditary', note: 'universal male suffrage, runoffs' },
  { country: 'JAP', from: 1890, to: 1900, lower: 'fptp', upper: 'hereditary', note: 'Imperial Diet; House of Peers' },
  { country: 'JAP', from: 1900, to: 1947, lower: 'sntv', upper: 'hereditary', note: 'single non-transferable vote' },
  { country: 'JAP', from: 1947, to: 2100, lower: 'sntv', upper: 'elected', note: 'post-war Diet' },
  { country: 'BRA', from: 1824, to: 1889, lower: 'two_round', upper: 'appointed', note: 'indirect elections; life senators' },
  { country: 'BRA', from: 1889, to: 1930, lower: 'fptp', upper: 'elected', note: 'First Republic' },
  { country: 'GRE', from: 1844, to: 1926, lower: 'fptp', upper: null, note: 'plurality; Senate only 1844–64' },
  { country: 'RUS', from: 1906, to: 1918, lower: 'curial', upper: 'appointed', note: 'State Duma curiae; State Council half appointed' },
  { country: 'TUR', from: 1876, to: 1923, lower: 'two_round', upper: 'appointed', note: 'indirect elections; appointed Senate' },
  { country: 'CAN', from: 1867, to: 2100, lower: 'fptp', upper: 'appointed', note: 'Commons by plurality; appointed Senate' },
  { country: 'MEX', from: 1824, to: 2100, lower: 'fptp', upper: 'indirect', note: 'plurality; Senate of the states' },
  { country: 'ARG', from: 1853, to: 2100, lower: 'fptp', upper: 'indirect', note: 'plurality / incomplete list; Senate of the provinces' },
  { country: 'CHL', from: 1833, to: 1925, lower: 'fptp', upper: 'elected', note: 'plurality, cumulative vote from 1874' },
  { country: 'CHL', from: 1925, to: 2100, lower: 'pr', upper: 'elected', note: 'D\'Hondt lists' },
];

/** The lower-house system and upper house of a country now (table first, else from its laws). */
export function electoralSystemOf(st: GameState, c: Country): { lower: ElectoralSystem; upper: UpperKind | null; note?: string } {
  if (c.laws.power === 'one_party_state') return { lower: 'single_party', upper: null };
  const y = st.date.y;
  const h = ELECTORAL_HISTORY.find((e) => e.country === c.id && e.from <= y && y < e.to);
  if (h) return { lower: h.lower, upper: h.upper, note: h.note };
  const universal = c.laws.power === 'universal_suffrage' || c.laws.power === 'universal_male_suffrage';
  const lower: ElectoralSystem = y >= 1919 && universal ? 'pr' : 'two_round';
  const upper: UpperKind | null = c.laws.governance === 'monarchy' ? (c.laws.power === 'census_suffrage' || c.laws.power === 'oligarchy' ? 'hereditary' : 'appointed') : c.laws.governance === 'theocracy' ? 'appointed' : 'indirect';
  return { lower, upper };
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

/** Lower-house seats per group under an electoral system: parties get seats ∝ votes^k, then share them by votes. */
export function lowerSeats(sys: ElectoralSystem, shares: Partial<Record<IG, number>>, partyOf: Partial<Record<IG, string>>, govIGs: readonly IG[], clout: (ig: IG) => number, total: number): Partial<Record<IG, number>> {
  const w: Partial<Record<IG, number>> = {};
  for (const ig of IGS) w[ig] = sys === 'single_party' ? (govIGs.includes(ig) ? clout(ig) : 0) : Math.max(0, shares[ig] ?? 0) * (sys === 'curial' ? CURIA[ig] : 1);
  const parties = [...new Set(IGS.map((ig) => partyOf[ig] ?? 'none'))].sort();
  const votes: Record<string, number> = {};
  for (const ig of IGS) { const p = partyOf[ig] ?? 'none'; votes[p] = (votes[p] ?? 0) + (w[ig] ?? 0); }
  const k = SEAT_EXPONENT[sys]; const tw: Record<string, number> = {};
  for (const p of parties) tw[p] = Math.pow(votes[p], k);
  const ps = apportionKeys(parties, tw, total);
  const seats: Partial<Record<IG, number>> = {};
  for (const p of parties) {
    const members = IGS.filter((ig) => (partyOf[ig] ?? 'none') === p);
    const s = apportionKeys(members, w, ps[p] ?? 0);
    for (const ig of members) if (s[ig]) seats[ig] = s[ig];
  }
  return seats;
}

/** Upper-house seats per group for its kind. */
export function upperSeats(kind: UpperKind, shares: Partial<Record<IG, number>>, govIGs: readonly IG[], clout: (ig: IG) => number, total: number): Partial<Record<IG, number>> {
  const w: Partial<Record<IG, number>> = {};
  for (const ig of IGS) w[ig] = kind === 'hereditary' ? clout(ig) * PEERS[ig] : kind === 'appointed' ? clout(ig) * (govIGs.includes(ig) ? 3 : 1) : Math.max(0, shares[ig] ?? 0) * RURAL[ig];
  return apportion(w, total);
}

/** A parliament elected from these vote shares under the country's system. */
export function electParliament(st: GameState, c: Country, shares: Partial<Record<IG, number>>, govIGs: readonly IG[] = []): Parliament {
  const total = parliamentSize(c.stats.pop);
  const party: Partial<Record<IG, string>> = {};
  for (const ig of IGS) party[ig] = partyOfIG(c, ig);
  const sys = electoralSystemOf(st, c); const clout = (ig: IG) => c.igs[ig].clout;
  const p: Parliament = { total, seats: lowerSeats(sys.lower, shares, party, govIGs, clout, total), party, electedAt: st.tick, system: sys.lower };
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
