// LOBBY-01: political lobbies (V3 reference: interest groups form lobbies for or against a foreign country; they
// pull relations their way and resent a government that acts against them; original rules and numbers).
// Lobbies are derived each year from relations, rivalries and alliances (stored, for display and continuity).
// Their effects apply in Sandbox and in the player's country only, so Historical Mode AI keeps its calibrated
// diplomacy, as with coups (POL-03), movements (POL-04) and interest-group traits (IG-02). No random draws.
import type { Country, GameState, IG } from '../types';
import { getRel, addRel, relKey } from '../core';
import { allied, rivals } from './diplomacy';

export interface Lobby { target: string; pro: boolean; igs: IG[]; since: number }

/** Design parameters: relations that create a lobby, how many per country, monthly relation pull, and the
 * approval cost to the backing groups when the government acts against the lobby. */
export const LOBBY = { proAt: 40, antiAt: -40, max: 3, pull: 0.3, angry: 2 } as const;
const PRO_IGS: IG[] = ['industrialists', 'intelligentsia'];
const ANTI_IGS: IG[] = ['armed_forces', 'landowners'];

const atWarWith = (st: GameState, a: string, b: string) => st.wars.some((w) => (w.attackers.members.includes(a) && w.defenders.members.includes(b)) || (w.defenders.members.includes(a) && w.attackers.members.includes(b)));

/** Candidate lobbies of a country, strongest reasons first (deterministic). */
function candidates(st: GameState, c: Country): Omit<Lobby, 'since'>[] {
  const out: { l: Omit<Lobby, 'since'>; w: number }[] = [];
  for (const o of Object.values(st.countries)) {
    if (!o.alive || o.id === c.id || o.decentralized) continue;
    const r = getRel(st, c.id, o.id);
    if (allied(st, c.id, o.id) || r >= LOBBY.proAt) out.push({ l: { target: o.id, pro: true, igs: PRO_IGS }, w: r + (allied(st, c.id, o.id) ? 50 : 0) + Math.sqrt(Math.max(0, o.gdp)) / 1e4 });
    else if (rivals(st, c.id, o.id) || r <= LOBBY.antiAt) out.push({ l: { target: o.id, pro: false, igs: ANTI_IGS }, w: -r + (rivals(st, c.id, o.id) ? 50 : 0) + Math.sqrt(Math.max(0, o.gdp)) / 1e4 });
  }
  return out.sort((a, b) => b.w - a.w || a.l.target.localeCompare(b.l.target)).slice(0, LOBBY.max).map((x) => x.l);
}

export const lobbiesBite = (st: GameState, c: Country) => st.mode === 'sandbox' || c.id === st.player;

/** Whether the government acts against a lobby: war with a favoured country, or alliance / warm ties with a hated one. */
export const lobbyAngry = (st: GameState, c: Country, l: Lobby) => (l.pro ? atWarWith(st, c.id, l.target) || getRel(st, c.id, l.target) < 0 : allied(st, c.id, l.target) || getRel(st, c.id, l.target) > 30);

/** Monthly: lobbies re-form each January; their pull and their groups' resentment act where lobbies bite. */
export function lobbiesMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized) { if (c.lobbies) delete c.lobbies; continue; }
    if (st.date.m === 1 || !c.lobbies) {
      const old = new Map((c.lobbies ?? []).map((l) => [`${l.target}|${l.pro}`, l.since]));
      const ls = candidates(st, c).map((l) => ({ ...l, since: old.get(`${l.target}|${l.pro}`) ?? st.tick }));
      if (ls.length) c.lobbies = ls; else delete c.lobbies;
    }
    if (!c.lobbies || !lobbiesBite(st, c)) continue;
    for (const l of c.lobbies) {
      if (!st.countries[l.target]?.alive) continue;
      const strength = l.igs.reduce((s, g) => s + (c.igs[g]?.clout ?? 0), 0);
      addRel(st, c.id, l.target, (l.pro ? 1 : -1) * LOBBY.pull * Math.min(1, strength * 3));
      if (lobbyAngry(st, c, l)) { const m = (c.igMods ??= {}); for (const g of l.igs) m[`ig_${g}`] = (m[`ig_${g}`] ?? 0) - LOBBY.angry; }
    }
  }
}
void relKey;
