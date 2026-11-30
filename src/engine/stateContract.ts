// CG18-03: nested domain validators of the canonical GameState contract. Called by
// validateGameStateContract (save.ts), which guards every save written, every save loaded (after
// migration) and every simulation-worker snapshot. Only required fields of each interface in
// types.ts are checked; optional/legacy fields are checked only when present. Numeric domains follow
// each field's meaning (finite, non-negative, 0..1, safe integer for ticks). Never repairs.
import { STRATA, type GameState } from './types';

type Obj = Record<string, unknown>;
export class StateContractError extends Error {}
const fail = (path: string, what: string): never => { throw new StateContractError(`Invalid game state: ${path} ${what}`); };

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const tickInt = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0;

function obj(v: unknown, path: string): Obj { if (!isObj(v)) fail(path, 'must be an object'); return v as Obj; }
function arr(v: unknown, path: string): unknown[] { if (!Array.isArray(v)) fail(path, 'must be an array'); return v as unknown[]; }
function numOrNull(v: unknown, path: string) { if (v !== null && !fin(v)) fail(path, 'must be a finite number or null'); }
function count(v: unknown, path: string) { if (!tickInt(v)) fail(path, 'must be a non-negative integer count'); }
function str(v: unknown, path: string) { if (typeof v !== 'string') fail(path, 'must be a string'); }
function strOrNull(v: unknown, path: string) { if (v !== null && typeof v !== 'string') fail(path, 'must be a string or null'); }
function bool(v: unknown, path: string) { if (typeof v !== 'boolean') fail(path, 'must be a boolean'); }
function num(v: unknown, path: string) { if (!fin(v)) fail(path, 'must be a finite number'); }
function nonNeg(v: unknown, path: string) { if (!fin(v) || v < 0) fail(path, 'must be a finite non-negative number'); }
function unit(v: unknown, path: string) { if (!fin(v) || v < 0 || v > 1) fail(path, 'must be within 0..1'); }
function tick(v: unknown, path: string) { if (!tickInt(v)) fail(path, 'must be a non-negative safe integer'); }
function strings(v: unknown, path: string) { arr(v, path).forEach((x, i) => str(x, `${path}[${i}]`)); }
function numRecord(v: unknown, path: string, check: (x: unknown, p: string) => void = num) { for (const [k, x] of Object.entries(obj(v, path))) check(x, `${path}.${k}`); }
function oneOf(v: unknown, values: readonly string[], path: string) { if (typeof v !== 'string' || !values.includes(v)) fail(path, `must be one of ${values.join('|')}`); }
/** Ledger figures may carry float round-off just below zero (marketLedgerAudit tolerance). */
function ledger(v: unknown, path: string) { if (!fin(v) || v < -1e-6) fail(path, 'must be a finite non-negative number'); }

export function validateRegionRecord(v: unknown, path: string): void {
  const r = obj(v, path);
  for (const k of ['id', 'owner', 'controller', 'culture', 'religion', 'terrain'] as const) str(r[k], `${path}.${k}`);
  strOrNull(r.culture2, `${path}.culture2`);
  nonNeg(r.pop, `${path}.pop`); num(r.c2, `${path}.c2`); nonNeg(r.area, `${path}.area`); nonNeg(r.output, `${path}.output`); if (r.outputReal !== undefined) nonNeg(r.outputReal, `${path}.outputReal`); if (r.prodRel !== undefined && (!fin(r.prodRel) || (r.prodRel as number) <= 0)) fail(`${path}.prodRel`, 'must be a finite positive number');
  const strata = arr(r.strata, `${path}.strata`);
  if (strata.length !== STRATA.length) fail(`${path}.strata`, `must have ${STRATA.length} entries`);
  strata.forEach((x, i) => nonNeg(x, `${path}.strata[${i}]`));
  for (const k of ['literacy', 'sol', 'devastation'] as const) unit(r[k], `${path}.${k}`);
  for (const k of ['unrest', 'radical', 'nationalism'] as const) nonNeg(r[k], `${path}.${k}`);
  numRecord(r.buildings, `${path}.buildings`, nonNeg);
  strings(r.res, `${path}.res`);
  bool(r.coastal, `${path}.coastal`);
  if (r.agriK !== undefined && (!fin(r.agriK) || r.agriK <= 0)) fail(`${path}.agriK`, 'must be a finite positive number'); // AGRI-01
  if (r.solRaw !== undefined && !fin(r.solRaw)) fail(`${path}.solRaw`, 'must be a finite number'); // SOL-SCALE-01
  if (r.agriW0 !== undefined && (!fin(r.agriW0) || r.agriW0 < 0)) fail(`${path}.agriW0`, 'must be a finite non-negative number'); // AGRI-02
  if (r.blight !== null) { const b = obj(r.blight, `${path}.blight`); num(b.until, `${path}.blight.until`); unit(b.severity, `${path}.blight.severity`); }
  if (r.epidemic !== null) { const e = obj(r.epidemic, `${path}.epidemic`); num(e.until, `${path}.epidemic.until`); nonNeg(e.rate, `${path}.epidemic.rate`); }
  for (const k of ['employment', 'wages'] as const) {
    if (r[k] === undefined) continue;
    const a = arr(r[k], `${path}.${k}`);
    if (a.length !== STRATA.length) fail(`${path}.${k}`, `must have ${STRATA.length} entries`);
    a.forEach((x, i) => nonNeg(x, `${path}.${k}[${i}]`));
  }
  if (r.hiddenGold !== undefined) bool(r.hiddenGold, `${path}.hiddenGold`);
}

