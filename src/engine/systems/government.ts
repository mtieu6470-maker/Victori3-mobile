// POL-03: government, parties, elections and coups (V3 reference: interest groups in government, parties formed by
// ideology, elections where the law allows them; original rules and numbers).
// - Government: the interest groups that rule. With elections, the winning party (and coalition partners until a
//   majority) forms it after each election; without, the ruler keeps the strongest groups that do not oppose it.
// - In government a group is a little more content; reforms its members endorse move faster, those they oppose slower.
// - Coup: an angry, strong army kept out of government may seize power (Sandbox, or the player's own country, so the
//   Historical Mode calibration of AI countries is unchanged).
import { clamp, chance, log } from '../core';
import { IGS, type Country, type GameState, type IG } from '../types';
import type { LawGroup } from '../data/dbTypes';
import { IDEOLOGIES } from './igLeaders';
import { setLaw } from './politics';
import { data } from '../data/db';
import { electParliament } from './parliament';

export interface Government {
  igs: IG[]; since: number; elections: boolean; nextElection: number; votes?: Record<string, number>; party?: string;
  /** PARL-01: seats from the last election (electoral laws only). */
  parliament?: import('./parliament').Parliament;
  /** PARL-01: tick of the player's last change to the government. */
  reshuffledAt?: number;
}

export const PARTY_OF: Record<string, string> = {
  royalist: 'conservative', traditionalist: 'conservative', conservative: 'conservative',
  liberal: 'liberal', market_liberal: 'liberal', protectionist: 'agrarian', agrarian: 'agrarian',
  republican: 'radical', reformer: 'radical', abolitionist: 'radical', feminist: 'radical', pacifist: 'radical',
  socialist: 'social_democrat', anarchist: 'social_democrat', communist: 'communist',
  nationalist: 'nationalist', jingoist: 'nationalist', bonapartist: 'nationalist', fascist: 'fascist', theocrat: 'religious', slaver: 'conservative',
};
export const PARTY_VI: Record<string, string> = {
  conservative: 'Đảng Bảo thủ', liberal: 'Đảng Tự do', agrarian: 'Đảng Nông dân', radical: 'Đảng Cấp tiến', social_democrat: 'Đảng Xã hội',
  communist: 'Đảng Cộng sản', nationalist: 'Đảng Dân tộc', fascist: 'Đảng Phát xít', religious: 'Đảng Tôn giáo',
};
/** Distribution-of-power laws under which elections are held. */
export const ELECTORAL = new Set(['census_suffrage', 'universal_male_suffrage', 'universal_suffrage']);

/** Design parameters. */
export const GOV = { termMonths: 48, approvalIn: 1.5, approvalOut: -0.5, reformPush: 0.03, coupArmyApproval: -5, coupClout: 0.15, coupChance: 0.01, majority: 0.5 } as const;

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
export const partyOfIG = (c: Country, ig: IG): string => PARTY_OF[c.igLeaders?.[ig]?.ideology ?? ''] ?? (ig === 'trade_unions' ? 'social_democrat' : ig === 'landowners' || ig === 'clergy' ? 'conservative' : ig === 'rural_folk' ? 'agrarian' : 'liberal');

/** PARL-01: vote share of each group: its clout, raised or lowered by its mood (deterministic). */
export function igVoteShares(c: Country): Record<IG, number> {
  const w = {} as Record<IG, number>; let tot = 0;
  for (const ig of IGS) { w[ig] = Math.max(0, c.igs[ig].clout * (1 + clamp(c.igs[ig].approval, -10, 10) / 25)); tot += w[ig]; }
  for (const ig of IGS) w[ig] = tot > 0 ? w[ig] / tot : 0;
  return w;
}
/** Votes per party: the sum of its groups' vote shares. */
export function electionVotes(c: Country): Record<string, number> {
  const v: Record<string, number> = {}; const w = igVoteShares(c);
  for (const ig of IGS) { const p = partyOfIG(c, ig); v[p] = (v[p] ?? 0) + w[ig]; }
  return v;
}

/** Form a government: by votes when there are elections, else around the ruler's strongest acquiescent groups. */
export function formGovernment(st: GameState, c: Country): Government {
  const elections = ELECTORAL.has(c.laws.power);
  const next = st.tick + GOV.termMonths;
  if (elections) {
    const votes = electionVotes(c);
    const parties = Object.entries(votes).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const chosen: string[] = []; let share = 0;
    for (const [p, s] of parties) { if (share >= GOV.majority) break; chosen.push(p); share += s; }
    const igs0 = IGS.filter((ig) => chosen.includes(partyOfIG(c, ig)) && c.igs[ig].clout > 0.02);
    const igs = igs0.length ? igs0 : [IGS.reduce((a, b) => (c.igs[a].clout >= c.igs[b].clout ? a : b))];
    return { igs, since: st.tick, elections, nextElection: next, votes, party: parties[0]?.[0], parliament: electParliament(st, c, igVoteShares(c), igs) };
  }
  const order = [...IGS].sort((a, b) => c.igs[b].clout - c.igs[a].clout || a.localeCompare(b));
  const igs: IG[] = []; let clout = 0;
  for (const ig of order) { if (clout >= GOV.majority || igs.length >= 3) break; if (c.igs[ig].approval < -2 && igs.length) continue; igs.push(ig); clout += c.igs[ig].clout; }
  const g: Government = { igs, since: st.tick, elections, nextElection: st.tick + 12 };
  if (c.laws.power === 'one_party_state') g.parliament = electParliament(st, c, igVoteShares(c), igs); // PARL-01b: the party congress
  return g;
}

