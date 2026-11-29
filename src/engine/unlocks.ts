// UNLOCK-01: V3-style requirements for player tools: a law in force, a known technology, or a story-event choice.
// An event option unlocks a tool for a country with the effect { type: 'set_flag', flag: 'unlock:<COUNTRY>:<tool>' }
// (storyEvents.ts), so content can grant tools without code. Deterministic, read-only.
import type { Country, GameState } from './types';

/** Any one of the alternatives suffices. `law`: group and accepted values; `tech`: technology id. */
export interface Requirement { law?: [string, string[]]; tech?: string }
export interface ToolRequirement { any: Requirement[]; vi: string }

const lawOf = (c: Country, g: string) => (c.laws as Record<string, string>)[g];
export const unlockFlag = (country: string, tool: string) => `unlock:${country}:${tool}`;

/** Whether the country may use the tool: no requirement, one alternative met, or an event unlocked it. */
export function meets(st: GameState, c: Country, tool: string, req: ToolRequirement | undefined): boolean {
  if (!req) return true;
  if ((st.flags ?? []).includes(unlockFlag(c.id, tool))) return true;
  return req.any.some((r) => (!r.law || r.law[1].includes(lawOf(c, r.law[0]))) && (!r.tech || c.techs.includes(r.tech)));
}

/** Requirements of the player's tools (tool id -> alternatives and their Vietnamese description). */
export const TOOL_REQ: Record<string, ToolRequirement> = {
  'decree:encourage_manufacturing': { any: [{ tech: 'steam_engines' }], vi: 'Cần công nghệ Động cơ hơi nước' },
  'decree:encourage_resources': { any: [{ tech: 'steam_engines' }], vi: 'Cần công nghệ Động cơ hơi nước' },
  'decree:emergency_relief': { any: [{ law: ['welfare', ['poor_laws', 'wage_subsidies', 'old_age_pension']] }], vi: 'Cần luật phúc lợi (Luật người nghèo trở lên)' },
  'decree:violent_suppression': { any: [{ law: ['policing', ['dedicated_police', 'militarized_police']] }, { law: ['internal_security', ['secret_police', 'national_guard']] }], vi: 'Cần cảnh sát chuyên trách / quân sự hóa, hoặc mật vụ / vệ binh quốc gia' },
  'decree:social_mobility': { any: [{ law: ['education', ['public_schools']] }, { tech: 'public_schooling' }], vi: 'Cần luật Trường công hoặc công nghệ Giáo dục công' },
  consumption_tax: { any: [{ law: ['taxation', ['consumption_tax', 'proportional_tax', 'graduated_tax']] }], vi: 'Cần luật thuế Thuế tiêu dùng, Thuế tỷ lệ hoặc Thuế lũy tiến' },
  colony_overseas: { any: [{ tech: 'steamships' }], vi: 'Thuộc địa hải ngoại cần công nghệ Tàu hơi nước' },
  trade_route: { any: [{ law: ['trade', ['protectionism', 'free_trade']] }], vi: 'Tuyến thương mại cần luật thương mại Bảo hộ hoặc Tự do (không Cô lập)' },
  invite_agitator: { any: [{ law: ['migration', ['migration_controls', 'no_migration_controls']] }], vi: 'Cần luật di cư không đóng cửa biên giới' },
};
export const toolOk = (st: GameState, c: Country, tool: string) => meets(st, c, tool, TOOL_REQ[tool]);
