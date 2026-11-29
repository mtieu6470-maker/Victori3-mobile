// ATT-01: AI attitudes (V3 reference: each country holds an attitude toward every other — loyal, genial, cautious,
// wary, antagonistic, belligerent, domineering, protective...; original rules and thresholds). Derived on demand
// from the state (relations, alliances, rivalries, wars, subjects, power, infamy): read-only, no stored history,
// no random draws, so the simulation is unchanged.
import type { GameState } from '../types';
import { getRel } from '../core';
import { allied, powerScore, rivals } from './diplomacy';

export type Attitude = 'belligerent' | 'antagonistic' | 'domineering' | 'wary' | 'cautious' | 'neutral' | 'genial' | 'protective' | 'loyal' | 'conciliatory';

export const ATTITUDES: Record<Attitude, { vi: string; desc: string; tone: 'up' | 'down' | 'flat' | 'warn' }> = {
  belligerent: { vi: 'Hiếu chiến', desc: 'Đang có chiến tranh với ta.', tone: 'down' },
  antagonistic: { vi: 'Kình địch', desc: 'Đối thủ, hoặc quan hệ rất xấu; sẵn sàng cản trở ta.', tone: 'down' },
  domineering: { vi: 'Áp chế', desc: 'Mạnh hơn hẳn và lạnh nhạt; muốn đặt ta dưới ảnh hưởng của mình.', tone: 'warn' },
  wary: { vi: 'Cảnh giác', desc: 'Ta có tiếng xấu cao hoặc mạnh hơn hẳn; họ dè chừng ta.', tone: 'warn' },
  cautious: { vi: 'Thận trọng', desc: 'Quan hệ hơi xấu; giữ khoảng cách.', tone: 'flat' },
  neutral: { vi: 'Trung lập', desc: 'Không có lý do nghiêng về phía nào.', tone: 'flat' },
  genial: { vi: 'Thân thiện', desc: 'Quan hệ tốt; dễ chấp nhận hiệp ước và thương mại.', tone: 'up' },
  protective: { vi: 'Che chở', desc: 'Mạnh hơn và thân thiện, hoặc là tông chủ của ta; sẵn sàng bảo vệ ta.', tone: 'up' },
  loyal: { vi: 'Trung thành', desc: 'Đồng minh hoặc chư hầu gắn bó với ta.', tone: 'up' },
  conciliatory: { vi: 'Hòa giải', desc: 'Yếu hơn hẳn ta và đang muốn xoa dịu quan hệ.', tone: 'flat' },
};

/** The attitude country `of` holds toward country `toward`. */
export function attitude(st: GameState, of: string, toward: string): Attitude {
  const a = st.countries[of], b = st.countries[toward];
  if (!a || !b || of === toward) return 'neutral';
  if (st.wars.some((w) => (w.attackers.members.includes(of) && w.defenders.members.includes(toward)) || (w.defenders.members.includes(of) && w.attackers.members.includes(toward)))) return 'belligerent';
  const rel = getRel(st, of, toward);
  if (a.overlord === toward || allied(st, of, toward)) return rel >= 0 ? 'loyal' : 'cautious';
  if (b.overlord === of) return 'protective';
  if (rivals(st, of, toward) || rel <= -50) return 'antagonistic';
  const pa = powerScore(st, a), pb = powerScore(st, b);
  if (pa > 2.5 * pb && rel < 0) return 'domineering';
  if ((b.infamy >= 25 || pb > 3 * pa) && rel < 30) return 'wary';
  if (pb > 2.5 * pa && rel >= 0) return 'conciliatory';
  if (rel >= 50 && pa > 1.5 * pb) return 'protective';
  if (rel >= 30) return 'genial';
  if (rel <= -15) return 'cautious';
  return 'neutral';
}
