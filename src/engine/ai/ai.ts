// Autonomous World AI — ONE implementation for both modes. Each module scores options with a shared utility
// function built from the country's state and personality; in Historical Mode the historical layer adds a bias
// term (historicalBias) to some utilities. Anti-stagnation safeguards: cooldowns, anti-oscillation of laws,
// war duration caps (military.ts) and minimum activity guarantees.
import { confederationOf } from '../systems/blocs';
import { unificationDemand, unifyBlocker } from '../systems/formation';
import { unificationSupporters } from '../systems/pacts';
import { aiAdminBudget } from '../systems/bureaucracy';
import { influenceBlocker } from '../systems/influence';
import { rulerAggression } from '../systems/rulers';
import { MOVE, movementPush } from '../systems/movements';
import { journalPull, journalGoalValues, regimeLawInertia } from '../systems/regimes';
import { lawUnlocked } from '../laws';
import { warInfamy } from '../systems/diplomacy';
import { data, seaOpen } from '../data/db';
import { LAW_GROUPS, type LawGroup } from '../data/dbTypes';
import { BUILDINGS, type Building, type Country, type GameState, type Good, type WarGoal } from '../types';
import { clamp, count, getRel, rand, chance, relKey } from '../core';
import { historicalBias } from '../historical';
import { CATCHUP_FLAGS } from '../systems/technology';
import { enqueueConstruction, constructionQueueLength, constructionQueueCap, withInvestmentCache, buildingReturn, canBuild, hasTech, marketOf, queuedFactorySupply, privateInvestment, SHIP_COST, SOLDIER_COST, creditLimit, consumptionTaxSlots, reserveCap, FISC } from '../systems/economy';
import { reformSupport, startReform, sharesBorder, suffrageMovement, SUFFRAGE_MOVEMENT } from '../systems/politics';
import { techCost } from '../systems/technology';
import { joinProbability } from '../systems/diplomacy';
import { allied, allianceAcceptance, declareRivalry, declareWar, formAlliance, greatPowers, guarantee, improveRelations, joinCustomsUnion, powerScore, rivals } from '../systems/diplomacy';
import { armyStrength, atWar, enemiesOf, navalStrength, seaUpperHand, supplyReach } from '../systems/military';
import { coreNationOf } from '../systems/population';
import { INDEP, releasableNations } from '../systems/independence';
import { regionsOf, bordersOf } from '../cache';
import { isColonialRegion } from '../systems/growth';
import { REVOLT, controlledPop } from '../systems/revolution';
import { inPlay, startPlay } from '../systems/diplomaticPlays';
import { EXT_LAW_GROUPS, EXT_LAWS, isExtGroup } from '../lawsExtended';

const LAW_ALTERNATIVES: Record<LawGroup, string[]> = Object.fromEntries(LAW_GROUPS.map((g) => [g, []])) as any;
LAW_ALTERNATIVES.power = ['autocracy', 'oligarchy', 'census_suffrage', 'universal_male_suffrage', 'universal_suffrage'];
LAW_ALTERNATIVES.economy = ['traditionalism', 'mercantilism', 'interventionism', 'laissez_faire'];
LAW_ALTERNATIVES.trade = ['isolationism', 'protectionism', 'free_trade'];
LAW_ALTERNATIVES.labor = ['slavery', 'serfdom', 'traditional_tenancy', 'free_labor'];
LAW_ALTERNATIVES.church = ['state_religion', 'freedom_of_conscience', 'secularism'];
LAW_ALTERNATIVES.press = ['censorship', 'limited_press', 'free_press'];
LAW_ALTERNATIVES.education = ['no_schools', 'religious_schools', 'public_schools'];
LAW_ALTERNATIVES.army = ['feudal_levies', 'professional_army', 'mass_conscription'];
LAW_ALTERNATIVES.governance = [];
for (const g of EXT_LAW_GROUPS) LAW_ALTERNATIVES[g] = [...EXT_LAWS[g]]; // LAW-EXT-01

function stagger(st: GameState, c: Country, period: number) { let h = 0; for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return (st.tick + h) % period === 0; }

export function aiMonth(st: GameState) {
  withInvestmentCache(st, () => aiMonthInner(st));
}

function aiMonthInner(st: GameState) {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.id === st.player) continue;
    if (c.kind === 'rebel') { budgetAI(st, c); continue; } // REVOLT-01: a rebel state only fights its civil war
    budgetAI(st, c);
    privateInvestment(st, c);
    if (!c.decentralized) constructionAI(st, c);
    if (stagger(st, c, 3) && !c.decentralized) diplomacyAI(st, c);
    if (stagger(st, c, 4)) warAI(st, c);
    if (stagger(st, c, 12) && !c.decentralized) reformAI(st, c);
  }
  // the player's private sector still invests on its own
  if (st.player && st.countries[st.player]?.alive) privateInvestment(st, st.countries[st.player]);
}

