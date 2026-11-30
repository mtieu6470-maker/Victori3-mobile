// POL-04: political movements and agitators (V3 reference: movements form around ideologies, demand laws, grow
// with support and activism and are led by agitators; original rules, names and numbers).
//
// Support is derived from the current state (interest-group clout behind the movement's ideology, literacy and how
// long its idea has been known), so it needs no extra stored history. Activism is stored per country and grows while
// the demand is unmet. Its pressure (radicalism, reform momentum) applies in Sandbox and in the player's country
// only: Historical Mode AI keeps its calibrated law timeline, exactly as with coups (POL-03). Deterministic, no RNG.
import { TOOL_REQ, toolOk } from '../unlocks';
import type { Country, GameState, IG } from '../types';
import { IGS } from '../types';
import type { LawGroup } from '../data/dbTypes';
import { clamp, log } from '../core';
import { regionsOf } from '../cache';
import { data } from '../data/db';
import { lawUnlocked } from '../laws';
import { IDEOLOGIES } from './igLeaders';

export interface MovementDef { vi: string; en: string; ideology: string; tech?: string; from?: number; /** VOTP-01: only in these countries. */ countries?: string[]; demands: [LawGroup, string][]; igs: IG[] }
export interface MovementState { activism: number; since: number; suppressedUntil?: number; agitator?: string; /** AGIT-01: an exiled agitator invited from abroad (name; birth and death years for retirement). */ invited?: { name: string; from: string; born: number; died: number | null } }

/** Movements: the ideology they follow, the laws they demand (first unmet one is the current demand) and the groups
 * that carry them. */
export const MOVEMENTS: Record<string, MovementDef> = {
  liberal: { vi: 'Phong trào tự do', en: 'Liberal movement', ideology: 'liberal', demands: [['press', 'free_press'], ['church', 'freedom_of_conscience'], ['power', 'census_suffrage']], igs: ['intelligentsia', 'industrialists', 'petty_bourgeoisie'] },
  abolitionist: { vi: 'Phong trào bãi nô', en: 'Abolitionist movement', ideology: 'abolitionist', demands: [['labor', 'free_labor']], igs: ['intelligentsia', 'clergy', 'industrialists'] },
  suffrage: { vi: 'Phong trào mở rộng quyền bầu cử', en: 'Suffrage movement', ideology: 'reformer', tech: 'mass_politics', demands: [['power', 'universal_male_suffrage']], igs: ['intelligentsia', 'petty_bourgeoisie', 'trade_unions'] },
  republican: { vi: 'Phong trào cộng hòa', en: 'Republican movement', ideology: 'republican', demands: [['governance', 'republic']], igs: ['intelligentsia', 'petty_bourgeoisie', 'trade_unions'] },
  labour: { vi: 'Phong trào công nhân', en: 'Labour movement', ideology: 'socialist', tech: 'socialist_thought', demands: [['children', 'restricted_child_labor'], ['welfare', 'wage_subsidies'], ['taxation', 'graduated_tax']], igs: ['trade_unions', 'intelligentsia'] },
  feminist: { vi: 'Phong trào nữ quyền', en: "Women's movement", ideology: 'feminist', tech: 'feminism', demands: [['women', 'women_own_property'], ['women', 'women_in_workplace'], ['power', 'universal_suffrage']], igs: ['intelligentsia', 'trade_unions', 'petty_bourgeoisie'] },
  nationalist: { vi: 'Phong trào dân tộc chủ nghĩa', en: 'Nationalist movement', ideology: 'nationalist', tech: 'mass_politics', demands: [['army', 'mass_conscription'], ['citizenship', 'national_supremacy']], igs: ['armed_forces', 'petty_bourgeoisie', 'landowners'] },
  religious: { vi: 'Phong trào tôn giáo', en: 'Religious movement', ideology: 'traditionalist', demands: [['church', 'state_religion'], ['education', 'religious_schools']], igs: ['clergy', 'rural_folk', 'landowners'] },
  // VOTP-01: Louis-Napoléon's attempts at Strasbourg (1836) and Boulogne (1840); a strong executive, then the Empire.
  bonapartist: { vi: 'Phong trào Bonaparte', en: 'Bonapartist movement', ideology: 'bonapartist', countries: ['FRA'], demands: [['power', 'autocracy'], ['governance', 'monarchy']], igs: ['petty_bourgeoisie', 'armed_forces', 'rural_folk'] },
  communist: { vi: 'Phong trào cộng sản', en: 'Communist movement', ideology: 'communist', tech: 'socialist_thought', from: 1890, demands: [['economy', 'command_economy']], igs: ['trade_unions', 'intelligentsia'] },
};

