// LAW-EXT-01 (owner 2026-11-28: "laws and institutions as varied as Victoria 3"): eleven further law groups with
// real effects. V3 is the mechanics reference only; values, effects and numbers are original. Each law value's
// effects are timed-modifier keys (mods.ts) applied while the law is in force; interest groups support or oppose
// them (IG_PREFS); some need an idea first (LAW_TECH). Starting laws in 1836 are derived from each country's core
// laws (documented rules below) until CG-69 supplies sourced starting laws.
import type { LawGroup } from './data/dbTypes';
import { data } from './data/db';

export const EXT_LAW_GROUPS = ['taxation', 'internal_security', 'policing', 'bureaucracy', 'citizenship', 'migration', 'colonization', 'welfare', 'health', 'women', 'children'] as const;
export type ExtLawGroup = (typeof EXT_LAW_GROUPS)[number];

/** Values of each extended group, in modernisation order (used for the AI's reformism preference). */
export const EXT_LAWS: Record<ExtLawGroup, string[]> = {
  taxation: ['land_tax', 'consumption_tax', 'proportional_tax', 'graduated_tax'],
  internal_security: ['no_home_affairs', 'secret_police', 'national_guard', 'guaranteed_liberties'],
  policing: ['no_police', 'local_police', 'dedicated_police', 'militarized_police'],
  bureaucracy: ['hereditary_bureaucrats', 'appointed_bureaucrats', 'elected_bureaucrats'],
  citizenship: ['ethnostate', 'national_supremacy', 'cultural_exclusion', 'multicultural'],
  migration: ['closed_borders', 'migration_controls', 'no_migration_controls'],
  colonization: ['no_colonial_affairs', 'colonial_exploitation', 'colonial_resettlement'],
  welfare: ['no_social_security', 'poor_laws', 'wage_subsidies', 'old_age_pension'],
  health: ['no_health_system', 'charitable_health', 'private_health_insurance', 'public_health_insurance'],
  women: ['legal_guardianship', 'women_own_property', 'women_in_workplace'],
  children: ['child_labor_allowed', 'restricted_child_labor', 'compulsory_primary_school'],
};

/** Ideas a law needs before it can be enacted (tech ids). */
export const EXT_LAW_TECH: Record<string, string> = {
  graduated_tax: 'socialist_thought', proportional_tax: 'joint_stock_banking',
  guaranteed_liberties: 'mass_politics', dedicated_police: 'telegraph', militarized_police: 'machine_guns',
  elected_bureaucrats: 'mass_politics', multicultural: 'mass_politics',
  wage_subsidies: 'socialist_thought', old_age_pension: 'mass_politics',
  private_health_insurance: 'public_health', public_health_insurance: 'germ_theory',
  women_own_property: 'mass_politics', women_in_workplace: 'feminism',
  restricted_child_labor: 'mechanized_spinning', compulsory_primary_school: 'public_schooling',
  colonial_resettlement: 'steamships',
};

/**
 * Effects while in force (mods.ts keys). Scales: tax = tax-collection efficiency (base ~0.5–1); police = share of
 * radicalism suppressed; radicalism = added radicalism; legitimacy = points; literacy/attraction = growth
 * multipliers; birth = added yearly growth; reform = monthly reform progress; ig_* = approval.
 */
