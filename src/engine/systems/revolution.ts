// REVOLT-01: revolutions are fought, not rolled. V3 reference: a radical movement backed by an interest group starts
// a revolution clock; when it runs out, a revolutionary state rises in the most radical regions and a civil war
// decides the regime. Rules and numbers here are original. Same rules in both modes.
//
// - Clock: it runs while at least one interest group is angry and one of three causes drives it (the strongest sets
//   the speed; POL-CAL-01 added the second and third):
//     popular discontent: radicalism high and legitimacy low (the old monthly revolution chance × `speed`);
//     a movement (MOVE-01) strong and ignored, whose demand angry interest groups share (V3: a movement turns
//       revolutionary); the revolution then fights for that law;
//     the organised anger of the elites (clout × anger of the angry groups other than the army, which stages coups).
//   It falls back when no cause is left. The player can stop it by enacting or debating the movement's demand, with
//   interest-group actions and anything that raises legitimacy; halfway, an event asks the government what to do.
//   An outbreak pushes the running clocks of the neighbours on (the 1848 wave).
// - Outbreak: a rebel country of the same nation controls the most radical regions (owners unchanged), takes the
//   soldiers who defect and arms part of the radicals; it fights an 'overthrow' civil war against the government.
// - End: the government wins once the rebels control no region; the rebels win through the usual war score (their
//   occupation and the capital). A victorious revolution installs its programme; a defeated one is purged.
import { data } from '../data/db';
import type { LawGroup } from '../data/dbTypes';
import type { Country, GameState, IG, Region } from '../types';
import { IGS } from '../types';
import { clamp, log, rand } from '../core';
import { regionsOf, bordersOf } from '../cache';
import { lawUnlocked } from '../laws';
import { IG_PREFS, setLaw, govLabelFor, leaderTitle, generatedName } from './politics';
import { MOVEMENTS } from './movements';
import { coreNationOf } from './population';
import { createNation, killCountry } from '../world';
import { declareWar } from './diplomacy';
import { revolutionRisk } from './government';
import { isColonialRegion } from './growth';
import { fireStoryEvent } from './storyEvents';

/** REVOLT-01 design parameters (not historical data). */
export const REVOLT = {
  /** an interest group backs the revolution at this approval or below (and with at least `backerClout`): angry groups
   * are mostly small (the intelligentsia under autocracy), as the content groups hold the clout */
  angry: -2, backerClout: 0.005,
  /** clock progress per month = the old monthly revolution chance × `speed`; lost per month while the pressure is off */
  speed: 10, decay: 0.02,
  /** the government is asked what to do (event `rev_agitation`) when the clock passes this */
  eventAt: 0.5,
  /** population share the revolution takes: country radicalism × `share`, between `minShare` and `maxShare` */
  share: 1.5, minShare: 0.08, maxShare: 0.5,
  /** share of the radicals in the rebel regions who take up arms at the outbreak */
  levy: 0.01,
  /** rebel army size sustained by the population the rebels control (their own levy cap) */
  armyShare: 0.02,
  /** the rebels' soldiers fight at this share of the government army's quality */
  quality: 0.8,
  /** the rebels' stronghold (their capital) cannot be taken until their war exhaustion reaches this */
  stand: 50,
  /** POL-CAL-01 movement cause: a movement of at least `moveAt` strength whose demand is not under debate, backed by
   * angry groups that want that law; speed = `moveRate` × activism (strength above moveAt, 0..1) × their organised
   * anger × the legitimacy factor */
  moveAt: 0.6, moveRate: 0.1,
  /** POL-CAL-01 elite cause: organised anger of the angry groups other than the army above `eliteAt`, × `eliteRate`
   * × the legitimacy factor */
  eliteAt: 0.1, eliteRate: 0.04,
  /** legitimacy factor of these two causes: 1 at `legitLow` or below, 0 at `legitHigh` or above */
  legitLow: 50, legitHigh: 75,
  /** an outbreak pushes the running revolution clocks of the neighbours on by this much */
  contagion: 0.15,
  /** a cause slower than this (more than 25 years to fill the clock) does not drive it: no clocks that start and
   * subside at a fraction of a percent */
  minSpeed: 1 / 300,
} as const;

