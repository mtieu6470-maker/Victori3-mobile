// INST-01: institutions with investment levels (V3 reference: institutions such as police, social security, home
// affairs and colonial affairs, whose maximum level follows the law in force; original effects, costs and numbers).
// Education and health keep the calibrated budget shares (Economy › Budget) and are shown with the institutions.
// Each level costs a share of the country's revenue every month and adds modifiers (Country.instMods → mods.ts).
import type { Country, GameState } from '../types';
import type { LawGroup } from '../data/dbTypes';
import { data } from '../data/db';
import { EXT_LAWS } from '../lawsExtended';
import { setLaw } from './politics';

export interface InstitutionDef { vi: string; law: string; caps: Record<string, number>; perLevel: Record<string, number>; cost: number; desc: string }
export const INSTITUTIONS: Record<string, InstitutionDef> = {
  police: { vi: 'Cảnh sát', law: 'policing', caps: { no_police: 0, local_police: 2, dedicated_police: 4, militarized_police: 5 }, perLevel: { police: 0.025 }, cost: 0.006, desc: 'Mỗi mức: kiềm chế cực đoan +2,5%.' },
  social_security: { vi: 'An sinh xã hội', law: 'welfare', caps: { no_social_security: 0, poor_laws: 2, wage_subsidies: 4, old_age_pension: 5 }, perLevel: { radicalism: -0.006, legitimacy: 0.5 }, cost: 0.008, desc: 'Mỗi mức: cực đoan −0,6 điểm, chính danh +0,5.' },
  home_affairs: { vi: 'Nội vụ', law: 'internal_security', caps: { no_home_affairs: 0, national_guard: 3, secret_police: 5, guaranteed_liberties: 3 }, perLevel: { police: 0.015, legitimacy: 0.3 }, cost: 0.005, desc: 'Mỗi mức: kiềm chế cực đoan +1,5%, chính danh +0,3.' },
  colonial_affairs: { vi: 'Sự vụ thuộc địa', law: 'colonization', caps: { no_colonial_affairs: 0, colonial_exploitation: 5, colonial_resettlement: 5 }, perLevel: { tax: 0.006, prestige: 0.005 }, cost: 0.005, desc: 'Mỗi mức: thu thuế +0,6%, uy tín +0,005/tháng.' },
  workplace_safety: { vi: 'An toàn lao động', law: 'children', caps: { child_labor_allowed: 1, restricted_child_labor: 3, compulsory_primary_school: 5 }, perLevel: { radicalism: -0.003, literacy: 0.02 }, cost: 0.004, desc: 'Mỗi mức: cực đoan −0,3 điểm, tăng biết chữ +2%.' },
};
export const INSTITUTION_IDS = Object.keys(INSTITUTIONS);

export const institutionCap = (c: Country, id: string) => INSTITUTIONS[id].caps[(c.laws as Record<string, string>)[INSTITUTIONS[id].law]] ?? 0;
export const institutionLevel = (c: Country, id: string) => Math.min(c.institutions?.[id] ?? 0, institutionCap(c, id));
/** Monthly cost as a share of revenue. */
export const institutionCostShare = (c: Country) => INSTITUTION_IDS.reduce((s, id) => s + institutionLevel(c, id) * INSTITUTIONS[id].cost, 0);

/** Modifier contributions of the institutions (Country.instMods). */
export function refreshInstMods(c: Country): void {
  const out: Record<string, number> = {};
  for (const id of INSTITUTION_IDS) { const l = institutionLevel(c, id); if (!l) continue; for (const [k, v] of Object.entries(INSTITUTIONS[id].perLevel)) out[k] = (out[k] ?? 0) + v * l; }
  if (Object.keys(out).length) c.instMods = out; else delete c.instMods;
}

/**
 * LAW-EXT-02 (CG-69): in Historical Mode, dated changes of the extended laws (e.g. the UK Factory Act 1833, old-age
 * pensions 1908) are enacted in January of their year for AI countries; the player decides for itself. Each applies
 * once (recorded as a flag).
 */
function historicalExtLawChanges(st: GameState): void {
  if (st.mode !== 'historical' || (st.date.m !== 1 && st.tick !== 0)) return;
  for (const ch of data().db.ext_laws?.changes ?? []) {
    if (ch.year > st.date.y) continue;
    const key = `extlaw:${ch.country}:${ch.group}:${ch.year}`;
    if ((st.flags ?? []).includes(key)) continue;
    (st.flags ??= []).push(key);
    const c = st.countries[ch.country];
    if (!c?.alive || c.id === st.player || !(EXT_LAWS as Record<string, string[]>)[ch.group]?.includes(ch.value)) continue;
    if ((c.laws as Record<string, string>)[ch.group] !== ch.value) setLaw(st, c, ch.group as LawGroup, ch.value, 'historical');
  }
}

/** Set a level (player command and AI). Returns a reason when not allowed. */
export function setInstitution(c: Country, id: string, level: number): string | null {
  if (!INSTITUTIONS[id]) return 'Unknown institution';
  if (!Number.isInteger(level) || level < 0) return 'Invalid level';
  const cap = institutionCap(c, id);
  if (level > cap) return `The law in force allows at most level ${cap}`;
  (c.institutions ??= {})[id] = level;
  if (!level) delete c.institutions[id];
  if (!Object.keys(c.institutions).length) delete c.institutions;
  refreshInstMods(c);
  return null;
}

/**
 * Monthly: clamp levels to what the laws allow, refresh effects; AI countries invest by need (unrest → police and
 * social security; colonial powers → colonial affairs) while their budget is in surplus, and cut back in deficit.
 */
export function institutionsMonth(st: GameState): void {
  historicalExtLawChanges(st);
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized) { if (c.institutions) delete c.institutions; if (c.instMods) delete c.instMods; continue; }
    if (c.id !== st.player && (st.tick + c.id.length) % 12 === 0) {
      const surplus = c.income > c.expense * 1.02;
      const want: Record<string, number> = {
        police: Math.round(c.radicalism * 15),
        social_security: Math.round(c.radicalism * 12 + c.personality.reformism * 2),
        home_affairs: c.laws.power === 'autocracy' || c.laws.power === 'one_party_state' ? 2 : 1,
        colonial_affairs: c.laws.colonization === 'no_colonial_affairs' ? 0 : 2,
        workplace_safety: Math.round(c.personality.reformism * 3),
      };
      for (const id of INSTITUTION_IDS) {
        const cur = c.institutions?.[id] ?? 0, target = Math.min(institutionCap(c, id), want[id] ?? 0);
        const next = target > cur && surplus ? cur + 1 : target < cur || !surplus ? Math.max(0, cur - (surplus ? 1 : 1)) : cur;
        if (next !== cur) setInstitution(c, id, Math.min(next, institutionCap(c, id)));
      }
    }
    // the law may have changed: levels above the new cap lapse
    if (c.institutions) for (const id of Object.keys(c.institutions)) if ((c.institutions[id] ?? 0) > institutionCap(c, id)) setInstitution(c, id, institutionCap(c, id));
    refreshInstMods(c);
  }
}
