// NAVY-01: admirals, sea control, naval battles and blockades (V3 reference: fleets led by admirals contest the
// seas; a navy that controls the sea blockades the enemy's coasts, cutting trade and wearing down the war effort).
// Original rules and numbers. Like MIL-02 generals, everything here is deterministic and hash-based — no draws from
// the simulation RNG — so adding the naval war leaves each seeded campaign's random sequence intact.
import { data } from '../data/db';
import { clamp, log } from '../core';
import type { Country, GameState, War } from '../types';
import { type General, gainExperience, generalFactor, hash, makeCommander, skill } from './commanders';
import { navalStrength } from './military';

export interface NavalReport { tick: number; att: string; def: string; attAdm?: string; defAdm?: string; attLoss: number; defLoss: number; winner: 'a' | 'd' }
/** Per war: sea control (−1 defenders … +1 attackers), the blockading side and its intensity, naval battles. */
export interface NavalWar { control: number; blockade?: 'a' | 'd'; intensity?: number; battles: number; reports?: NavalReport[] }

/** Design parameters. */
export const NAVY = {
  shipsPerAdmiral: 30, maxAdmirals: 4, minShips: 2,
  /** A weaker fleet stays in port (fleet in being) below this share of the enemy's effective strength. */
  sortieRatio: 0.25,
  /** Chance per month (hash-based) that two contesting fleets meet in battle. */
  battleChance: 0.35,
  /** Ships lost, as a share of the smaller fleet, by the loser and the winner of a battle. */
  loserLoss: 0.08, winnerLoss: 0.03,
  /** Sea control above which a side blockades the enemy coast, and the effective strength it needs. */
  blockadeAt: 0.4, blockadeMin: 2,
  /** Effects on a blockaded country at full intensity: trade capacity, tariff income, war exhaustion per month. */
  trade: -0.25, tariff: -0.4, exhaustion: 0.5,
  /** War-score bonus at full intensity for the blockading side. */
  score: 10,
  /** NAVY-02: months to prepare a naval invasion, and the landing force's strength factor in the landing battle. */
  invasionPrep: 3, landing: 0.7,
} as const;

/** NAVY-02: a planned naval invasion of one side: target coastal region and the tick the troops are ready. */
export interface Invasion { side: 'a' | 'd'; region: string; ready: number; planned: number }

/** Deterministic target: an enemy-held coastal war-goal region, else the enemy leader's capital, else the most populous enemy coast. */
export function invasionTarget(st: GameState, w: War, side: 'a' | 'd'): string | null {
  const foes = new Set(side === 'a' ? w.defenders.members : w.attackers.members);
  const coast = st.regions.filter((r) => r.coastal && foes.has(r.controller));
  if (!coast.length) return null;
  const goals = new Set(w.goals.filter((g) => (side === 'a') === w.attackers.members.includes(g.by)).flatMap((g) => g.regions ?? []));
  const g = coast.filter((r) => goals.has(r.id)).sort((a, b) => b.pop - a.pop || a.id.localeCompare(b.id))[0];
  if (g) return g.id;
  const cap = st.countries[side === 'a' ? w.defenders.leader : w.attackers.leader]?.capital;
  const c = coast.find((r) => r.id === cap); if (c) return c.id;
  return [...coast].sort((a, b) => b.pop - a.pop || a.id.localeCompare(b.id))[0].id;
}
export function planInvasion(st: GameState, w: War, side: 'a' | 'd', region: string): Invasion {
  w.invasions = (w.invasions ?? []).filter((x) => x.side !== side);
  const inv: Invasion = { side, region, ready: st.tick + NAVY.invasionPrep, planned: st.tick };
  w.invasions.push(inv);
  return inv;
}
export function endInvasion(w: War, side: 'a' | 'd'): void {
  if (!w.invasions) return; w.invasions = w.invasions.filter((x) => x.side !== side); if (!w.invasions.length) delete w.invasions;
}

const u01 = (s: string) => hash(s) / 4294967296;