/** The popular pressure towards revolution (the pre-REVOLT-01 monthly revolution chance, `revolutionRisk`). */
export function revolutionPressure(c: Country): number {
  return c.kind === 'rebel' ? 0 : revolutionRisk(c);
}

/** Interest groups angry enough to back a revolution, strongest first. */
export function revolutionBackers(c: Country): IG[] {
  return IGS.filter((g) => c.igs[g].approval <= REVOLT.angry && c.igs[g].clout >= REVOLT.backerClout).sort((a, b) => c.igs[b].clout - c.igs[a].clout);
}

/** A cause driving the revolution clock (POL-CAL-01). `demand` is the law a movement-led revolution fights for. */
export interface RevolutionCause { kind: 'popular' | 'movement' | 'elite'; speed: number; backers: IG[]; movement?: string; demand?: [LawGroup, string] }

/** Clout × anger of the given groups (approval −2 counts 1, −10 counts 9). */
const organisedAnger = (c: Country, gs: IG[]) => gs.reduce((s, g) => s + c.igs[g].clout * (-c.igs[g].approval - 1), 0);
const legitFactor = (c: Country) => clamp((REVOLT.legitHigh - c.legitimacy) / (REVOLT.legitHigh - REVOLT.legitLow), 0, 1);

/** Every cause driving the revolution clock, strongest first; none without an angry interest group. */
export function revolutionCauses(c: Country): RevolutionCause[] {
  if (c.kind === 'rebel' || c.decentralized) return [];
  const angry = revolutionBackers(c);
  if (!angry.length) return [];
  const out: RevolutionCause[] = [];
  const p = revolutionPressure(c) * REVOLT.speed;
  if (p > 0) out.push({ kind: 'popular', speed: p, backers: angry });
  const laws = c.laws as Record<string, string>;
  for (const m of c.lawMovements ?? []) {
    if (m.strength <= REVOLT.moveAt || (c.reform?.group === m.group && c.reform.value === m.value)) continue;
    const bs = angry.filter((g) => (IG_PREFS[g][m.value] ?? 0) > (IG_PREFS[g][laws[m.group]] ?? 0));
    const v = REVOLT.moveRate * ((m.strength - REVOLT.moveAt) / (1 - REVOLT.moveAt)) * organisedAnger(c, bs) * legitFactor(c);
    if (v > 0) out.push({ kind: 'movement', speed: v, backers: bs, movement: m.id, demand: [m.group, m.value] });
  }
  const elites = angry.filter((g) => g !== 'armed_forces');
  const org = organisedAnger(c, elites);
  if (org > REVOLT.eliteAt) { const v = REVOLT.eliteRate * (org - REVOLT.eliteAt) * legitFactor(c); if (v > 0) out.push({ kind: 'elite', speed: v, backers: elites }); }
  return out.filter((x) => x.speed >= REVOLT.minSpeed).sort((a, b) => b.speed - a.speed);
}
/** The strongest cause, which sets the clock's speed and the revolution's programme. */
export const revolutionCause = (c: Country): RevolutionCause | undefined => revolutionCauses(c)[0];
/** Clock progress per month (0 when no cause drives it). */
export const revolutionSpeed = (c: Country): number => revolutionCause(c)?.speed ?? 0;

/** Moves a running clock on; the government is asked what to do when it passes the halfway mark. */
function advanceClock(st: GameState, c: Country, delta: number, backer: IG | undefined) {
  const r = c.revolution!; const before = r.progress;
  r.progress = before + delta;
  if (backer && before < REVOLT.eventAt && r.progress >= REVOLT.eventAt) fireStoryEvent(st, 'rev_agitation', { self: c.id, backer, instance: `t${r.since}` });
}
const causeText = (x: RevolutionCause) => (x.kind === 'movement' ? ` as the ${MOVEMENTS[x.movement!]?.en ?? x.movement} turns revolutionary` : x.kind === 'elite' ? ' as the angry elites turn against the regime' : '');
const causeTextVi = (x: RevolutionCause) => (x.kind === 'movement' ? ` khi ${MOVEMENTS[x.movement!]?.vi ?? x.movement} chuyển sang cách mạng` : x.kind === 'elite' ? ' khi giới tinh hoa bất mãn quay lưng với chế độ' : '');