export const LAW_MODS: Record<string, Record<string, number>> = {
  // taxation: revenue against unrest
  land_tax: { tax: -0.06 },
  consumption_tax: { tax: 0.02, radicalism: 0.01 },
  proportional_tax: { tax: 0.07 },
  graduated_tax: { tax: 0.1, radicalism: -0.015 },
  // internal security
  no_home_affairs: { police: -0.05 },
  secret_police: { police: 0.2, legitimacy: -3, reform: -0.01 },
  national_guard: { police: 0.1, tax: -0.02 },
  guaranteed_liberties: { police: -0.05, legitimacy: 3, reform: 0.01, research: 0.03 },
  // policing (costly)
  no_police: { police: -0.05 },
  local_police: { police: 0.04, tax: -0.01 },
  dedicated_police: { police: 0.1, tax: -0.03 },
  militarized_police: { police: 0.16, tax: -0.05, radicalism: 0.01 },
  // bureaucracy
  hereditary_bureaucrats: { tax: -0.06, legitimacy: 2 },
  appointed_bureaucrats: { tax: 0.02 },
  elected_bureaucrats: { tax: 0.03, radicalism: -0.01, reform: 0.005 },
  // citizenship: who is welcome, and how minorities feel
  ethnostate: { attraction: -0.5, radicalism: 0.03, legitimacy: 2 },
  national_supremacy: { attraction: -0.15, radicalism: 0.015 },
  cultural_exclusion: {},
  multicultural: { attraction: 0.3, radicalism: -0.02, research: 0.02 },
  // migration
  closed_borders: { attraction: -0.8, trade: -0.03 },
  migration_controls: { attraction: -0.2 },
  no_migration_controls: { attraction: 0.4 },
  // colonization
  no_colonial_affairs: {},
  colonial_exploitation: { tax: 0.03, radicalism: 0.01, prestige: 0.02 },
  colonial_resettlement: { attraction: 0.15, prestige: 0.02 },
  // welfare (costly; buys social peace)
  no_social_security: { radicalism: 0.01 },
  poor_laws: { radicalism: -0.01, tax: -0.02 },
  wage_subsidies: { radicalism: -0.025, tax: -0.05, birth: 0.0005 },
  old_age_pension: { radicalism: -0.035, tax: -0.07, legitimacy: 2 },
  // health
  no_health_system: { birth: -0.001 },
  charitable_health: {},
  private_health_insurance: { birth: 0.001, tax: -0.01 },
  public_health_insurance: { birth: 0.002, tax: -0.05, legitimacy: 2, radicalism: -0.01 },
  // women's rights
  legal_guardianship: {},
  women_own_property: { tax: 0.01, literacy: 0.05 },
  women_in_workplace: { tax: 0.04, literacy: 0.1, birth: -0.001 },
  // children's rights
  child_labor_allowed: { tax: 0.02, literacy: -0.2 },
  restricted_child_labor: { literacy: 0.1 },
  compulsory_primary_school: { literacy: 0.4, tax: -0.02 },
};

/** Interest-group stances on the extended laws (+ supports, − opposes). */
export const EXT_IG_PREFS: Record<string, Record<string, number>> = {
  landowners: { land_tax: 2, proportional_tax: -1, graduated_tax: -2, hereditary_bureaucrats: 2, elected_bureaucrats: -1, national_supremacy: 1, multicultural: -1, closed_borders: 1, no_social_security: 1, old_age_pension: -1, child_labor_allowed: 1, legal_guardianship: 1, colonial_exploitation: 1 },
  industrialists: { consumption_tax: 1, graduated_tax: -2, proportional_tax: -1, land_tax: 1, appointed_bureaucrats: 1, no_migration_controls: 2, closed_borders: -2, wage_subsidies: -1, old_age_pension: -1, public_health_insurance: -1, private_health_insurance: 1, child_labor_allowed: 1, compulsory_primary_school: -1, women_in_workplace: 1, colonial_exploitation: 2, dedicated_police: 1 },
  intelligentsia: { graduated_tax: 1, guaranteed_liberties: 2, secret_police: -2, elected_bureaucrats: 1, hereditary_bureaucrats: -1, multicultural: 2, ethnostate: -2, public_health_insurance: 1, women_own_property: 1, women_in_workplace: 2, legal_guardianship: -1, compulsory_primary_school: 2, child_labor_allowed: -2, colonial_resettlement: 1 },
  petty_bourgeoisie: { consumption_tax: -1, proportional_tax: 1, national_guard: 1, local_police: 1, dedicated_police: 1, national_supremacy: 1, migration_controls: 1, poor_laws: 1, colonial_resettlement: 1, restricted_child_labor: 1 },
  clergy: { charitable_health: 2, public_health_insurance: -1, legal_guardianship: 2, women_in_workplace: -2, poor_laws: 1, national_supremacy: 1, multicultural: -1, compulsory_primary_school: -1, restricted_child_labor: 1 },
  armed_forces: { national_guard: 1, secret_police: 1, militarized_police: 2, ethnostate: 1, national_supremacy: 1, colonial_exploitation: 1, appointed_bureaucrats: 1 },
  rural_folk: { land_tax: -2, consumption_tax: -1, proportional_tax: 1, local_police: 1, no_home_affairs: 1, closed_borders: 1, poor_laws: 1, old_age_pension: 1, charitable_health: 1, child_labor_allowed: 1 },
  trade_unions: { graduated_tax: 2, consumption_tax: -2, guaranteed_liberties: 1, militarized_police: -2, secret_police: -1, wage_subsidies: 2, old_age_pension: 2, no_social_security: -2, public_health_insurance: 2, women_in_workplace: 1, restricted_child_labor: 1, compulsory_primary_school: 2, child_labor_allowed: -2, no_migration_controls: -1 },
};

