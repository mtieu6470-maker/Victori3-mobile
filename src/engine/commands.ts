// Player command API. Every command calls the SAME functions the AI uses, so the player plays by the AI's rules.
// The UI layer must only issue these commands (no rule logic in the UI).
import { toolOk } from './unlocks';
import { DECREES, authorityFree, issueDecree, revokeDecree } from './systems/decrees';
import { setConsumptionTax } from './systems/consumptionTax';
import { abandonColony, startColony } from './systems/colonization';
import { closeRoute, openRoute, setRouteLevel } from './systems/tradeRoutes';
import { endPrerogative, invokePrerogative } from './systems/royal';
import { setMobOption } from './systems/mobilization';
import { createFleet, deleteFleet, updateFleet } from './systems/fleets';
import { assignFlagship, orderFlagship, sellShips, showOfForce } from './systems/greatWave';
import { createFormation, deleteFormation, moveFormation, setFormationBattalions, updateFormation } from './systems/formations';
import { IGS, GOODS, type IG, type Good } from './types';
import { setGoodTariff } from './systems/tariffs';
import { answerRevolt } from './systems/revolts';
import { concedeRevolution } from './systems/revolution';
import { setIGStance } from './systems/igTraits';
import { MOVEMENTS, inviteAgitator, suppressMovement } from './systems/politicalMovements';
import { answerStory } from './systems/storyEvents';
import { movementAction, setEmbargo, supportMovement, type MovementAction } from './systems/independence';
import { LAW_GROUPS } from './data/dbTypes';
import { SUBJECT, demandIndependence, subjectAction, type SubjectAction } from './systems/subjects';
import { BLOC_IDENTITIES, PRINCIPLES, canFound, foundBloc, blocOf, imposeLaw, invite, leaveBloc, setPrinciple, subjugateMember, type BlocIdentity } from './systems/powerBlocs';
import { journalAction } from './systems/regimes';
import type { LawGroup } from './data/dbTypes';
import type { Building, GameState, WarGoal } from './types';
const SUBJECT_ACTIONS: SubjectAction[] = ['raise_pay', 'reduce_pay', 'knowledge', 'exempt', 'support', 'more_autonomy', 'less_autonomy', 'annex', 'release'];
import { enqueueConstruction, cancelConstruction, marketOf, marketOwner } from './systems/economy';
import { setProductionMethod } from './systems/productionMethods';
import { foundCompany, foundCompanyBlocker, charterBlocker, grantCharter, revokeCharter } from './systems/companies';
import { startReform, reformSupport } from './systems/politics';
import { availableTechs } from './systems/technology';
import { declareWar, formAlliance, breakAlliance, declareRivalry, guarantee, improveRelations, joinCustomsUnion, allianceAcceptance, boundSubject } from './systems/diplomacy';
import { resolvePlayerDecision } from './systems/events';
import { atWar, endWar, manpowerCap, negotiatePeace } from './systems/military';
import { backDown, joinPlay, startPlay, sway } from './systems/diplomaticPlays';
import { BATTALION, DOCTRINES , unlockedUnits, unitType } from './systems/armyComposition';
import { breakPact, proposePact, type Article } from './systems/pacts';
import { setInstitution } from './systems/institutions';
import { clamp, log } from './core';
import { data } from './data/db';
import { isReformableLaw } from './laws';
import { reshuffleGovernment } from './systems/parliament';

