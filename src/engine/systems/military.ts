// Military Engine (shared): army/navy strength, recruitment, fronts, battles, occupation, war score, peace.
import { WS, lowestWarSupport, memberSupport, supportCollapse, updateWarSupport } from './warSupport';
import { liberateNation } from './independence';
import { mod } from '../mods';
import { postwarNorm, POST_1945_NORM } from './diplomacy';
import { data, seaOpen } from '../data/db';
import type { Country, GameState, War, WarGoal } from '../types';
import { clamp, log, rand, addRel, setRel, dateStr, dateToTick } from '../core';
import { MODES } from '../modes';
import { techEffect } from './economy';
import { setLaw } from './politics';
import { transferRegion, createNation, makeSubject, killCountry, annexCountry } from '../world';
import { casualtyFactor, generalFactor, leadGeneral, recordBattle } from './commanders';
import { MOB, MOBILIZE, aiMobOptions, armyFactors, mobActive, mobCasualties } from './armyComposition';
import { ORDER, orderOf } from './fronts';
import { blockadeScore, endInvasion, invasionTarget, NAVY, planInvasion } from './navalWar';
import { REVOLT, controlledPop, revolutionCrushed, revolutionTriumphs } from './revolution';
import { regionsOf } from '../cache';
import { devastateByBattle } from './devastation';

const ARMY_LAW: Record<string, number> = { feudal_levies: 0.75, professional_army: 1.15, mass_conscription: 1.05 };
const MOBILIZATION: Record<string, number> = { feudal_levies: 0.02, professional_army: 0.012, mass_conscription: 0.035 };

export const atWar = (st: GameState, id: string) => st.wars.some((w) => w.attackers.members.includes(id) || w.defenders.members.includes(id));
export function enemiesOf(st: GameState, id: string): string[] {
  const out = new Set<string>();
  for (const w of st.wars) { if (w.attackers.members.includes(id)) w.defenders.members.forEach((x) => out.add(x)); else if (w.defenders.members.includes(id)) w.attackers.members.forEach((x) => out.add(x)); }
  return [...out];
}

export function armyStrength(st: GameState, c: Country): number {
  return c.army.manpower * c.army.quality * c.army.supply * c.army.morale * (c.army.mobilized ? MOBILIZE.strength : 1);
}
export function navalStrength(c: Country) { return c.navy.strength * c.navy.quality * (1 + techEffect(c, 'navy_quality')); }

export function militaryMonth(st: GameState) {
  // LAW-CAL-01: record mass mobilisation (fighting members of great wars) for the suffrage movement
  const mobilised = new Set<string>();
  for (const w of st.wars) if (w.kind === 'great') for (const id of [...w.attackers.members, ...w.defenders.members]) if (!(w.nominal ?? []).includes(id) && st.countries[id]) mobilised.add(id);
  for (const id of mobilised) { const c = st.countries[id]; if (c.lastGreatWar === undefined || st.tick - c.lastGreatWar > 12) c.greatWarMonths = 0; c.greatWarMonths = (c.greatWarMonths ?? 0) + 1; c.lastGreatWar = st.tick; }
  for (const c of Object.values(st.countries)) {
    if (!c.alive) continue;
    const war = atWar(st, c.id);
    // MIL-03: AI countries mobilise for a war or a crisis they take part in, and stand down afterwards
    if (c.id !== st.player) c.army.mobilized = war || (st.plays ?? []).some((p) => p.attackers.includes(c.id) || p.defenders.includes(c.id)) || undefined;
    if (!c.army.mobilized) delete c.army.mobilized;
    if (c.id !== st.player) { const o = aiMobOptions(c); if (o) c.army.mobOptions = o; else delete c.army.mobOptions; } // MOB-02
    c.army.quality = (ARMY_LAW[c.laws.army] ?? 1) * (1 + techEffect(c, 'army_quality') + mod(c, 'army')) * (c.decentralized ? 0.55 : 1) * (c.kind === 'rebel' ? REVOLT.quality : 1); // REVOLT-01: rebel levies
    const p = st.marketPrices[c.customsUnion ?? c.id] ?? st.worldPrices;
    c.army.supply = clamp(1.4 - p.arms * 0.35, 0.35, 1) + (mobActive(c, 'rail_transport') ? MOB.supply : 0); // MOB-02
    c.army.morale = clamp(0.45 + c.legitimacy / 200 - c.warExhaustion / 250 - WS.morale * Math.max(0, -lowestWarSupport(st, c.id)) / 100 + (mobActive(c, 'rations') ? MOB.morale : 0), 0.2, 1); // WS-01
    const basePop = c.kind === 'rebel' ? controlledPop(st, c.id) : c.stats.pop; // REVOLT-01: rebels recruit where they rule
    const cap = basePop * (MOBILIZATION[c.laws.army] ?? 0.015) * (war ? 2 : c.army.mobilized ? MOBILIZE.manpowerCap : 1);
    const target = Math.min(c.army.target, cap);
    c.army.manpower += clamp(target - c.army.manpower, -c.army.manpower * 0.04, Math.max(500, basePop * 0.002 * (war ? 2 : 1)));
    c.army.manpower = Math.max(0, c.army.manpower);
    c.navy.strength += clamp(c.navy.target - c.navy.strength, -c.navy.strength * 0.03, 0.5 + c.navy.strength * 0.02);
    c.navy.quality = clamp(0.4 + techEffect(c, 'navy_quality') * 0.5 + (c.techs.includes('steamships') ? 0.3 : 0), 0.3, 2.5);
    if (!war) c.warExhaustion = Math.max(0, c.warExhaustion - 1.5);
  }
  for (const w of [...st.wars]) warMonth(st, w);
}

