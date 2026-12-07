// DECREE-01: authority and state decrees (V3 reference: authority comes from the power structure and is spent on decrees
// issued for a single state, such as promoting national values, violent suppression or a campaign to attract
// migrants). Original rules: authority capacity is derived from the laws and the home-affairs institution (no saved
// state); each decree costs a fixed amount; decrees beyond the capacity lapse, newest first.
import { rulerAuthority } from './rulers';
import { data } from '../data/db';
import { log } from '../core';
import { IGS, type Country, type GameState, type IG, type Region } from '../types';
import { hash } from './commanders';
import { assimilationRate } from './assimilation';

export type DecreeType = 'promote_national_values' | 'violent_suppression' | 'greener_grass';
export interface Decree { region: string; type: DecreeType; since: number }

/** Name, effect note and design parameters of each decree. */
export const DECREES: Record<DecreeType, { vi: string; en: string; note: string }> = {
  promote_national_values: { vi: 'Đề cao giá trị dân tộc', en: 'Promote National Values', note: 'Đồng hóa ×2, cải đạo ×1,5 trong vùng.' },
  violent_suppression: { vi: 'Đàn áp bạo lực', en: 'Violent Suppression', note: 'Cực đoan −8 điểm, mức sống −0,02 trong vùng.' },
  greener_grass: { vi: 'Chiến dịch đất hứa', en: 'Greener Grass Campaign', note: 'Sức hút nhập cư của cả nước +20%; người nhập cư đến vùng này.' },
};
export const DECREE = { cost: 50, base: 100, assimilation: 2, conversion: 1.5, radical: 0.08, sol: 0.02, attraction: 0.2, aiRadicalOn: 0.35, aiRadicalOff: 0.15 } as const;

/** Authority from the power structure (design parameters). */
const AUTH_LAW: Record<string, number> = {
  autocracy: 100, theocracy: 75, one_party_state: 100, oligarchy: 50, census_suffrage: 25,
  monarchy: 25, secret_police: 50, national_guard: 25, appointed_bureaucrats: 25,
};
export function authorityOf(c: Country): number {
  let a = DECREE.base;
  for (const v of Object.values(c.laws as Record<string, string>)) a += AUTH_LAW[v] ?? 0;
  return a + 10 * (c.institutions?.home_affairs ?? 0) + rulerAuthority(c); // RULER-01
}
/**
 * IGACT-01 (V3 reference: authority is also spent to bolster or suppress interest groups). Original numbers: a bolstered
 * group gains clout and is a little happier; a suppressed group loses clout and resents it. Each action holds IGACT.cost
 * authority while in force.
 */
export const IGACT = { cost: 50, bolster: 1.3, suppress: 0.7, bolsterApproval: 1, suppressApproval: -3 } as const;
export type IgAction = 'bolster' | 'suppress';
export const IGACT_VI: Record<IgAction, string> = { bolster: 'Củng cố', suppress: 'Đàn áp' };
const igActionCount = (c: Country) => Object.keys(c.igActions ?? {}).length;
export const authorityUsed = (c: Country) => (c.decrees?.length ?? 0) * DECREE.cost + igActionCount(c) * IGACT.cost;
export const igCloutFactor = (c: Country, g: IG): number => c.igActions?.[g] === 'bolster' ? IGACT.bolster : c.igActions?.[g] === 'suppress' ? IGACT.suppress : 1;
export const igActionApproval = (c: Country, g: IG): number => c.igActions?.[g] === 'bolster' ? IGACT.bolsterApproval : c.igActions?.[g] === 'suppress' ? IGACT.suppressApproval : 0;
/** Set or lift (action null) an interest-group action; returns why it cannot be done, or null. */
export function setIgAction(c: Country, g: IG, action: IgAction | null): string | null {
  if (!(IGS as readonly string[]).includes(g)) return 'Unknown interest group';
  if (action === null) { if (c.igActions) { delete c.igActions[g]; if (!Object.keys(c.igActions).length) delete c.igActions; } return null; }
  if (action !== 'bolster' && action !== 'suppress') return 'Unknown action';
  if (c.decentralized) return 'A decentralized nation has no authority';
  if (c.igActions?.[g] === action) return 'Already in force';
  const extra = c.igActions?.[g] ? 0 : IGACT.cost;
  if (authorityUsed(c) + extra > authorityOf(c)) return 'Not enough authority';
  (c.igActions ??= {})[g] = action;
  return null;
}
export const hasDecree = (c: Country | undefined, region: string, type: DecreeType) => !!c?.decrees?.some((d) => d.region === region && d.type === type);