// ---------------------------------------------------------------- budget
export function threatLevel(st: GameState, c: Country, homeOnly = false): number {
  let t = 0; const mine = armyStrength(st, c) + 1;
  const enemies = enemiesOf(st, c.id);
  for (const oid of homeOnly ? homeBorders(st, c) : bordersOf(st, c.id)) {
    const o = st.countries[oid]; if (!o?.alive || o.decentralized) continue;
    const hostile = rivals(st, c.id, o.id) || getRel(st, c.id, o.id) < -40 || enemies.includes(o.id);
    if (hostile) t += armyStrength(st, o) / mine;
  }
  return clamp(t, 0, 3);
}
/** Fiscal share available for new state construction, bounded to protect essential spending. */
export function constructionBudgetShare(c: Country, war: boolean, industrializationBias: number): number {
  const monthlyIncome = Math.max(1, c.income);
  const operatingMargin = clamp((c.income - c.expense) / monthlyIncome, -1, 1);
  const debtBurden = clamp(c.debt / (monthlyIncome * 24), 0, 1);
  const faminePressure = clamp(c.famine, 0, 1);
  return clamp(
    0.16 + operatingMargin * 0.06 - debtBurden * 0.07
      - faminePressure * 0.06 - (war ? 0.04 : 0)
      + industrializationBias * 0.08,
    0.02,
    0.32,
  );
}

/** FISC-02 design parameters: extra budget shares of a state at its reserve limit. */
export const FISC2 = { education: 0.08, health: 0.05 } as const;

/** MIL-CAL-01: the countries bordering a country's home regions, settler regions included (not its other colonies; DIV-01 `isColonialRegion`). */
function homeBorders(st: GameState, c: Country): Set<string> {
  const d = data(), out = new Set<string>();
  for (const r of regionsOf(st, c.id)) {
    if (isColonialRegion(st, r)) continue;
    for (const n of d.landNeighbors[d.regionIndex.get(r.id)!]) { const o = st.regions[d.regionIndex.get(n)!].owner; if (o !== c.id) out.add(o); }
  }
  return out;
}
/** MIL-CAL-01 design parameters of the AI's army sizing: the military share of the budget applies to a reference
 * revenue of `revenueGdp` of GDP (not to the current income, which the tax AI raises to pay for whatever is spent). */
export const ARMY_AI = { deficitHold: true, revenueGdp: 0.05, homeThreat: true };

export function budgetAI(st: GameState, c: Country) {
  // REVOLT-01: a rebel state keeps the army the population it controls can field, and no navy
  if (c.kind === 'rebel') { c.army.target = controlledPop(st, c.id) * REVOLT.armyShare; c.navy.target = 0; return; }
  const war = atWar(st, c.id);
  const threat = c.decentralized ? 0 : threatLevel(st, c, ARMY_AI.homeThreat);
  const milShare = clamp(0.18 + c.personality.aggression * 0.2 + threat * 0.12 + (war ? 0.2 : 0), 0.1, 0.75);
  const gdpPc = c.gdp / Math.max(1, c.stats.pop);
  c.army.target = ((ARMY_AI.revenueGdp > 0 ? ARMY_AI.revenueGdp * c.gdp : c.income * 12) * milShare) / SOLDIER_COST(gdpPc);
  // MIL-CAL-01: in peacetime the army grows only while running costs leave a surplus, so a growing army does not
  // drive the tax rate up to pay for itself (wars may still be fought on credit)
  if (ARMY_AI.deficitHold && !war && c.army.target > c.army.manpower && c.expense - (c.finance?.construction ?? 0) > c.income) c.army.target = c.army.manpower;
  if (c.decentralized) c.army.target = c.stats.pop * 0.015;
  const navalBias = c.personality.naval + historicalBias(st, c, 'naval') * 0.3;
  // NAVY-03: at most 12% of income on the navy (it was up to 40% at a tenth of the ship cost: ~100× the 1836 fleets)
  c.navy.target = c.decentralized ? 0 : (c.income * 12 * clamp(navalBias * 0.1, 0, 0.12)) / SHIP_COST;
  // TAX-CONS-01: an indebted state in deficit taxes the most-bought household good (not bread); repealed once debt-free
  if (c.id !== st.player) {
    if (c.debt > creditLimit(c.income) * 0.5 && c.expense > c.income && c.basket && (c.consumptionTaxes?.length ?? 0) < consumptionTaxSlots(c)) {
      const g = (Object.keys(c.basket) as Good[]).filter((x) => x !== 'grain' && !c.consumptionTaxes?.includes(x)).sort((a, b) => c.basket![b]![0] * c.basket![b]![1] - c.basket![a]![0] * c.basket![a]![1] || a.localeCompare(b))[0];
      if (g) c.consumptionTaxes = [...(c.consumptionTaxes ?? []), g];
    } else if (c.consumptionTaxes && c.debt <= 0) delete c.consumptionTaxes;
    // SUBSIDY-02: a solvent state at war keeps its arms works running; railways are subsidised while debt-free and in surplus
    const levels = (b: Building) => regionsOf(st, c.id).reduce((s, r) => s + r.buildings[b], 0);
    const want: Building[] = [];
    if (war && c.debt < creditLimit(c.income) * 0.5 && levels('arms_works') > 0) want.push('arms_works');
    if (c.debt <= 0 && c.income > c.expense && levels('railway') > 0) want.push('railway');
    if (want.length) c.subsidies = want; else if (c.subsidies) delete c.subsidies;
  }
  // FISC-02: a state at its gold-reserve limit spends more on schools and health rather than lose the surplus
  const atCap = c.treasury >= 0.9 * reserveCap(c.income, c.gdp) && c.income > 0 ? 1 : 0;
  c.budget.education = clamp(0.02 + c.personality.reformism * 0.08 + (c.laws.education === 'public_schools' ? 0.04 : 0) + atCap * FISC2.education, 0, 0.15 + atCap * FISC2.education);
  c.budget.health = clamp(0.02 + (c.famine > 0.05 ? 0.08 : 0) + atCap * FISC2.health, 0, 0.12 + atCap * FISC2.health);
  c.budget.admin = aiAdminBudget(st, c); // BUREAU-01: larger states need a larger administration
  const balance = c.income - c.expense;
  c.budget.construction = constructionBudgetShare(c, war, historicalBias(st, c, 'industrialize'));
  if (balance < -0.05 * c.income) c.taxRate = clamp(c.taxRate + 0.002, 0.02, 0.25);
  // FISC-03: a state already at its reserve limit and still in surplus also lowers taxes (the money stays with households)
  // FISC-05: a cut made only because of the reserve limit stops at FISC.atCapFloor (expenses are shares of income, so
  // lower taxes never close the surplus; without the floor every calm state ended at the 2% minimum)
  else if (balance > 0.15 * c.income && c.radicalism > 0.15) c.taxRate = clamp(c.taxRate - 0.002, 0.02, 0.25);
  else if (balance > 0.15 * c.income && atCap && c.taxRate > FISC.atCapFloor) c.taxRate = clamp(c.taxRate - 0.002, FISC.atCapFloor, 0.25);
  count(st, 'budget', c.id);
}

