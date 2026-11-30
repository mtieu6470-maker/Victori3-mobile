// PARL-01: parliament and votes on laws (V3 reference: parties formed by interest groups win seats at elections and
// the parliament is shown seat by seat; interest groups endorse, accept or oppose each law. Original rules and numbers:
// the final-reading vote below is our design built on those V3 parts, because the V3 wiki cannot be read here).
// - Size: the cube-root law of assembly size (Taagepera 1972), seats ≈ population^(1/3), kept in [50, 700].
// - Seats: at each election every interest group's vote share (POL-03 `igVoteShares`) becomes seats by largest
//   remainder; they stay fixed until the next election, even if clout moves in between.
// - Vote: when a reform reaches 100 % under an electoral law, the bill goes to a final vote. A group's members vote
//   for it if the law raises the group's approval, against if it lowers it; groups unaffected follow the
//   government whip when in government and abstain otherwise; a furious governing group (approval ≤ −5) abstains.
//   More ayes than noes passes the law. A failed vote sends the bill back (progress 60 %); a second failure kills it.
// - Legitimacy: a minority government loses legitimacy, a broad majority gains a little.
// Applies where movements bite (Sandbox and the player's own country) so Historical Mode AI keeps its calibrated law
// timeline, as with coups (POL-03) and movements (POL-04). Deterministic, no random draws.
import { clamp, log } from '../core';
import { IGS, type Country, type GameState, type IG } from '../types';
import type { LawGroup } from '../data/dbTypes';
import { movementsBite } from './politicalMovements';
import { partyName, partyOfIG } from './government';
import { igApproval } from './politics';

export interface Parliament { total: number; seats: Partial<Record<IG, number>>; party: Partial<Record<IG, string>>; electedAt: number }
export interface ReformVote { tick: number; yes: number; no: number; abstain: number; passed: boolean }
export interface VoteTally { yes: number; no: number; abstain: number; passes: boolean; byIG: Partial<Record<IG, { seats: number; vote: 'yes' | 'no' | 'abstain' }>>; byParty: Record<string, { yes: number; no: number; abstain: number }> }

/** Design parameters. */
export const PARLIAMENT = { minSeats: 50, maxSeats: 700, recommit: 0.6, maxVotes: 2, angryRebel: -5, legitPerShare: 20, legitMin: -10, legitMax: 5, reshuffleMonths: 6 } as const;

/** Cube-root law: seats ≈ population^(1/3) (UK 1836, about 25 M people → about 290 seats). */
export const parliamentSize = (pop: number) => clamp(Math.round(Math.cbrt(Math.max(0, pop))), PARLIAMENT.minSeats, PARLIAMENT.maxSeats);

/** Seats by largest remainder from vote shares (ties broken by the interest-group order). */
export function apportion(shares: Partial<Record<IG, number>>, total: number): Partial<Record<IG, number>> {
  const sum = IGS.reduce((s, ig) => s + Math.max(0, shares[ig] ?? 0), 0);
  const seats: Partial<Record<IG, number>> = {};
  if (sum <= 0) return seats;
  const rem: [IG, number][] = []; let given = 0;
  for (const ig of IGS) { const q = (Math.max(0, shares[ig] ?? 0) / sum) * total; const f = Math.floor(q); if (f > 0) seats[ig] = f; given += f; rem.push([ig, q - f]); }
  rem.sort((a, b) => b[1] - a[1] || IGS.indexOf(a[0]) - IGS.indexOf(b[0]));
  for (let i = 0; i < total - given; i++) { const ig = rem[i % rem.length][0]; seats[ig] = (seats[ig] ?? 0) + 1; }
  return seats;
}

/** A parliament elected from these vote shares. */
export function electParliament(st: GameState, c: Country, shares: Partial<Record<IG, number>>): Parliament {
  const total = parliamentSize(c.stats.pop);
  const party: Partial<Record<IG, string>> = {};
  for (const ig of IGS) party[ig] = partyOfIG(c, ig);
  return { total, seats: apportion(shares, total), party, electedAt: st.tick };
}

/** Whether bills go to a parliamentary vote in this country. */
export const parliamentBites = (st: GameState, c: Country) => movementsBite(st, c) && !!c.government?.elections && !!c.government.parliament;

/** How each group's members would vote on changing `group` to `value` today, and the result. */
export function parliamentVote(c: Country, group: LawGroup, value: string): VoteTally | null {
  const p = c.government?.parliament; if (!p) return null;
  const next = { ...c.laws, [group]: value };
  const t: VoteTally = { yes: 0, no: 0, abstain: 0, passes: false, byIG: {}, byParty: {} };
  for (const ig of IGS) {
    const seats = p.seats[ig] ?? 0; if (seats <= 0) continue;
    const d = igApproval(c, ig, next) - igApproval(c, ig);
    const inGov = c.government!.igs.includes(ig);
    const vote: 'yes' | 'no' | 'abstain' = d > 0 ? 'yes' : d < 0 ? 'no' : inGov && c.igs[ig].approval > PARLIAMENT.angryRebel ? 'yes' : 'abstain';
    t[vote] += seats; t.byIG[ig] = { seats, vote };
    const party = p.party[ig] ?? partyOfIG(c, ig);
    const b = t.byParty[party] ?? (t.byParty[party] = { yes: 0, no: 0, abstain: 0 });
    b[vote] += seats;
  }
  t.passes = t.yes > t.no;
  return t;
}

/** Share of seats held by the groups in government (0..1). */
export function governmentSeatShare(c: Country): number {
  const p = c.government?.parliament; if (!p || p.total <= 0) return 0;
  return c.government!.igs.reduce((s, ig) => s + (p.seats[ig] ?? 0), 0) / p.total;
}

/** Legitimacy from the government's seats (0 where there is no parliament vote). */
export const parliamentLegitimacy = (st: GameState, c: Country) => (parliamentBites(st, c) ? clamp((governmentSeatShare(c) - 0.5) * PARLIAMENT.legitPerShare, PARLIAMENT.legitMin, PARLIAMENT.legitMax) : 0);

/**
 * The final vote on the reform in progress. Returns 'passed', 'recommitted' (sent back for more debate) or 'failed'.
 * The caller enacts or fails the reform.
 */
export function finalReading(st: GameState, c: Country): 'passed' | 'recommitted' | 'failed' {
  const r = c.reform!;
  const v = parliamentVote(c, r.group, r.value)!;
  r.lastVote = { tick: st.tick, yes: v.yes, no: v.no, abstain: v.abstain, passed: v.passes };
  const say = (vi: string, en: string) => log(st, { type: 'politics', text: `${c.name} parliament: ${en} (${v.yes} for, ${v.no} against, ${v.abstain} abstaining).`, textVi: `Nghị viện ${c.nameVi}: ${vi} (${v.yes} thuận, ${v.no} chống, ${v.abstain} trắng).`, actors: [c.id] });
  if (v.passes) { say(`thông qua luật ${r.value}`, `the ${r.value} bill passes`); return 'passed'; }
  r.votes = (r.votes ?? 0) + 1;
  if (r.votes >= PARLIAMENT.maxVotes) { say(`bác dự luật ${r.value} lần cuối`, `the ${r.value} bill is defeated for good`); return 'failed'; }
  r.progress = PARLIAMENT.recommit;
  say(`bác dự luật ${r.value}, gửi lại để tranh luận`, `the ${r.value} bill is defeated and sent back`);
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