/** The civil war this country fights against its own revolutionaries, if any. */
export function civilWarOf(st: GameState, id: string) {
  return st.wars.find((w) => w.kind === 'civil' && w.defenders.leader === id && w.attackers.members.some((m) => st.countries[m]?.kind === 'rebel'));
}

export function revolutionMonth(st: GameState) {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.kind === 'rebel') continue;
    const cause = revolutionCause(c);
    if (cause && !civilWarOf(st, c.id)) {
      if (!c.revolution) {
        c.revolution = { progress: 0, since: st.tick };
        log(st, { type: 'revolution', text: `Revolutionary agitation spreads in ${c.name}${causeText(cause)}, backed by ${cause.backers.join(', ')}.`, textVi: `Phong trào cách mạng lan rộng ở ${c.nameVi}${causeTextVi(cause)}, được ${cause.backers.length} nhóm lợi ích ủng hộ.`, actors: [c.id] });
      }
      advanceClock(st, c, cause.speed, cause.backers[0]);
      if (c.revolution.progress >= 1) {
        delete c.revolution;
        if (!startRevolution(st, c, cause.backers, cause.demand)) log(st, { type: 'revolution', text: `The revolutionary movement in ${c.name} breaks up without a rising.`, textVi: `Phong trào cách mạng ở ${c.nameVi} tan rã trước khi khởi nghĩa.`, actors: [c.id] });
      }
    } else if (c.revolution) {
      c.revolution.progress -= REVOLT.decay;
      if (c.revolution.progress <= 0) {
        delete c.revolution;
        log(st, { type: 'revolution', text: `The revolutionary movement in ${c.name} subsides.`, textVi: `Phong trào cách mạng ở ${c.nameVi} lắng xuống.`, actors: [c.id] });
      }
    }
  }
}

const POWER_UP: Record<string, string> = { autocracy: 'census_suffrage', oligarchy: 'census_suffrage', theocracy: 'census_suffrage', census_suffrage: 'universal_male_suffrage', universal_male_suffrage: 'universal_suffrage' };

/** The revolution's programme: the laws it installs if it wins, set by the interest group that leads it (V3: the
 * movement's ideology). Labour: a socialist one-party state once socialism is known, else wider suffrage; liberals
 * (intelligentsia, petty bourgeoisie, industrialists): wider suffrage, a freer press, perhaps a republic; the
 * peasantry: the end of serfdom and a voice; landowners, clergy and officers: reaction. A movement-led revolution
 * (POL-CAL-01) fights first of all for the movement's demand, which replaces the group's own step on that law.
 * Empty when nothing would change. */
export function programme(st: GameState, c: Country, backers: IG[], demand?: [LawGroup, string]): [LawGroup, string][] {
  const lead = backers[0]; const L = c.laws; const out: [LawGroup, string][] = [];
  const set = (g: LawGroup, v: string) => { if (L[g] !== v) out.push([g, v]); };
  if (lead === 'trade_unions' && lawUnlocked(c, 'one_party_state')) { set('power', 'one_party_state'); set('economy', 'command_economy'); set('press', 'censorship'); set('governance', 'republic'); }
  else if (lead === 'trade_unions') { if (POWER_UP[L.power]) set('power', L.power === 'universal_male_suffrage' ? 'universal_suffrage' : 'universal_male_suffrage'); if (L.labor === 'serfdom' || L.labor === 'slavery') set('labor', 'free_labor'); }
  else if (lead === 'intelligentsia' || lead === 'petty_bourgeoisie' || lead === 'industrialists') {
    if (POWER_UP[L.power]) set('power', POWER_UP[L.power]);
    if (L.press === 'censorship') set('press', 'limited_press'); else if (lead === 'intelligentsia' && L.press === 'limited_press') set('press', 'free_press');
    if (L.labor === 'serfdom') set('labor', 'traditional_tenancy');
    if (L.governance === 'monarchy' && rand(st) < 0.35 + (c.igs.intelligentsia.clout + c.igs.petty_bourgeoisie.clout + c.igs.industrialists.clout) * 0.3) set('governance', 'republic');
  } else if (lead === 'rural_folk') {
    if (L.labor === 'serfdom') set('labor', 'traditional_tenancy');
    if (L.power === 'autocracy' || L.power === 'oligarchy') set('power', 'census_suffrage');
  } else if (lead) { // landowners, clergy, armed_forces: reaction
    set('power', lead === 'clergy' && L.governance === 'theocracy' ? 'theocracy' : 'autocracy');
    set('press', 'censorship');
    if (lead !== 'armed_forces' && L.governance === 'republic') set('governance', 'monarchy');
  }
  if (demand && L[demand[0]] !== demand[1] && lawUnlocked(c, demand[1])) {
    const i = out.findIndex(([g]) => g === demand[0]);
    if (i >= 0) out.splice(i, 1);
    out.unshift(demand);
  }
  return out;
}