/** Vietnamese names of the extended groups and values. */
export const EXT_GROUP_VI: Record<ExtLawGroup, string> = {
  taxation: 'Thuế khóa', internal_security: 'An ninh nội địa', policing: 'Cảnh sát', bureaucracy: 'Bộ máy quan lại', citizenship: 'Quyền công dân',
  migration: 'Di cư', colonization: 'Thuộc địa', welfare: 'Phúc lợi', health: 'Y tế', women: 'Quyền phụ nữ', children: 'Quyền trẻ em',
};
export const EXT_LAW_VI: Record<string, string> = {
  land_tax: 'Thuế ruộng đất', consumption_tax: 'Thuế tiêu dùng', proportional_tax: 'Thuế thu nhập tỉ lệ', graduated_tax: 'Thuế thu nhập lũy tiến',
  no_home_affairs: 'Không có bộ nội vụ', secret_police: 'Cảnh sát mật', national_guard: 'Vệ binh quốc gia', guaranteed_liberties: 'Bảo đảm tự do dân sự',
  no_police: 'Không có cảnh sát', local_police: 'Cảnh sát địa phương', dedicated_police: 'Lực lượng cảnh sát chuyên trách', militarized_police: 'Cảnh sát quân sự hóa',
  hereditary_bureaucrats: 'Quan lại cha truyền con nối', appointed_bureaucrats: 'Quan chức bổ nhiệm', elected_bureaucrats: 'Quan chức dân cử',
  ethnostate: 'Nhà nước sắc tộc', national_supremacy: 'Ưu thế dân tộc chủ thể', cultural_exclusion: 'Loại trừ văn hóa', multicultural: 'Đa văn hóa',
  closed_borders: 'Đóng cửa biên giới', migration_controls: 'Kiểm soát di cư', no_migration_controls: 'Tự do di cư',
  no_colonial_affairs: 'Không có chính sách thuộc địa', colonial_exploitation: 'Khai thác thuộc địa', colonial_resettlement: 'Di dân thuộc địa',
  no_social_security: 'Không có an sinh xã hội', poor_laws: 'Luật cứu tế người nghèo', wage_subsidies: 'Trợ cấp tiền lương', old_age_pension: 'Lương hưu tuổi già',
  no_health_system: 'Không có hệ thống y tế', charitable_health: 'Y tế từ thiện', private_health_insurance: 'Bảo hiểm y tế tư nhân', public_health_insurance: 'Bảo hiểm y tế công',
  legal_guardianship: 'Phụ nữ dưới quyền giám hộ', women_own_property: 'Phụ nữ được sở hữu tài sản', women_in_workplace: 'Phụ nữ được đi làm',
  child_labor_allowed: 'Cho phép lao động trẻ em', restricted_child_labor: 'Hạn chế lao động trẻ em', compulsory_primary_school: 'Tiểu học bắt buộc',
};
export const EXT_LAW_EN: Record<string, string> = Object.fromEntries(Object.values(EXT_LAWS).flat().map((v) => [v, v.replace(/_/g, ' ')]));