/** Approval effect of being in or out of government. */
export const governmentBonus = (c: Country, ig: IG) => (c.government ? (c.government.igs.includes(ig) ? GOV.approvalIn : GOV.approvalOut) : 0);

/** Extra monthly reform progress: the government's members endorsing (+) or opposing (−) the change. */
export function governmentPush(c: Country, group: LawGroup, value: string, approval: (ig: IG, laws: Record<string, string>) => number): number {
  if (!c.government) return 0;
  const next = { ...c.laws, [group]: value };
  let s = 0;
  for (const ig of c.government.igs) { const d = approval(ig, next) - approval(ig, c.laws); s += Math.sign(d); }
  return clamp(s, -2, 2) * GOV.reformPush / 2;
}

/** Chance per month of a revolution (the rule in politics.ts), for the UI. */
export const revolutionRisk = (c: Country) => (c.decentralized || c.radicalism < 0.16 || c.legitimacy > 50 ? 0 : clamp((c.radicalism - 0.14) * (55 - c.legitimacy) * 0.003, 0, 1));
/** Whether the army is in a position to seize power, and the monthly chance. */
export function coupRisk(st: GameState, c: Country): number {
  const af = c.igs.armed_forces;
  if (c.decentralized || !c.government || c.government.igs.includes('armed_forces') || af.approval > GOV.coupArmyApproval || af.clout < GOV.coupClout) return 0;
  return GOV.coupChance * (1 + (GOV.coupArmyApproval - af.approval) / 5) * (c.legitimacy < 40 ? 1.5 : 1);
}

/** Monthly: elections when due, government reshuffles, coups. */
export function governmentMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized) { if (c.government) delete c.government; continue; }
    const elections = ELECTORAL.has(c.laws.power);
    if (!c.government || c.government.elections !== elections) {
      // stagger first elections across countries
      c.government = formGovernment(st, c);
      if (elections) c.government.nextElection = st.tick + 1 + (hash(c.id) % GOV.termMonths);
      continue;
    }
    if (elections && !c.government.parliament) c.government.parliament = electParliament(st, c, igVoteShares(c), c.government.igs); // PARL-01: older saves
    if (st.tick >= c.government.nextElection) {
      const before = c.government.party;
      c.government = formGovernment(st, c);
      if (elections && c.id === st.player) log(st, { type: 'politics', text: `Election in ${c.name}: ${c.government.party} leads the government.`, textVi: `Bầu cử ở ${c.nameVi}: ${partyName(st, c, c.government.party ?? '')} lãnh đạo chính phủ${before && before !== c.government.party ? ` (thay ${partyName(st, c, before)})` : ''}.`, actors: [c.id] });
    }
    const p = coupRisk(st, c);
    if (p > 0 && (st.mode === 'sandbox' || c.id === st.player) && chance(st, p)) coup(st, c);
  }
}

function coup(st: GameState, c: Country): void {
  setLaw(st, c, 'power', 'autocracy', 'coup'); setLaw(st, c, 'press', 'censorship', 'coup'); setLaw(st, c, 'internal_security', 'secret_police', 'coup');
  c.government = { igs: ['armed_forces', ...IGS.filter((ig) => ig !== 'armed_forces' && c.igs[ig].approval > 0).slice(0, 1)], since: st.tick, elections: false, nextElection: st.tick + 12 };
  c.regimeChangedAt = st.tick; c.legitimacy = clamp(c.legitimacy - 10, 0, 100); c.reform = null;
  log(st, { type: 'revolution', text: `Military coup in ${c.name}: the army seizes power.`, textVi: `Đảo chính quân sự ở ${c.nameVi}: quân đội nắm quyền.`, actors: [c.id] });
}
/** POL-02b (CG-75): the historical party of this family in this country and year, if recorded. */
export function partyName(st: GameState, c: Country, family: string): string {
  const p = (data().db.political?.parties ?? []).filter((x) => x.country === c.id && x.family === family && x.from <= st.date.y && (x.to === null || st.date.y < x.to)).sort((a, b) => b.from - a.from)[0];
  return p?.name ?? PARTY_VI[family] ?? family;
}
export const IDEOLOGY_PARTY = (ideology: string) => PARTY_VI[PARTY_OF[ideology] ?? ''] ?? IDEOLOGIES[ideology]?.vi ?? ideology;
