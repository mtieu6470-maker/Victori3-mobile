// REVOLT-01: revolutions are fought, not rolled. V3 reference: a radical movement backed by an interest group starts
// a revolution clock; when it runs out, a revolutionary state rises in the most radical regions and a civil war
// decides the regime. Rules and numbers here are original. Same rules in both modes.
//
// - Clock: while radicalism is high, legitimacy low and at least one interest group is angry, progress grows each
//   month by the old monthly revolution chance × `speed` (two to three years in a clear crisis); it falls back when
//   the pressure eases. The player can stop it with reforms, interest-group actions and anything that raises
//   legitimacy; halfway, an event asks the government what to do.
// - Outbreak: a rebel country of the same nation controls the most radical regions (owners unchanged), takes the
//   soldiers who defect and arms part of the radicals; it fights an 'overthrow' civil war against the government.
// - End: the government wins once the rebels control no region; the rebels win through the usual war score (their
//   occupation and the capital). A victorious revolution installs its programme; a defeated one is purged.
import { data } from '../data/db';
import type { LawGroup } from '../data/dbTypes';
import type { Country, GameState, IG } from '../types';
import { IGS } from '../types';
import { clamp, log, rand } from '../core';
import { regionsOf, bordersOf } from '../cache';
import { lawUnlocked } from '../laws';
import { setLaw, govLabelFor, leaderTitle, generatedName } from './politics';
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
} as const;

/** The monthly pressure towards revolution (the pre-REVOLT-01 monthly revolution chance, `revolutionRisk`). */
export function revolutionPressure(c: Country): number {
  return c.kind === 'rebel' ? 0 : revolutionRisk(c);
}
/** Clock progress per month while an angry interest group backs the movement. */
export const revolutionSpeed = (c: Country): number => revolutionPressure(c) * REVOLT.speed;

/** Interest groups angry enough to back a revolution, strongest first. */
export function revolutionBackers(c: Country): IG[] {
  return IGS.filter((g) => c.igs[g].approval <= REVOLT.angry && c.igs[g].clout >= REVOLT.backerClout).sort((a, b) => c.igs[b].clout - c.igs[a].clout);
}

/** The civil war this country fights against its own revolutionaries, if any. */
export function civilWarOf(st: GameState, id: string) {
  return st.wars.find((w) => w.kind === 'civil' && w.defenders.leader === id && w.attackers.members.some((m) => st.countries[m]?.kind === 'rebel'));
}

export function revolutionMonth(st: GameState) {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.kind === 'rebel') continue;
    const p = revolutionPressure(c);
    const backers = p > 0 ? revolutionBackers(c) : [];
    if (p > 0 && backers.length && !civilWarOf(st, c.id)) {
      if (!c.revolution) {
        c.revolution = { progress: 0, since: st.tick };
        log(st, { type: 'revolution', text: `Revolutionary agitation spreads in ${c.name}, backed by ${backers.join(', ')}.`, textVi: `Phong trào cách mạng lan rộng ở ${c.nameVi}, được ${backers.length} nhóm lợi ích ủng hộ.`, actors: [c.id] });
      }
      const before = c.revolution.progress;
      c.revolution.progress += p * REVOLT.speed;
      if (before < REVOLT.eventAt && c.revolution.progress >= REVOLT.eventAt) fireStoryEvent(st, 'rev_agitation', { self: c.id, backer: backers[0], instance: `t${c.revolution.since}` });
      if (c.revolution.progress >= 1) {
        delete c.revolution;
        if (!startRevolution(st, c, backers)) log(st, { type: 'revolution', text: `The revolutionary movement in ${c.name} breaks up without a rising.`, textVi: `Phong trào cách mạng ở ${c.nameVi} tan rã trước khi khởi nghĩa.`, actors: [c.id] });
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
 * peasantry: the end of serfdom and a voice; landowners, clergy and officers: reaction. Empty when nothing would change. */
export function programme(st: GameState, c: Country, backers: IG[]): [LawGroup, string][] {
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

export function startRevolution(st: GameState, c: Country, backers: IG[] = revolutionBackers(c)): string | null {
  const regs = revolutionRegions(st, c);
  const nation = coreNationOf(st, c);
  const laws = programme(st, c, backers);
  if (!regs.length || !nation || !laws.length) return null;
  const id = createNation(st, nation, [], c.id, 'revolution', c, { en: `${c.name} (revolutionaries)`, vi: `${c.nameVi} (phe cách mạng)` });
  const rebel = st.countries[id];
  rebel.kind = 'rebel'; rebel.rebelOf = c.id; rebel.capital = regs[0].id;
  for (const [g, v] of laws) rebel.laws[g] = v;
  rebel.govLabel = govLabelFor(rebel);
  rebel.leader = { name: generatedName(st, rebel, leaderTitle({ ...rebel, leader: { ...rebel.leader, title: undefined } })), born: st.date.y - 35 - Math.floor(rand(st) * 15), since: st.date.y, historical: false };
  // the army splits: soldiers from the rebel regions defect as the army's loyalty allows; radicals take up arms
  const total = homeRegions(st, c).reduce((s, r) => s + r.pop, 0);
  const popShare = regs.reduce((s, r) => s + r.pop, 0) / Math.max(1, total);
  const defectors = Math.round(c.army.manpower * clamp(popShare * (1.2 - loyalty(c)), 0, 0.6));
  const levy = Math.round(regs.reduce((s, r) => s + r.pop * r.radical, 0) * REVOLT.levy);
  c.army.manpower -= defectors;
  rebel.army = { ...rebel.army, manpower: defectors + levy, target: defectors + levy, quality: c.army.quality * REVOLT.quality };
  const w = declareWar(st, id, c.id, [{ by: id, type: 'overthrow', target: c.id }], `${c.name} Revolution`, 'civil');
  if (!w) { killCountry(st, id, 'the revolution did not take the field'); c.army.manpower += defectors; return null; }
  for (const r of regs) r.controller = id;
  const names = regs.slice(0, 3).map((r) => data().db.regions.find((x) => x.id === r.id)?.name ?? r.id).join(', ') + (regs.length > 3 ? '…' : '');
  fireStoryEvent(st, 'rev_outbreak', { self: c.id, rebel: id, instance: id });
  log(st, { type: 'revolution', text: `Revolution in ${c.name}! The revolutionaries take ${names}; ${Math.round((defectors + levy) / 1000)}k men join them (${Math.round(defectors / 1000)}k soldiers defect).`, textVi: `Cách mạng ở ${c.nameVi}! Phe cách mạng chiếm ${names}; ${Math.round((defectors + levy) / 1000)} nghìn người theo họ (${Math.round(defectors / 1000)} nghìn lính đào ngũ).`, actors: [c.id, id] });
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
