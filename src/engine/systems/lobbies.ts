// LOBBY-01: foreign-policy lobbies (V3 reference: interest groups form lobbies for or against a foreign country; they
// are pleased when policy follows them and angry when it does not, and they colour the country's diplomacy).
// Original rules: once a year (staggered) a country forms at most two lobbies for close friends (ally or relations
// ≥ 60, not its own subjects) and one against a rival or bitter enemy (relations ≤ −60), preferring powerful ones. Commercial and liberal groups back friendly
// lobbies, the army, landowners and clergy hostile ones; a lobby's clout is the sum of its members' clout.
import { getRel } from '../core';
import type { Country, GameState, IG } from '../types';
import { hash } from './commanders';
import { allied, powerScore, rivals } from './diplomacy';

export interface Lobby { target: string; pro: boolean; igs: IG[]; clout: number }

export const LOBBY = {
  proIgs: ['industrialists', 'petty_bourgeoisie', 'intelligentsia'] as IG[],
  antiIgs: ['armed_forces', 'landowners', 'clergy'] as IG[],
  maxPro: 2, maxAnti: 1, proRel: 60, antiRel: -60, powerWeight: 80,
  /** Approval of member groups: pro lobby (war, rivalry, alliance with the target); anti lobby (alliance, war, rivalry). */
  pro: { war: -3, rival: -2, ally: 1 }, anti: { ally: -3, war: 1, rival: 0.5 },
  /** Alliance acceptance per unit of lobby clout (towards the lobby's target). */
  alliance: 4,
} as const;

const atWarWith = (st: GameState, a: string, b: string) => st.wars.some((w) => (w.attackers.members.includes(a) && w.defenders.members.includes(b)) || (w.defenders.members.includes(a) && w.attackers.members.includes(b)));

/** The lobbies a country would form now (deterministic). */
export function formLobbies(st: GameState, c: Country): Lobby[] {
  if (c.decentralized) return [];
  const others = Object.values(st.countries).filter((o) => o.alive && o.id !== c.id && !o.decentralized);
  const clout = (igs: readonly IG[]) => igs.reduce((s, g) => s + (c.igs[g]?.clout ?? 0), 0);
  // a friend matters more the more powerful it is (relative to us); one's own subjects are not foreign policy
  const weight = (o: Country) => LOBBY.powerWeight * Math.min(1, powerScore(st, o) / Math.max(1e-9, powerScore(st, c)));
  const pro = others.filter((o) => o.overlord !== c.id && (allied(st, c.id, o.id) || getRel(st, c.id, o.id) >= LOBBY.proRel))
    .map((o) => ({ o, w: getRel(st, c.id, o.id) + (allied(st, c.id, o.id) ? 50 : 0) + weight(o) }))
    .sort((a, b) => b.w - a.w || powerScore(st, b.o) - powerScore(st, a.o) || a.o.id.localeCompare(b.o.id)).slice(0, LOBBY.maxPro);
  const anti = others.filter((o) => rivals(st, c.id, o.id) || getRel(st, c.id, o.id) <= LOBBY.antiRel)
    .map((o) => ({ o, w: -getRel(st, c.id, o.id) + (rivals(st, c.id, o.id) ? 50 : 0) + weight(o) }))
    .sort((a, b) => b.w - a.w || a.o.id.localeCompare(b.o.id)).slice(0, LOBBY.maxAnti);
  return [
    ...pro.map(({ o }) => ({ target: o.id, pro: true, igs: [...LOBBY.proIgs], clout: clout(LOBBY.proIgs) })),
    ...anti.map(({ o }) => ({ target: o.id, pro: false, igs: [...LOBBY.antiIgs], clout: clout(LOBBY.antiIgs) })),
  ];
}

/** Approval change for interest group `ig` from the country's lobbies and its present policy. */
export function lobbyApproval(st: GameState, c: Country, ig: IG): number {
  let a = 0;
  for (const l of c.lobbies ?? []) if (l.igs.includes(ig)) a += lobbyEffect(st, c, l);
  return a;
}

/** Approval change one lobby gives each of its member groups under the present policy. */
export function lobbyEffect(st: GameState, c: Country, l: Lobby): number {
  if (!st.countries[l.target]?.alive) return 0;
  const war = atWarWith(st, c.id, l.target), riv = rivals(st, c.id, l.target), ally = allied(st, c.id, l.target);
  return l.pro ? (war ? LOBBY.pro.war : 0) + (riv ? LOBBY.pro.rival : 0) + (ally ? LOBBY.pro.ally : 0)
    : (ally ? LOBBY.anti.ally : 0) + (war ? LOBBY.anti.war : 0) + (riv ? LOBBY.anti.rival : 0);
}

/** Lobby pull of country `c` towards `target`: positive for a friendly lobby, negative for a hostile one. */
export function lobbyPull(c: Country | undefined, target: string): number {
  let s = 0;
  for (const l of c?.lobbies ?? []) if (l.target === target) s += (l.pro ? 1 : -1) * l.clout;
  return s;
}

export function lobbiesMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized) { if (c.lobbies) delete c.lobbies; continue; }
    if ((st.tick + hash(`${c.id}|lobby`)) % 12 !== 0) {
      if (c.lobbies) { c.lobbies = c.lobbies.filter((l) => st.countries[l.target]?.alive); if (!c.lobbies.length) delete c.lobbies; }
      continue;
    }
    const ls = formLobbies(st, c);
    if (ls.length) c.lobbies = ls; else delete c.lobbies;
  }
}