/** Design parameters. `visible`: support shown as a movement; `active`: activism grows above it; `growth`/`decay`:
 * monthly activism change; `radical`: monthly radicalism pushed into regions per unit of activism × support;
 * `reform`: extra monthly reform progress for a debate the movement demands; `suppress`: repression costs. */
export const MOVEMENT = { visible: 0.08, active: 0.2, growth: 0.04, decay: 0.03, radical: 0.003, reform: 0.06, suppressMonths: 60, suppressLegit: 6, suppressRadical: 0.03 } as const;

const law = (c: Country, g: LawGroup) => (c.laws as Record<string, string>)[g];

/** The movement's current demand: its first law that is not in force and that the country can debate. */
export function movementDemand(c: Country, id: string): [LawGroup, string] | null {
  const m = MOVEMENTS[id]; if (!m) return null;
  for (const [g, v] of m.demands) if (law(c, g) !== v && lawUnlocked(c, v)) return [g, v];
  return null;
}

/** Support (0–1): clout of the groups that carry it, more when their leaders hold the ideology, scaled by literacy
 * and by how long the idea has been known. */
export function movementSupport(st: GameState, c: Country, id: string): number {
  const m = MOVEMENTS[id]; if (!m || (m.tech && !c.techs.includes(m.tech)) || (m.from && st.date.y < m.from) || (m.countries && !m.countries.includes(c.id))) return 0;
  if (!movementDemand(c, id)) return 0;
  if (id === 'abolitionist' && law(c, 'labor') !== 'slavery' && law(c, 'labor') !== 'serfdom') return 0;
  // a religious revival needs a group led by a traditionalist or theocrat
  if (id === 'religious' && !Object.values(c.igLeaders ?? {}).some((l) => l?.ideology === 'traditionalist' || l?.ideology === 'theocrat')) return 0;
  let s = 0;
  for (const ig of IGS) {
    const cl = c.igs[ig]?.clout ?? 0;
    const lead = c.igLeaders?.[ig]?.ideology === m.ideology;
    s += cl * ((m.igs.includes(ig) ? 0.5 : 0) + (lead ? 0.8 : 0));
  }
  const regs = regionsOf(st, c.id); const pop = regs.reduce((t, r) => t + r.pop, 0);
  const lit = pop > 0 ? regs.reduce((t, r) => t + r.literacy * r.pop, 0) / pop : 0;
  const since = m.tech ? c.ideasSince?.[m.tech] : undefined;
  const maturity = since === undefined ? 1 : clamp((st.tick - since) / (25 * 12), 0.2, 1);
  const inv = c.polMovements?.[id]?.invited ? AGITATOR_INVITE.support : 0; // AGIT-01
  return clamp(s * (0.4 + lit) * maturity + inv, 0, 1);
}

/** Whether movements press on this country (Sandbox, or the player's own country). */
export const movementsBite = (st: GameState, c: Country) => st.mode === 'sandbox' || c.id === st.player;

/** An agitator for the movement: a CG-75 historical figure of the ideology, alive and of age, who does not lead an
 * interest group now; otherwise none (the movement is leaderless). Deterministic: the eldest eligible. */
function agitatorOf(st: GameState, c: Country, id: string): string | undefined {
  const y = st.date.y; const leaders = new Set(Object.values(c.igLeaders ?? {}).map((l) => l?.name));
  const f = (data().db.political?.figures ?? []).filter((x) => x.country === c.id && x.ideology === MOVEMENTS[id].ideology && !leaders.has(x.name) && y - x.born >= 22 && (x.died === null || y < x.died)).sort((a, b) => a.born - b.born || a.name.localeCompare(b.name))[0];
  return f?.name;
}