/** The country's home and settler regions (not its colonies): where its own revolution can rise. */
const homeRegions = (st: GameState, c: Country) => regionsOf(st, c.id).filter((r) => !isColonialRegion(st, r));

/** The regions the revolution takes: the most radical home regions (by radicals in them), never the capital, up to
 * its share of the home population. */
export function revolutionRegions(st: GameState, c: Country) {
  const home = homeRegions(st, c);
  const regs = home.filter((r) => r.controller === c.id && r.id !== c.capital).sort((a, b) => b.radical * b.pop - a.radical * a.pop);
  const total = home.reduce((s, r) => s + r.pop, 0);
  const share = clamp(c.radicalism * REVOLT.share, REVOLT.minShare, REVOLT.maxShare);
  const out: typeof regs = []; let pop = 0;
  for (const r of regs) { if (out.length && pop + r.pop > share * total) break; out.push(r); pop += r.pop; }
  return out;
}

/** Soldiers' loyalty to the government (the pre-REVOLT-01 rule for a revolution being crushed, without radicalism). */
const loyalty = (c: Country) => clamp(0.45 + c.igs.armed_forces.approval * 0.05 + (c.army.quality - 1) * 0.3, 0.1, 0.95);

export function startRevolution(st: GameState, c: Country, backers: IG[] = revolutionBackers(c), demand?: [LawGroup, string]): string | null {
  const regs = revolutionRegions(st, c);
  const nation = coreNationOf(st, c);
  const laws = programme(st, c, backers, demand);
  if (!regs.length || !nation || !laws.length) return null;
  return raiseRebels(st, c, regs, nation, laws);
}

/** REVOLT-02: what a recorded rising sets in place of the generated parts of a revolution. */
export interface RisingRecord { id: string; war: string; names: { en: string; vi: string }; leader?: Country['leader']; heir?: Country['heir'] }

/** The outbreak (REVOLT-01): a rebel state of the nation takes `regs`, the army splits and a civil war begins. A
 * recorded rising (REVOLT-02) brings its own names, leader and war; the rest is the same. */