export function validateCountryRecord(id: string, v: unknown, path: string): void {
  const c = obj(v, path);
  if (c.id !== id) fail(`${path}.id`, `must equal its key ${id}`);
  for (const k of ['name', 'nameVi', 'color', 'kind', 'tier', 'capital', 'govLabel'] as const) str(c[k], `${path}.${k}`);
  bool(c.alive, `${path}.alive`); bool(c.decentralized, `${path}.decentralized`);
  for (const k of ['overlord', 'subjectType', 'customsUnion'] as const) strOrNull(c[k], `${path}.${k}`);
  for (const [k, x] of Object.entries(obj(c.laws, `${path}.laws`))) str(x, `${path}.laws.${k}`);
  if (c.reform !== null) {
    const r = obj(c.reform, `${path}.reform`);
    str(r.group, `${path}.reform.group`); str(r.value, `${path}.reform.value`); num(r.progress, `${path}.reform.progress`); tick(r.startedTick, `${path}.reform.startedTick`);
    if (r.votes !== undefined) count(r.votes, `${path}.reform.votes`); // PARL-01
    if (r.lastVote !== undefined) {
      const v = obj(r.lastVote, `${path}.reform.lastVote`); tick(v.tick, `${path}.reform.lastVote.tick`); for (const k of ['yes', 'no', 'abstain'] as const) count(v[k], `${path}.reform.lastVote.${k}`); bool(v.passed, `${path}.reform.lastVote.passed`);
      if (v.upper !== undefined) { const u = obj(v.upper, `${path}.reform.lastVote.upper`); for (const k of ['yes', 'no', 'abstain'] as const) count(u[k], `${path}.reform.lastVote.upper.${k}`); bool(u.passed, `${path}.reform.lastVote.upper.passed`); } // PARL-01b
    }
  }
  if (c.government !== undefined) { // POL-03 / PARL-01
    const g = obj(c.government, `${path}.government`);
    strings(g.igs, `${path}.government.igs`); tick(g.since, `${path}.government.since`); bool(g.elections, `${path}.government.elections`); num(g.nextElection, `${path}.government.nextElection`);
    if (g.reshuffledAt !== undefined) tick(g.reshuffledAt, `${path}.government.reshuffledAt`);
    if (g.parliament !== undefined) {
      const p = obj(g.parliament, `${path}.government.parliament`);
      count(p.total, `${path}.government.parliament.total`); tick(p.electedAt, `${path}.government.parliament.electedAt`);
      numRecord(p.seats, `${path}.government.parliament.seats`, count); numRecord(p.party, `${path}.government.parliament.party`, str);
      const sum = Object.values(p.seats as Obj).reduce((a: number, b) => a + (b as number), 0);
      if (sum !== p.total) fail(`${path}.government.parliament.seats`, 'must add up to the total');
      if (p.system !== undefined) oneOf(p.system, ['fptp', 'two_round', 'sntv', 'pr', 'indirect', 'mixed', 'preferential', 'single_party', 'curial'], `${path}.government.parliament.system`); // PARL-01b/01c
      if (p.franchise !== undefined) oneOf(p.franchise, ['curial'], `${path}.government.parliament.franchise`);
      if (p.votes !== undefined) numRecord(p.votes, `${path}.government.parliament.votes`, unit); // PARL-02
      if (p.upper !== undefined) {
        const u = obj(p.upper, `${path}.government.parliament.upper`); oneOf(u.kind, ['hereditary', 'appointed', 'indirect', 'elected', 'mixed'], `${path}.government.parliament.upper.kind`);
        count(u.total, `${path}.government.parliament.upper.total`); numRecord(u.seats, `${path}.government.parliament.upper.seats`, count);
        if (Object.values(u.seats as Obj).reduce((a: number, b) => a + (b as number), 0) !== u.total) fail(`${path}.government.parliament.upper.seats`, 'must add up to the total');
      }
    }
  }
  if (c.regimeChangedAt !== null) num(c.regimeChangedAt, `${path}.regimeChangedAt`);
  if (c.regimeLaws !== undefined) numRecord(c.regimeLaws, `${path}.regimeLaws`);
  // CG18-04: every required Leader / heir field.
  const leader = obj(c.leader, `${path}.leader`);
  str(leader.name, `${path}.leader.name`); numOrNull(leader.born, `${path}.leader.born`); num(leader.since, `${path}.leader.since`); bool(leader.historical, `${path}.leader.historical`);
  if (leader.female !== undefined) bool(leader.female, `${path}.leader.female`);
  if (leader.title !== undefined) str(leader.title, `${path}.leader.title`);
  for (const k of ['titleVi', 'recordUntil'] as const) if (leader[k] !== undefined) str(leader[k], `${path}.leader.${k}`);
  for (const k of ['diesOn', 'termEnds'] as const) if (leader[k] !== undefined) strOrNull(leader[k], `${path}.leader.${k}`);
  if (c.heir !== null) {
    const heir = obj(c.heir, `${path}.heir`);
    str(heir.name, `${path}.heir.name`); numOrNull(heir.born, `${path}.heir.born`); bool(heir.female, `${path}.heir.female`);
  }
  // CG18-04: legitimacy is a 0..100 score (clamped wherever it changes); radicalism a 0..1 share.
  if (!fin(c.legitimacy) || c.legitimacy < 0 || c.legitimacy > 100) fail(`${path}.legitimacy`, 'must be within 0..100');
  unit(c.radicalism, `${path}.radicalism`);
  if (c.crisis !== undefined) { const k = obj(c.crisis, `${path}.crisis`); num(k.until, `${path}.crisis.until`); if (!fin(k.delta) || k.delta > 0 || k.delta < -60) fail(`${path}.crisis.delta`, 'must be within -60..0'); str(k.source, `${path}.crisis.source`); }
  for (const k of ['treasury', 'taxRate', 'statePool', 'privatePool', 'gdp', 'income', 'expense', 'tariffIncome', 'prestige', 'infamy', 'warExhaustion', 'foreignPressure'] as const) num(c[k], `${path}.${k}`);
  nonNeg(c.debt, `${path}.debt`);
  if (c.revolution !== undefined) { const v = obj(c.revolution, `${path}.revolution`); str(v.movement, `${path}.revolution.movement`); num(v.since, `${path}.revolution.since`); if (!fin(v.progress) || v.progress < 0 || v.progress > 1) fail(`${path}.revolution.progress`, 'must be 0..1'); } // REVOLUTION-01
  if (c.goodTariffs !== undefined) for (const [g, r] of Object.entries(obj(c.goodTariffs, `${path}.goodTariffs`))) { if (!fin(r) || r < -0.1 - 1e-9 || r > 0.4 + 1e-9) fail(`${path}.goodTariffs.${g}`, 'must be a rate between -0.1 and 0.4'); }
  if (!fin(c.productivity) || c.productivity <= 0) fail(`${path}.productivity`, 'must be a finite positive number');
  if (c.pm !== undefined) for (const [b, m] of Object.entries(obj(c.pm, `${path}.pm`))) str(m, `${path}.pm.${b}`);
  if (c.pmManual !== undefined) for (const [b, m] of Object.entries(obj(c.pmManual, `${path}.pmManual`))) bool(m, `${path}.pmManual.${b}`);
  if (c.truce !== undefined) { const t = obj(c.truce, `${path}.truce`); str(t.with, `${path}.truce.with`); tick(t.until, `${path}.truce.until`); }
  unit(c.famine, `${path}.famine`);
  for (const [g, x] of Object.entries(obj(c.igs, `${path}.igs`))) { const ig = obj(x, `${path}.igs.${g}`); num(ig.clout, `${path}.igs.${g}.clout`); num(ig.approval, `${path}.igs.${g}.approval`); }
  numRecord(c.budget, `${path}.budget`, nonNeg);
  if (c.finance !== undefined) numRecord(c.finance, `${path}.finance`);
  strings(c.techs, `${path}.techs`);
  const research = obj(c.research, `${path}.research`); strOrNull(research.current, `${path}.research.current`); num(research.progress, `${path}.research.progress`);
  { // MIL-03: doctrine (string) and mobilised (boolean) are the army's only non-numeric fields
    const { doctrine, mobilized, unitChoice, ...nums } = obj(c.army, `${path}.army`) as Record<string, unknown>;
    numRecord(nums, `${path}.army`, nonNeg);
    if (doctrine !== undefined) str(doctrine, `${path}.army.doctrine`);
    if (mobilized !== undefined && typeof mobilized !== 'boolean') fail(`${path}.army.mobilized`, 'must be a boolean');
    if (unitChoice !== undefined) { // MIL-04: chosen unit type id per arm
      const u = obj(unitChoice, `${path}.army.unitChoice`) as Record<string, unknown>;
      for (const [k, v] of Object.entries(u)) { if (k !== 'infantry' && k !== 'artillery' && k !== 'cavalry') fail(`${path}.army.unitChoice.${k}`, 'unknown arm'); str(v, `${path}.army.unitChoice.${k}`); }
    }
  }
  numRecord(c.navy, `${path}.navy`, nonNeg);
  if (c.lastWarLost !== null) num(c.lastWarLost, `${path}.lastWarLost`);
  if (c.lastGreatWar !== undefined) num(c.lastGreatWar, `${path}.lastGreatWar`);
  if (c.greatWarMonths !== undefined) num(c.greatWarMonths, `${path}.greatWarMonths`);
  if (c.ideasSince !== undefined) numRecord(c.ideasSince, `${path}.ideasSince`);
  if (c.bloc !== undefined) str(c.bloc, `${path}.bloc`);
  if (c.blocMods !== undefined) numRecord(c.blocMods, `${path}.blocMods`);
  if (c.embargoed !== undefined) num(c.embargoed, `${path}.embargoed`);
  if (c.eventMods !== undefined) numRecord(c.eventMods, `${path}.eventMods`);
  if (c.royalMods !== undefined) numRecord(c.royalMods, `${path}.royalMods`); // ROYAL-01
  if (c.prerogativeRest !== undefined) numRecord(c.prerogativeRest, `${path}.prerogativeRest`);
  if (c.blockaded !== undefined) num(c.blockaded, `${path}.blockaded`); // FLEET-03
  if (c.raided !== undefined) num(c.raided, `${path}.raided`);
  if (c.fleetSeq !== undefined) num(c.fleetSeq, `${path}.fleetSeq`);
  if (c.flagships !== undefined) arr(c.flagships, `${path}.flagships`).forEach((f, i) => { const x = obj(f, `${path}.flagships[${i}]`); for (const k of ['id', 'name', 'cls'] as const) str(x[k], `${path}.flagships[${i}].${k}`); tick(x.ordered, `${path}.flagships[${i}].ordered`); tick(x.ready, `${path}.flagships[${i}].ready`); if (x.fleet !== undefined) str(x.fleet, `${path}.flagships[${i}].fleet`); }); // WAVE-01
  if (c.forcedOpen !== undefined) { const v = obj(c.forcedOpen, `${path}.forcedOpen`); str(v.by, `${path}.forcedOpen.by`); tick(v.since, `${path}.forcedOpen.since`); tick(v.until, `${path}.forcedOpen.until`); }
  for (const k of ['flagshipSeq', 'gunboatRest'] as const) if (c[k] !== undefined) count(c[k], `${path}.${k}`);
  if (c.fleets !== undefined) arr(c.fleets, `${path}.fleets`).forEach((f, i) => { const x = obj(f, `${path}.fleets[${i}]`); str(x.id, `${path}.fleets[${i}].id`); str(x.name, `${path}.fleets[${i}].name`); num(x.share, `${path}.fleets[${i}].share`); str(x.mission, `${path}.fleets[${i}].mission`); if (x.target !== undefined) str(x.target, `${path}.fleets[${i}].target`); });
  if (c.mobOptions !== undefined) arr(c.mobOptions, `${path}.mobOptions`).forEach((x, i) => str(x, `${path}.mobOptions[${i}]`)); // MIL-05
  if (c.modifiers !== undefined) arr(c.modifiers, `${path}.modifiers`).forEach((m, i) => { const x = obj(m, `${path}.modifiers[${i}]`); str(x.id, `${path}.modifiers[${i}].id`); num(x.start, `${path}.modifiers[${i}].start`); num(x.until, `${path}.modifiers[${i}].until`); numRecord(x.effects, `${path}.modifiers[${i}].effects`); });
  if (c.subjectPact !== undefined) {
    const sp = obj(c.subjectPact, `${path}.subjectPact`);
    for (const [k, v] of Object.entries(sp)) if (typeof v === 'boolean') continue; else num(v, `${path}.subjectPact.${k}`);
  }
  const pers = obj(c.personality, `${path}.personality`);
  for (const k of ['aggression', 'expansionism', 'reformism', 'commerce', 'naval', 'isolationism', 'risk'] as const) num(pers[k], `${path}.personality.${k}`);
  if (pers.rationale !== undefined) str(pers.rationale, `${path}.personality.rationale`);
  const ai = obj(c.ai, `${path}.ai`);
  numRecord(ai.cooldowns, `${path}.ai.cooldowns`);
  arr(ai.lawHistory, `${path}.ai.lawHistory`).forEach((h, i) => { const e = obj(h, `${path}.ai.lawHistory[${i}]`); str(e.group, `${path}.ai.lawHistory[${i}].group`); str(e.value, `${path}.ai.lawHistory[${i}].value`); tick(e.tick, `${path}.ai.lawHistory[${i}].tick`); if (e.from !== undefined) str(e.from, `${path}.ai.lawHistory[${i}].from`); });
  strings(ai.recent, `${path}.ai.recent`);
  strings(c.claims, `${path}.claims`);
  strings(c.priorities, `${path}.priorities`);
  numRecord(c.stats, `${path}.stats`);
  if (c.growthBase !== undefined) { const g = obj(c.growthBase, `${path}.growthBase`); if (!fin(g.productivity) || g.productivity <= 0) fail(`${path}.growthBase.productivity`, 'must be a finite positive number'); if (g.tfp !== undefined) nonNeg(g.tfp, `${path}.growthBase.tfp`); unit(g.literacy, `${path}.growthBase.literacy`); }
}