export type Command =
  | { type: 'set_tax'; rate: number }
  | { type: 'set_good_tariff'; good: Good; rate: number }
  | { type: 'answer_revolt'; revolt: string; how: 'concede' | 'repress' }
  | { type: 'concede_revolution' }
  | { type: 'government_ig'; ig: IG; add: boolean }
  | { type: 'set_budget'; key: 'military' | 'navy' | 'admin' | 'education' | 'health' | 'construction'; value: number }
  | { type: 'set_army_target'; manpower: number }
  | { type: 'set_navy_target'; ships: number }
  | { type: 'start_reform'; group: LawGroup; value: string }
  | { type: 'build'; region: string; building: Building }
  | { type: 'cancel_construction'; projectId: string }
  | { type: 'found_company'; kind: string }
  | { type: 'set_production_method'; building: Building; method: string | null }
  | { type: 'grant_charter'; company: string }
  | { type: 'revoke_charter'; company: string }
  | { type: 'set_research'; tech: string }
  | { type: 'improve_relations'; target: string }
  | { type: 'propose_alliance'; target: string }
  | { type: 'break_alliance'; target: string }
  | { type: 'declare_rival'; target: string }
  | { type: 'guarantee'; target: string }
  | { type: 'join_customs_union'; union: string }
  | { type: 'declare_war'; target: string; goals: WarGoal[] }
  | { type: 'play_back_down'; play: string }
  | { type: 'play_sway'; play: string; target: string }
  | { type: 'play_join'; play: string; side: 'a' | 'd' }
  | { type: 'set_doctrine'; doctrine: string }
  | { type: 'mobilize'; on: boolean }
  | { type: 'suppress_movement'; id: string }
  | { type: 'ig_stance'; ig: string; stance: 'bolster' | 'suppress' | null }
  | { type: 'issue_decree'; id: string; region: string }
  | { type: 'consumption_tax'; good: string; on: boolean }
  | { type: 'invite_agitator'; movement: string; name: string }
  | { type: 'formation_create'; name: string; hq: string }
  | { type: 'formation_update'; id: string; share?: number; addGeneral?: string; removeGeneral?: string; name?: string; front?: string | null; doctrine?: string | null }
  | { type: 'set_mob_option'; id: string; on: boolean }
  | { type: 'formation_battalions'; id: string; arm: string; delta: number }
  | { type: 'fleet_create'; name: string }
  | { type: 'fleet_update'; id: string; share?: number; mission?: string; target?: string | null; name?: string }
  | { type: 'fleet_delete'; id: string }
  | { type: 'flagship_order'; name: string }
  | { type: 'flagship_assign'; id: string; fleet: string | null }
  | { type: 'show_of_force'; fleet: string; target: string }
  | { type: 'sell_ships'; to: string; n: number }
  | { type: 'formation_delete'; id: string }
  | { type: 'formation_move'; id: string; hq: string }
  | { type: 'trade_route_open'; good: string; partner: string; dir: 'import' | 'export' }
  | { type: 'trade_route_level'; good: string; partner: string; level: number }
  | { type: 'trade_route_close'; good: string; partner: string }
  | { type: 'invoke_prerogative'; id: string }
  | { type: 'end_prerogative'; id: string }
  | { type: 'colony_start'; region: string }
  | { type: 'colony_abandon'; region: string }
  | { type: 'revoke_decree'; id: string; region: string }
  | { type: 'set_unit_type'; arm: 'infantry' | 'artillery' | 'cavalry'; unit: string | null }
  | { type: 'propose_pact'; target: string; articles: Article[]; years: number }
  | { type: 'break_pact'; pact: string }
  | { type: 'negotiate_peace'; war: string; goals: number[] }
  | { type: 'set_institution'; institution: string; level: number }
  | { type: 'front_order'; war: string; order: string }
  | { type: 'offer_white_peace'; war: string }
  | { type: 'decide'; pendingId: string; option: string }
  | { type: 'journal'; entry: string; action: 'complete' | 'abandon' }
  | { type: 'found_bloc'; name: string; identity: string; principle: string | null }
  | { type: 'bloc_invite'; target: string }
  | { type: 'bloc_expel'; target: string }
  | { type: 'bloc_leave' }
  | { type: 'bloc_principle'; group: string; level: number }
  | { type: 'bloc_subjugate'; target: string }
  | { type: 'bloc_impose_law'; target: string; group: string }
  | { type: 'subject_pact'; target: string; action: string }
  | { type: 'subject_independence' }
  | { type: 'movement'; key: string; action: string }
  | { type: 'support_movement'; key: string; on: boolean }
  | { type: 'embargo'; target: string; on: boolean }
  | { type: 'story_choice'; pending: string; option: string };

export interface CommandResult { ok: boolean; reason?: string }