/** A historical admiral (CG-73, `naval: true`) of serving age who has not served yet; the eldest first. */
function historicalAdmiral(st: GameState, c: Country): General | null {
  const y = st.date.y;
  const used = new Set([...(c.admirals ?? []).map((g) => g.name), ...(c.admiralsUsed ?? [])]);
  const cand = (data().db.historical_generals ?? []).filter((h) => h.country === c.id && h.naval && !/commander/i.test(h.name) && !used.has(h.name) && y - h.born >= 35 && y - h.born < 70 && (h.died === null || y < h.died)).sort((a, b) => a.born - b.born || a.name.localeCompare(b.name));
  const h = cand[0]; if (!h) return null;
  (c.admiralsUsed ??= []).push(h.name);
  return { id: `${c.id}_ha${c.admiralsUsed.length}`, name: h.name, rank: Math.min(3, Math.max(1, h.rank - 1)) as 1 | 2 | 3, traits: h.traits.length ? h.traits : ['popular'], xp: h.rank >= 3 ? 8 : 3, born: h.born, battles: 0, wins: 0, historical: true };
}

/** Admirals in step with the size of the navy (one per 30 ships, at most 4); retirement at 70 or death. */
function admiralsMonth(st: GameState): void {
  const hist = data().db.historical_generals ?? [];
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized || c.navy.strength < NAVY.minShips) { if (c.admirals) delete c.admirals; continue; }
    const want = Math.max(1, Math.min(NAVY.maxAdmirals, Math.ceil(c.navy.strength / NAVY.shipsPerAdmiral)));
    const died = (g: General) => g.historical && hist.some((h) => h.name === g.name && h.died !== null && st.date.y >= h.died);
    c.admirals = (c.admirals ?? []).filter((g) => st.date.y - g.born < 70 && !died(g));
    c.admiralSeq ??= 0;
    while (c.admirals.length < want) { const n = ++c.admiralSeq; c.admirals.push(historicalAdmiral(st, c) ?? makeCommander(st, c, `${c.id}#adm${n}`, `${c.id}_a${n}`)); }
    if (c.admirals.length > want + 1) c.admirals = [...c.admirals].sort((a, b) => b.xp - a.xp).slice(0, want + 1);
  }
}

/** The best admiral of a side (deterministic: skill, id), with the country they serve. */
export function leadAdmiral(st: GameState, ids: string[]): { g: General; c: string } | null {
  let best: { g: General; c: string } | null = null;
  for (const id of ids) for (const g of st.countries[id]?.admirals ?? []) if (!best || skill(g) > skill(best.g) || (skill(g) === skill(best.g) && g.id < best.g.id)) best = { g, c: id };
  return best;
}
/** Effective naval power of a side: ships × quality × technology, times the lead admiral's skill. */
export function sidePower(st: GameState, ids: string[]): { power: number; ships: number; adm: { g: General; c: string } | null } {
  let power = 0, ships = 0;
  for (const id of ids) { const c = st.countries[id]; if (!c?.alive) continue; power += navalStrength(c); ships += c.navy.strength; }
  const adm = leadAdmiral(st, ids);
  const f = adm ? Math.sqrt(generalFactor(adm.g, true) * generalFactor(adm.g, false)) : 0.95;
  return { power: power * f, ships, adm };
}

const activeOf = (w: War, ms: string[]) => (w.nominal?.length ? ms.filter((m) => !w.nominal!.includes(m)) : ms);
const hasCoast = (st: GameState, id: string) => st.regions.some((r) => r.owner === id && r.coastal);

/** War-score bonus of the blockade for the attackers (negative when the defenders blockade). */
export const blockadeScore = (w: War) => (w.naval?.blockade ? (w.naval.blockade === 'a' ? 1 : -1) * NAVY.score * (w.naval.intensity ?? 0) : 0);