/** Why `c` cannot issue `type` in `region` now (null if it can). */
export function decreeBlock(st: GameState, c: Country, region: string, type: DecreeType): string | null {
  if (!DECREES[type]) return 'Unknown decree';
  const i = data().regionIndex.get(region); const r = i === undefined ? undefined : st.regions[i];
  if (!r || r.owner !== c.id) return 'Not our region';
  if (c.decentralized) return 'A decentralized nation has no decrees';
  if (hasDecree(c, region, type)) return 'Already in force';
  if (authorityUsed(c) + DECREE.cost > authorityOf(c)) return 'Not enough authority';
  return null;
}

export function issueDecree(st: GameState, c: Country, region: string, type: DecreeType): string | null {
  const why = decreeBlock(st, c, region, type);
  if (why) return why;
  (c.decrees ??= []).push({ region, type, since: st.tick });
  return null;
}
export function revokeDecree(c: Country, region: string, type: DecreeType): void {
  if (!c.decrees) return;
  c.decrees = c.decrees.filter((d) => !(d.region === region && d.type === type));
  if (!c.decrees.length) delete c.decrees;
}

/** Monthly: drop decrees in lost regions and beyond capacity; AI issues and revokes decrees once a year (staggered by country). */
export function decreesMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive) { delete c.decrees; delete c.igActions; continue; }
    if (c.decrees) {
      c.decrees = c.decrees.filter((d) => { const i = data().regionIndex.get(d.region); return i !== undefined && st.regions[i].owner === c.id; });
      while (c.decrees.length && authorityUsed(c) > authorityOf(c)) {
        const d = c.decrees.pop()!;
        if (c.id === st.player) log(st, { type: 'politics', text: `${c.name}: the decree ${DECREES[d.type].en} lapses for lack of authority.`, textVi: `${c.nameVi}: sắc lệnh ${DECREES[d.type].vi} hết hiệu lực vì thiếu quyền lực.`, actors: [c.id] });
      }
      if (!c.decrees.length) delete c.decrees;
    }
    // IGACT-01: interest-group actions lapse after the decrees when authority falls short
    while (c.igActions && authorityUsed(c) > authorityOf(c)) {
      const g = Object.keys(c.igActions).sort().pop() as IG; const a = c.igActions[g]!; setIgAction(c, g, null);
      if (c.id === st.player) log(st, { type: 'politics', text: `${c.name}: the ${a} action on an interest group lapses for lack of authority.`, textVi: `${c.nameVi}: lệnh ${IGACT_VI[a].toLowerCase()} nhóm lợi ích hết hiệu lực vì thiếu quyền lực.`, actors: [c.id] });
    }
    if (c.id !== st.player && !c.decentralized && (st.tick + hash(`${c.id}|decree`)) % 12 === 0) aiDecrees(st, c);
  }
}

function aiDecrees(st: GameState, c: Country): void {
  const regs = st.regions.filter((r) => r.owner === c.id);
  // lift suppression where calm has returned
  for (const d of [...(c.decrees ?? [])]) if (d.type === 'violent_suppression') { const r = regs.find((x) => x.id === d.region); if (!r || r.radical < DECREE.aiRadicalOff) revokeDecree(c, d.region, d.type); }
  const worst = [...regs].sort((a, b) => b.radical * b.pop - a.radical * a.pop || a.id.localeCompare(b.id))[0];
  if (worst && worst.radical > DECREE.aiRadicalOn) issueDecree(st, c, worst.id, 'violent_suppression');
  const foreign = regs.filter((r) => assimilationRate(st, c, r, r.culture) > 0 && !hasDecree(c, r.id, 'promote_national_values')).sort((a, b) => b.pop - a.pop || a.id.localeCompare(b.id))[0];
  // national values take at most half the authority, keeping room for suppression
  if (foreign && authorityUsed(c) + DECREE.cost <= authorityOf(c) / 2) issueDecree(st, c, foreign.id, 'promote_national_values');
}

/** Region helpers for the systems that apply the effects. */
export const suppressed = (st: GameState, r: Region) => hasDecree(st.countries[r.owner], r.id, 'violent_suppression');
export const promoted = (st: GameState, r: Region) => hasDecree(st.countries[r.owner], r.id, 'promote_national_values');
