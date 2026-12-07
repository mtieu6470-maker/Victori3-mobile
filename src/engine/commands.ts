// Player command API. Every command calls the SAME functions the AI uses, so the player plays by the AI's rules.
// The UI layer must only issue these commands (no rule logic in the UI).
import { formNation, formableById } from './systems/formation';
import { reshuffleGovernment } from './systems/government';
import { releaseNation } from './systems/independence';
import { setTradePolicy, tradePolicyBlocker } from './systems/tradePolicy';
import { influenceBlocker } from './systems/influence';
import { MOB_OPTIONS, mobOptionAvailable, type MobOption } from './systems/armyComposition';
import { declareInterest, revokeInterest } from './systems/interests';
import { giftMoney } from './systems/obligations';
import { DECREES, issueDecree, revokeDecree, setIgAction, type DecreeType } from './systems/decrees';
import { answerStory } from './systems/storyEvents';
import { movementAction, setEmbargo, supportMovement, type MovementAction } from './systems/independence';
import { LAW_GROUPS } from './data/dbTypes';
import { SUBJECT, demandIndependence, subjectAction, type SubjectAction } from './systems/subjects';
import { BLOC_IDENTITIES, PRINCIPLES, canFound, foundBloc, blocOf, imposeLaw, invite, leaveBloc, setPrinciple, subjugateMember, type BlocIdentity } from './systems/powerBlocs';
import { journalAction } from './systems/regimes';
import type { LawGroup } from './data/dbTypes';
import type { Building, GameState, IG, WarGoal } from './types';
const SUBJECT_ACTIONS: SubjectAction[] = ['raise_pay', 'reduce_pay', 'knowledge', 'exempt', 'support', 'more_autonomy', 'less_autonomy', 'annex', 'release'];
import { enqueueConstruction, cancelConstruction } from './systems/economy';
import { setProductionMethod } from './systems/productionMethods';
import { foundCompany, foundCompanyBlocker, charterBlocker, grantCharter, revokeCharter } from './systems/companies';
import { startReform, reformSupport } from './systems/politics';
import { availableTechs } from './systems/technology';
import { declareWar, formAlliance, breakAlliance, declareRivalry, guarantee, joinCustomsUnion, allianceAcceptance, boundSubject } from './systems/diplomacy';
import { RELACT, setRelAction } from './systems/relationsActions';
import { resolvePlayerDecision } from './systems/events';
import { endWar, negotiatePeace } from './systems/military';
import { backDown, joinPlay, startPlay, sway } from './systems/diplomaticPlays';
import { DOCTRINES } from './systems/armyComposition';
import { breakPact, proposePact, type Article } from './systems/pacts';
import { setInstitution } from './systems/institutions';
import { clamp, log } from './core';
import { data } from './data/db';
import { isReformableLaw } from './laws';
import { HOUSEHOLD_GOODS, consumptionTaxSlots } from './systems/economy';
import { BUILDINGS, type Good } from './types';
import { queueResearch } from './systems/technology';
import { abandonColony, establishColony } from './systems/colonization';
import { exileAgitator, inviteAgitator } from './systems/movements';
import { endInvasion, planInvasion } from './systems/navalWar';

export type Command =
  | { type: 'set_tax'; rate: number }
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
  | { type: 'damage_relations'; target: string }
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
  | { type: 'mob_option'; option: string; on: boolean }
  | { type: 'propose_pact'; target: string; articles: Article[]; years: number }
  | { type: 'break_pact'; pact: string }
  | { type: 'negotiate_peace'; war: string; goals: number[] }
  | { type: 'set_institution'; institution: string; level: number }
  | { type: 'front_order'; war: string; order: string }
  | { type: 'naval_invasion'; war: string; region: string | null }
  | { type: 'consumption_tax'; good: string; on: boolean }
  | { type: 'trade_policy'; good: string; stance: 'protect' | 'open' | null }
  | { type: 'release_nation'; nation: string; subject: boolean }
  | { type: 'subsidize'; building: string; on: boolean }
  | { type: 'queue_research'; tech: string | null }
  | { type: 'colonize'; region: string; on: boolean }
  | { type: 'exile_agitator'; id: string }
  | { type: 'gift_money'; target: string }
  | { type: 'interest'; region: string; on: boolean }
  | { type: 'ig_action'; ig: IG; action: 'bolster' | 'suppress' | null }
  | { type: 'reshuffle_government'; igs: IG[] }
  | { type: 'form_nation'; formable: string }
  | { type: 'decree'; region: string; decree: DecreeType; on: boolean }
  | { type: 'invite_agitator'; id: string }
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
const TARGETED = new Set(['improve_relations', 'damage_relations', 'propose_alliance', 'break_alliance', 'declare_rival', 'guarantee', 'declare_war']);
const fin = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/**
 * Validates untrusted command input before any mutation (BUG-CMD-01: fail closed). Returns a reason
 * string when the command is malformed or refers to something that does not exist.
 */