function warAtSea(st: GameState, w: War, blockaded: Map<string, number>): void {
  const A = sidePower(st, activeOf(w, w.attackers.members)), D = sidePower(st, activeOf(w, w.defenders.members));
  if (A.power + D.power < 0.5) { delete w.naval; return; }
  const nw: NavalWar = (w.naval ??= { control: 0, battles: 0 });
  // naval battle: both fleets at sea, neither hopelessly outnumbered
  const weak = Math.min(A.power, D.power), strong = Math.max(A.power, D.power);
  if (weak > 0.5 && weak >= NAVY.sortieRatio * strong && u01(`${w.id}|sea|${st.tick}`) < NAVY.battleChance) {
    const pa = Math.pow(A.power, 1.5) / (Math.pow(A.power, 1.5) + Math.pow(D.power, 1.5));
    const win = u01(`${w.id}|win|${st.tick}`) < pa;
    const engaged = Math.min(A.ships, D.ships);
    const sink = (ids: string[], f: number) => {
      const tot = ids.reduce((s, x) => s + (st.countries[x]?.alive ? st.countries[x].navy.strength : 0), 0); let lost = 0;
      for (const id of ids) { const c = st.countries[id]; if (!c?.alive || tot <= 0) continue; const l = Math.min(c.navy.strength, (c.navy.strength / tot) * engaged * f); c.navy.strength -= l; lost += l; }
      return Math.round(lost * 10) / 10;
    };
    const attIds = activeOf(w, w.attackers.members), defIds = activeOf(w, w.defenders.members);
    const attLoss = sink(attIds, win ? NAVY.winnerLoss : NAVY.loserLoss), defLoss = sink(defIds, win ? NAVY.loserLoss : NAVY.winnerLoss);
    if (A.adm) gainExperience(A.adm.g, win); if (D.adm) gainExperience(D.adm.g, !win);
    nw.battles++;
    const rep: NavalReport = { tick: st.tick, att: A.adm?.c ?? attIds[0], def: D.adm?.c ?? defIds[0], attAdm: A.adm?.g.name, defAdm: D.adm?.g.name, attLoss, defLoss, winner: win ? 'a' : 'd' };
    (nw.reports ??= []).push(rep); if (nw.reports.length > 8) nw.reports.splice(0, nw.reports.length - 8);
    if (st.player && (attIds.includes(st.player) || defIds.includes(st.player))) {
      const wn = st.countries[win ? rep.att : rep.def];
      log(st, { type: 'war', text: `Naval battle (${w.name}): ${wn?.name} wins; ships lost ${attLoss} / ${defLoss}.`, textVi: `Hải chiến (${w.name}): ${wn?.nameVi} thắng; tàu mất ${attLoss} / ${defLoss}.`, actors: [rep.att, rep.def] });
    }
  }
  // sea control after the battle (losses count) and the blockade it allows
  const A2 = sidePower(st, activeOf(w, w.attackers.members)), D2 = sidePower(st, activeOf(w, w.defenders.members));
  const tot = A2.power + D2.power;
  nw.control = tot > 0 ? Math.round(((A2.power - D2.power) / tot) * 1000) / 1000 : 0;
  // NAVY-02: an invasion fleet that lost the sea cannot sail
  for (const inv of [...(w.invasions ?? [])]) if ((inv.side === 'a' ? nw.control : -nw.control) <= 0) endInvasion(w, inv.side);
  const side = nw.control > NAVY.blockadeAt && A2.power >= NAVY.blockadeMin ? 'a' : -nw.control > NAVY.blockadeAt && D2.power >= NAVY.blockadeMin ? 'd' : undefined;
  if (!side) { delete nw.blockade; delete nw.intensity; return; }
  const victims = activeOf(w, side === 'a' ? w.defenders.members : w.attackers.members).filter((id) => st.countries[id]?.alive && !st.countries[id].decentralized && hasCoast(st, id));
  if (!victims.length) { delete nw.blockade; delete nw.intensity; return; }
  nw.blockade = side; nw.intensity = Math.round(clamp((Math.abs(nw.control) - NAVY.blockadeAt) / (1 - NAVY.blockadeAt), 0.2, 1) * 1000) / 1000;
  for (const id of victims) blockaded.set(id, Math.max(blockaded.get(id) ?? 0, nw.intensity));
}

/** Monthly, after the land war: admirals, then each war at sea; blockade effects apply from the next month. */
export function navalWarMonth(st: GameState): void {
  admiralsMonth(st);
  for (const c of Object.values(st.countries)) if (c.warMods) delete c.warMods;
  const blockaded = new Map<string, number>();
  for (const w of st.wars) warAtSea(st, w, blockaded);
  for (const [id, k] of blockaded) {
    const c = st.countries[id];
    c.warMods = { trade: NAVY.trade * k, tariff: NAVY.tariff * k };
    c.warExhaustion = clamp(c.warExhaustion + NAVY.exhaustion * k, 0, 100);
  }
}
