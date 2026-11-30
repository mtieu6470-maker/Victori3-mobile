// WAVE-01 (V3 plan item 3.3, "The Great Wave" reference: named flagships, ships sold between navies, gunboat
// diplomacy; original rules, numbers and wording).
// - Flagship: the player orders a named capital ship of the best class its technology allows. It costs several
//   ordinary ships and takes two years to build; once ready it may lead a fleet, whose power rises, and the country
//   gains prestige each month (at most two flagships count).
// - Gunboat diplomacy: a fleet makes a show of force off a coastal country we are not at war with, which must lead its
//   own market. If the fleet's power is at least 1.5 times the target's whole navy, the target must open its market
//   (import openness at least 0.5 on every good) for five years — as Perry's squadron opened Japan in 1853–54. The
//   target loses legitimacy and resents us; we gain infamy. One show of force every two years.
// - Selling ships: ships pass to a country at peace with us and not hostile, for 70 % of the year's ship price each.
//   An AI buyer accepts only when it wants more ships than it has and can pay.
// Player only (commands); the AI does none of this, so Historical Mode AI is unchanged. Deterministic, no RNG.
import { addRel, clamp, getRel, log } from '../core';
import type { Country, GameState } from '../types';
import { CLASS_ROLE, shipCostAt } from './fleet';
import { SHIP_CLASSES, shipClasses } from './armyComposition';
import { fleets, fleetPower, navyDefence } from './fleets';

export interface Flagship { id: string; name: string; cls: string; ordered: number; ready: number; fleet?: string }
export interface ForcedOpening { by: string; since: number; until: number }

/** Design parameters. */
export const WAVE = {
  flagshipShips: 4, buildMonths: 24, maxFlagships: 2, fleetBonus: 0.2, prestige: 0.15,
  forceRatio: 1.5, openYears: 5, openFloor: 0.5, infamy: 3, legitimacy: 6, relations: -25, restMonths: 24,
  salePrice: 0.7, minRelations: 0,
} as const;

export const flagships = (c: Country): Flagship[] => c.flagships ?? [];
export const flagshipReady = (st: GameState, f: Flagship) => st.tick >= f.ready;
/** The best capital-ship class the country can build now. */
export function flagshipClass(c: Country): string {
  const caps = shipClasses(c).filter((k) => CLASS_ROLE[k.id] === 'capital');
  return caps.length ? caps[caps.length - 1].id : 'ship_of_the_line';
}
export const flagshipClassVi = (cls: string) => SHIP_CLASSES.find((k) => k.id === cls)?.vi ?? cls;
export const flagshipCost = (st: GameState) => WAVE.flagshipShips * shipCostAt(st);

/** Power multiplier of a fleet from the ready flagships leading it. */
export function flagshipBonus(st: GameState, c: Country, fleetId: string): number {
  return 1 + WAVE.fleetBonus * flagships(c).filter((f) => f.fleet === fleetId && flagshipReady(st, f)).length;
}

export function orderFlagship(st: GameState, c: Country, name: string): string | null {
  if (flagships(c).length >= WAVE.maxFlagships) return `Tối đa ${WAVE.maxFlagships} soái hạm`;
  const cost = flagshipCost(st);
  if (c.treasury < cost) return 'Ngân khố không đủ';
  c.treasury -= cost;
  c.flagshipSeq = (c.flagshipSeq ?? 0) + 1;
  const f: Flagship = { id: `${c.id}_f${c.flagshipSeq}`, name: name.trim().slice(0, 40) || `Soái hạm ${c.flagshipSeq}`, cls: flagshipClass(c), ordered: st.tick, ready: st.tick + WAVE.buildMonths };
  (c.flagships ??= []).push(f);
  log(st, { type: 'military', text: `${c.name} lays down the flagship ${f.name}.`, textVi: `${c.nameVi} khởi đóng soái hạm ${f.name} (${flagshipClassVi(f.cls)}).`, actors: [c.id] });
  return null;
}

export function assignFlagship(c: Country, id: string, fleet: string | null): string | null {
  const f = flagships(c).find((x) => x.id === id); if (!f) return 'No such flagship';
  if (fleet !== null && !fleets(c).some((x) => x.id === fleet)) return 'No such fleet';
  if (fleet === null) delete f.fleet; else f.fleet = fleet;
  return null;
}

const coastal = (st: GameState, id: string) => st.regions.some((r) => r.owner === id && r.coastal);
const atWarWith = (st: GameState, a: string, b: string) => st.wars.some((w) => (w.attackers.members.includes(a) && w.defenders.members.includes(b)) || (w.defenders.members.includes(a) && w.attackers.members.includes(b)));