const BUDGET_KEYS = ['military', 'navy', 'admin', 'education', 'health', 'construction'] as const;
const TARGETED = new Set(['improve_relations', 'propose_alliance', 'break_alliance', 'declare_rival', 'guarantee', 'declare_war']);
const fin = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/**
 * Validates untrusted command input before any mutation (BUG-CMD-01: fail closed). Returns a reason
 * string when the command is malformed or refers to something that does not exist.
 */
export function validateCommand(st: GameState, me: { id: string }, cmd: Command): string | null {
  if (!cmd || typeof cmd !== 'object' || typeof (cmd as { type?: unknown }).type !== 'string') return 'Malformed command';
  switch (cmd.type) {
    case 'set_tax': return fin(cmd.rate) ? null : 'Invalid tax rate';
    case 'concede_revolution': return null;
    case 'government_ig': return (IGS as readonly string[]).includes(cmd.ig) && typeof cmd.add === 'boolean' ? null : 'Unknown interest group';
    case 'answer_revolt': return typeof cmd.revolt === 'string' && (cmd.how === 'concede' || cmd.how === 'repress') ? null : 'Invalid answer';
    case 'set_good_tariff': return (GOODS as readonly string[]).includes(cmd.good) && fin(cmd.rate) ? null : 'Invalid tariff';
    case 'set_budget': return (BUDGET_KEYS as readonly string[]).includes(cmd.key) && fin(cmd.value) ? null : 'Invalid budget item';
    case 'set_army_target': return fin(cmd.manpower) ? null : 'Invalid army target';
    case 'set_navy_target': return fin(cmd.ships) ? null : 'Invalid navy target';
    case 'start_reform': return isReformableLaw(cmd.group, cmd.value) ? null : 'Unknown law group or law value';
    case 'found_bloc': return typeof cmd.name === 'string' && (BLOC_IDENTITIES as string[]).includes(cmd.identity) && (cmd.principle === null || (typeof cmd.principle === 'string' && cmd.principle in PRINCIPLES)) ? null : 'Invalid bloc';
    case 'bloc_invite': case 'bloc_expel': case 'bloc_subjugate': return typeof cmd.target === 'string' && st.countries[cmd.target] ? null : 'Unknown target country';
    case 'bloc_leave': return null;
    case 'bloc_impose_law': return typeof cmd.target === 'string' && st.countries[cmd.target] && (LAW_GROUPS as string[]).includes(cmd.group) ? null : 'Invalid law';
    case 'subject_pact': return typeof cmd.target === 'string' && st.countries[cmd.target] && SUBJECT_ACTIONS.includes(cmd.action as SubjectAction) ? null : 'Invalid subject action';
    case 'subject_independence': return null;
    case 'movement': return typeof cmd.key === 'string' && ['repress', 'grant_ties', 'grant_dominion', 'grant', 'refuse'].includes(cmd.action) ? null : 'Invalid movement action';
    case 'support_movement': return typeof cmd.key === 'string' && typeof cmd.on === 'boolean' ? null : 'Invalid support';
    case 'story_choice': return typeof cmd.pending === 'string' && typeof cmd.option === 'string' ? null : 'Invalid choice';
    case 'play_back_down': case 'play_sway': case 'play_join': return typeof cmd.play === 'string' ? null : 'Invalid crisis';
    case 'set_doctrine': return typeof cmd.doctrine === 'string' && cmd.doctrine in DOCTRINES ? null : 'Unknown doctrine';
    case 'mobilize': return typeof cmd.on === 'boolean' ? null : 'Invalid mobilisation';
    case 'suppress_movement': return typeof cmd.id === 'string' && cmd.id in MOVEMENTS ? null : 'Unknown political movement';
    case 'formation_create': return typeof cmd.name === 'string' && typeof cmd.hq === 'string' ? null : 'Invalid formation';
    case 'formation_battalions': return typeof cmd.id === 'string' && typeof cmd.arm === 'string' && Number.isInteger(cmd.delta) ? null : 'Invalid battalions';
    case 'fleet_create': return typeof cmd.name === 'string' ? null : 'Invalid fleet';
    case 'fleet_delete': return typeof cmd.id === 'string' ? null : 'Invalid fleet';
    case 'flagship_order': return typeof cmd.name === 'string' ? null : 'Invalid flagship';
    case 'flagship_assign': return typeof cmd.id === 'string' && (cmd.fleet === null || typeof cmd.fleet === 'string') ? null : 'Invalid flagship';
    case 'show_of_force': return typeof cmd.fleet === 'string' && typeof cmd.target === 'string' ? null : 'Invalid show of force';
    case 'sell_ships': return typeof cmd.to === 'string' && Number.isInteger(cmd.n) ? null : 'Invalid sale';
    case 'fleet_update': return typeof cmd.id === 'string' && (cmd.share === undefined || typeof cmd.share === 'number') && (cmd.mission === undefined || typeof cmd.mission === 'string') && (cmd.target === undefined || cmd.target === null || typeof cmd.target === 'string') && (cmd.name === undefined || typeof cmd.name === 'string') ? null : 'Invalid fleet';
    case 'set_mob_option': return typeof cmd.id === 'string' && typeof cmd.on === 'boolean' ? null : 'Invalid mobilisation option';
    case 'formation_update': return typeof cmd.id === 'string' && (cmd.doctrine === undefined || cmd.doctrine === null || typeof cmd.doctrine === 'string') && (cmd.share === undefined || typeof cmd.share === 'number') && (cmd.addGeneral === undefined || typeof cmd.addGeneral === 'string') && (cmd.removeGeneral === undefined || typeof cmd.removeGeneral === 'string') && (cmd.name === undefined || typeof cmd.name === 'string') && (cmd.front === undefined || cmd.front === null || (typeof cmd.front === 'string' && !!st.countries[cmd.front])) ? null : 'Invalid formation change';
    case 'formation_delete': return typeof cmd.id === 'string' ? null : 'Invalid formation';
    case 'colony_start': case 'colony_abandon': return typeof cmd.region === 'string' ? null : 'Invalid colony';
    case 'trade_route_open': case 'trade_route_close': return typeof cmd.good === 'string' && typeof cmd.partner === 'string' ? null : 'Invalid trade route';
    case 'invoke_prerogative': case 'end_prerogative': return typeof cmd.id === 'string' ? null : 'Invalid prerogative';
    case 'trade_route_level': return typeof cmd.good === 'string' && typeof cmd.partner === 'string' && Number.isInteger(cmd.level) ? null : 'Invalid trade route';
    case 'formation_move': return typeof cmd.id === 'string' && typeof cmd.hq === 'string' ? null : 'Invalid formation move';
    case 'invite_agitator': return typeof cmd.movement === 'string' && typeof cmd.name === 'string' ? null : 'Invalid invitation';
    case 'consumption_tax': return typeof cmd.good === 'string' && typeof cmd.on === 'boolean' ? null : 'Invalid consumption tax';
    case 'issue_decree': case 'revoke_decree': return typeof cmd.id === 'string' && cmd.id in DECREES && typeof cmd.region === 'string' ? null : 'Unknown decree';
    case 'set_unit_type': return (['infantry', 'artillery', 'cavalry'] as const).includes(cmd.arm) && (cmd.unit === null || unlockedUnits(st.countries[me.id] ?? { techs: [] }, cmd.arm).some((u) => u.id === cmd.unit)) ? null : 'Unknown or locked unit type';
    case 'ig_stance': return (IGS as readonly string[]).includes(cmd.ig) && (cmd.stance === null || cmd.stance === 'bolster' || cmd.stance === 'suppress') ? null : 'Invalid interest-group stance';
    case 'break_pact': return typeof cmd.pact === 'string' ? null : 'Invalid treaty';
    case 'front_order': return typeof cmd.war === 'string' && ['advance', 'balanced', 'defend'].includes(cmd.order) ? null : 'Invalid order';
    case 'set_institution': return typeof cmd.institution === 'string' && Number.isInteger(cmd.level) ? null : 'Invalid institution';
    case 'negotiate_peace': return typeof cmd.war === 'string' && Array.isArray(cmd.goals) && cmd.goals.every((i) => Number.isInteger(i) && i >= 0) ? null : 'Invalid peace';
    case 'propose_pact': if (!Array.isArray(cmd.articles) || typeof cmd.years !== 'number') return 'Invalid treaty'; break;
    case 'embargo': return typeof cmd.target === 'string' && st.countries[cmd.target] && typeof cmd.on === 'boolean' ? null : 'Invalid embargo';
    case 'bloc_principle': return typeof cmd.group === 'string' && cmd.group in PRINCIPLES && Number.isInteger(cmd.level) ? null : 'Invalid principle';
    case 'journal': return typeof cmd.entry === 'string' && (cmd.action === 'complete' || cmd.action === 'abandon') ? null : 'Invalid journal action';
    case 'found_company': return typeof cmd.kind === 'string' && data().db.company_kinds.some((k) => k.id === cmd.kind) ? null : 'Unknown company kind';
    default: break;
  }
  if (TARGETED.has(cmd.type)) {
    const target = (cmd as { target?: unknown }).target;
    if (typeof target !== 'string' || !st.countries[target]) return 'Unknown target country';
    if (target === me.id) return 'A country cannot target itself';
    if (!st.countries[target].alive) return 'Target country no longer exists';
  }
  if (cmd.type === 'break_alliance' && !st.treaties.some((t) => t.type === 'alliance' && t.members.length === 2 && t.members.includes(me.id) && t.members.includes(cmd.target))) {
    return 'No alliance with this country';
  }
  return null;
}