// ---------------------------------------------------------------- research choice (also used for the player's auto-research)
export function chooseResearch(st: GameState, c: Country, options: string[]): string | null {
  const d = data(); let best: string | null = null; let bv = -Infinity;
  for (const id of options) {
    const t = d.tech.get(id)!; const cost = techCost(st, c, id);
    let w = t.tree === 'military' ? 0.6 + c.personality.aggression : t.tree === 'production' ? 0.8 + c.personality.commerce * 0.6 : 0.6 + c.personality.reformism;
    w += historicalBias(st, c, 'industrialize') * (t.tree === 'production' ? 0.5 : 0);
    if (atWar(st, c.id) && t.tree === 'military') w += 0.5;
    const v = w / Math.sqrt(cost) + rand(st) * 0.0005;
    if (v > bv) { bv = v; best = id; }
  }
  if (best) count(st, 'research', c.id);
  return best;
}

/** How strongly the current market needs the output of a candidate building (0..1). */
export function investmentDemandPriority(st: GameState, c: Country, r: GameState['regions'][number], b: Building): number {
  let goods: Good[] = [];
  if (b === 'textile_mill') goods = ['textiles'];
  else if (b === 'ironworks') goods = ['steel'];
  else if (b === 'tool_works') goods = ['tools'];
  else if (b === 'arms_works') goods = ['arms'];
  else if (b === 'luxury_workshop') goods = ['luxury'];
  else if (b === 'logging') goods = ['timber'];
  else if (b === 'mine') {
    if (r.res.includes('coal')) goods.push('coal');
    if (r.res.includes('iron')) goods.push('iron');
    if (r.res.includes('gold') || r.res.includes('silv')) goods.push('luxury');
    if (!goods.length) goods = ['iron'];
  } else if (b === 'plantation') {
    if (r.res.includes('cott')) goods.push('cotton');
    if (r.res.includes('opium')) goods.push('opium');
    if (r.res.includes('cash')) goods.push('cash_crops');
    if (!goods.length) goods = ['cash_crops'];
  }
  if (!goods.length) return 0;
  const stats = st.marketStats?.[marketOf(st, c)];
  const queuedSupply = queuedFactorySupply(st, c, goods);
  const shortages = goods.map((good) => {
    const entry = stats?.[good];
    if (!entry || !Number.isFinite(entry.short) || !Number.isFinite(entry.demand)) return 0;
    const demand = Math.max(0, entry.demand);
    if (demand <= 0) return 0;
    const unmetDemand = demand * clamp(entry.short, 0, 1);
    const remainingNeed = Math.max(0, unmetDemand - (queuedSupply[good] ?? 0));
    return clamp(remainingNeed / demand, 0, 1);
  });
  return shortages.reduce((sum, value) => sum + value, 0) / shortages.length;
}

// ---------------------------------------------------------------- construction (state investment)
function constructionAI(st: GameState, c: Country) {
  if (constructionQueueLength(st, c.id, 'state') >= constructionQueueCap(st, c, 'state') || c.statePool <= 0) return;
  const threat = threatLevel(st, c);
  let best: { r: number; b: Building; v: number } | null = null;
  for (const r of regionsOf(st, c.id)) {
    const i = data().regionIndex.get(r.id)!;
    for (const b of BUILDINGS) {
      if (b === 'university' && r.id !== c.capital) continue;
      if (!canBuild(st, c, r, b)) continue;
      let v = buildingReturn(st, c, r, b);
      // State investment may accept a modestly lower direct return when the market is short
      // of the candidate output; this helps resolve bottlenecks without rewarding surplus goods.
      v += investmentDemandPriority(st, c, r, b) * 0.06;
      if (b === 'arms_works') v += threat * 0.05;
      if (b === 'railway') v += 0.03 + historicalBias(st, c, 'industrialize') * 0.05;
      if (b === 'university') v = 0.02 + c.personality.reformism * 0.05 - r.buildings.university * 0.03;
      if (!best || v > best.v) best = { r: i, b, v };
    }
  }
  if (best && best.v > 0.025 && enqueueConstruction(st, c, st.regions[best.r], best.b, 'state')) count(st, 'construction', c.id);
}