/** Why a show of force cannot be made now (null when it can). `leadsMarket` tells whether the target sets its own trade policy. */
export function showOfForceBlock(st: GameState, c: Country, fleetId: string, targetId: string, leadsMarket: boolean): string | null {
  const t = st.countries[targetId]; const f = fleets(c).find((x) => x.id === fleetId);
  if (!f) return 'No such fleet';
  if (!t?.alive || t.id === c.id) return 'Mục tiêu không hợp lệ';
  if (t.decentralized) return 'Không có chính quyền tập trung để ép mở cửa';
  if (atWarWith(st, c.id, t.id)) return 'Đang chiến tranh với nước này';
  if (!coastal(st, t.id)) return 'Nước này không có bờ biển';
  if (!leadsMarket) return 'Nước này không tự quyết thị trường của mình';
  if (t.forcedOpen && st.tick < t.forcedOpen.until) return 'Thị trường nước này đang bị ép mở';
  if (c.gunboatRest !== undefined && st.tick < c.gunboatRest) return `Phải chờ thêm ${c.gunboatRest - st.tick} tháng`;
  const mine = fleetPower(st, c, f, 'blockade'), theirs = navyDefence(st, t);
  if (mine < WAVE.forceRatio * theirs) return `Hạm đội chưa đủ mạnh (${mine.toFixed(0)} so với ${(WAVE.forceRatio * theirs).toFixed(0)} cần)`;
  return null;
}

export function showOfForce(st: GameState, c: Country, fleetId: string, targetId: string, leadsMarket: boolean): string | null {
  const why = showOfForceBlock(st, c, fleetId, targetId, leadsMarket); if (why) return why;
  const t = st.countries[targetId];
  t.forcedOpen = { by: c.id, since: st.tick, until: st.tick + WAVE.openYears * 12 };
  addRel(st, c.id, t.id, WAVE.relations);
  c.infamy += WAVE.infamy;
  t.legitimacy = clamp(t.legitimacy - WAVE.legitimacy, 0, 100);
  c.gunboatRest = st.tick + WAVE.restMonths;
  log(st, { type: 'diplomacy', text: `${c.name}'s fleet forces ${t.name} to open its ports.`, textVi: `Hạm đội ${c.nameVi} ép ${t.nameVi} mở cửa cảng trong ${WAVE.openYears} năm.`, actors: [c.id, t.id] });
  return null;
}

/** Whether a market led by this country is forced open now (read by economy.ts goodOpenness). */
export const forcedOpen = (st: Pick<GameState, 'tick'>, leader: Country) => !!leader.forcedOpen && st.tick < leader.forcedOpen.until;

/** Price the buyer pays for n ships. */
export const salePrice = (st: GameState, n: number) => Math.round(n * WAVE.salePrice * shipCostAt(st));
/** Why the buyer would refuse (null when it accepts). */
export function saleBlock(st: GameState, c: Country, buyerId: string, n: number): string | null {
  const b = st.countries[buyerId];
  if (!b?.alive || b.id === c.id) return 'Người mua không hợp lệ';
  if (!Number.isInteger(n) || n < 1) return 'Số tàu không hợp lệ';
  if (n > Math.floor(c.navy.strength)) return 'Không đủ tàu';
  if (atWarWith(st, c.id, b.id)) return 'Đang chiến tranh với nước này';
  if (getRel(st, c.id, b.id) < WAVE.minRelations) return 'Quan hệ quá xấu';
  if (b.id !== st.player && b.navy.target - b.navy.strength < n) return 'Nước này không cần thêm chừng ấy tàu';
  if (b.treasury < salePrice(st, n)) return 'Nước này không đủ tiền';
  return null;
}
export function sellShips(st: GameState, c: Country, buyerId: string, n: number): string | null {
  const why = saleBlock(st, c, buyerId, n); if (why) return why;
  const b = st.countries[buyerId]; const price = salePrice(st, n);
  c.navy.strength -= n; c.navy.target = Math.max(0, c.navy.target - n);
  b.navy.strength += n;
  b.treasury -= price; c.treasury += price;
  addRel(st, c.id, b.id, 5);
  log(st, { type: 'diplomacy', text: `${c.name} sells ${n} warships to ${b.name}.`, textVi: `${c.nameVi} bán ${n} chiến hạm cho ${b.nameVi}.`, actors: [c.id, b.id] });
  return null;
}

/** Monthly: prestige from ready flagships, flagships of dissolved fleets released, forced openings ended. */
export function greatWaveMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (c.flagships) {
      if (!c.alive) { delete c.flagships; continue; }
      for (const f of c.flagships) if (f.fleet && !fleets(c).some((x) => x.id === f.fleet)) delete f.fleet;
      const ready = c.flagships.filter((f) => flagshipReady(st, f)).length;
      c.prestige += WAVE.prestige * Math.min(ready, WAVE.maxFlagships);
      for (const f of c.flagships) if (f.ready === st.tick) log(st, { type: 'military', text: `The flagship ${f.name} is commissioned.`, textVi: `Soái hạm ${f.name} của ${c.nameVi} được đưa vào biên chế.`, actors: [c.id] });
    }
    if (c.forcedOpen && (st.tick >= c.forcedOpen.until || !st.countries[c.forcedOpen.by]?.alive)) delete c.forcedOpen;
  }
}