export function validateMarketState(st: Obj): void {
  numRecord(st.worldPrices, 'worldPrices', nonNeg);
  for (const [m, prices] of Object.entries(obj(st.marketPrices, 'marketPrices'))) numRecord(prices, `marketPrices.${m}`, nonNeg);
  for (const [m, goods] of Object.entries(obj(st.marketStats, 'marketStats'))) {
    for (const [g, x] of Object.entries(obj(goods, `marketStats.${m}`))) {
      const p = `marketStats.${m}.${g}`; const s = obj(x, p);
      for (const k of ['supply', 'demand', 'imports'] as const) ledger(s[k], `${p}.${k}`);
      unit(s.short, `${p}.short`);
      for (const k of ['exports', 'used', 'unsold'] as const) if (s[k] !== undefined) ledger(s[k], `${p}.${k}`);
    }
  }
  numRecord(st.relations, 'relations');
  strings(st.rivalries, 'rivalries');
}

const WAR_KINDS = ['conquest', 'civil', 'colonial', 'independence', 'great'] as const;
const TREATY_TYPES = ['alliance', 'guarantee', 'customs_union'] as const;

export function validateWarsAndTreaties(st: Obj): void {
  arr(st.wars, 'wars').forEach((x, i) => {
    const p = `wars[${i}]`; const w = obj(x, p);
    str(w.id, `${p}.id`); str(w.name, `${p}.name`); oneOf(w.kind, WAR_KINDS, `${p}.kind`); if (w.scripted !== undefined) str(w.scripted, `${p}.scripted`); if (w.nominal !== undefined) arr(w.nominal, `${p}.nominal`).forEach((x, i) => str(x, `${p}.nominal[${i}]`));
    for (const side of ['attackers', 'defenders'] as const) { const s = obj(w[side], `${p}.${side}`); str(s.leader, `${p}.${side}.leader`); strings(s.members, `${p}.${side}.members`); }
    arr(w.goals, `${p}.goals`).forEach((gx, j) => {
      const gp = `${p}.goals[${j}]`; const g = obj(gx, gp);
      str(g.by, `${gp}.by`); str(g.type, `${gp}.type`); str(g.target, `${gp}.target`);
      if (g.regions !== undefined) strings(g.regions, `${gp}.regions`);
    });
    num(w.start, `${p}.start`); // wars seeded from history may start before 1836 (negative tick)
    if (!fin(w.score) || Math.abs(w.score) > 100) fail(`${p}.score`, 'must be within -100..100');
    strings(w.occupied, `${p}.occupied`); tick(w.battles, `${p}.battles`);
    const ex = obj(w.exhaustion, `${p}.exhaustion`); num(ex.a, `${p}.exhaustion.a`); num(ex.d, `${p}.exhaustion.d`);
  });
  arr(st.treaties, 'treaties').forEach((x, i) => {
    const p = `treaties[${i}]`; const t = obj(x, p);
    str(t.id, `${p}.id`); oneOf(t.type, TREATY_TYPES, `${p}.type`); strings(t.members, `${p}.members`); num(t.start, `${p}.start`);
    if (t.leader !== undefined) str(t.leader, `${p}.leader`);
  });
  arr(st.constructionProjects, 'constructionProjects').forEach((x, i) => {
    const p = `constructionProjects[${i}]`; const c = obj(x, p);
    for (const k of ['id', 'countryId', 'regionId', 'building'] as const) str(c[k], `${p}.${k}`);
    oneOf(c.funding, ['state', 'private'], `${p}.funding`);
    nonNeg(c.totalCost, `${p}.totalCost`); nonNeg(c.invested, `${p}.invested`); tick(c.createdTick, `${p}.createdTick`);
    if (c.company !== undefined) { str(c.company, `${p}.company`); if (c.funding !== 'private') fail(`${p}.company`, 'company projects are privately funded'); }
    if (c.investor !== undefined) { str(c.investor, `${p}.investor`); if (c.funding !== 'private') fail(`${p}.investor`, 'foreign projects are privately funded'); }
  });
  arr(st.territoryLog, 'territoryLog').forEach((x, i) => {
    const p = `territoryLog[${i}]`; const t = obj(x, p);
    tick(t.tick, `${p}.tick`);
    for (const k of ['date', 'region', 'from', 'to', 'cause'] as const) str(t[k], `${p}.${k}`);
    if (t.historicalMatch !== null) bool(t.historicalMatch, `${p}.historicalMatch`);
  });
}