// ---------------------------------------------------------------- reforms (with anti-oscillation)
/**
 * HIST-JAP-01: in Historical Mode, a law group that a still-pending historical decision window of this
 * country governs (an option sets that law or changes regime laws) is reserved for that window until
 * the window closes or fires. Otherwise ordinary AI reform pre-empted documented turning points (e.g.
 * Tokugawa Japan voluntarily ending seclusion in 1841, so the 1854 opening and the Meiji Restoration
 * could never happen). Sandbox Mode is unaffected.
 */
export function lawReservedByHistory(st: GameState, c: Country, group: LawGroup): boolean {
  if (st.mode !== 'historical') return false;
  const now = `${st.date.y}-${String(st.date.m).padStart(2, '0')}-01`;
  for (const w of data().db.decision_windows) {
    if (w.entity !== c.id || st.firedEvents.includes(w.id) || now > w.window[1]) continue;
    for (const o of w.options) for (const raw of o.effects) {
      const e = raw as { type?: string; entity?: string; group?: string; laws?: Record<string, string> };
      if (e.entity !== c.id) continue;
      if ((e.type === 'set_law' && e.group === group) || (e.type === 'regime_change' && e.laws && group in e.laws)) return true;
    }
  }
  return false;
}

/**
 * Explicit modernisation rank of each law value (CATCHUP-01 review round 2: no array-order inference).
 * Used only for the personality-driven reformism preference: a change to a higher rank is "progressive".
 * Groups without a clear modernisation direction (trade, economy, army) are ranked by the period's
 * liberal-reform agenda, documented here so the meaning is reviewable rather than implied by order.
 */
export const LAW_MODERNISATION_RANK: Record<LawGroup, Record<string, number>> = {
  // tribal_council and theocracy are starting forms outside the AI's reform ladder (no AI moves to them);
  // ranked below it so stepping onto the ladder keeps its former meaning.
  power: { tribal_council: -1, theocracy: -1, autocracy: 0, oligarchy: 1, census_suffrage: 2, universal_male_suffrage: 3, universal_suffrage: 4 },
  economy: { traditionalism: 0, mercantilism: 1, interventionism: 2, laissez_faire: 3 },
  trade: { isolationism: 0, protectionism: 1, free_trade: 2 },
  labor: { slavery: 0, serfdom: 1, traditional_tenancy: 2, free_labor: 3 },
  church: { state_religion: 0, freedom_of_conscience: 1, secularism: 2 },
  press: { censorship: 0, limited_press: 1, free_press: 2 },
  education: { no_schools: 0, religious_schools: 1, public_schools: 2 },
  army: { feudal_levies: 0, professional_army: 1, mass_conscription: 2 },
  governance: {},
  // LAW-EXT-01: order of EXT_LAWS
  ...Object.fromEntries(EXT_LAW_GROUPS.map((g) => [g, Object.fromEntries(EXT_LAWS[g].map((v, i) => [v, i]))])),
} as unknown as Record<LawGroup, Record<string, number>>;

export function isProgressiveStep(group: LawGroup, from: string, to: string): boolean {
  // Fail closed (MSG-054 R2): an unranked value is never treated as progressive. The rank is a
  // personality-preference heuristic only, not a claim that a law is universally "more modern".
  const rank = LAW_MODERNISATION_RANK[group];
  if (!rank || !(from in rank) || !(to in rank)) return false;
  return rank[to] > rank[from];
}

/** CATCHUP-01: maximum utility a reform gains from international emulation (design parameter). */
export const LAW_EMULATION = 0.3;

/**
 * Explicit modernisation transitions eligible for emulation (CG review: no array-order inference).
 * Only single steps listed here count; other changes (army, church, trade, economy) get no emulation.
 */
export const EMULATION_STEPS: Partial<Record<LawGroup, Record<string, string>>> = {
  education: { no_schools: 'religious_schools', religious_schools: 'public_schools' },
  labor: { slavery: 'traditional_tenancy', serfdom: 'traditional_tenancy', traditional_tenancy: 'free_labor' },
  press: { censorship: 'limited_press', limited_press: 'free_press' },
  power: { autocracy: 'oligarchy', oligarchy: 'census_suffrage', census_suffrage: 'universal_male_suffrage', universal_male_suffrage: 'universal_suffrage' },
};

/** Emulation pull for `group: current → v`: world adoption beyond 30% × the country's trade exposure. */
export function lawEmulation(st: GameState, c: Country, group: LawGroup, v: string): number {
  if (!CATCHUP_FLAGS.enabled) return 0;
  if (EMULATION_STEPS[group]?.[c.laws[group]] !== v) return 0;
  const exposure = Math.min(1, ({ isolationism: 0.03, protectionism: 0.3, free_trade: 0.7 } as Record<string, number>)[c.laws.trade] ?? 0.3) / 0.7;
  return LAW_EMULATION * Math.max(0, lawShare(st, group, v) - 0.3) / 0.7 * Math.min(1, exposure);
}

let lawShareCache: { st: GameState; tick: number; map: Map<string, number> } | null = null;
/** Share of sovereign, centralised living states that hold `group = value` (cached per month). */
export function lawShare(st: GameState, group: LawGroup, value: string): number {
  if (!lawShareCache || lawShareCache.st !== st || lawShareCache.tick !== st.tick) {
    const states = Object.values(st.countries).filter((x) => x.alive && !x.decentralized && !x.overlord);
    const map = new Map<string, number>();
    for (const x of states) for (const [g2, v2] of Object.entries(x.laws)) map.set(`${g2}:${v2}`, (map.get(`${g2}:${v2}`) ?? 0) + 1);
    for (const [k, n] of map) map.set(k, n / Math.max(1, states.length));
    lawShareCache = { st, tick: st.tick, map };
  }
  return lawShareCache.map.get(`${group}:${value}`) ?? 0;
}