export function execute(st: GameState, cmd: Command): CommandResult {
  const me = st.player ? st.countries[st.player] : null;
  if (!me || !me.alive) return { ok: false, reason: 'Observer Mode: no country under player control' };
  const invalid = validateCommand(st, me, cmd);
  if (invalid) return { ok: false, reason: invalid };
  switch (cmd.type) {
    case 'set_tax': me.taxRate = clamp(cmd.rate, 0.01, 0.3); return { ok: true };
    case 'concede_revolution': { const why = concedeRevolution(st, me); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'government_ig': { const why = reshuffleGovernment(st, me, cmd.ig, cmd.add); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'answer_revolt': { const why = answerRevolt(st, me, cmd.revolt, cmd.how); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'set_good_tariff': if (marketOwner(st, marketOf(st, me)) !== me.id) return { ok: false, reason: 'Only the owner of a market sets its tariffs' }; setGoodTariff(me, cmd.good, cmd.rate); return { ok: true };
    case 'set_budget': me.budget[cmd.key] = clamp(cmd.value, 0, 0.8); return { ok: true };
    case 'set_army_target': me.army.target = Math.max(0, cmd.manpower); return { ok: true };
    case 'set_navy_target': me.navy.target = Math.max(0, cmd.ships); return { ok: true };
    case 'start_reform': return startReform(st, me, cmd.group, cmd.value) ? { ok: true } : { ok: false, reason: 'A reform is already in progress or the law is unchanged' };
    case 'build': {
      const r = st.regions[data().regionIndex.get(cmd.region) ?? -1];
      if (!r) return { ok: false, reason: 'Unknown construction site' };
      return enqueueConstruction(st, me, r, cmd.building, 'state')
        ? { ok: true }
        : { ok: false, reason: 'Build requirements failed or the state construction queue is full' };
    }
    case 'cancel_construction':
      return cancelConstruction(st, me, cmd.projectId)
        ? { ok: true }
        : { ok: false, reason: 'No cancellable state-funded construction project' };
    case 'found_company': {
      const blocker = foundCompanyBlocker(st, me, cmd.kind);
      if (blocker) return { ok: false, reason: blocker };
      return foundCompany(st, me, cmd.kind) ? { ok: true } : { ok: false, reason: 'The company could not be founded' };
    }
    case 'set_production_method':
      return setProductionMethod(me, cmd.building, cmd.method) ? { ok: true } : { ok: false, reason: 'Production method not unlocked' };
    case 'grant_charter': case 'revoke_charter': {
      const co = st.companies?.[cmd.company];
      if (!co || co.home !== me.id) return { ok: false, reason: 'Unknown company' };
      if (cmd.type === 'revoke_charter') return revokeCharter(st, co) ? { ok: true } : { ok: false, reason: 'The company holds no charter' };
      const blocker = charterBlocker(st, co);
      return blocker ? { ok: false, reason: blocker } : grantCharter(st, co) ? { ok: true } : { ok: false, reason: 'The charter could not be granted' };
    }
    case 'set_research': if (!availableTechs(me).includes(cmd.tech)) return { ok: false, reason: 'Prerequisites missing or already known' }; me.research = { current: cmd.tech, progress: 0 }; return { ok: true };
    case 'improve_relations': improveRelations(st, me.id, cmd.target); return { ok: true };
    case 'propose_alliance': if (boundSubject(me) || boundSubject(st.countries[cmd.target])) return { ok: false, reason: 'Subjects (other than tributaries) cannot form alliances' };
      return formAlliance(st, me.id, cmd.target) ? { ok: true } : { ok: false, reason: `Refused (acceptance ${allianceAcceptance(st, me.id, cmd.target).toFixed(1)} < 0)` };
    case 'break_alliance': breakAlliance(st, me.id, cmd.target); return { ok: true };
    case 'declare_rival': declareRivalry(st, me.id, cmd.target); return { ok: true };
    case 'guarantee': guarantee(st, me.id, cmd.target); return { ok: true };
    case 'join_customs_union': return joinCustomsUnion(st, me, cmd.union) ? { ok: true } : { ok: false, reason: 'Cannot join' };
    case 'declare_war': {
      // DIPLO-PLAY-01: the player, like the AI, opens a diplomatic play against a state; a placeholder polity is
      // attacked at once (colonial war)
      if (!Array.isArray(cmd.goals) || !cmd.goals.length || cmd.goals.some((g) => !g || g.target !== cmd.target)) return { ok: false, reason: 'Invalid war goals' };
      const goals = cmd.goals.map((g) => ({ ...g, by: me.id }));
      if (st.countries[cmd.target].decentralized) return declareWar(st, me.id, cmd.target, goals, undefined, 'colonial') ? { ok: true } : { ok: false, reason: 'Invalid war declaration' };
      const p = startPlay(st, me.id, cmd.target, goals);
      return typeof p === 'string' ? { ok: false, reason: p } : { ok: true };
    }
    case 'set_doctrine': me.army.doctrine = cmd.doctrine === 'balanced' ? undefined : cmd.doctrine; if (!me.army.doctrine) delete me.army.doctrine; return { ok: true };
    case 'propose_pact': { if (!st.countries[cmd.target]) return { ok: false, reason: 'Unknown country' }; const why = proposePact(st, me.id, cmd.target, cmd.articles, cmd.years); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'front_order': { const w = st.wars.find((x) => x.id === cmd.war); if (!w) return { ok: false, reason: 'No such war' }; const side = w.attackers.members.includes(me.id) ? 'a' : w.defenders.members.includes(me.id) ? 'd' : null; if (!side) return { ok: false, reason: 'Not in this war' }; if ((side === 'a' ? w.attackers.leader : w.defenders.leader) !== me.id) return { ok: false, reason: 'Only the war leader gives front orders' }; w.orders ??= {}; if (cmd.order === 'balanced') delete w.orders[side]; else w.orders[side] = cmd.order as 'advance' | 'defend'; return { ok: true }; }
    case 'set_institution': { const why = setInstitution(me, cmd.institution, cmd.level); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'negotiate_peace': { const w = st.wars.find((x) => x.id === cmd.war); if (!w || !(w.attackers.members.includes(me.id) || w.defenders.members.includes(me.id))) return { ok: false, reason: 'No such war' }; if (w.scripted) return { ok: false, reason: 'This war ends on its historical date' }; return negotiatePeace(st, w, me.id, [...new Set(cmd.goals)].filter((i) => i < w.goals.length)) ? { ok: true } : { ok: false, reason: 'The enemy refuses these terms' }; }
    case 'break_pact': { const why = breakPact(st, cmd.pact, me.id); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'formation_create': { const why = createFormation(st, me, cmd.name, cmd.hq); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'formation_update': { const why = updateFormation(me, cmd.id, { share: cmd.share, addGeneral: cmd.addGeneral, removeGeneral: cmd.removeGeneral, name: cmd.name, front: cmd.front, doctrine: cmd.doctrine }); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'formation_battalions': { const why = setFormationBattalions(me, cmd.id, cmd.arm, cmd.delta, manpowerCap(me, atWar(st, me.id)) / BATTALION); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'fleet_create': { const why = createFleet(me, cmd.name); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'fleet_update': { const why = updateFleet(st, me, cmd.id, { share: cmd.share, mission: cmd.mission, target: cmd.target, name: cmd.name }); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'fleet_delete': return deleteFleet(me, cmd.id) ? { ok: true } : { ok: false, reason: 'No such fleet' };
    case 'flagship_order': { const why = orderFlagship(st, me, cmd.name); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'flagship_assign': { const why = assignFlagship(me, cmd.id, cmd.fleet); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'show_of_force': { const t = st.countries[cmd.target]; const why = showOfForce(st, me, cmd.fleet, cmd.target, !!t && marketOwner(st, marketOf(st, t)) === t.id); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'sell_ships': { const why = sellShips(st, me, cmd.to, cmd.n); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'set_mob_option': { const why = setMobOption(me, cmd.id, cmd.on); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'colony_start': { const why = startColony(st, me, cmd.region, authorityFree(me)); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'colony_abandon': return abandonColony(me, cmd.region) ? { ok: true } : { ok: false, reason: 'No such colony project' };
    case 'trade_route_open': { const why = openRoute(st, me, cmd.good, cmd.partner, cmd.dir, (c) => marketOf(st, c), authorityFree(me), toolOk(st, me, 'trade_route')); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'trade_route_level': { const why = setRouteLevel(me, cmd.good, cmd.partner, cmd.level); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'invoke_prerogative': { const why = invokePrerogative(st, me, cmd.id, authorityFree(me)); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'end_prerogative': return endPrerogative(st, me, cmd.id) ? { ok: true } : { ok: false, reason: 'Not in force' };
    case 'trade_route_close': return closeRoute(me, cmd.good, cmd.partner) ? { ok: true } : { ok: false, reason: 'No such route' };
    case 'formation_move': { const why = moveFormation(st, me, cmd.id, cmd.hq); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'formation_delete': return deleteFormation(me, cmd.id) ? { ok: true } : { ok: false, reason: 'No such formation' };
    case 'invite_agitator': { const why = inviteAgitator(st, me, cmd.movement, cmd.name, authorityFree(me)); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'consumption_tax': { const why = setConsumptionTax(me, cmd.good, cmd.on, authorityFree(me), toolOk(st, me, 'consumption_tax')); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'issue_decree': { const why = issueDecree(st, me, cmd.id, cmd.region); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'revoke_decree': return revokeDecree(me, cmd.id, cmd.region) ? { ok: true } : { ok: false, reason: 'No such decree' };
    case 'set_unit_type': { const ch = { ...(me.army.unitChoice ?? {}) }; if (cmd.unit === null || cmd.unit === unitType(me, cmd.arm).id) delete ch[cmd.arm]; else ch[cmd.arm] = cmd.unit; if (Object.keys(ch).length) me.army.unitChoice = ch; else delete me.army.unitChoice; return { ok: true }; }
    case 'ig_stance': return setIGStance(st, me, cmd.ig as IG, cmd.stance) ? { ok: true } : { ok: false, reason: 'Unchanged, or at most two groups can be targeted' };
    case 'suppress_movement': return suppressMovement(st, me, cmd.id) ? { ok: true } : { ok: false, reason: 'No such active movement, or it is already repressed' };
    case 'mobilize': if (cmd.on) me.army.mobilized = true; else delete me.army.mobilized; return { ok: true };
    case 'play_back_down': { const why = backDown(st, cmd.play, me.id); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'play_sway': { if (!st.countries[cmd.target]) return { ok: false, reason: 'Unknown country' }; const why = sway(st, cmd.play, me.id, cmd.target); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'play_join': { if (cmd.side !== 'a' && cmd.side !== 'd') return { ok: false, reason: 'Invalid side' }; const why = joinPlay(st, cmd.play, me.id, cmd.side); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'offer_white_peace': {
      const w = st.wars.find((x) => x.id === cmd.war); if (!w) return { ok: false, reason: 'No such war' };
      const mine = w.attackers.members.includes(me.id) ? 'a' : 'd';
      const enemyEx = mine === 'a' ? w.exhaustion.d : w.exhaustion.a;
      const accept = Math.abs(w.score) < 25 || enemyEx > 50 || (mine === 'a' ? w.score > 0 : w.score < 0);
      if (!accept) return { ok: false, reason: 'The enemy expects to win' };
      endWar(st, w, 'white', 'negotiated'); return { ok: true };
    }
    case 'decide':
      return resolvePlayerDecision(st, me.id, cmd.pendingId, cmd.option);
    case 'journal':
      return journalAction(st, me.id, cmd.entry, cmd.action);
    case 'found_bloc': {
      const why = canFound(st, me.id, cmd.identity as BlocIdentity); if (why) return { ok: false, reason: why };
      return foundBloc(st, me.id, cmd.name, cmd.identity as BlocIdentity, cmd.principle) ? { ok: true } : { ok: false, reason: 'Could not found the bloc' };
    }
    case 'bloc_invite': { const b = blocOf(st, me.id); if (!b || b.leader !== me.id) return { ok: false, reason: 'Only a bloc leader can invite' }; return invite(st, b, cmd.target); }
    case 'bloc_expel': { const b = blocOf(st, me.id); if (!b || b.leader !== me.id || !b.members.includes(cmd.target) || cmd.target === me.id) return { ok: false, reason: 'Not a member you can expel' }; leaveBloc(st, cmd.target); return { ok: true }; }
    case 'bloc_subjugate': case 'bloc_impose_law': {
      const b = blocOf(st, me.id); if (!b || b.leader !== me.id) return { ok: false, reason: 'Only a bloc leader can do this' };
      const why = cmd.type === 'bloc_subjugate' ? subjugateMember(st, b, cmd.target) : imposeLaw(st, b, cmd.target, cmd.group as LawGroup);
      return why ? { ok: false, reason: why } : { ok: true };
    }
    case 'subject_pact': { const why = subjectAction(st, me.id, cmd.target, cmd.action as SubjectAction); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'subject_independence': {
      if (!me.overlord) return { ok: false, reason: 'Not a subject' };
      if ((me.subjectPact?.liberty ?? 0) < SUBJECT.requestAt) return { ok: false, reason: `Liberty desire must be at least ${SUBJECT.requestAt}` };
      return demandIndependence(st, me) ? { ok: true } : { ok: false, reason: 'Could not start the war of independence' };
    }
    case 'movement': {
      const m = st.movements?.[cmd.key]; if (!m || m.owner !== me.id) return { ok: false, reason: 'Not a movement in your colonies' };
      const why = movementAction(st, cmd.key, cmd.action as MovementAction); if (why) return { ok: false, reason: why };
      for (const j of st.journal ?? []) if (j.kind === 'independence_movement' && j.event === cmd.key && j.status === 'active') { j.status = 'completed'; j.ended = st.tick; }
      return { ok: true };
    }
    case 'support_movement': { const why = supportMovement(st, me.id, cmd.key, cmd.on); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'story_choice': { const p = st.pendingStory?.find((x) => x.id === cmd.pending); if (!p || p.country !== me.id) return { ok: false, reason: 'Not your event' }; return answerStory(st, cmd.pending, cmd.option); }
    case 'embargo': { const why = setEmbargo(st, me.id, cmd.target, cmd.on); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'bloc_leave': { if (!blocOf(st, me.id)) return { ok: false, reason: 'Not in a bloc' }; leaveBloc(st, me.id); return { ok: true }; }
    case 'bloc_principle': { const b = blocOf(st, me.id); if (!b || b.leader !== me.id) return { ok: false, reason: 'Only a bloc leader sets principles' }; const why = setPrinciple(st, b, cmd.group, cmd.level); return why ? { ok: false, reason: why } : { ok: true }; }
    default:
      return { ok: false, reason: 'Unknown command' };
  }
}

/** Preview of a reform for UI confirmation sheets: support and the IGs that gain/lose. */
export function previewReform(st: GameState, group: LawGroup, value: string) {
  const me = st.player ? st.countries[st.player] : null; if (!me) return null;
  return { support: reformSupport(me, group, value) };
}
export { log };