export function raiseRebels(st: GameState, c: Country, regs: Region[], nation: string, laws: [LawGroup, string][], rec?: RisingRecord): string | null {
  const id = createNation(st, nation, [], c.id, 'revolution', c, rec?.names ?? { en: `${c.name} (revolutionaries)`, vi: `${c.nameVi} (phe cách mạng)` });
  const rebel = st.countries[id];
  rebel.kind = 'rebel'; rebel.rebelOf = c.id; rebel.capital = regs[0].id;
  for (const [g, v] of laws) rebel.laws[g] = v;
  rebel.govLabel = govLabelFor(rebel);
  if (rec?.leader) { rebel.leader = { ...rec.leader }; rebel.heir = rec.heir ?? null; }
  else rebel.leader = { name: generatedName(st, rebel, leaderTitle({ ...rebel, leader: { ...rebel.leader, title: undefined } })), born: st.date.y - 35 - Math.floor(rand(st) * 15), since: st.date.y, historical: false };
  // the army splits: soldiers from the rebel regions defect as the army's loyalty allows; radicals take up arms
  const total = homeRegions(st, c).reduce((s, r) => s + r.pop, 0);
  const popShare = regs.reduce((s, r) => s + r.pop, 0) / Math.max(1, total);
  const defectors = Math.round(c.army.manpower * clamp(popShare * (1.2 - loyalty(c)), 0, 0.6));
  const levy = Math.round(regs.reduce((s, r) => s + r.pop * r.radical, 0) * REVOLT.levy);
  c.army.manpower -= defectors;
  rebel.army = { ...rebel.army, manpower: defectors + levy, target: defectors + levy, quality: c.army.quality * REVOLT.quality };
  const w = declareWar(st, id, c.id, [{ by: id, type: 'overthrow', target: c.id }], rec?.war ?? `${c.name} Revolution`, 'civil');
  if (!w) { killCountry(st, id, 'the revolution did not take the field'); c.army.manpower += defectors; return null; }
  if (rec) { w.id = rec.id; w.historicalSeed = true; } // REVOLT-02: found by its record (recorded end, milestones)
  for (const r of regs) r.controller = id;
  const names = regs.slice(0, 3).map((r) => data().db.regions.find((x) => x.id === r.id)?.name ?? r.id).join(', ') + (regs.length > 3 ? '…' : '');
  fireStoryEvent(st, 'rev_outbreak', { self: c.id, rebel: id, instance: id });
  // POL-CAL-01 contagion (the 1848 wave): the news pushes the neighbours' running clocks on (kept short of the
  // outbreak, which comes from the neighbour's own causes)
  for (const oid of bordersOf(st, c.id)) {
    const o = st.countries[oid];
    if (o?.alive && o.revolution && o.revolution.progress < 0.99) advanceClock(st, o, Math.min(REVOLT.contagion, 0.99 - o.revolution.progress), revolutionCause(o)?.backers[0]);
  }
  const men = `${Math.round((defectors + levy) / 1000)}k men join them (${Math.round(defectors / 1000)}k soldiers defect)`, menVi = `${Math.round((defectors + levy) / 1000)} nghìn người theo họ (${Math.round(defectors / 1000)} nghìn lính đào ngũ)`;
  if (rec) log(st, { type: 'revolution', text: `${rec.war} in ${c.name}! ${rebel.name} takes ${names}; ${men}.`, textVi: `${rebel.nameVi} nổi dậy ở ${c.nameVi}, chiếm ${names}; ${menVi}.`, actors: [c.id, id] });
  else log(st, { type: 'revolution', text: `Revolution in ${c.name}! The revolutionaries take ${names}; ${men}.`, textVi: `Cách mạng ở ${c.nameVi}! Phe cách mạng chiếm ${names}; ${menVi}.`, actors: [c.id, id] });
  return id;
}

/** The revolution wins: its programme becomes the law of the land (the rebel state itself then dissolves). */
export function revolutionTriumphs(st: GameState, c: Country, rebel: Country) {
  for (const g of Object.keys(rebel.laws) as LawGroup[]) if (c.laws[g] !== rebel.laws[g]) setLaw(st, c, g, rebel.laws[g], 'revolution');
  c.regimeChangedAt = st.tick;
  c.govLabel = govLabelFor(c);
  c.leader = { ...rebel.leader };
  c.heir = null; c.legitimacy = 55; c.reform = null; delete c.revolution;
  for (const r of regionsOf(st, c.id)) r.radical *= 0.4;
  log(st, { type: 'revolution', text: `The revolution triumphs in ${c.name}: the old regime falls.`, textVi: `Cách mạng thắng lợi ở ${c.nameVi}: chế độ cũ sụp đổ.`, actors: [c.id] });
  fireStoryEvent(st, 'rev_triumph', { self: c.id, instance: rebel.id });
  // contagion: neighbours with radical populations become more restless
  for (const oid of bordersOf(st, c.id)) for (const r of regionsOf(st, oid)) r.radical = clamp(r.radical + 0.04, 0, 0.9);
}

/** The revolution is defeated: the radicals are purged and the regime is shaken. */
export function revolutionCrushed(st: GameState, c: Country, rebel: string) {
  for (const r of regionsOf(st, c.id)) r.radical *= 0.6;
  c.legitimacy = clamp(c.legitimacy - 5, 0, 100);
  delete c.revolution;
  log(st, { type: 'revolution', text: `The revolution in ${c.name} is crushed.`, textVi: `Cách mạng ở ${c.nameVi} bị dập tắt.`, actors: [c.id] });
  fireStoryEvent(st, 'rev_crushed', { self: c.id, instance: rebel });
}

/** Population living in the regions a country controls (a rebel state's recruiting ground). */
export function controlledPop(st: GameState, id: string): number {
  let s = 0; for (const r of st.regions) if (r.controller === id) s += r.pop;
  return s;
}