const YEAR_STAT_KEYS = ['y', 'pop', 'gdp', 'army', 'navy', 'literacy', 'power', 'regions', 'legitimacy'] as const;

export function validateCompanies(st: Obj): void {
  const seen = new Set<string>();
  for (const [id, x] of Object.entries(obj(st.companies, 'companies'))) {
    const p = `companies.${id}`; const c = obj(x, p);
    if (c.id !== id) fail(`${p}.id`, `must equal its key ${id}`);
    for (const k of ['kind', 'name', 'home', 'hq'] as const) str(c[k], `${p}.${k}`);
    tick(c.founded, `${p}.founded`);
    arr(c.sites, `${p}.sites`).forEach((s, i) => {
      str(s, `${p}.sites[${i}]`);
      if (!/^[^|]+\|[a-z_]+$/.test(s as string)) fail(`${p}.sites[${i}]`, 'must be regionId|building');
      if (seen.has(s as string)) fail(`${p}.sites[${i}]`, 'is owned by more than one company');
      seen.add(s as string);
    });
    if (!fin(c.prosperity) || c.prosperity < -1 || c.prosperity > 1) fail(`${p}.prosperity`, 'must be within -1..1');
    if (c.prosperSince !== undefined) tick(c.prosperSince, `${p}.prosperSince`); // CO-5
    nonNeg(c.lastRevenue, `${p}.lastRevenue`); nonNeg(c.lastCost, `${p}.lastCost`); tick(c.lossMonths, `${p}.lossMonths`);
    nonNeg(c.cash, `${p}.cash`); num(c.lastProfit, `${p}.lastProfit`); nonNeg(c.lastDividend, `${p}.lastDividend`);
    nonNeg(c.lastRetained, `${p}.lastRetained`); nonNeg(c.invested, `${p}.invested`);
    if (c.charter !== undefined) {
      const ch = obj(c.charter, `${p}.charter`); tick(ch.since, `${p}.charter.since`); tick(ch.expires, `${p}.charter.expires`);
      if ((ch.expires as number) <= (ch.since as number)) fail(`${p}.charter.expires`, 'must be after since');
    }
    if (c.historicalId !== undefined) str(c.historicalId, `${p}.historicalId`);
  }
}