/**
 * Utility of reforming `group` to `v` for the AI (both modes). Exported for tests: domestic support
 * (interest-group approval weighted by clout) dominates; international emulation is a bounded pull.
 */
export function reformUtility(st: GameState, c: Country, g: LawGroup, v: string): number {
  const sup = reformSupport(c, g, v);
  const progressive = isProgressiveStep(g, c.laws[g], v);
  // status-quo inertia; direction set by the country's reformism (both modes)
  let u = sup * 2 + (progressive ? (c.personality.reformism - 0.45) : (0.25 - c.personality.reformism)) * 0.8 - 0.75;
  if (c.radicalism > 0.2 && ['power', 'press', 'labor'].includes(g)) u += 0.3;
  u += historicalBias(st, c, 'law_to', `${g}:${v}`);
  u -= historicalBias(st, c, 'law_keep', `${g}:${c.laws[g]}`);
  if (g === 'trade' && v === 'free_trade' && c.personality.commerce > 0.7) u += 0.2;
  if (g === 'trade' && c.laws.trade === 'isolationism' && c.foreignPressure > 0.8) u += 0.4;
  // CATCHUP-01 emulation (revised): a small, conditional foreign influence on an explicit
  // modernisation step; it never replaces domestic support (sup above) and grows with exposure.
  u += lawEmulation(st, c, g, v);
  // REGIME-02: a regime journal entry pulls towards its laws; a regime's laws resist change (soft).
  u += journalPull(st, c, g, v) - regimeLawInertia(st, c, g);
  // LAW-CAL-01: a suffrage movement pushes for the next step of the franchise.
  u += SUFFRAGE_MOVEMENT.utility * suffrageMovement(st, c, g, v);
  // MOVE-01: political movements demanding this step
  u += MOVE.utility * movementPush(c, g, v);
  // PB-01 ideological alignment: members are drawn to the bloc leader's laws
  const pb = c.bloc ? st.powerBlocs?.[c.bloc] : undefined;
  if (pb && pb.leader !== c.id && c.blocMods?.ideology && (st.countries[pb.leader]?.laws as Record<string, string> | undefined)?.[g] === v) u += c.blocMods.ideology;
  // PB-02 trade league: members leave isolationism behind
  if (pb && c.blocMods?.openTrade && g === 'trade' && c.laws.trade === 'isolationism' && v !== 'isolationism') u += 1;
  return u;
}

/**
 * Anti-oscillation: true if `v` was replaced in group `g` within the last 15 years. LAW-CAL-01 fix: the
 * check used to block every change of the group for 15 years after any change, which froze further steps
 * of a reform path (e.g. women's suffrage after universal male suffrage). Older entries without `from` take
 * the value of the previous entry of the same group.
 */
export function abandonedRecently(st: GameState, c: Country, g: LawGroup, v: string): boolean {
  let prev: string | undefined;
  for (const h of c.ai.lawHistory) {
    if (h.group !== g) continue;
    if (st.tick - h.tick < 180 && (h.from ?? prev) === v) return true;
    prev = h.value;
  }
  return false;
}

/** Monthly reform decision of one AI country (exported for integration tests). */
export function reformAI(st: GameState, c: Country) {
  if (c.reform) return;
  let best: { g: LawGroup; v: string; u: number } | null = null;
  // LAW-EXT-01: the core groups keep their calibrated priority; an extended law is taken up only when no core
  // reform qualifies (and with a small inertia), so the historical law calibration is unchanged in substance.
  for (const g of LAW_GROUPS) {
    if (isExtGroup(g) && best && best.u > 0.15) break;
    if ((c.ai.cooldowns[`reform:${g}`] ?? 0) > st.tick) continue;
    if (lawReservedByHistory(st, c, g)) continue;
    for (const v of new Set([...LAW_ALTERNATIVES[g], ...journalGoalValues(st, c, g)])) {
      if (v === c.laws[g] || !lawUnlocked(c, v)) continue;
      // anti-oscillation: never return to a value abandoned in the last 15 years
      if (abandonedRecently(st, c, g, v)) continue;
      if (g === 'labor' && v === 'slavery') continue;
      if (g === 'labor' && v === 'serfdom' && c.laws.labor !== 'serfdom') continue;
      const u = reformUtility(st, c, g, v) - (isExtGroup(g) ? 0.1 : 0);
      if (!best || u > best.u) best = { g, v, u };
    }
  }
  if (best && best.u > 0.15 && chance(st, 0.5) && startReform(st, c, best.g, best.v)) count(st, 'reform', c.id);
}

