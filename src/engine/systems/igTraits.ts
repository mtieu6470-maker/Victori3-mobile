// IG-02: interest-group traits and the player's bolster / suppress stance (V3 reference: each interest group has
// traits that switch on with its approval, and the government can bolster or suppress a group; original traits,
// thresholds and numbers).
//
// Traits are derived each month from approval (no stored history). Their modifiers (`Country.igMods`, read by `mod`)
// apply in Sandbox and in the player's country only, so Historical Mode AI keeps its calibrated economy, exactly as
// with coups (POL-03) and political movements (POL-04). The stance is a player command; the AI never sets it.
// Deterministic, no RNG.
import type { Country, GameState, IG } from '../types';
import { IGS } from '../types';
import { clamp, log } from '../core';

export interface IGTrait { id: string; vi: string; en: string; when: 'loyal' | 'devoted' | 'angry'; mods: Record<string, number> }

/** Approval thresholds: `loyal` and `devoted` traits switch on at or above, `angry` at or below. */
export const IG_TRAIT_AT = { loyal: 4, devoted: 7, angry: -4 } as const;

/** Three traits per group (one per threshold). Modifier units follow `mod` keys: tax/construction/research/
 * innovation/trade/army/police/reform/radicalism are fractions; legitimacy is points; literacy multiplies growth;
 * birth is a yearly rate. */
export const IG_TRAITS: Record<IG, IGTrait[]> = {
  landowners: [
    { id: 'estate_stability', vi: 'Điền trang ổn định', en: 'Stable estates', when: 'loyal', mods: { legitimacy: 3 } },
    { id: 'agrarian_wealth', vi: 'Của cải ruộng đất', en: 'Agrarian wealth', when: 'devoted', mods: { tax: 0.03 } },
    { id: 'obstruction', vi: 'Cản trở cải cách', en: 'Obstruction', when: 'angry', mods: { reform: -0.04 } },
  ],
  industrialists: [
    { id: 'entrepreneurship', vi: 'Tinh thần kinh doanh', en: 'Entrepreneurship', when: 'loyal', mods: { construction: 0.05 } },
    { id: 'venture_capital', vi: 'Vốn mạo hiểm', en: 'Venture capital', when: 'devoted', mods: { innovation: 0.05 } },
    { id: 'capital_flight', vi: 'Tháo chạy vốn', en: 'Capital flight', when: 'angry', mods: { construction: -0.06 } },
  ],
  intelligentsia: [
    { id: 'academia', vi: 'Giới học thuật', en: 'Academia', when: 'loyal', mods: { research: 0.05 } },
    { id: 'public_debate', vi: 'Tranh luận công khai', en: 'Public debate', when: 'devoted', mods: { literacy: 0.1 } },
    { id: 'dissent', vi: 'Bất đồng chính kiến', en: 'Dissent', when: 'angry', mods: { radicalism: 0.03 } },
  ],
  petty_bourgeoisie: [
    { id: 'commerce', vi: 'Buôn bán nhỏ', en: 'Small commerce', when: 'loyal', mods: { trade: 0.04 } },
    { id: 'civic_order', vi: 'Trật tự dân sự', en: 'Civic order', when: 'devoted', mods: { police: 0.05 } },
    { id: 'resentment', vi: 'Bất mãn tiểu thị dân', en: 'Shopkeepers\' resentment', when: 'angry', mods: { radicalism: 0.02 } },
  ],
  clergy: [
    { id: 'piety', vi: 'Lòng mộ đạo', en: 'Piety', when: 'loyal', mods: { radicalism: -0.03 } },
    { id: 'charity', vi: 'Từ thiện', en: 'Charity', when: 'devoted', mods: { birth: 0.001 } },
    { id: 'pulpit_opposition', vi: 'Giảng đàn chống đối', en: 'Pulpit opposition', when: 'angry', mods: { legitimacy: -4 } },
  ],
  armed_forces: [
    { id: 'discipline', vi: 'Kỷ luật quân ngũ', en: 'Discipline', when: 'loyal', mods: { army: 0.05 } },
    { id: 'esprit_de_corps', vi: 'Tinh thần đồng đội', en: 'Esprit de corps', when: 'devoted', mods: { army: 0.03, legitimacy: 2 } },
    { id: 'restless_officers', vi: 'Sĩ quan bất mãn', en: 'Restless officers', when: 'angry', mods: { army: -0.05 } },
  ],
  rural_folk: [
    { id: 'honest_work', vi: 'Lao động cần cù', en: 'Honest work', when: 'loyal', mods: { tax: 0.02 } },
    { id: 'old_ways', vi: 'Nếp cũ', en: 'Old ways', when: 'devoted', mods: { radicalism: -0.02 } },
    { id: 'agrarian_unrest', vi: 'Bất ổn nông thôn', en: 'Agrarian unrest', when: 'angry', mods: { radicalism: 0.03 } },
  ],
  trade_unions: [
    { id: 'solidarity', vi: 'Tình đoàn kết', en: 'Solidarity', when: 'loyal', mods: { construction: 0.03 } },
    { id: 'workers_education', vi: 'Giáo dục công nhân', en: 'Workers\' education', when: 'devoted', mods: { literacy: 0.1 } },
    { id: 'strikes', vi: 'Đình công', en: 'Strikes', when: 'angry', mods: { tax: -0.04 } },
  ],
};