function sideStrength(st: GameState, members: string[], enemyCount: (id: string) => number): number {
  let s = 0;
  for (const id of members) { const c = st.countries[id]; if (c?.alive) s += armyStrength(st, c) / Math.max(1, enemyCount(id)); }
  return s;
}

/**
 * MIL-SUPPLY-01: an army is supplied from its own country's land. How much of a member's army can fight at a region
 * falls with the distance from the nearest region the member owns (centre to centre along land links; along sea
 * links, at a quarter of the distance, when its side commands the sea): all of it within `freeKm`, then decaying
 * (e^-(km-free)/scale), never below `floor`. Own land is fully supplied; deep advances and distant allies are not.
 */
export const SUPPLY = { freeKm: 500, scaleKm: 1500, seaWeight: 0.25, floor: 0.1, maxKm: 4000 };
let reachCache: { st: GameState | null; tick: number; m: Map<string, number> } = { st: null, tick: -1, m: new Map() };
/** REVOLT-01: a state that owns no land (rebels, provisional governments) is supplied from the regions it holds; a
 * region such a state holds does not supply its owner. */
export function landless(st: GameState, id: string): boolean { return st.countries[id]?.kind === 'rebel' || !regionsOf(st, id).length; }
/** Distance in km from region `start` to the nearest region that supplies `member` (Infinity beyond SUPPLY.maxKm). */
export function supplyKm(st: GameState, member: string, start: number, sea: boolean): number {
  const base = landless(st, member);
  const supplies = (i: number) => { const r = st.regions[i]; return base ? r.controller === member : r.owner === member && (r.controller === member || !landless(st, r.controller)); };
  if (supplies(start)) return 0;
  const d = data(), y = st.date.y;
  const best = new Map<number, number>([[start, 0]]);
  const heap: [number, number][] = [[0, start]];
  const push = (km: number, i: number) => {
    heap.push([km, i]);
    for (let k = heap.length - 1; k > 0;) { const p = (k - 1) >> 1; if (heap[p][0] < heap[k][0] || (heap[p][0] === heap[k][0] && heap[p][1] <= heap[k][1])) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = (): [number, number] => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let k = 0; ;) {
        const l = 2 * k + 1, r = l + 1; let m = k;
        const less = (a: number, b: number) => heap[a][0] < heap[b][0] || (heap[a][0] === heap[b][0] && heap[a][1] < heap[b][1]);
        if (l < heap.length && less(l, m)) m = l;
        if (r < heap.length && less(r, m)) m = r;
        if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [km, i] = pop();
    if (km > (best.get(i) ?? Infinity)) continue;
    if (supplies(i)) return km;
    if (km > SUPPLY.maxKm) break;
    const ns = d.landNeighbors[i], ks = d.landKm[i];
    for (let k = 0; k < ns.length; k++) { const j = d.regionIndex.get(ns[k])!; const nk = km + ks[k]; if (nk < (best.get(j) ?? Infinity)) { best.set(j, nk); push(nk, j); } }
    if (sea) for (const s of d.seaNeighbors[i]) { if (!seaOpen(s, y)) continue; const j = d.regionIndex.get(s.r)!; const nk = km + s.km * SUPPLY.seaWeight; if (nk < (best.get(j) ?? Infinity)) { best.set(j, nk); push(nk, j); } }
  }
  return Infinity;
}
/** Share (SUPPLY.floor..1) of `member`'s army that can fight at region index `at`; cached for the month. */
export function supplyReach(st: GameState, member: string, at: number, sea: boolean): number {
  if (SUPPLY.floor >= 1) return 1; // no supply limit (used to measure against the previous model)
  if (reachCache.st !== st || reachCache.tick !== st.tick) reachCache = { st, tick: st.tick, m: new Map() };
  const key = `${member}|${at}|${sea ? 1 : 0}`;
  const hit = reachCache.m.get(key); if (hit !== undefined) return hit;
  const km = supplyKm(st, member, at, sea);
  const v = Math.max(SUPPLY.floor, Math.min(1, Math.exp(-Math.max(0, km - SUPPLY.freeKm) / SUPPLY.scaleKm)));
  reachCache.m.set(key, v);
  return v;
}
/** MIL-SUPPLY-02: a navy has the upper hand at sea against another (and some navy to speak of). */
export function seaUpperHand(mine: number, theirs: number): boolean { return mine > 0.5 && mine > theirs; }
/** MIL-SUPPLY-02: a side supplies its armies over sea lanes only while it has the upper hand in this war at sea: the
 * sea control of the war at sea (NAVY-01, from the previous month) or, before the first naval month, the larger navy. */
export function seaHeld(w: War, side: 'a' | 'd', mine: number, theirs: number): boolean {
  const c = w.naval?.control;
  if (c !== undefined) return side === 'a' ? c > 0 : c < 0;
  return seaUpperHand(mine, theirs);
}
/** A side's strength that can fight at region index `at` (each member by its own supply reach). */
export function sideStrengthAt(st: GameState, members: string[], enemyCount: (id: string) => number, at: number, sea: boolean): number {
  let s = 0;
  for (const id of members) { const c = st.countries[id]; if (c?.alive) s += (armyStrength(st, c) / Math.max(1, enemyCount(id))) * supplyReach(st, id, at, sea); }
  return s;
}

/** MILACC-01: countries that granted military access (a treaty article in force) to any of `side`. */
export function accessGrantors(st: GameState, side: string[]): string[] {
  const s = new Set(side), out = new Set<string>();
  for (const p of st.pacts ?? []) if (p.until > st.tick) for (const ar of p.articles) if (ar.type === 'military_access' && s.has(ar.to) && !s.has(ar.from) && st.countries[ar.from]?.alive) out.add(ar.from);
  return [...out];
}
/** Regions controlled by `side` that touch regions controlled by the other side (land or reachable sea). */
export function frontTargets(st: GameState, attackers: string[], defenders: string[], navalOk: boolean): number[] {
  const d = data(); const out: number[] = [];
  const att = new Set(attackers), def = new Set(defenders);
  // MILACC-01: territory of a third country that granted the attacking side military access serves as a staging area
  for (const g of accessGrantors(st, attackers)) if (!def.has(g)) att.add(g);
  for (let i = 0; i < st.regions.length; i++) {
    const r = st.regions[i]; if (!def.has(r.controller)) continue;
    const touch = d.landNeighbors[i].some((n) => att.has(st.regions[d.regionIndex.get(n)!].controller)) ||
      (navalOk && r.coastal && d.seaNeighbors[i].some((s) => seaOpen(s, st.date.y) && att.has(st.regions[d.regionIndex.get(s.r)!].controller)));
    if (touch) out.push(i);
  }
  return out;
}

function warMonth(st: GameState, w: War) {
  const d = data();
  w.attackers.members = w.attackers.members.filter((m) => st.countries[m]?.alive);
  w.defenders.members = w.defenders.members.filter((m) => st.countries[m]?.alive);
  if (!w.attackers.members.length || !w.defenders.members.length) return endWar(st, w, w.attackers.members.length ? 'attackers' : 'defenders', 'collapse');
  const enemyCount = (id: string) => st.wars.filter((x) => x.attackers.members.includes(id) || x.defenders.members.includes(id)).length;
  // WW-01b: nominal belligerents (declared war, did not fight) neither fight nor are attacked.
  const active = (ms: string[]) => (w.nominal?.length ? ms.filter((m) => !w.nominal!.includes(m)) : ms);
  const actA = active(w.attackers.members), actD = active(w.defenders.members);
  const A = sideStrength(st, actA, enemyCount), D = sideStrength(st, actD, enemyCount);
  const navA = actA.reduce((s, m) => s + navalStrength(st.countries[m]), 0);
  const navD = actD.reduce((s, m) => s + navalStrength(st.countries[m]), 0);
  // FRONT-01: AI war leaders in Sandbox order an advance when clearly stronger, a defence when clearly weaker
  // (Historical Mode AI keeps the balanced order, so its calibration is unchanged)
  if (st.mode === 'sandbox') for (const side of ['a', 'd'] as const) {
    const leader = side === 'a' ? w.attackers.leader : w.defenders.leader; if (leader === st.player) continue;
    const r = side === 'a' ? A / Math.max(1, D) : D / Math.max(1, A);
    const o = r > 1.4 ? 'advance' : r < 0.7 ? 'defend' : undefined;
    if (o) (w.orders ??= {})[side] = o; else if (w.orders) delete w.orders[side];
  }
  const battles = 1 + Math.min(2, Math.floor(Math.min(A, D) / 150000));
  for (let b = 0; b < battles; b++) {
    // FRONT-01: front orders shift the initiative (balanced/balanced = the original rule, same draws)
    const oA = ORDER[orderOf(w, 'a')], oD = ORDER[orderOf(w, 'd')];
    const attackerTurn = rand(st) < (A * oA.initiative) / Math.max(1, A * oA.initiative + D * oD.initiative);
    const oOff = attackerTurn ? oA : oD, oDef = attackerTurn ? oD : oA;
    const off = attackerTurn ? actA : actD, dfn = attackerTurn ? actD : actA;
    if (!off.length || !dfn.length) continue;
    const navalOk = (attackerTurn ? navA : navD) >= 0.6 * (attackerTurn ? navD : navA) && (attackerTurn ? navA : navD) > 0.5;
    let targets = frontTargets(st, off, dfn, navalOk);
    // NAVY-02: a long-range expedition by a dominant navy is a naval invasion: planned, prepared for some months,
    // then a landing battle at one coastal region (the landing force fights at a disadvantage)
    const sideK = attackerTurn ? 'a' : 'd';
    let landing = false;
    if (!targets.length && navalOk && (attackerTurn ? navA : navD) > 3 * ((attackerTurn ? navD : navA) + 1) && (attackerTurn ? navA : navD) > 8) {
      const inv = w.invasions?.find((x) => x.side === sideK);
      const leader = sideK === 'a' ? w.attackers.leader : w.defenders.leader;
      if (!inv) { if (leader !== st.player) { const t = invasionTarget(st, w, sideK); if (t) planInvasion(st, w, sideK, t); } continue; }
      if (st.tick < inv.ready) continue;
      const ri = d.regionIndex.get(inv.region);
      if (ri === undefined || !dfn.includes(st.regions[ri].controller)) { endInvasion(w, sideK); continue; }
      targets = [ri]; landing = true;
    }
    if (!targets.length) continue;
    const goalRegions = new Set(w.goals.flatMap((g) => g.regions ?? []));
    targets.sort((a, b) => (goalRegions.has(st.regions[b].id) ? 1 : 0) - (goalRegions.has(st.regions[a].id) ? 1 : 0));
    const ti = targets[Math.floor(rand(st) * Math.min(3, targets.length))];
    const reg = st.regions[ti];
    // MIL-SUPPLY-01: only the part of each side's armies that can be supplied at this region fights here
    // (MIL-SUPPLY-02: over sea lanes only for the side with the upper hand at sea)
    const seaO = seaHeld(w, sideK, attackerTurn ? navA : navD, attackerTurn ? navD : navA), seaD = seaHeld(w, attackerTurn ? 'd' : 'a', attackerTurn ? navD : navA, attackerTurn ? navA : navD);
    const soAt = sideStrengthAt(st, off, enemyCount, ti, seaO), sdAt = sideStrengthAt(st, dfn, enemyCount, ti, seaD);
    const terrainDef = { mo: 1.5, hi: 1.25, fo: 1.2, ju: 1.3, ma: 1.2, de: 1.1, tu: 1.2, pl: 1, st: 1, sa: 1.05 }[reg.terrain] ?? 1;
    const offC = st.countries[off[0]];
    const tropical = (reg.terrain === 'ju' || reg.terrain === 'sa') && !offC.techs.includes('quinine_prophylaxis') && !st.countries[reg.controller].decentralized ? 1 : (reg.terrain === 'ju' || reg.terrain === 'sa') && !offC.techs.includes('quinine_prophylaxis') ? 0.6 : 1;
    const effO = Math.pow(soAt * (landing ? NAVY.landing : 1) * tropical * (1 + techEffect(offC, 'colonial_advantage') * (st.countries[reg.controller].decentralized ? 1 : 0)), 1.4);
    // MIL-02: the commanders of both sides (deterministic choice; no extra random draws)
    const ga = leadGeneral(st, off), gd = leadGeneral(st, dfn);
    // MIL-03: doctrine (normalised: the balanced mix is 1); mobilisation is already in armyStrength
    const fo = armyFactors(st.countries[off[0]]), fd = armyFactors(st.countries[dfn[0]]);
    const effD = Math.pow(sdAt * terrainDef * generalFactor(gd?.g, false) * fd.def * oDef.defence, 1.4);
    const effOg = effO * Math.pow(generalFactor(ga?.g, true) * fo.off * oOff.attack, 1.4);
    const win = rand(st) < effOg / Math.max(1, effOg + effD);
    // casualties
    const engaged = Math.min(soAt, sdAt) * 0.08;
    let lossTotal = 0;
    // MIL-SUPPLY-01: losses fall on the armies that fought here, in proportion to the part of each that is supplied here
    const fought = (id: string, sea: boolean) => st.countries[id].army.manpower * supplyReach(st, id, ti, sea);
    const cas = (ids: string[], sea: boolean, f: number) => { lossTotal = 0; const all = Math.max(1, ids.reduce((s, x) => s + fought(x, sea), 0)); for (const id of ids) { const c = st.countries[id]; const loss = (fought(id, sea) / all) * engaged * f * mobCasualties(c); /* MOB-02 */ c.army.manpower = Math.max(0, c.army.manpower - loss); lossTotal += loss; const normX = postwarNorm(st) && (w.kind === 'conquest' || w.kind === 'colonial') && w.attackers.members.includes(id) ? POST_1945_NORM.exhaustion : 1; c.warExhaustion = clamp(c.warExhaustion + ((loss / Math.max(1, c.kind === 'rebel' ? controlledPop(st, c.id) : c.stats.pop)) * 4000 + 0.3) * normX, 0, 100); } }; // REVOLT-01: rebels by the population they hold
    cas(off, seaO, (win ? 0.6 : 1.2) * casualtyFactor(ga?.g) * oOff.casualties); const offLoss = lossTotal;
    cas(dfn, seaD, (win ? 1.2 : 0.6) * casualtyFactor(gd?.g) * oDef.casualties); const defLoss = lossTotal;
    w.battles++;
    recordBattle(st, w, { tick: st.tick, region: reg.id, att: off[0], def: dfn[0], attGen: ga?.g.name, defGen: gd?.g.name, attLoss: Math.round(offLoss), defLoss: Math.round(defLoss), winner: win ? 'a' : 'd' }, ga?.g, gd?.g);
    devastateByBattle(reg, offLoss + defLoss); // WAR-DEV-01: every battle devastates the region where it is fought
    if (landing) {
      endInvasion(w, sideK);
      if (st.player && (off.includes(st.player) || dfn.includes(st.player))) log(st, { type: 'war', text: `Naval invasion of ${data().region.get(reg.id)?.name ?? reg.id} ${win ? 'succeeds' : 'is repulsed'}.`, textVi: `Đổ bộ ${data().region.get(reg.id)?.name ?? reg.id} ${win ? 'thành công' : 'bị đẩy lùi'}.`, actors: [off[0], dfn[0]] });
    }
    // REVOLT-01: a rebel stronghold (the rebels' capital) holds out until the rebellion is worn down
    // (REVOLT-02: in Historical Mode, the capital of a recorded rising until the record says it falls)
    const holder = st.countries[reg.controller];
    if (win && !(holder?.kind === 'rebel' && reg.id === holder.capital && (holder.warExhaustion < REVOLT.stand || recordedStand(st, w, holder.id, reg.id)))) {
      reg.controller = off[0];
      reg.devastation = clamp(reg.devastation + 0.08, 0, 0.6);
      if (!w.occupied.includes(reg.id)) w.occupied.push(reg.id);
    }
  }
  // liberation of own regions occupied by the enemy happens through the same battles (controller flips back)
  for (const r of st.regions) if (r.controller !== r.owner && !st.countries[r.controller]?.alive) r.controller = r.owner;
  // war score: share of each side's population under enemy control, goal regions and capitals
  const popOf = (ids: string[]) => st.regions.filter((r) => ids.includes(r.owner)).reduce((s, r) => s + r.pop, 0);
  const occBy = (occupier: string[], ownerSide: string[]) => st.regions.filter((r) => ownerSide.includes(r.owner) && occupier.includes(r.controller)).reduce((s, r) => s + r.pop, 0);
  const aOcc = occBy(w.attackers.members, w.defenders.members) / Math.max(1, popOf(w.defenders.members));
  const dOcc = occBy(w.defenders.members, w.attackers.members) / Math.max(1, popOf(w.attackers.members));
  const goalHeld = w.goals.flatMap((g) => g.regions ?? []).filter((id) => w.attackers.members.includes(st.regions[d.regionIndex.get(id)!].controller) || w.attackers.members.includes(st.regions[d.regionIndex.get(id)!].owner)).length;
  const goalTot = Math.max(1, w.goals.flatMap((g) => g.regions ?? []).length);
  const capDef = st.countries[w.defenders.leader]; const capAtt = st.countries[w.attackers.leader];
  const capFallen = capDef && w.attackers.members.includes(st.regions[d.regionIndex.get(capDef.capital)!]?.controller) ? 25 : 0;
  const capLost = capAtt && w.defenders.members.includes(st.regions[d.regionIndex.get(capAtt.capital)!]?.controller) ? 25 : 0;
  const ratio = A / Math.max(1, A + D);
  // NAVY-01: last month's blockade weighs on the war score
  const target = clamp(aOcc * 120 + (goalHeld / goalTot) * 35 + capFallen - dOcc * 120 - capLost + (ratio - 0.5) * 30 + blockadeScore(w), -100, 100);
  w.score = w.score * 0.85 + target * 0.15;
  const exA = Math.max(...w.attackers.members.map((m) => st.countries[m].warExhaustion));
  const exD = Math.max(...w.defenders.members.map((m) => st.countries[m].warExhaustion));
  w.exhaustion = { a: exA, d: exD };
  updateWarSupport(st, w); // WS-01
  const months = st.tick - w.start;
  // WW-01b: a historical world war has no AI peace; it ends on its historical date (systems/worldWars.ts)
  if (w.scripted) return;
  // REVOLT-01: in Historical Mode a war present at the start that has a recorded end ends then, with the recorded winner
  // (REVOLT-02: so does a recorded rising)
  const rec = w.historicalSeed && MODES[st.mode].datedExogenousEvents ? (d.db.wars.find((x) => x.id === w.id && x.end && x.winner) ?? d.db.risings?.find((x) => x.id === w.id)) : undefined;
  // REVOLT-01: a civil war has no white peace; the rebels are beaten once they control no region
  const rebels = w.kind === 'civil' ? w.attackers.members.filter((m) => st.countries[m]?.kind === 'rebel') : [];
  const noGround = rebels.length > 0 && !st.regions.some((r) => rebels.includes(r.controller) || rebels.includes(r.owner));
  if (rec) {
    if (st.tick >= dateToTick(rec.end!)) endWar(st, w, rec.winner!, 'as recorded');
    // REVOLT-02: rebels who hold no ground (their capital has fallen as recorded) are beaten, if the government won
    else if (noGround && rec.winner === 'defenders') endWar(st, w, 'defenders', 'the rebels hold no ground');
    return;
  }
  if (noGround) return endWar(st, w, 'defenders', 'the rebels hold no ground');
  // peace logic (AI acceptance thresholds; player wars resolve the same way unless the player negotiates)
  if (w.score > 55 || (w.score > 25 && exD > 60) || (w.score > 10 && exD > 85)) return endWar(st, w, 'attackers', 'capitulation');
  // exhaustion alone never forces capitulation: an exhausted side gives up only while it is also losing
  if (w.score < -45 || (w.score < -10 && exA > 60) || (w.score < 0 && exA > 92)) return endWar(st, w, 'defenders', 'defeat of the attackers');
  separatePeaces(st, w); // WS-02
  // WS-01: a side whose war support has collapsed gives up while it is losing
  const collapse = supportCollapse(w); if (collapse) return endWar(st, w, collapse, 'collapse of war support');
  if (months > 72 && Math.abs(w.score) < 20 && w.kind !== 'civil') return endWar(st, w, 'white', 'stalemate');
  if (months > 144) return endWar(st, w, w.score > 0 ? 'attackers' : w.score < 0 || w.kind === 'civil' ? 'defenders' : 'white', 'exhaustion after twelve years');
}

/**
 * REVOLT-02: in Historical Mode the rebels' capital in a recorded civil war holds out until the record says it falls:
 * for a recorded rising, its recorded loss (a `capital_lost` milestone for that region) or else the recorded end of
 * the war; for a recorded civil war of 1836, its recorded end. Elsewhere such a war is fought as any civil war.
 */
export function recordedStand(st: GameState, w: War, holder: string, region: string): boolean {
  if (!w.historicalSeed || w.attackers.leader !== holder || !MODES[st.mode].datedExogenousEvents) return false;
  const d = data();
  const x = d.db.risings?.find((r) => r.id === w.id);
  if (x) {
    const loss = x.milestones?.find((m) => m.type === 'capital_lost' && m.region === region);
    return st.tick < dateToTick(loss?.date ?? x.end);
  }
  const s = d.db.wars.find((r) => r.id === w.id && r.kind === 'civil' && r.end);
  return !!s && st.tick < dateToTick(s.end!);
}

/**
 * WS-02 (V3 reference: a participant whose war support collapses capitulates on its own). A member other than the war
 * leader (and not a nominal belligerent) whose own support is at WS.capitulate or below, while its side is clearly
 * losing, leaves the war: the enemy's goals against it are enforced, its own goals are dropped, occupied regions
 * between it and the enemy return to their owners, and it keeps a five-year truce with the enemy leader.
 */
export function separatePeaces(st: GameState, w: War): void {
  for (const side of ['a', 'd'] as const) {
    const own = side === 'a' ? w.attackers : w.defenders;
    const losing = side === 'a' ? w.score < -WS.losingScore : w.score > WS.losingScore;
    if (!losing) continue;
    for (const m of [...own.members]) {
      if (m === own.leader || w.nominal?.includes(m) || memberSupport(st, w, m).total > WS.capitulate) continue;
      leaveWar(st, w, m, side);
    }
  }
}
export function leaveWar(st: GameState, w: War, m: string, side: 'a' | 'd'): void {
  const own = side === 'a' ? w.attackers : w.defenders, enemy = side === 'a' ? w.defenders : w.attackers;
  const enemySet = new Set(enemy.members);
  for (const g of w.goals) if (g.target === m && enemySet.has(g.by)) applyGoal(st, w, g, side === 'd');
  w.goals = w.goals.filter((g) => g.target !== m && g.by !== m);
  for (const r of st.regions) if (r.controller !== r.owner && ((r.owner === m && enemySet.has(r.controller)) || (r.controller === m && enemySet.has(r.owner)))) r.controller = r.owner;
  const d = data();
  w.occupied = w.occupied.filter((id) => { const r = st.regions[d.regionIndex.get(id) ?? -1]; return !!r && r.controller !== r.owner; });
  own.members = own.members.filter((x) => x !== m);
  const c = st.countries[m];
  if (c) {
    c.lastWarLost = st.tick; c.prestige -= 5;
    if (!c.truce || c.truce.until <= st.tick) c.truce = { with: enemy.leader, until: st.tick + 60 };
  }
  for (const e of enemy.members) setRel(st, m, e, -30);
  log(st, { type: 'war', text: `${c?.name ?? m} makes a separate peace and leaves ${w.name}.`, textVi: `${c?.nameVi ?? m} ký hòa ước riêng và rút khỏi ${w.name}.`, actors: [m, enemy.leader] });
}

export function endWar(st: GameState, w: War, winner: 'attackers' | 'defenders' | 'white', how: string) {
  st.wars = st.wars.filter((x) => x !== w);
  const d = data();
  for (const r of st.regions) if (r.controller !== r.owner && (w.attackers.members.includes(r.controller) || w.defenders.members.includes(r.controller))) r.controller = r.owner;
  const lead = st.countries[w.attackers.leader]; const tgt = st.countries[w.defenders.leader];
  const name = `${w.name}`;
  if (winner === 'attackers') {
    for (const g of w.goals) applyGoal(st, w, g, true);
    for (const m of w.defenders.members) { const c = st.countries[m]; if (c) { c.lastWarLost = st.tick; c.prestige -= 10; } }
    for (const m of w.attackers.members) { const c = st.countries[m]; if (c) c.prestige += 8; }
  } else if (winner === 'defenders') {
    for (const g of w.goals) applyGoal(st, w, g, false);
    for (const m of w.attackers.members) { const c = st.countries[m]; if (c) { c.lastWarLost = st.tick; c.prestige -= 8; } }
    for (const m of w.defenders.members) { const c = st.countries[m]; if (c) c.prestige += 5; }
  }
  for (const a of w.attackers.members) for (const b of w.defenders.members) setRel(st, a, b, -40);
  log(st, { type: 'war', text: `${name} ends (${winner === 'white' ? 'white peace' : winner + ' victorious'}, ${how}).`, textVi: `${name} kết thúc (${winner === 'white' ? 'hòa' : winner === 'attackers' ? 'bên tấn công thắng' : 'bên phòng thủ thắng'}, ${how}).`, actors: [...w.attackers.members, ...w.defenders.members].slice(0, 6) });
  void d; void lead; void tgt; void dateStr;
}

/**
 * PEACE-01: negotiated peace (V3 reference: a peace deal enforces some war goals). Each goal has a war-score
 * price; the other side accepts when the score (or its exhaustion) covers the price of the goals asked or offered.
 * Original prices.
 */
export const GOAL_PRICE: Record<string, number> = { conquer: 20, annex_region: 20, colonize: 15, treaty_port: 15, reparations: 15, humiliate: 10, force_open_market: 15, regime_change: 40, subjugate: 40, unify_state: 40, make_protectorate: 35, make_dominion: 35, make_tributary: 20, transfer_subject: 25, liberate_subject: 25, cut_down_to_size: 25, ban_slavery: 20, contain_threat: 20, independence: 50, overthrow: 50, unify: 30, liberate: 25 };
export const goalPrice = (g: WarGoal) => (GOAL_PRICE[g.type] ?? 25) * Math.max(1, g.regions?.length ?? 1);
/** The other side's answer to a peace that enforces `goals` (indices into w.goals). */
export function peaceAcceptance(st: GameState, w: War, who: string, goals: number[]): { accept: boolean; price: number; score: number } {
  const attacker = w.attackers.members.includes(who);
  const chosen = goals.map((i) => w.goals[i]).filter((g): g is WarGoal => !!g);
  const ours = chosen.filter((g) => (w.attackers.members.includes(g.by) || w.attackers.leader === g.by) === attacker);
  const theirs = chosen.filter((g) => !ours.includes(g));
  const price = ours.reduce((s, g) => s + goalPrice(g), 0) - theirs.reduce((s, g) => s + goalPrice(g), 0);
  const score = attacker ? w.score : -w.score; // our side's war score
  const theirEx = attacker ? w.exhaustion.d : w.exhaustion.a;
  const accept = price <= 0 ? -price >= -score - 5 || theirEx > 70 : score >= price || (theirEx > 60 && score >= price * 0.6);
  return { accept, price, score };
}
/** Conclude a negotiated peace enforcing exactly the chosen goals. */
export function negotiatePeace(st: GameState, w: War, who: string, goals: number[]): boolean {
  const a = peaceAcceptance(st, w, who, goals); if (!a.accept) return false;
  const chosen = new Set(goals);
  st.wars = st.wars.filter((x) => x !== w);
  for (const r of st.regions) if (r.controller !== r.owner && (w.attackers.members.includes(r.controller) || w.defenders.members.includes(r.controller))) r.controller = r.owner;
  w.goals.forEach((g, i) => { if (chosen.has(i)) applyGoal(st, w, g, w.attackers.members.includes(g.by) || w.attackers.leader === g.by); });
  for (const x of w.attackers.members) for (const y of w.defenders.members) setRel(st, x, y, -30);
  log(st, { type: 'war', text: `${w.name} ends in a negotiated peace (${chosen.size} of ${w.goals.length} war goals enforced).`, textVi: `${w.name} kết thúc bằng hòa ước (${chosen.size}/${w.goals.length} mục tiêu được thi hành).`, actors: [...w.attackers.members, ...w.defenders.members].slice(0, 6) });
  return true;
}

/** DIPLO-PLAY-01: enforce one goal outside a war (a diplomatic play's back-down), as if `attackers` won. */
export function enforceGoal(st: GameState, name: string, attackers: string[], g: WarGoal, attackersWon: boolean): void {
  const pseudo = { name, attackers: { leader: attackers[0], members: attackers }, defenders: { leader: g.target, members: [g.target] } } as unknown as War;
  applyGoal(st, pseudo, g, attackersWon);
}

function applyGoal(st: GameState, w: War, g: WarGoal, attackersWon: boolean) {
  const by = st.countries[g.by]; const target = st.countries[g.target];
  if (!by) return;
  const byIsAttacker = w.attackers.members.includes(g.by) || w.attackers.leader === g.by;
  const success = byIsAttacker === attackersWon;
  switch (g.type) {
    case 'conquer': case 'annex_region': case 'colonize':
      if (success) for (const r of g.regions ?? []) { const reg = st.regions[data().regionIndex.get(r)!]; if (reg && target && reg.owner === target.id) transferRegion(st, r, g.by, w.name); }
      break;
    case 'independence':
      if (success) {
        const regs = (g.regions ?? []).filter((r) => st.regions[data().regionIndex.get(r)!].owner === g.target);
        if (by.kind === 'rebel' || st.regions.every((r) => r.owner !== by.id)) {
          for (const r of regs) transferRegion(st, r, by.id, w.name);
          by.kind = 'sovereign';
          log(st, { type: 'state', text: `${by.name} wins independence.`, textVi: `${by.nameVi} giành độc lập.`, actors: [by.id] });
        } else if (by.overlord === g.target) { by.overlord = null; by.subjectType = null; }
      } else if (by.kind === 'rebel' || st.regions.every((r) => r.owner !== by.id)) killCountry(st, by.id, 'rebellion defeated');
      break;
    case 'overthrow':
      if (success && target && by.kind === 'rebel' && by.rebelOf === target.id) revolutionTriumphs(st, target, by); // REVOLT-01
      else if (success && target) {
        for (const grp of Object.keys(by.laws) as (keyof typeof by.laws)[]) if (target.laws[grp] !== by.laws[grp]) setLaw(st, target, grp, by.laws[grp], 'civil war');
        target.leader = { ...by.leader }; target.regimeChangedAt = st.tick;
      } else if (target && by.kind === 'rebel' && by.rebelOf === target.id) revolutionCrushed(st, target, by.id);
      if (by.kind === 'rebel' || st.regions.every((r) => r.owner !== by.id)) killCountry(st, by.id, success ? 'took power' : 'defeated');
      break;
    case 'unify_state': // FORM-02: the whole state joins the unifier
      if (success && target?.alive) annexCountry(st, target.id, g.by, w.name);
      break;
    case 'subjugate':
      if (success && target) makeSubject(st, target.id, g.by, 'vassal');
      break;
    case 'force_open_market':
      if (success && target) { if (target.laws.trade === 'isolationism') setLaw(st, target, 'trade', 'protectionism', `treaty imposed by ${by.name}`); target.prestige -= 10; target.treasury *= 0.7; addRel(st, target.id, by.id, -20); }
      break;
    case 'unify': case 'liberate':
      if (success && target) for (const r of g.regions ?? []) transferRegion(st, r, g.by, w.name);
      break;
    case 'humiliate':
      if (success && target) { target.prestige -= 15; by.prestige += 10; }
      break;
    // WARGOAL-02 (V3 reference; original numbers): further demands
    case 'reparations':
      // a lump sum now (a year of the loser's revenue at most) and a five-year drain on its revenue
      if (success && target) { const pay = Math.min(target.treasury, Math.max(0, target.income) * 12 * 0.5); target.treasury -= pay; by.treasury += pay; target.modifiers = (target.modifiers ?? []).filter((m) => m.id !== `reparations_${by.id}`); target.modifiers.push({ id: `reparations_${by.id}`, name_vi: `Bồi thường chiến tranh cho ${by.nameVi}`, name_en: `War reparations to ${by.name}`, start: st.tick, until: st.tick + 60, effects: { tax: -0.08 }, source: w.name }); by.modifiers = (by.modifiers ?? []).filter((m) => m.id !== `reparations_from_${target.id}`); by.modifiers.push({ id: `reparations_from_${target.id}`, name_vi: `Nhận bồi thường từ ${target.nameVi}`, name_en: `Reparations from ${target.name}`, start: st.tick, until: st.tick + 60, effects: { tax: 0.04 }, source: w.name }); }
      break;
    case 'treaty_port':
      // one coastal region (the goal's region) passes to the victor
      if (success && target) for (const r of g.regions ?? []) { const reg = st.regions[data().regionIndex.get(r)!]; if (reg?.coastal && reg.owner === target.id && target.capital !== r) transferRegion(st, r, g.by, w.name); }
      if (success && target && target.laws.trade === 'isolationism') setLaw(st, target, 'trade', 'protectionism', `treaty imposed by ${by.name}`);
      break;
    case 'regime_change':
      // the victor installs a government like its own (governance, distribution of power, economy)
      if (success && target) { for (const grp of ['governance', 'power', 'economy'] as const) if (target.laws[grp] !== by.laws[grp]) setLaw(st, target, grp, by.laws[grp], `regime change by ${by.name}`); target.regimeChangedAt = st.tick; target.legitimacy = clamp(target.legitimacy - 20, 0, 100); addRel(st, target.id, by.id, 30); }
      break;
    case 'make_protectorate': case 'make_dominion': case 'make_tributary':
      if (success && target) makeSubject(st, target.id, g.by, g.type === 'make_protectorate' ? 'protectorate' : g.type === 'make_dominion' ? 'dominion' : 'tributary');
      break;
    case 'transfer_subject':
      if (success && target && g.subject) { const s = st.countries[g.subject]; if (s?.alive && s.overlord === target.id) makeSubject(st, s.id, g.by, s.subjectType ?? 'protectorate'); }
      break;
    case 'liberate_subject':
      if (success && g.subject) { const s = st.countries[g.subject]; if (s?.alive && s.overlord === g.target) { s.overlord = null; s.subjectType = null; delete s.subjectPact; addRel(st, s.id, g.by, 40); log(st, { type: 'state', text: `${s.name} is freed from ${target?.name ?? g.target}.`, textVi: `${s.nameVi} được giải phóng khỏi ${target?.nameVi ?? g.target}.`, actors: [s.id, g.by] }); } }
      break;
    case 'liberate_nation':
      if (success && target && g.nation) liberateNation(st, target.id, g.nation, g.by);
      break;
    case 'cut_down_to_size':
      // armed forces capped for ten years (army and navy targets halved)
      if (success && target) { target.army.target = Math.round(target.army.target * 0.5); target.army.manpower = Math.min(target.army.manpower, target.army.target); target.navy.target *= 0.5; target.navy.strength = Math.min(target.navy.strength, target.navy.target); target.modifiers = (target.modifiers ?? []).filter((m) => m.id !== 'cut_down_to_size'); target.modifiers.push({ id: 'cut_down_to_size', name_vi: `Hạn chế quân bị (${by.nameVi})`, name_en: `Armaments limited (${by.name})`, start: st.tick, until: st.tick + 120, effects: { army: -0.25, prestige: -0.05 }, source: w.name }); }
      break;
    case 'ban_slavery':
      if (success && target && target.laws.labor === 'slavery') setLaw(st, target, 'labor', 'free_labor', `abolition imposed by ${by.name}`);
      break;
    case 'contain_threat':
      // the threat loses standing and must keep the peace (truce with the victor for ten years)
      if (success && target) { target.prestige -= 10; target.infamy = Math.max(0, target.infamy - 10); target.truce = { with: by.id, until: st.tick + 120 }; }
      break;
  }
  void createNation;
}
