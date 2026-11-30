// PARL-01b: interest-group ideologies (V3 reference: every interest group holds ideologies, and each ideology takes a
// stance on every law of a group — strongly endorse, endorse, neutral, oppose, strongly oppose; a group's approval of
// a law is the sum of its ideologies' stances, and its leader adds the leader's own ideology).
// Original names. The group's law preferences (`IG_PREFS`, unchanged) are split by theme into three ideologies per
// group — the state, the economy, society — so the stances add up exactly to the preferences the simulation already
// uses: approvals, reform support, votes and the Historical Mode calibration do not change. The leader's ideology
// (POL-02 `IDEOLOGIES`) is shown the same way.
import { IGS, type Country, type IG } from '../types';
import { LAW_GROUPS, type LawGroup } from '../data/dbTypes';
import { REFORMABLE_LAWS } from '../laws';
import { IG_PREFS } from './politics';
import { IDEOLOGIES } from './igLeaders';

export type Theme = 'state' | 'economy' | 'society';
export const THEME_GROUPS: Record<Theme, LawGroup[]> = {
  state: ['power', 'governance', 'press', 'internal_security', 'policing', 'bureaucracy', 'army', 'citizenship', 'migration'],
  economy: ['economy', 'trade', 'labor', 'taxation', 'colonization'],
  society: ['church', 'education', 'welfare', 'health', 'women', 'children'],
};
/** The law group of a law value (the first group listing it). */
export function groupOfLaw(v: string): LawGroup | null {
  for (const g of LAW_GROUPS) if ((REFORMABLE_LAWS[g] ?? []).includes(v)) return g;
  return null;
}
const themeOf = (v: string): Theme => { const g = groupOfLaw(v); return g && THEME_GROUPS.economy.includes(g) ? 'economy' : g && THEME_GROUPS.society.includes(g) ? 'society' : 'state'; };

const NAMES: Record<IG, Record<Theme, [string, string]>> = {
  landowners: { state: ['Gia trưởng', 'Paternalist'], economy: ['Bảo vệ điền sản', 'Landed interest'], society: ['Truyền thống', 'Traditional'] },
  industrialists: { state: ['Trật tự tư sản', 'Bourgeois order'], economy: ['Tự do kinh doanh', 'Free enterprise'], society: ['Tiến bộ thực dụng', 'Pragmatic progress'] },
  intelligentsia: { state: ['Tự do chính trị', 'Political liberty'], economy: ['Cải cách kinh tế', 'Economic reform'], society: ['Khai sáng thế tục', 'Secular enlightenment'] },
  petty_bourgeoisie: { state: ['Trật tự', 'Order'], economy: ['Bảo hộ', 'Protectionist'], society: ['Đạo đức gia đình', 'Family morals'] },
  clergy: { state: ['Trung thành với ngai vàng', 'Throne and altar'], economy: ['Bác ái', 'Charity'], society: ['Mộ đạo', 'Pious'] },
  armed_forces: { state: ['Ái quốc', 'Patriotic'], economy: ['Tự cường', 'Self-strengthening'], society: ['Kỷ luật', 'Martial'] },
  rural_folk: { state: ['Bình dân', 'Populist'], economy: ['Nông nghiệp', 'Agrarian'], society: ['Cộng đồng làng', 'Village community'] },
  trade_unions: { state: ['Dân chủ', 'Democratic'], economy: ['Lao động', 'Labour'], society: ['Phúc lợi xã hội', 'Social welfare'] },
};

export interface IgIdeology { id: string; ig: IG; theme: Theme; vi: string; en: string; stance: Record<string, number> }
/** Ideologies of each group; their stances add up to the group's law preferences. */
export const IG_IDEOLOGIES: Record<IG, IgIdeology[]> = Object.fromEntries(IGS.map((ig) => {
  const by: Record<Theme, Record<string, number>> = { state: {}, economy: {}, society: {} };
  for (const [law, v] of Object.entries(IG_PREFS[ig])) if (v) by[themeOf(law)][law] = v;
  const list = (['state', 'economy', 'society'] as Theme[]).filter((t) => Object.keys(by[t]).length).map((t) => ({ id: `${ig}_${t}`, ig, theme: t, vi: NAMES[ig][t][0], en: NAMES[ig][t][1], stance: by[t] }));
  return [ig, list];
})) as Record<IG, IgIdeology[]>;

export type StanceLevel = 'strongly_endorse' | 'endorse' | 'neutral' | 'oppose' | 'strongly_oppose';
export const stanceLevel = (v: number): StanceLevel => (v >= 2 ? 'strongly_endorse' : v > 0 ? 'endorse' : v <= -2 ? 'strongly_oppose' : v < 0 ? 'oppose' : 'neutral');
export const STANCE_VI: Record<StanceLevel, string> = { strongly_endorse: 'Rất ủng hộ', endorse: 'Ủng hộ', neutral: 'Trung lập với', oppose: 'Phản đối', strongly_oppose: 'Rất phản đối' };

/** An ideology's stance on every law of each group it cares about (V3 tooltip layout), groups in the usual order. */
export function stanceTable(stance: Record<string, number>): { group: LawGroup; levels: Partial<Record<StanceLevel, string[]>> }[] {
  const out: { group: LawGroup; levels: Partial<Record<StanceLevel, string[]>> }[] = [];
  for (const g of LAW_GROUPS) {
    const laws = REFORMABLE_LAWS[g] ?? [];
    if (!laws.some((l) => stance[l])) continue;
    const levels: Partial<Record<StanceLevel, string[]>> = {};
    for (const l of laws) (levels[stanceLevel(stance[l] ?? 0)] ??= []).push(l);
    out.push({ group: g, levels });
  }
  return out;
}

/** The leader's ideology as an ideology record, if the group has a leader. */
export function leaderIdeology(c: Country, ig: IG): { id: string; vi: string; en: string; stance: Record<string, number> } | null {
  const id = c.igLeaders?.[ig]?.ideology; const d = id ? IDEOLOGIES[id] : undefined;
  return id && d ? { id, vi: d.vi, en: d.en, stance: d.stance } : null;
}