export function validateHistoryAndCounters(st: Obj): void {
  for (const [id, rows] of Object.entries(obj(st.history, 'history'))) {
    // CG18-04: every required YearStat key must be present and finite.
    arr(rows, `history.${id}`).forEach((x, i) => {
      const row = obj(x, `history.${id}[${i}]`);
      for (const k of YEAR_STAT_KEYS) num(row[k], `history.${id}[${i}].${k}`);
      if (!Number.isSafeInteger(row.y)) fail(`history.${id}[${i}].y`, 'must be an integer year');
    });
  }
  const dv = obj(st.divergence, 'divergence');
  for (const [k, x] of Object.entries(obj(dv.milestones, 'divergence.milestones'))) oneOf(obj(x, `divergence.milestones.${k}`).status, ['pending', 'achieved', 'missed'], `divergence.milestones.${k}.status`);
  arr(dv.entries, 'divergence.entries').forEach((x, i) => {
    const p = `divergence.entries[${i}]`; const e = obj(x, p);
    tick(e.tick, `${p}.tick`); str(e.date, `${p}.date`); str(e.kind, `${p}.kind`); str(e.text, `${p}.text`); strings(e.actors, `${p}.actors`);
  });
  for (const [k, x] of Object.entries(obj(dv.milestones, 'divergence.milestones'))) {
    const m = obj(x, `divergence.milestones.${k}`);
    if (m.date !== undefined) str(m.date, `divergence.milestones.${k}.date`);
    if (m.credit !== undefined) num(m.credit, `divergence.milestones.${k}.credit`);
  }
  arr(dv.similarity, 'divergence.similarity').forEach((x, i) => { const s = obj(x, `divergence.similarity[${i}]`); for (const k of ['territorial', 'milestones', 'combined'] as const) num(s[k], `divergence.similarity[${i}].${k}`); });
  const c = obj(st.counters, 'counters');
  // CG18-04 (P3): counters are integer counts.
  for (const k of ['systemRuns', 'aiActions', 'aiActionsByCountry'] as const) numRecord(c[k], `counters.${k}`, count);
  count(c.decisionWindowsFired, 'counters.decisionWindowsFired'); count(c.historicalBiasApplied, 'counters.historicalBiasApplied');
  strings(st.firedEvents, 'firedEvents');
  arr(st.pendingPlayerDecisions, 'pendingPlayerDecisions').forEach((x, i) => {
    const p = `pendingPlayerDecisions[${i}]`; const d = obj(x, p);
    str(d.id, `${p}.id`); str(d.windowId, `${p}.windowId`);
    arr(d.options, `${p}.options`).forEach((ox, j) => { const o = obj(ox, `${p}.options[${j}]`); str(o.id, `${p}.options[${j}].id`); bool(o.historical, `${p}.options[${j}].historical`); });
  });
  arr(st.log, 'log').forEach((x, i) => {
    const p = `log[${i}]`; const e = obj(x, p);
    str(e.text, `${p}.text`); str(e.type, `${p}.type`); str(e.date, `${p}.date`); tick(e.tick, `${p}.tick`); strings(e.actors, `${p}.actors`);
  });
}