/** Design parameters of the stance: clout multiplier, approval change, legitimacy cost (points, each), at most `max`. */
export const IG_STANCE = { bolster: { clout: 1.3, approval: 2 }, suppress: { clout: 0.7, approval: -3 }, legitimacyCost: 2, max: 2 } as const;
export type IGStance = 'bolster' | 'suppress';

/** The traits switched on for a group at this approval. */
export function activeTraits(ig: IG, approval: number): IGTrait[] {
  return IG_TRAITS[ig].filter((t) => (t.when === 'angry' ? approval <= IG_TRAIT_AT.angry : approval >= IG_TRAIT_AT[t.when]));
}

/** Whether traits act on this country (Sandbox, or the player's own country). */
export const traitsBite = (st: GameState, c: Country) => st.mode === 'sandbox' || c.id === st.player;

/** Monthly (after politics): aggregate the active traits into `Country.igMods`. */
export function igTraitsMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || !traitsBite(st, c)) { if (c.igMods) delete c.igMods; continue; }
    const m: Record<string, number> = {};
    for (const ig of IGS) {
      const a = c.igs[ig]?.approval; if (a === undefined || (c.igs[ig]?.clout ?? 0) < 0.02) continue; // a marginal group carries no weight
      for (const t of activeTraits(ig, a)) for (const [k, v] of Object.entries(t.mods)) m[k] = (m[k] ?? 0) + v;
    }
    if (Object.keys(m).length) c.igMods = m; else delete c.igMods;
  }
}

/** Clout multiplier and approval change from the government's stance toward a group (1 / 0 without one). */
export function stanceEffect(c: Country, ig: IG): { clout: number; approval: number } {
  const s = c.igStance?.[ig]; return s ? IG_STANCE[s] : { clout: 1, approval: 0 };
}
/** Legitimacy points the stances cost. */
export const stanceCost = (c: Country) => Object.keys(c.igStance ?? {}).length * IG_STANCE.legitimacyCost;

/** Player command: set or clear the stance toward a group. */
export function setIGStance(st: GameState, c: Country, ig: IG, stance: IGStance | null): boolean {
  const cur = { ...(c.igStance ?? {}) };
  if (stance === null) { if (!cur[ig]) return false; delete cur[ig]; }
  else { if (cur[ig] === stance) return false; if (!cur[ig] && Object.keys(cur).length >= IG_STANCE.max) return false; cur[ig] = stance; }
  if (Object.keys(cur).length) c.igStance = cur; else delete c.igStance;
  log(st, { type: 'politics', text: `${c.name}: ${stance ? `${stance}s` : 'no longer targets'} the ${ig.replace(/_/g, ' ')}.`, textVi: `${c.nameVi}: ${stance === 'bolster' ? 'nâng đỡ' : stance === 'suppress' ? 'đàn áp' : 'thôi tác động'} nhóm ${ig.replace(/_/g, ' ')}.`, actors: [c.id] });
  return true;
}
export const clampApproval = (x: number) => clamp(x, -10, 10);
