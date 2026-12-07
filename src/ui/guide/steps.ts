// TUTORIAL-01: a first-steps guide (V3 reference: the tutorial lessons that teach the main levers of the game).
// Each step names a lever, says why it matters, links to the screen that holds it and is ticked off by reading the
// game state (no saved progress, no engine change). Original text.
import type { Country, GameState } from '../../engine/types';
import { adminCoverage } from '../../engine/systems/bureaucracy';

export interface GuideStep { id: string; title: string; text: string; go: [string, string?]; done: (st: GameState, c: Country) => boolean }

export const GUIDE: GuideStep[] = [
  { id: 'research', title: 'Chọn một công nghệ để nghiên cứu', go: ['tech'],
    text: 'Công nghệ mở khóa nhà máy, luật và quân đội mới. Không nghiên cứu thì đất nước tụt hậu so với láng giềng.',
    done: (_st, c) => !!c.research.current || !!c.researchQueue?.length },
  { id: 'budget', title: 'Cấp đủ ngân sách hành chính', go: ['economy', 'budget'],
    text: 'Nước càng lớn càng cần bộ máy lớn. Chi hành chính dưới mức cần thì thu thuế kém hiệu quả.',
    done: (st, c) => adminCoverage(st, c) >= 1 },
  { id: 'build', title: 'Xây một công trình', go: ['economy', 'construction'],
    text: 'Nhà máy, mỏ và đường sắt tạo việc làm, hàng hóa và thuế. Chọn ngành mà thị trường đang thiếu.',
    done: (st, c) => st.constructionProjects.some((p) => p.countryId === c.id && p.funding === 'state') },
  { id: 'reform', title: 'Bắt đầu một cuộc cải cách luật', go: ['politics', 'laws'],
    text: 'Luật quyết định nhóm lợi ích nào hài lòng. Ủng hộ càng cao thì cải cách càng dễ tiến triển ở mỗi mốc tranh luận.',
    done: (_st, c) => !!c.reform || c.ai.lawHistory.some((h) => h.cause === 'reform') },
  { id: 'interest', title: 'Khai báo một vùng lợi ích', go: ['diplomacy', 'interests'],
    text: 'Lợi ích chiến lược cho phép can dự vào khủng hoảng ở vùng đó. Mỗi cam kết ngoại giao tốn ảnh hưởng.',
    done: (_st, c) => !!c.interests?.length },
  { id: 'pact', title: 'Ký một hiệp ước', go: ['diplomacy', 'treaties'],
    text: 'Hiệp ước tối huệ quốc, chia sẻ công nghệ, quyền đầu tư hay quyền đi qua lãnh thổ: mỗi điều khoản có giá trị khác nhau với từng bên.',
    done: (st, c) => (st.pacts ?? []).some((p) => (p.a === c.id || p.b === c.id) && p.until > st.tick) },
  { id: 'trade', title: 'Đặt chính sách thương mại hoặc thuế tiêu dùng', go: ['economy', 'budget'],
    text: 'Bảo hộ một mặt hàng che chắn ngành trong nước; mở cửa giúp hàng nhập rẻ hơn; thuế tiêu dùng tăng thu nhưng giảm mức sống.',
    done: (_st, c) => !!c.tradePolicy || !!c.consumptionTaxes?.length },
];

/** Steps done and the next open step for the player's country. */
export function guideProgress(st: GameState, c: Country | undefined): { done: Set<string>; next: GuideStep | null } {
  const done = new Set<string>(); if (!c) return { done, next: null };
  for (const s of GUIDE) if (s.done(st, c)) done.add(s.id);
  return { done, next: GUIDE.find((s) => !done.has(s.id)) ?? null };
}