/** Runs every nested domain validator on an object already known to have the top-level shape. */
export function validateNestedState(st: GameState): void {
  const s = st as unknown as Obj;
  st.regions.forEach((r, i) => validateRegionRecord(r, `regions[${i}]`));
  for (const [id, c] of Object.entries(st.countries)) validateCountryRecord(id, c, `countries.${id}`);
  validateMarketState(s);
  validateWarsAndTreaties(s);
  validateHistoryAndCounters(s);
  validateCompanies(s);
  if (s.decolonised !== undefined) arr(s.decolonised, 'decolonised').forEach((x, i) => str(x, `decolonised[${i}]`));
  if (s.movements !== undefined) for (const [k, v] of Object.entries(obj(s.movements, 'movements'))) {
    const m = obj(v, `movements.${k}`);
    for (const f of ['nation', 'owner'] as const) str(m[f], `movements.${k}.${f}`);
    for (const f of ['strength', 'pop'] as const) num(m[f], `movements.${k}.${f}`);
    arr(m.supporters, `movements.${k}.supporters`).forEach((x, i) => str(x, `movements.${k}.supporters[${i}]`));
    arr(m.regions, `movements.${k}.regions`).forEach((x, i) => str(x, `movements.${k}.regions[${i}]`));
  }
  for (const f of ['storyFired', 'flags'] as const) if (s[f] !== undefined) arr(s[f], f).forEach((x, i) => str(x, `${f}[${i}]`));
  if (s.pendingStory !== undefined) arr(s.pendingStory, 'pendingStory').forEach((p, i) => { const x = obj(p, `pendingStory[${i}]`); for (const f of ['id', 'event', 'country'] as const) str(x[f], `pendingStory[${i}].${f}`); num(x.firedAt, `pendingStory[${i}].firedAt`); num(x.expires, `pendingStory[${i}].expires`); });
  if (s.storyJournals !== undefined) arr(s.storyJournals, 'storyJournals').forEach((p, i) => { const x = obj(p, `storyJournals[${i}]`); str(x.id, `storyJournals[${i}].id`); str(x.country, `storyJournals[${i}].country`); num(x.started, `storyJournals[${i}].started`); num(x.progress, `storyJournals[${i}].progress`); if (x.awarded !== undefined) arr(x.awarded, `storyJournals[${i}].awarded`).forEach((a, k) => str(a, `storyJournals[${i}].awarded[${k}]`)); });
  if (s.foreignAssets !== undefined) arr(s.foreignAssets, 'foreignAssets').forEach((v, i) => { const x = obj(v, `foreignAssets[${i}]`); for (const f of ['investor', 'host', 'region', 'building'] as const) str(x[f], `foreignAssets[${i}].${f}`); nonNeg(x.value, `foreignAssets[${i}].value`); tick(x.since, `foreignAssets[${i}].since`); }); // FOREIGN-INV-01
  if (s.revolts !== undefined) arr(s.revolts, 'revolts').forEach((v, i) => { // REVOLT-01
    const x = obj(v, `revolts[${i}]`); for (const f of ['id', 'country', 'region', 'cause'] as const) str(x[f], `revolts[${i}].${f}`);
    num(x.start, `revolts[${i}].start`); num(x.until, `revolts[${i}].until`); if (!fin(x.strength) || x.strength < 0 || x.strength > 1) fail(`revolts[${i}].strength`, 'must be 0..1');
  });
  if (s.pacts !== undefined) arr(s.pacts, 'pacts').forEach((p, i) => {
    const x = obj(p, `pacts[${i}]`); for (const f of ['id', 'a', 'b'] as const) str(x[f], `pacts[${i}].${f}`); num(x.start, `pacts[${i}].start`); num(x.until, `pacts[${i}].until`);
    arr(x.articles, `pacts[${i}].articles`).forEach((ar, k) => { const y = obj(ar, `pacts[${i}].articles[${k}]`); for (const f of ['type', 'from', 'to'] as const) str(y[f], `pacts[${i}].articles[${k}].${f}`); if (y.amount !== undefined) num(y.amount, `pacts[${i}].articles[${k}].amount`); });
  });
  if (s.plays !== undefined) arr(s.plays, 'plays').forEach((p, i) => {
    const x = obj(p, `plays[${i}]`); for (const f of ['id', 'name', 'initiator', 'target', 'phase'] as const) str(x[f], `plays[${i}].${f}`);
    if (!['opening', 'maneuvering', 'countdown'].includes(x.phase as string)) fail(`plays[${i}].phase`, "is invalid");
    for (const f of ['phaseEnd', 'start', 'escalation', 'infamy'] as const) num(x[f], `plays[${i}].${f}`);
    for (const f of ['attackers', 'defenders'] as const) arr(x[f], `plays[${i}].${f}`).forEach((m, k) => str(m, `plays[${i}].${f}[${k}]`));
    if (!arr(x.goals, `plays[${i}].goals`).length) fail(`plays[${i}].goals`, "must not be empty");
    arr(x.sways, `plays[${i}].sways`);
  });
  if (s.embargoes !== undefined) arr(s.embargoes, 'embargoes').forEach((e, i) => { const x = obj(e, `embargoes[${i}]`); str(x.by, `embargoes[${i}].by`); str(x.target, `embargoes[${i}].target`); num(x.since, `embargoes[${i}].since`); });
  if (s.powerBlocs !== undefined) for (const [k, v] of Object.entries(obj(s.powerBlocs, 'powerBlocs'))) {
    const b = obj(v, `powerBlocs.${k}`);
    for (const f of ['id', 'name', 'leader', 'identity'] as const) str(b[f], `powerBlocs.${k}.${f}`);
    arr(b.members, `powerBlocs.${k}.members`).forEach((x, i) => str(x, `powerBlocs.${k}.members[${i}]`));
    numRecord(b.principles, `powerBlocs.${k}.principles`);
    for (const f of ['cohesion', 'founded', 'lastPrincipleChange'] as const) num(b[f], `powerBlocs.${k}.${f}`);
    for (const f of ['mandates', 'mandateProgress'] as const) if (b[f] !== undefined) num(b[f], `powerBlocs.${k}.${f}`);
  }
  if (s.league !== undefined) {
    const L = obj(s.league, 'league'); num(L.founded, 'league.founded'); if (L.dissolved !== undefined) num(L.dissolved, 'league.dissolved');
    for (const k of ['members', 'left', 'permanent'] as const) arr(L[k], `league.${k}`).forEach((x, i) => str(x, `league.${k}[${i}]`));
    arr(L.elected, 'league.elected').forEach((x, i) => { const e = obj(x, `league.elected[${i}]`); str(e.id, `league.elected[${i}].id`); num(e.until, `league.elected[${i}].until`); });
    arr(L.resolutions, 'league.resolutions').forEach((x, i) => { const r = obj(x, `league.resolutions[${i}]`); for (const k of ['war', 'attacker', 'defender'] as const) str(r[k], `league.resolutions[${i}].${k}`); num(r.tick, `league.resolutions[${i}].tick`); bool(r.passed, `league.resolutions[${i}].passed`); obj(r.votes, `league.resolutions[${i}].votes`); });
  }
  if (s.organisations !== undefined) for (const [k, v] of Object.entries(obj(s.organisations, 'organisations'))) arr(v, `organisations.${k}`).forEach((x, i) => str(x, `organisations.${k}[${i}]`));
  if (s.settlements !== undefined) {
    const v = obj(s.settlements, 'settlements');
    arr(v.applied, 'settlements.applied').forEach((x, i) => str(x, `settlements.applied[${i}]`));
    for (const [k, snap] of Object.entries(obj(v.snapshots, 'settlements.snapshots'))) for (const [r, o] of Object.entries(obj(snap, `settlements.snapshots.${k}`))) str(o, `settlements.snapshots.${k}.${r}`);
    for (const [k, x] of Object.entries(obj(v.formed, 'settlements.formed'))) str(x, `settlements.formed.${k}`);
  }
  if (s.journal !== undefined) arr(s.journal, 'journal').forEach((x, i) => {
    const p = `journal[${i}]`; const j = obj(x, p);
    for (const k of ['id', 'kind', 'event', 'country', 'status'] as const) str(j[k], `${p}.${k}`);
    num(j.started, `${p}.started`); num(j.expires, `${p}.expires`); if (j.ended !== undefined) num(j.ended, `${p}.ended`);
    if (!['active', 'completed', 'expired', 'abandoned'].includes(j.status as string)) fail(`${p}.status`, 'unknown journal status');
    if (!['regime', 'decolonisation', 'call_to_arms', 'bloc_invite', 'subject_request', 'independence_movement'].includes(j.kind as string)) fail(`${p}.kind`, 'unknown journal kind');
  });
  if (s.regimesApplied !== undefined) arr(s.regimesApplied, 'regimesApplied').forEach((x, i) => str(x, `regimesApplied[${i}]`));
  if (s.worldWars !== undefined) for (const [k, v] of Object.entries(obj(s.worldWars, 'worldWars'))) { const r = obj(v, `worldWars.${k}`); if (r.war !== null) str(r.war, `worldWars.${k}.war`); bool(r.ended, `worldWars.${k}.ended`); for (const [m, c] of Object.entries(obj(r.joined, `worldWars.${k}.joined`))) str(c, `worldWars.${k}.joined.${m}`); }
  if (s.un !== undefined) {
    const un = obj(s.un, 'un'); tick(un.founded, 'un.founded'); if (un.powerSeat !== undefined && un.powerSeat !== null) str(un.powerSeat, 'un.powerSeat'); if (un.seatTerritory !== undefined) for (const [k, v] of Object.entries(obj(un.seatTerritory, 'un.seatTerritory'))) arr(v, `un.seatTerritory.${k}`).forEach((x, i) => str(x, `un.seatTerritory.${k}[${i}]`));
    for (const k of ['members', 'permanent'] as const) arr(un[k], `un.${k}`).forEach((x, i) => str(x, `un.${k}[${i}]`));
    arr(un.elected, 'un.elected').forEach((x, i) => { const e = obj(x, `un.elected[${i}]`); str(e.id, `un.elected[${i}].id`); tick(e.until, `un.elected[${i}].until`); });
    arr(un.resolutions, 'un.resolutions').forEach((x, i) => { const r = obj(x, `un.resolutions[${i}]`); tick(r.tick, `un.resolutions[${i}].tick`); for (const k of ['war', 'attacker', 'defender'] as const) str(r[k], `un.resolutions[${i}].${k}`); bool(r.passed, `un.resolutions[${i}].passed`); arr(r.vetoedBy, `un.resolutions[${i}].vetoedBy`); for (const [m, v] of Object.entries(obj(r.votes, `un.resolutions[${i}].votes`))) oneOf(v, ['for', 'against', 'abstain'], `un.resolutions[${i}].votes.${m}`); });
  }
}