/** Colonial powers of 1836 (overseas possessions) for the starting colonization law. */
const COLONIAL_1836: Record<string, string> = { GBR: 'colonial_resettlement', FRA: 'colonial_exploitation', NED: 'colonial_exploitation', POR: 'colonial_exploitation', SPA: 'colonial_exploitation', DEN: 'colonial_exploitation', SWE: 'colonial_exploitation', EIC: 'colonial_exploitation' };
const CLOSED_1836 = new Set(['JAP', 'KOR', 'QNG', 'VNM', 'SIA', 'PAR']);

/**
 * Starting extended laws, derived from the core laws (documented rules; replaced by sourced data from CG-69).
 * Applied at game creation, for new countries and for saves made before LAW-EXT-01.
 */
export function defaultExtLaws(id: string, laws: Record<string, string | undefined>, decentralized = false): Record<ExtLawGroup, string> {
  const derived = derivedExtLaws(id, laws, decentralized);
  // LAW-EXT-02: sourced 1836 values (CG-69) take precedence where present and valid
  let src: Record<string, { value: string }> | undefined;
  try { src = data().db.ext_laws?.start_1836?.[id]; } catch { src = undefined; }
  if (src) for (const g of EXT_LAW_GROUPS) { const v = src[g]?.value; if (v && EXT_LAWS[g].includes(v)) derived[g] = v; }
  return derived;
}
function derivedExtLaws(id: string, laws: Record<string, string | undefined>, decentralized: boolean): Record<ExtLawGroup, string> {
  const autocratic = laws.power === 'autocracy' || laws.power === 'theocracy' || laws.power === 'one_party_state' || laws.power === 'tribal_council';
  const traditional = laws.economy === 'traditionalism' || decentralized;
  return {
    taxation: traditional ? 'land_tax' : laws.economy === 'command_economy' ? 'proportional_tax' : 'consumption_tax',
    internal_security: decentralized ? 'no_home_affairs' : laws.power === 'one_party_state' || (autocratic && laws.press === 'censorship') ? 'secret_police' : 'national_guard',
    policing: decentralized ? 'no_police' : 'local_police',
    bureaucracy: traditional ? 'hereditary_bureaucrats' : 'appointed_bureaucrats',
    citizenship: 'national_supremacy',
    migration: CLOSED_1836.has(id) || laws.trade === 'isolationism' ? 'closed_borders' : 'migration_controls',
    colonization: COLONIAL_1836[id] ?? 'no_colonial_affairs',
    welfare: laws.economy === 'command_economy' ? 'old_age_pension' : 'no_social_security',
    health: decentralized ? 'no_health_system' : 'charitable_health',
    women: 'legal_guardianship',
    children: laws.education === 'public_schools' ? 'restricted_child_labor' : 'child_labor_allowed',
  };
}

/** Fill any missing extended law of a country (new country, older save). */
export function ensureExtLaws(c: { id: string; laws: Record<string, string>; decentralized?: boolean; extLawBase?: Record<string, string> }): void {
  const missing = EXT_LAW_GROUPS.filter((g) => typeof c.laws[g] !== 'string');
  if (missing.length) { const d = defaultExtLaws(c.id, c.laws, !!c.decentralized); for (const g of missing) c.laws[g] = d[g]; }
  c.extLawBase ??= Object.fromEntries(EXT_LAW_GROUPS.map((g) => [g, c.laws[g]]));
}

/** Aggregate modifier contributions of a country's laws (refreshed monthly and on every law change). */
export function lawModsOf(laws: Record<string, string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const g of EXT_LAW_GROUPS) for (const [k, v] of Object.entries(LAW_MODS[laws[g]] ?? {})) out[k] = (out[k] ?? 0) + v;
  return out;
}
export const isExtGroup = (g: string): g is ExtLawGroup => (EXT_LAW_GROUPS as readonly string[]).includes(g);
export type AnyLawGroup = LawGroup;