// ---------------------------------------------------------------- diplomacy
function diplomacyAI(st: GameState, c: Country) {
  const gps = greatPowers(st);
  const isGP = gps.includes(c.id);
  // rivalries: great powers pick the closest competing great power if they have none
  if (isGP && !st.rivalries.some((k) => k.split('|').includes(c.id))) {
    let best: string | null = null; let bv = -1;
    for (const o of gps) if (o !== c.id && !allied(st, c.id, o)) { const v = (sharesBorder(st, c.id, o) ? 1 : 0.4) * (1 - Math.abs(powerScore(st, c) - powerScore(st, st.countries[o])) / Math.max(1, powerScore(st, c))) - getRel(st, c.id, o) / 100 + historicalBias(st, c, 'contain', o); if (v > bv) { bv = v; best = o; } }
    if (best && bv > 0.3) { declareRivalry(st, c.id, best); count(st, 'rivalry', c.id); }
  }
  // alliances: seek partners sharing a rival or threatened by the same neighbour
  if (st.treaties.filter((t) => t.type === 'alliance' && t.members.includes(c.id)).length < 3) {
    let best: string | null = null; let bv = 0;
    const pool = new Set<string>([...bordersOf(st, c.id), ...gps]);
    for (const k of Object.keys(st.relations)) if (st.relations[k] > 30 && k.includes(c.id)) for (const x of k.split('|')) pool.add(x);
    for (const oid of pool) {
      const o = st.countries[oid];
      if (!o?.alive || o.id === c.id || o.decentralized || allied(st, c.id, o.id) || o.overlord) continue;
      if ((c.ai.cooldowns[`ally:${o.id}`] ?? 0) > st.tick) continue;
      const v = allianceAcceptance(st, c.id, o.id) + historicalBias(st, c, 'ally', o.id) * 3;
      if (v > bv) { bv = v; best = o.id; }
    }
    if (best) {
      const theirs = allianceAcceptance(st, best, c.id) + (st.countries[best].id !== st.player ? historicalBias(st, st.countries[best], 'ally', c.id) * 3 : -99);
      if (theirs > 0 && formAlliance(st, c.id, best)) count(st, 'alliance', c.id);
      else c.ai.cooldowns[`ally:${best}`] = st.tick + 36;
    }
  }
  // guarantees: protect small neighbours of a rival, or as a historical 'support' priority
  if (isGP && chance(st, 0.1) && !influenceBlocker(st, c.id, 'guarantee')) for (const o of Object.values(st.countries)) { // INFLUENCE-01
    if (!o.alive || o.decentralized || o.overlord || powerScore(st, o) > powerScore(st, c) * 0.3) continue;
    const support = historicalBias(st, c, 'support', o.id);
    if (support > 0.3 || (getRel(st, c.id, o.id) > 40 && st.rivalries.some((k) => k.split('|').includes(c.id) && sharesBorder(st, k.replace(c.id, '').replace('|', ''), o.id)))) { guarantee(st, c.id, o.id); count(st, 'guarantee', c.id); break; }
  }
  // customs union accession (shared utility; historical windows add more in Historical Mode)
  for (const t of st.treaties) if (t.type === 'customs_union' && !c.customsUnion && t.leader && t.leader !== c.id && st.countries[t.leader]?.alive) {
    const leader = st.countries[t.leader];
    const sameNation = coreNationOf(st, c) === coreNationOf(st, leader);
    const u = (sameNation ? 0.4 : -0.5) + getRel(st, c.id, leader.id) / 100 + (sharesBorder(st, c.id, leader.id) ? 0.3 : 0) - (c.personality.isolationism * 0.5) + historicalBias(st, c, 'customs_union') * 0.2;
    if (u > 0.6 && chance(st, 0.05)) { joinCustomsUnion(st, c, t.id); count(st, 'customs_union', c.id); }
  }
  // improve relations with the most useful partner
  let target: string | null = null; let tv = -Infinity;
  for (const oid of bordersOf(st, c.id)) { const o = st.countries[oid]; if (!o?.alive || o.decentralized) continue; const v = -Math.abs(getRel(st, c.id, o.id) - 30) + historicalBias(st, c, 'ally', o.id) * 50; if (v > tv) { tv = v; target = o.id; } }
  if (target) { improveRelations(st, c.id, target); count(st, 'improve_relations', c.id); }
}

// ---------------------------------------------------------------- war (targets, expected value, restraint)
function neighboursOf(st: GameState, c: Country): Set<string> {
  const d = data(); const out = new Set<string>(bordersOf(st, c.id));
  if (navalStrength(c) > 5) for (const r of regionsOf(st, c.id)) { const i = d.regionIndex.get(r.id)!; for (const s of d.seaNeighbors[i]) if (s.km < 600 && seaOpen(s, st.date.y)) { const o = st.regions[d.regionIndex.get(s.r)!].owner; if (o !== c.id) out.add(o); } }
  return out;
}

/** NAV-01 design parameters: naval superiority needed for a seaborne invasion, and the remaining risk factor on the odds. */
export const AMPHIBIOUS = { superiority: 1.2, risk: 0.75 } as const;

/** Spread of the seeded misjudgement added to each war option's utility in Sandbox Mode (design parameter). */
export const SANDBOX_WAR_JUDGEMENT_NOISE = 0.5;

/** Years ahead within which a historical owner makes a colonial target legitimate in Historical Mode. */
export const HISTORICAL_COLONIAL_LOOKAHEAD_YEARS = 10;
/**
 * Colonial wars against placeholder polities. Sandbox: any adjacent land. Historical Mode: only land the attacker
 * (or an equivalent entity) historically held within the lookahead — otherwise every neighbour of uncolonised land
 * expands unhistorically (Egypt walked from the Sudan to the Congo, Cameroon, the Niger Delta and Angola).
 */
export function colonialTargetAllowed(st: GameState, c: Country, regionId: string): boolean {
  if (st.mode !== 'historical') return true;
  const d = data();
  for (let k = 0; k <= HISTORICAL_COLONIAL_LOOKAHEAD_YEARS; k++) {
    const owner = d.historicalOwner(regionId, `${st.date.y + k}-${String(st.date.m).padStart(2, '0')}-01`);
    if (owner && d.equivalent(owner, c.id)) return true;
  }
  return false;
}