/** Monthly: movements form, grow, press and fade. */
export function movementsMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized) { if (c.polMovements) delete c.polMovements; continue; }
    const cur = c.polMovements ?? {};
    const next: Record<string, MovementState> = {};
    for (const id of Object.keys(MOVEMENTS)) {
      const sup = movementSupport(st, c, id);
      const old = cur[id];
      if (sup < MOVEMENT.visible && !(old && old.activism > 0.05)) continue;
      const m: MovementState = old ? { ...old } : { activism: 0, since: st.tick };
      const suppressed = m.suppressedUntil !== undefined && st.tick < m.suppressedUntil;
      if (m.suppressedUntil !== undefined && !suppressed) delete m.suppressedUntil;
      m.activism = clamp(m.activism + (sup >= MOVEMENT.active && !suppressed ? MOVEMENT.growth * (sup - MOVEMENT.active + 0.1) : -MOVEMENT.decay), 0, 1);
      if (m.invited && (m.invited.died !== null && st.date.y >= m.invited.died || st.date.y - m.invited.born > 80)) delete m.invited; // AGIT-01: the guest dies or retires
      if (m.invited) m.agitator = m.invited.name;
      else if (st.date.m === 1 || !m.agitator) { const a = agitatorOf(st, c, id); if (a) m.agitator = a; else delete m.agitator; }
      next[id] = m;
      if (!movementsBite(st, c)) continue;
      // pressure: radicalism in the regions while activism is high
      const push = MOVEMENT.radical * m.activism * sup;
      if (push > 0) for (const r of regionsOf(st, c.id)) r.radical = clamp(r.radical + push, 0, 0.95);
      // momentum: a reform the movement demands moves faster
      const dem = movementDemand(c, id);
      if (c.reform && dem && c.reform.group === dem[0] && c.reform.value === dem[1]) c.reform.progress += MOVEMENT.reform * sup * (0.5 + m.activism);
    }
    if (Object.keys(next).length) c.polMovements = next; else delete c.polMovements;
  }
}

/** Player command: repress a movement — activism falls and stays down for five years; legitimacy and radicals pay. */
export function suppressMovement(st: GameState, c: Country, id: string): boolean {
  const m = c.polMovements?.[id]; if (!m || (m.suppressedUntil !== undefined && st.tick < m.suppressedUntil)) return false;
  m.activism *= 0.3; m.suppressedUntil = st.tick + MOVEMENT.suppressMonths;
  c.legitimacy = clamp(c.legitimacy - MOVEMENT.suppressLegit, 0, 100);
  for (const r of regionsOf(st, c.id)) r.radical = clamp(r.radical + MOVEMENT.suppressRadical, 0, 0.95);
  log(st, { type: 'politics', text: `${c.name} represses the ${MOVEMENTS[id].en.toLowerCase()}.`, textVi: `${c.nameVi} đàn áp ${MOVEMENTS[id].vi.toLowerCase()}.`, actors: [c.id] });
  return true;
}

export const movementIdeologyVi = (id: string) => IDEOLOGIES[MOVEMENTS[id]?.ideology]?.vi ?? id;

/** AGIT-01 design parameters: support added by an invited agitator; authority the invitation holds. */
export const AGITATOR_INVITE = { support: 0.1, authority: 30 } as const;

/** AGIT-01: exiled agitators a country may invite into a movement (CG-75 figures of other countries, of the
 * movement's ideology, alive and of age, not already invited anywhere). Deterministic order. */
export function exiledAgitators(st: GameState, c: Country, id: string): { name: string; from: string; born: number; died: number | null }[] {
  const ideo = MOVEMENTS[id]?.ideology; if (!ideo) return [];
  const y = st.date.y;
  const taken = new Set(Object.values(st.countries).flatMap((x) => Object.values(x.polMovements ?? {}).map((m) => m.invited?.name).filter(Boolean) as string[]));
  return (data().db.political?.figures ?? []).filter((f) => f.country !== c.id && f.ideology === ideo && y - f.born >= 22 && y - f.born <= 80 && (f.died === null || y < f.died) && !taken.has(f.name))
    .sort((a, b) => a.born - b.born || a.name.localeCompare(b.name)).slice(0, 6).map((f) => ({ name: f.name, from: f.country, born: f.born, died: f.died }));
}
export const invitedAuthority = (c: Country) => Object.values(c.polMovements ?? {}).filter((m) => m.invited).length * AGITATOR_INVITE.authority;

/** Player command: invite an exiled agitator into one of the country's movements. */
export function inviteAgitator(st: GameState, c: Country, id: string, name: string, authorityFree: number): string | null {
  const m = c.polMovements?.[id]; if (!m) return 'No such movement';
  if (!toolOk(st, c, 'invite_agitator')) return TOOL_REQ.invite_agitator.vi; // UNLOCK-01
  if (m.invited) return 'This movement already has an invited agitator';
  const f = exiledAgitators(st, c, id).find((x) => x.name === name); if (!f) return 'Agitator not available';
  if (authorityFree < AGITATOR_INVITE.authority) return 'Not enough authority';
  m.invited = f; m.agitator = f.name;
  log(st, { type: 'politics', text: `${c.name} invites ${f.name} to lead the ${MOVEMENTS[id].en.toLowerCase()}.`, textVi: `${c.nameVi} mời ${f.name} dẫn dắt ${MOVEMENTS[id].vi.toLowerCase()}.`, actors: [c.id] });
  return null;
}
