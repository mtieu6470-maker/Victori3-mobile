// ALERTS-01: things that need the player's attention (V3 reference: the alerts that flag an idle research slot, a budget
// deficit, an angry interest group, a crisis against the country and so on). Each alert is read from the game state
// (no saved state, no engine change), says why it matters and links to the screen where it is handled. Original text.
// Idle research, crises against the country and decisions waiting for an answer are already shown by the outliner
// (App.tsx), so they are not repeated here.
import type { Country, GameState } from '../../engine/types';
import { IGS } from '../../engine/types';
import { adminCoverage } from '../../engine/systems/bureaucracy';
import { influenceCapacity, influenceUse } from '../../engine/systems/influence';
import { lowestWarSupport } from '../../engine/systems/warSupport';
import { formablesOf, formationBlocker } from '../../engine/systems/formation';
import { IG_VI } from '../i18n/vi';

export type AlertLevel = 'danger' | 'warn' | 'info';
export interface Alert { id: string; level: AlertLevel; title: string; text: string; go: [string, string?]; icon: string }

/** Thresholds the alerts use (the revolution ones mirror the engine's revolution check). */
export const ALERT = { angryApproval: -5, angryClout: 0.1, revolutionRadicalism: 0.16, revolutionLegitimacy: 50, reserveMonths: 12, famine: 0.05 } as const;

export function alertsFor(st: GameState, c: Country | undefined): Alert[] {
  if (!c?.alive) return [];
  const out: Alert[] = [];
  // dangers first
  if (c.radicalism >= ALERT.revolutionRadicalism && c.legitimacy <= ALERT.revolutionLegitimacy)
    out.push({ id: 'revolution', icon: 'radical', level: 'danger', title: 'Nguy cơ cách mạng', go: ['politics', 'gov'], text: 'Dân chúng cực đoan và chính phủ thiếu chính danh: cách mạng có thể nổ ra. Nâng mức sống, cải cách luật hoặc dùng sắc lệnh đàn áp ở vùng nóng.' });
  if (lowestWarSupport(st, c.id) < 0)
    out.push({ id: 'war_support', icon: 'military', level: 'danger', title: 'Ủng hộ chiến tranh đã âm', go: ['military', 'wars'], text: 'Dân chúng chán chiến tranh: cực đoan tăng, sĩ khí giảm, và nếu tiếp tục thua có thể phải đầu hàng. Cân nhắc đàm phán hòa bình.' });
  // operating deficit: construction is paid from earmarked cash, not counted as a deficit
  const deficit = c.expense - (c.finance?.construction ?? 0) - c.income;
  if (deficit > 0 && c.treasury <= 0)
    out.push({ id: 'borrowing', icon: 'treasury', level: 'danger', title: 'Đang vay nợ để chi tiêu', go: ['economy', 'budget'], text: 'Ngân khố đã cạn nên phần chi vượt thu được vay thêm; nợ càng lớn lãi càng cao. Tăng thuế hoặc cắt chi.' });
  else if (deficit > 0 && c.treasury < deficit * ALERT.reserveMonths)
    out.push({ id: 'deficit', icon: 'treasury', level: 'warn', title: 'Ngân sách thâm hụt', go: ['economy', 'budget'], text: `Chi vượt thu; ngân khố chỉ đủ khoảng ${Math.max(0, Math.floor(c.treasury / deficit))} tháng nữa.` });
  if (c.famine > ALERT.famine)
    out.push({ id: 'famine', icon: 'grain', level: 'danger', title: 'Nạn đói', go: ['society', 'regions'], text: 'Thiếu lương thực làm tăng tử vong và cực đoan. Tăng chi y tế, mở cửa nhập khẩu ngũ cốc hoặc xây thêm nông nghiệp.' });
  const angry = IGS.filter((g) => c.igs[g].approval <= ALERT.angryApproval && c.igs[g].clout >= ALERT.angryClout);
  if (angry.length)
    out.push({ id: 'angry_ig', icon: 'people', level: 'warn', title: `Nhóm lợi ích phẫn nộ: ${angry.map((g) => IG_VI[g]).join(', ')}`, go: ['politics', 'igs'], text: 'Nhóm có ảnh hưởng mà phẫn nộ làm giảm chính danh. Đổi luật họ ghét, củng cố nhóm thân chính phủ hoặc đàn áp nhóm chống đối.' });
  if (adminCoverage(st, c) < 1)
    out.push({ id: 'admin', icon: 'laws', level: 'warn', title: 'Thiếu ngân sách hành chính', go: ['economy', 'budget'], text: 'Bộ máy không đủ cho quy mô đất nước nên thuế thu kém hiệu quả. Tăng chi hành chính.' });
  const u = influenceUse(st, c);
  if (u.total > influenceCapacity(st, c) + 1e-9)
    out.push({ id: 'influence', icon: 'diplomacy', level: 'warn', title: 'Vượt ảnh hưởng ngoại giao', go: ['diplomacy', 'relations'], text: 'Cam kết ngoại giao vượt khả năng: không thể nhận thêm cam kết mới cho tới khi bỏ bớt một số cam kết.' });
  // idle levers
  for (const f of formablesOf(st, c)) if (!formationBlocker(st, c, f)) // FORM-01
    out.push({ id: `form_${f.id}`, icon: 'crown', level: 'info', title: `Có thể thống nhất nước ${f.name_vi}`, go: ['chronicle', 'decisions'], text: 'Đã nắm đủ vùng đất của dân tộc: có thể tuyên bố thống nhất (Biên niên → Nhiệm vụ & quyết định).' });
  if (c.budget.construction > 0 && !st.constructionProjects.some((p) => p.countryId === c.id && p.funding === 'state'))
    out.push({ id: 'construction', icon: 'construction', level: 'info', title: 'Hàng đợi xây dựng nhà nước trống', go: ['economy', 'construction'], text: 'Ngân sách xây dựng đang chi mà không có công trình nào. Đặt xây công trình mà thị trường đang thiếu.' });
  return out;
}
