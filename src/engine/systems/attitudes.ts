// DIPLO-ATT-01: AI diplomatic attitudes (V3 reference: each AI country holds an attitude towards every other —
// genial, cooperative, protective, conciliatory, wary, domineering, antagonistic, belligerent, disinterested — that
// colours how it answers proposals). Original rules: the attitude is derived each time from the present relationship
// (relations, rivalry, alliance, subjects, wars, embargoes, relative power, borders, infamy), so it needs no saved
// state and stays deterministic.
import { interestedIn } from './interests';
import { getRel } from '../core';
import type { GameState } from '../types';
import { allied, powerScore, rivals, infamyTier } from './diplomacy';
import { sharesBorder } from './politics';

export type Attitude = 'belligerent' | 'antagonistic' | 'domineering' | 'wary' | 'disinterested' | 'conciliatory' | 'cooperative' | 'protective' | 'genial';

/** Name, and effect on alliance acceptance and on taking a side in a crisis (added to the AI's own score). */
export const ATTITUDES: Record<Attitude, { vi: string; en: string; ally: number; sway: number; note: string }> = {
  belligerent: { vi: 'Hiếu chiến', en: 'Belligerent', ally: -30, sway: -2, note: 'đang giao chiến hoặc cấm vận nhau' },
  antagonistic: { vi: 'Thù địch', en: 'Antagonistic', ally: -10, sway: -1.5, note: 'đối thủ hoặc quan hệ rất xấu' },
  domineering: { vi: 'Áp đặt', en: 'Domineering', ally: -2, sway: -0.5, note: 'mạnh hơn hẳn, coi nước kia là vùng ảnh hưởng' },
  wary: { vi: 'Cảnh giác', en: 'Wary', ally: -1, sway: -0.5, note: 'láng giềng mạnh hoặc tai tiếng' },
  disinterested: { vi: 'Thờ ơ', en: 'Disinterested', ally: -1, sway: -0.3, note: 'xa xôi, ít quyền lợi chung' },
  conciliatory: { vi: 'Hòa hoãn', en: 'Conciliatory', ally: 1, sway: 0.3, note: 'yếu hơn, muốn giữ hòa khí' },
  cooperative: { vi: 'Hợp tác', en: 'Cooperative', ally: 1.5, sway: 0.5, note: 'quan hệ tốt' },
  protective: { vi: 'Bảo hộ', en: 'Protective', ally: 2, sway: 1, note: 'tông chủ, người bảo lãnh hoặc đồng minh mạnh hơn' },
  genial: { vi: 'Thân thiện', en: 'Genial', ally: 3, sway: 1, note: 'đồng minh, quan hệ rất tốt' },
};

/** The attitude of `who` towards `to`. */
export function attitude(st: GameState, who: string, to: string): Attitude {
  const a = st.countries[who], b = st.countries[to];
  if (!a?.alive || !b?.alive || who === to) return 'disinterested';
  const atWar = st.wars.some((w) => (w.attackers.members.includes(who) && w.defenders.members.includes(to)) || (w.defenders.members.includes(who) && w.attackers.members.includes(to)));
  const embargo = (st.embargoes ?? []).some((e) => (e.by === who && e.target === to) || (e.by === to && e.target === who));
  if (atWar || embargo) return 'belligerent';
  const rel = getRel(st, who, to);
  if (rivals(st, who, to) || rel <= -50) return 'antagonistic';
  const pa = powerScore(st, a), pb = powerScore(st, b);
  const ally = allied(st, who, to);
  const guarantor = st.treaties.some((t) => t.type === 'guarantee' && t.members[0] === who && t.members[1] === to);
  if (b.overlord === who || guarantor || (ally && pa > 1.5 * pb)) return 'protective';
  if (ally || rel >= 60) return 'genial';
  const border = sharesBorder(st, who, to);
  if (border && pa > 3 * pb && rel < 20) return 'domineering';
  if ((border && pb > 1.5 * pa && rel < 30) || ['notorious', 'pariah'].includes(infamyTier(b))) return 'wary';
  if (rel >= 25) return 'cooperative';
  if (border && pb > pa) return 'conciliatory';
  if (!border && rel < 10 && !interestedIn(st, who, to)) return 'disinterested'; // INTEREST-01
  return rel >= 0 ? 'cooperative' : 'wary';
}