export function validateCommand(st: GameState, me: { id: string }, cmd: Command): string | null {
  if (!cmd || typeof cmd !== 'object' || typeof (cmd as { type?: unknown }).type !== 'string') return 'Malformed command';
  switch (cmd.type) {
    case 'set_tax': return fin(cmd.rate) ? null : 'Invalid tax rate';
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
    case 'mob_option': return typeof cmd.on === 'boolean' && typeof cmd.option === 'string' && cmd.option in MOB_OPTIONS ? null : 'Invalid mobilisation option';
    case 'break_pact': return typeof cmd.pact === 'string' ? null : 'Invalid treaty';
    case 'colonize': return typeof cmd.region === 'string' && typeof cmd.on === 'boolean' ? null : 'Invalid colony';
    case 'decree': return typeof cmd.region === 'string' && typeof cmd.on === 'boolean' && Object.hasOwn(DECREES, cmd.decree) ? null : 'Invalid decree';
    case 'gift_money': return typeof cmd.target === 'string' ? null : 'Invalid target';
    case 'interest': return typeof cmd.region === 'string' && typeof cmd.on === 'boolean' ? null : 'Invalid interest';
    case 'exile_agitator': case 'invite_agitator': return typeof cmd.id === 'string' ? null : 'Invalid agitator';
    case 'queue_research': return cmd.tech === null || typeof cmd.tech === 'string' ? null : 'Invalid research queue';
    case 'subsidize': return (BUILDINGS as readonly string[]).includes(cmd.building) && typeof cmd.on === 'boolean' ? null : 'Invalid subsidy';
    case 'consumption_tax': return (HOUSEHOLD_GOODS as readonly string[]).includes(cmd.good) && typeof cmd.on === 'boolean' ? null : 'Invalid consumption tax';
    case 'release_nation': return typeof cmd.nation === 'string' && typeof cmd.subject === 'boolean' ? null : 'Invalid release';
    case 'form_nation': return typeof cmd.formable === 'string' ? null : 'Invalid nation';
    case 'reshuffle_government': return Array.isArray(cmd.igs) && cmd.igs.every((x) => typeof x === 'string') ? null : 'Invalid government';
    case 'ig_action': return typeof cmd.ig === 'string' && (cmd.action === null || cmd.action === 'bolster' || cmd.action === 'suppress') ? null : 'Invalid interest-group action';
    case 'trade_policy': return typeof cmd.good === 'string' && (cmd.stance === null || cmd.stance === 'protect' || cmd.stance === 'open') ? null : 'Invalid trade policy';
    case 'naval_invasion': return typeof cmd.war === 'string' && (cmd.region === null || typeof cmd.region === 'string') ? null : 'Invalid invasion';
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
    // DIPACT-01: a toggle that starts or stops an ongoing action (the AI keeps its quarterly improvement in ai.ts)
    case 'improve_relations': case 'damage_relations': {
      const a = cmd.type === 'improve_relations' ? 'improve' : 'damage';
      const why = setRelAction(st, me, cmd.target, a, me.relActions?.[cmd.target] !== a);
      return why ? { ok: false, reason: why } : { ok: true };
    }
    case 'propose_alliance': if (boundSubject(me) || boundSubject(st.countries[cmd.target])) return { ok: false, reason: 'Subjects (other than tributaries) cannot form alliances' };
      { const inf = influenceBlocker(st, me.id, 'alliance') ?? influenceBlocker(st, cmd.target, 'alliance'); if (inf) return { ok: false, reason: inf }; } // INFLUENCE-01
      return formAlliance(st, me.id, cmd.target) ? { ok: true } : { ok: false, reason: `Refused (acceptance ${allianceAcceptance(st, me.id, cmd.target).toFixed(1)} < 0)` };
    case 'break_alliance': breakAlliance(st, me.id, cmd.target); return { ok: true };
    case 'declare_rival': declareRivalry(st, me.id, cmd.target); return { ok: true };
    case 'guarantee': { const inf = influenceBlocker(st, me.id, 'guarantee'); if (inf) return { ok: false, reason: inf }; guarantee(st, me.id, cmd.target); return { ok: true }; } // INFLUENCE-01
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
    case 'decree': { if (!cmd.on) { revokeDecree(me, cmd.region, cmd.decree); return { ok: true }; } const why = issueDecree(st, me, cmd.region, cmd.decree); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'form_nation': { const f = formableById(cmd.formable); if (!f) return { ok: false, reason: 'No such nation' }; const why = formNation(st, me, f); return why ? { ok: false, reason: why } : { ok: true }; } // FORM-01
    case 'reshuffle_government': { const why = reshuffleGovernment(st, me, cmd.igs); return why ? { ok: false, reason: why } : { ok: true }; } // GOV-02
    case 'ig_action': { const why = setIgAction(me, cmd.ig, cmd.action); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'interest': { if (!cmd.on) { revokeInterest(me, cmd.region); return { ok: true }; } const why = declareInterest(st, me, cmd.region); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'gift_money': { const why = giftMoney(st, me.id, cmd.target); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'exile_agitator': { const why = exileAgitator(st, me, cmd.id, true); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'invite_agitator': { const why = inviteAgitator(st, me, cmd.id); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'colonize': { if (!cmd.on) { abandonColony(me, cmd.region); return { ok: true }; } const why = establishColony(st, me, cmd.region); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'queue_research': {
      if (cmd.tech === null) { delete me.researchQueue; return { ok: true }; }
      if (!data().tech.has(cmd.tech) || me.techs.includes(cmd.tech)) return { ok: false, reason: 'Unknown or already known technology' };
      queueResearch(me, cmd.tech); if (!me.research.current) { const a = availableTechs(me); const t = me.researchQueue?.find((x) => a.includes(x)); if (t) { me.research = { current: t, progress: 0 }; me.researchQueue = me.researchQueue!.filter((x) => x !== t); if (!me.researchQueue.length) delete me.researchQueue; } }
      return { ok: true };
    }
    case 'subsidize': {
      const b = cmd.building as Building; const cur = me.subsidies ?? [];
      me.subsidies = cmd.on ? (cur.includes(b) ? cur : [...cur, b]) : cur.filter((x) => x !== b);
      if (!me.subsidies.length) delete me.subsidies;
      return { ok: true };
    }
    case 'release_nation': { const why = releaseNation(st, me.id, cmd.nation, cmd.subject); return why ? { ok: false, reason: why } : { ok: true }; } // RELEASE-01
    case 'trade_policy': { const why = tradePolicyBlocker(me, cmd.good, cmd.stance); if (why) return { ok: false, reason: why }; setTradePolicy(me, cmd.good as Good, cmd.stance); return { ok: true }; } // TARIFF-01
    case 'consumption_tax': {
      const cur = me.consumptionTaxes ?? []; const g = cmd.good as Good;
      if (!cmd.on) { me.consumptionTaxes = cur.filter((x) => x !== g); if (!me.consumptionTaxes.length) delete me.consumptionTaxes; return { ok: true }; }
      if (cur.includes(g)) return { ok: true };
      if (cur.length >= consumptionTaxSlots(me)) return { ok: false, reason: 'No free consumption-tax slot under the current taxation law' };
      me.consumptionTaxes = [...cur, g]; return { ok: true };
    }
    case 'naval_invasion': {
      const w = st.wars.find((x) => x.id === cmd.war); if (!w) return { ok: false, reason: 'No such war' };
      const side = w.attackers.members.includes(me.id) ? 'a' : w.defenders.members.includes(me.id) ? 'd' : null; if (!side) return { ok: false, reason: 'Not in this war' };
      if ((side === 'a' ? w.attackers.leader : w.defenders.leader) !== me.id) return { ok: false, reason: 'Only the war leader plans invasions' };
      if (cmd.region === null) { endInvasion(w, side); return { ok: true }; }
      const r = st.regions.find((x) => x.id === cmd.region); const foes = side === 'a' ? w.defenders.members : w.attackers.members;
      if (!r || !r.coastal || !foes.includes(r.controller)) return { ok: false, reason: 'Target must be an enemy-held coastal region' };
      planInvasion(st, w, side, r.id); return { ok: true };
    }
    case 'front_order': { const w = st.wars.find((x) => x.id === cmd.war); if (!w) return { ok: false, reason: 'No such war' }; const side = w.attackers.members.includes(me.id) ? 'a' : w.defenders.members.includes(me.id) ? 'd' : null; if (!side) return { ok: false, reason: 'Not in this war' }; if ((side === 'a' ? w.attackers.leader : w.defenders.leader) !== me.id) return { ok: false, reason: 'Only the war leader gives front orders' }; w.orders ??= {}; if (cmd.order === 'balanced') delete w.orders[side]; else w.orders[side] = cmd.order as 'advance' | 'defend'; return { ok: true }; }
    case 'set_institution': { const why = setInstitution(me, cmd.institution, cmd.level); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'negotiate_peace': { const w = st.wars.find((x) => x.id === cmd.war); if (!w || !(w.attackers.members.includes(me.id) || w.defenders.members.includes(me.id))) return { ok: false, reason: 'No such war' }; if (w.scripted) return { ok: false, reason: 'This war ends on its historical date' }; return negotiatePeace(st, w, me.id, [...new Set(cmd.goals)].filter((i) => i < w.goals.length)) ? { ok: true } : { ok: false, reason: 'The enemy refuses these terms' }; }
    case 'break_pact': { const why = breakPact(st, cmd.pact, me.id); return why ? { ok: false, reason: why } : { ok: true }; }
    case 'mobilize': if (cmd.on) me.army.mobilized = true; else delete me.army.mobilized; return { ok: true };
    case 'mob_option': { // MOB-02
      const o = cmd.option as MobOption;
      if (cmd.on) { if (!mobOptionAvailable(me, o)) return { ok: false, reason: 'Technology required' }; if (!me.army.mobOptions?.includes(o)) me.army.mobOptions = [...(me.army.mobOptions ?? []), o]; }
      else if (me.army.mobOptions) { me.army.mobOptions = me.army.mobOptions.filter((x) => x !== o); if (!me.army.mobOptions.length) delete me.army.mobOptions; }
      return { ok: true };
    }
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