/** WARGOAL-LIB: the strongest independence movement in `target` strong enough for foreign support (or one the attacker supports) (not of the attacker's own nation) as a goal. */
export function liberationGoal(st: GameState, by: string, target: string): WarGoal | null {
  const own = coreNationOf(st, st.countries[by]); let best: { nation: string; s: number } | null = null;
  for (const m of Object.values(st.movements ?? {})) {
    if (m.owner !== target || m.nation === own || (m.strength < INDEP.supportMinStrength && !m.supporters.includes(by))) continue;
    if (!best || m.strength > best.s || (m.strength === best.s && m.nation < best.nation)) best = { nation: m.nation, s: m.strength };
  }
  return best && releasableNations(st, target).some((x) => x.nation === best!.nation) ? { by, type: 'liberate_nation', target, nation: best.nation } : null;
}

function warAI(st: GameState, c: Country) {
  if (atWar(st, c.id) || inPlay(st, c.id) || c.warExhaustion > 20 || (c.ai.cooldowns.war ?? 0) > st.tick) return;
  if (c.overlord && c.subjectType !== 'tributary' && c.subjectType !== 'autonomous_vassal') return;
  const d = data();
  const mine = armyStrength(st, c);
  let best: { target: string; goals: WarGoal[]; u: number; kind: 'conquest' | 'colonial' } | null = null;
  const cands = neighboursOf(st, c);
  // expeditions: great powers with strong navies may target distant coasts named in claims or priorities
  for (const r of c.claims) { const o = st.regions[d.regionIndex.get(r)!].owner; if (o !== c.id) cands.add(o); }
  for (const tid of cands) {
    const t = st.countries[tid]; if (!t?.alive || tid === c.overlord || t.overlord === c.id || allied(st, c.id, tid)) continue;
    if (c.decentralized && t.decentralized) continue; // placeholder polities do not conquer each other
    if (st.player === tid && st.tick < 24) continue; // grace period for the player
    if (confederationOf(st, c.id, tid)) continue; // CONFED-01: fellow members of the German Confederation (Historical Mode)
    const tRegions = regionsOf(st, tid);
    const reachable = tRegions.filter((r) => { const i = d.regionIndex.get(r.id)!; return d.landNeighbors[i].some((n) => st.regions[d.regionIndex.get(n)!].owner === c.id) || (navalStrength(c) > 5 && d.seaNeighbors[i].some((s) => seaOpen(s, st.date.y) && st.regions[d.regionIndex.get(s.r)!].owner === c.id)) || c.claims.includes(r.id); });
    if (!reachable.length) continue;
    // goal regions: claimed, same nation, historically prioritised, or (vs decentralized) adjacent land
    const myNation = coreNationOf(st, c);
    const goalRegs = reachable.filter((r) => c.claims.includes(r.id) || d.cultureNation.get(r.culture) === myNation || historicalBias(st, c, 'war_region', r.id) > 0 || (t.decentralized && colonialTargetAllowed(st, c, r.id))).slice(0, 3);
    let goals: WarGoal[] = goalRegs.length ? [{ by: c.id, type: t.decentralized ? 'colonize' : 'conquer', target: tid, regions: goalRegs.map((r) => r.id) }] : [];
    let value = goalRegs.reduce((s, r) => s + Math.sqrt(r.pop / 1e5) * 0.3 + (c.claims.includes(r.id) ? 0.6 : 0) + (d.cultureNation.get(r.culture) === myNation ? 0.8 : 0) + historicalBias(st, c, 'war_region', r.id) * 1.5 + (r.res.length * 0.05), 0);
    // FORM-02 (Sandbox; the record drives AI unifications in Historical Mode): the leader of its nation's unification
    // demands the whole of a state of the nation (never the player's: there is no game over to annex it into)
    if (st.mode === 'sandbox' && tid !== st.player && !unifyBlocker(st, c.id, tid)) {
      goals = [{ by: c.id, type: 'unify_state', target: tid }];
      value = tRegions.reduce((s, r) => s + (d.cultureNation.get(r.culture) === myNation ? Math.sqrt(r.pop / 1e5) * 0.3 + 0.8 : 0), 0);
    }
    const om = historicalBias(st, c, 'war_open_market', tid);
    if (om > 0 && t.laws.trade === 'isolationism') { goals.push({ by: c.id, type: 'force_open_market', target: tid }); value += om * 2.2; }
    const sj = historicalBias(st, c, 'war_subjugate', tid);
    if (sj > 0) { goals.push({ by: c.id, type: 'subjugate', target: tid }); value += sj * 1.6; }
    // WARGOAL-LIB: against a rival, also demand freedom for a nation whose independence movement is strong enough to draw foreign support
    if (goals.length && rivals(st, c.id, tid)) { const lib = liberationGoal(st, c.id, tid); if (lib) { goals.push(lib); value += 0.4; } }
    if (!goals.length) continue;
    // expected strength including likely defenders, each army by how much of it can be supplied at the land at stake
    // (MIL-SUPPLY-01: a distant power or ally brings little of its army)
    const atIdx = d.regionIndex.get((goalRegs[0] ?? reachable[0]).id)!;
    const at = (id: string, foe: Country) => { const x = st.countries[id]; return supplyReach(st, id, atIdx, seaUpperHand(navalStrength(x), navalStrength(foe))); };
    let enemy = armyStrength(st, t) * at(tid, c) + (t.overlord ? armyStrength(st, st.countries[t.overlord]) * 0.7 * at(t.overlord, c) : 0);
    // AI-INT-01: weigh each ally of the target by the chance it really comes (its own interests), not a flat half
    const helpers = new Set<string>();
    for (const tr of st.treaties) if (tr.type === 'alliance' && tr.members.includes(tid)) for (const m of tr.members) if (m !== tid && m !== c.id) helpers.add(m);
    for (const m of helpers) if (st.countries[m]?.alive) enemy += armyStrength(st, st.countries[m]) * joinProbability(st, m, c.id, tid) * at(m, c);
    for (const gp of greatPowers(st)) if (gp !== c.id && !helpers.has(gp) && rivals(st, gp, c.id) && getRel(st, gp, tid) > 10) enemy += armyStrength(st, st.countries[gp]) * 0.7 * joinProbability(st, gp, c.id, tid) * at(gp, c);
    // FORM-03: the backers of a unification come with it
    const backers = unificationDemand(st, c.id, goals) ? unificationSupporters(st, c.id).filter((s) => s !== st.player && !atWar(st, s) && !inPlay(st, s)).reduce((sum, s) => sum + armyStrength(st, st.countries[s]) * at(s, t), 0) : 0;
    const ratio = (mine * at(c.id, t) + backers) / Math.max(1, enemy);
    let pWin = clamp((ratio - 0.6) / 1.4, 0, 0.95);
    // NAV-01: a seaborne invasion (no goal region on a land border) needs command of the sea against the
    // defender's navy and its likely helpers' navies; even then the crossing is risky (e.g. the PRC and Taiwan 1950).
    const regionsAtStake = goalRegs.length ? goalRegs : reachable;
    const overland = regionsAtStake.some((r) => d.landNeighbors[d.regionIndex.get(r.id)!].some((n) => st.regions[d.regionIndex.get(n)!].owner === c.id));
    if (!overland && !t.decentralized) {
      let theirNavy = navalStrength(t);
      for (const m of helpers) if (st.countries[m]?.alive) theirNavy += navalStrength(st.countries[m]) * joinProbability(st, m, c.id, tid);
      if (navalStrength(c) < theirNavy * AMPHIBIOUS.superiority) continue;
      pWin *= AMPHIBIOUS.risk;
    }
    // DIPLO-NORM-01: the infamy this war would add counts in the decision (heavier after 1945).
    const addedInfamy = warInfamy(st, goals, tid);
    const cost = addedInfamy / 25 + 0.55 + c.warExhaustion / 50 + (t.decentralized ? 0.2 + (['ju', 'sa'].includes(goalRegs[0]?.terrain ?? '') && !c.techs.includes('quinine_prophylaxis') ? 0.6 : 0) : 0.5) + c.infamy / 25 + historicalBias(st, c, 'avoid_war', tid) * 3 - historicalBias(st, c, 'contain', tid) * 0.6;
    let u = pWin * value - (1 - pWin) * 0.8 - cost + (c.personality.aggression + rulerAggression(c) - 0.4) * 0.8 + (c.personality.expansionism - 0.4) * 0.6; // RULER-01
    // Sandbox: leaders misjudge odds and opportunities. Seeded noise makes different seeds diverge;
    // without it every sandbox seed fought the same wars (only battle rolls were random).
    if (st.mode === 'sandbox') u += (rand(st) - 0.5) * SANDBOX_WAR_JUDGEMENT_NOISE;
    if (!best || u > best.u) best = { target: tid, goals, u, kind: t.decentralized ? 'colonial' : 'conquest' };
  }
  const threshold = 0.2 + (1 - c.personality.risk) * 0.35;
  if (best && best.u > threshold) {
    // DIPLO-PLAY-01: a war against a state opens a diplomatic play first; colonial wars on placeholder polities do not
    if (best.kind === 'conquest') { if (typeof startPlay(st, c.id, best.target, best.goals, best.kind) !== 'string') { count(st, 'diplomatic_play', c.id); c.ai.cooldowns.war = st.tick + 24; } else c.ai.cooldowns.war = st.tick + 6; }
    else if (declareWar(st, c.id, best.target, best.goals, undefined, best.kind)) { count(st, 'declare_war', c.id); c.ai.cooldowns.war = st.tick + 24; }
  } else c.ai.cooldowns.war = st.tick + 6;
  // foreign naval pressure on secluded states (used by opening conditions in both modes)
  if (c.navy.strength * c.navy.quality > 15) for (const tid of cands) { const t = st.countries[tid]; if (t?.laws.trade === 'isolationism') t.foreignPressure = Math.min(2, t.foreignPressure + (c.navy.strength * c.navy.quality) / 200); }
  void hasTech; void relKey;
}

/** Decision-window choice for AI countries: utility of each option plus the historical weight on the historical option. */
export function decideWindow(st: GameState, c: Country, _id: string, options: { id: string; historical: boolean }[], historicalWeight: number): string | null {
  if (c.id === st.player) {
    if (!st.pendingPlayerDecisions.some((p) => p.windowId === _id)) st.pendingPlayerDecisions.push({ id: `pd_${st.tick}_${_id}`, windowId: _id, options });
    return null;
  }
  const scores = options.map((o) => ({ o, s: rand(st) + (o.historical ? historicalWeight : 0) }));
  scores.sort((a, b) => b.s - a.s);
  count(st, 'decision_window', c.id);
  return scores[0].o.id;
}
