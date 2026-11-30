import type { Laws, LawGroup, Personality, Quality } from './data/dbTypes';

export type GameMode = 'historical' | 'sandbox';

export const GOODS = ['grain', 'cash_crops', 'cotton', 'timber', 'coal', 'iron', 'steel', 'textiles', 'tools', 'arms', 'luxury', 'opium',
  // CG72-S1 (ChatGPT CG-72 research; original recipes): industries unlocked by technology
  'clothes', 'furniture', 'paper', 'chemicals', 'engines', 'electricity'] as const;
export type Good = (typeof GOODS)[number];

export const BUILDINGS = ['plantation', 'mine', 'logging', 'textile_mill', 'ironworks', 'tool_works', 'arms_works', 'luxury_workshop', 'railway', 'university',
  'clothing_workshop', 'furniture_workshop', 'paper_mill', 'chemical_plant', 'motor_industry', 'power_plant', 'port', 'shipyard'] as const;
export type Building = (typeof BUILDINGS)[number];

/** Population strata (shares of a region's population). */
export const STRATA = ['peasants', 'slaves', 'laborers', 'artisans', 'workers', 'middle', 'clergy', 'aristocrats', 'capitalists'] as const;
export type Stratum = (typeof STRATA)[number];
export const S = Object.fromEntries(STRATA.map((s, i) => [s, i])) as Record<Stratum, number>;

/**
 * Cohort-level population projection. DEV-005 deliberately keeps unsupported
 * cross-tabs unknown: the current 1836 inputs provide region totals/strata
 * aggregates, not a defensible occupation × culture × religion × age table.
 */
export interface PopulationCohort {
  id: string;
  regionId: string;
  cultureId: string | null;
  religionId: string | null;
  stratum: Stratum;
  occupationId: string;
  qualificationId: string;
  /** Fractional person-equivalents preserve the legacy engine's continuous POP arithmetic. */
  size: number;
  literacy: number | null;
  radicalism: number | null;
  wealthPerCapita: number | null;
  incomePerCapita: number | null;
  templateId: string;
  ageCounts?: Record<string, number>;
}

export interface PopulationState {
  schemaVersion: 1;
  /** Transitional compatibility projection; S6-C will promote cohorts to authority. */
  authority: 'region_aggregate_projection';
  method: 'region-strata-aggregate-v1';
  quality: 'estimated';
  cohorts: PopulationCohort[];
}

export const IGS = ['landowners', 'industrialists', 'intelligentsia', 'petty_bourgeoisie', 'clergy', 'armed_forces', 'rural_folk', 'trade_unions'] as const;
export type IG = (typeof IGS)[number];

export interface GameDate { y: number; m: number } // m: 1..12

/** Subsystem cadence menu of the hourly-canonical scheduler (CLOCK-01). */
export type Cadence = 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly';

/**
 * Canonical simulation clock (save schema v3). `hour` counts in-game hours since
 * 1836-01-01T00:00 and is the single source of truth for time; `tick` (month
 * index) and `date` are derived from it and validated against it.
 */
export interface ClockState { hour: number }

/** REGIME-02: a journal entry (mission). `event` is a regime_changes id; it completes when its goals are met. */
export interface JournalEntry {
  id: string; kind: 'regime' | 'decolonisation' | 'call_to_arms' | 'bloc_invite' | 'subject_request' | 'independence_movement'; event: string; country: string; started: number; expires: number;
  status: 'active' | 'completed' | 'expired' | 'abandoned'; ended?: number;
}

export interface Leader {
  name: string; born: number | null; since: number; historical: boolean; diesOn?: string | null; female?: boolean; termEnds?: string | null;
  /** REGIME-02: recorded title of a historical office-holder; otherwise derived by `leaderTitle`. */
  title?: string;
  /** LEAD-01: recorded Vietnamese title (CG-43) and the end of the record's term (ISO date). */
  titleVi?: string; recordUntil?: string;
}

export interface Army { manpower: number; target: number; quality: number; morale: number; supply: number
  /** MIL-03: doctrine (composition of arms) and mobilisation. */
  doctrine?: string; mobilized?: boolean;
  /** MIL-04: the player's default unit type per arm (absent = the best known). */
  unitChoice?: Partial<Record<'infantry' | 'artillery' | 'cavalry', string>>;
}
export interface Navy { strength: number; target: number; quality: number }

export interface Budget { military: number; navy: number; admin: number; education: number; health: number; construction: number }

export type ConstructionFunding = 'state' | 'private';
export interface ConstructionProject {
  id: string;
  countryId: string;
  regionId: string;
  building: Building;
  funding: ConstructionFunding;
  totalCost: number;
  invested: number;
  createdTick: number;
  /** CO-2: company that pays for this project from its retained earnings (funding 'private'). */
  company?: string;
  /** FOREIGN-INV-01: a foreign country whose private investors pay for this project (funding 'private'). */
  investor?: string;
}

export interface AIMemory {
  cooldowns: Record<string, number>; // key -> tick until which the action is blocked
  /** `cause` is the kind of change (reform, revolution, civil, decision, regime, treaty); absent in older saves. */
  lawHistory: { group: LawGroup; value: string; tick: number; cause?: string; from?: string }[];
  recent: string[]; // last actions (for oscillation detection)
  planTarget?: string | null;
}

export interface Reform {
  group: LawGroup; value: string; progress: number; startedTick: number;
  /** PARL-01: failed parliamentary votes so far, and the latest vote. */
  votes?: number; lastVote?: import('./systems/parliament').ReformVote;
}

export interface Country {
  id: string; name: string; nameVi: string; color: string; kind: string; tier: string;
  alive: boolean; formedAt?: number; group?: string; decentralized: boolean;
  /** IND-01: active production method per factory building, and methods fixed by the player. */
  pm?: Record<string, string>; pmManual?: Record<string, boolean>;
  /** DECOL-01: truce from an independence treaty: no war between this state and `with` until the tick. */
  truce?: { with: string; until: number };
  overlord: string | null; subjectType: string | null;
  capital: string;
  laws: Laws; reform: Reform | null; regimeChangedAt: number | null; govLabel: string;
  /** REGIME-01b: law groups held by a historical regime (Historical Mode AI does not reform them) until this tick. */
  regimeLaws?: Record<string, number>;
  leader: Leader; heir: { name: string; born: number | null; female: boolean } | null;
  legitimacy: number; // 0..100 score
  radicalism: number; // 0..1 share of population radical
  /** HIST-JAP-01: sustained legitimacy crisis (target shift `delta` until tick `until`); absent when none. */
  crisis?: { until: number; delta: number; source: string };
  igs: Record<IG, { clout: number; approval: number }>;
  treasury: number; debt: number; taxRate: number; budget: Budget;
  /** Separate construction investment balances. */
  statePool: number; privatePool: number;
  /** TARIFF-02: player's tariff per good, as a rate added to the trade-law rate (negative = subsidised imports). Absent = law only. */
  goodTariffs?: Partial<Record<Good, number>>;
  gdp: number; gdpHistory?: number; income: number; expense: number; tariffIncome: number; productivity: number;
  /** ECON-GROWTH baseline (productivity, knowledge stock Σtfp, literacy) set after the 1836 calibration; absent in older saves. */
  growthBase?: { productivity: number; tfp?: number; literacy: number };
  /** Last month's budget lines (same figures that make up income and expense); absent before the first month. */
  finance?: { tax: number; tariff: number; army: number; navy: number; admin: number; education: number; health: number; construction: number; interest: number; institutions?: number; consumption?: number };
  techs: string[]; research: { current: string | null; progress: number };
  army: Army; navy: Navy;
  prestige: number; infamy: number; warExhaustion: number; lastWarLost: number | null;
  /** PB-01: the power bloc the country belongs to, and the principle effects it receives (recomputed monthly). */
  bloc?: string; blocMods?: import('./systems/powerBlocs').BlocMods;
  /** PB-03a: the subject's pact with its overlord (liberty desire, payments, pacts); absent when sovereign. */
  subjectPact?: import('./systems/subjects').SubjectPact;
  /** DECOL-03: trade penalty from embargoes this month (fraction of openness); absent when none. */
  embargoed?: number;
  /** EVT-01: timed event modifiers and their aggregate this month. */
  modifiers?: import('./systems/storyEvents').Modifier[];
  eventMods?: Record<string, number>;
  /** LAW-EXT-01: modifier contributions of the laws in force (derived; refreshed monthly and on a law change). */
  lawMods?: Record<string, number>;
  /** LAW-EXT-01: starting extended laws; interest groups judge later changes relative to them. */
  extLawBase?: Record<string, string>;
  /** MIL-02: generals and the counter that names new ones. */
  generals?: import('./systems/commanders').General[];
  generalSeq?: number;
  /** MIL-02b: historical commanders already used (names). */
  generalsUsed?: string[];
  /** NAVY-01: admirals, the counter that names new ones and historical admirals already used. */
  admirals?: import('./systems/commanders').General[];
  admiralSeq?: number;
  admiralsUsed?: string[];
  /** POL-02b: historical political figures already used (names). */
  figuresUsed?: string[];
  /** POL-02: interest-group leaders. */
  igLeaders?: Partial<Record<IG, import('./systems/igLeaders').IGLeader>>;
  /** POL-04: political movements (activism, agitator, repression) by movement id. */
  polMovements?: Record<string, import('./systems/politicalMovements').MovementState>;
  /** REVOLUTION-01: a revolution building from a refused movement (absent when none). */
  revolution?: import('./systems/revolution').Revolution;
  /** IG-02: modifiers of the interest-group traits now active (derived monthly; Sandbox / player only). */
  igMods?: Record<string, number>;
  /** ROYAL-01: royal prerogatives in force, their rest periods (prerogative id -> tick it may be invoked again) and
   * the aggregated modifiers read by `mod` (player only). */
  prerogatives?: import('./systems/royal').Prerogative[];
  prerogativeRest?: Record<string, number>;
  royalMods?: Record<string, number>;
  /** MIL-05: mobilisation options switched on by the player (effective while mobilised). */
  mobOptions?: string[];
  /** WAVE-01: flagships ordered or in service (player only), their counter, the market opening forced on this country
   * by a show of force, and when this country may make its next show of force. */
  flagships?: import('./systems/greatWave').Flagship[];
  flagshipSeq?: number;
  forcedOpen?: import('./systems/greatWave').ForcedOpening;
  gunboatRest?: number;
  /** FLEET-03: fleets (player only), and this month's naval pressure on the country (0..1, recomputed monthly). */
  fleets?: import('./systems/fleets').Fleet[];
  fleetSeq?: number;
  blockaded?: number;
  raided?: number;
  /** IG-02: the player's bolster / suppress stance toward interest groups. */
  igStance?: Partial<Record<IG, import('./systems/igTraits').IGStance>>;
  /** AUTH-01: decrees in force (player only). */
  decrees?: import('./systems/decrees').Decree[];
  /** TAX-01: goods with a consumption tax (player only). */
  consumptionTaxes?: string[];
  /** TRADE-01: trade routes opened by this country (player only). */
  tradeRoutes?: import('./systems/tradeRoutes').TradeRoute[];
  /** FORM-01: army formations (player only) and the counter that names them. */
  formations?: import('./systems/formations').Formation[];
  /** LOBBY-01: political lobbies for or against foreign countries. */
  lobbies?: import('./systems/lobbies').Lobby[];
  /** COLONY-01: colonies being established (player only). */
  colonyProjects?: import('./systems/colonization').ColonyProject[];
  formationSeq?: number;
  /** POL-03: the interest groups in government, elections. */
  government?: import('./systems/government').Government;
  /** TREATY-01: modifier contributions of treaty articles (derived). */
  pactMods?: Record<string, number>;
  /** INST-01: institution investment levels and their modifier contributions (derived). */
  institutions?: Record<string, number>;
  instMods?: Record<string, number>;
  /** LAW-CAL-02: tick each political idea (mass_politics, feminism) was adopted — movements need time to grow. */
  ideasSince?: Record<string, number>;
  /** LAW-CAL-01: last tick the country fought (not nominally) in a great war — mass mobilisation. */
  lastGreatWar?: number;
  /** LAW-CAL-02: months of mass mobilisation in the current or latest great-war period. */
  greatWarMonths?: number;
  personality: Personality;
  ai: AIMemory;
  claims: string[];
  customsUnion: string | null;
  priorities: string[]; // ids of historical priorities (Historical Mode only uses them)
  foreignPressure: number;
  famine: number; // 0..1 food shortage share last month
  stats: { pop: number; literacy: number; sol: number; industry: number; /** SOL-SCALE-01: population-weighted V3-style level. */ solLevel?: number };
}

export interface Region {
  id: string; owner: string; controller: string;
  pop: number; strata: number[]; culture: string; culture2: string | null; c2: number; religion: string;
  literacy: number; sol: number; unrest: number; radical: number; nationalism: number;
  buildings: Record<Building, number>; res: string[]; terrain: string; coastal: boolean; area: number;
  devastation: number; blight: { until: number; severity: number } | null; epidemic: { until: number; rate: number } | null;
  output: number; // value added last month (GBP-equivalent units)
  /**
   * DIV-01: productivity of this region relative to its owner's national productivity (default 1).
   * Conquest or cession does not transfer productivity: on transfer the region keeps its effective
   * level and then converges slowly toward its new owner's (systems/growth.ts).
   */
  prodRel?: number;
  /** Value added last month at constant 1836 base prices (real); absent in older saves. */
  outputReal?: number;
  /** Absolute employed population and monthly wage per worker, indexed by STRATA. Optional for legacy saves. */
  employment?: number[];
  wages?: number[];
  hiddenGold?: boolean;
  /** AGRI-01: food output factor set at the start so the 1836 food balance meets its target (absent = 1). */
  agriK?: number;
  /** AGRI-02: farm workers at the start; output grows with fewer than proportional returns to more workers on the same land. */
  agriW0?: number;
  /** SOL-SCALE-01: standard of living before the 0..1 clamp (smoothed like `sol`); the V3-style level is read from it. */
  solRaw?: number;
}

/**
 * supply/demand/imports in engine physical units; short = unmet share of demand (0..1).
 * ECON-01a material-flow ledger (optional for saves written before it):
 *   supply + imports = used + exports + unsold   (per market and good)
 *   Σ imports = Σ exports                        (per good, world)
 */
export interface MarketGoodStats {
  supply: number; demand: number; imports: number; short: number;
  /** Units shipped to deficit markets through the world market. */
  exports?: number;
  /** Units actually used (households, factories, military) = min(demand, supply + imports). */
  used?: number;
  /** Units produced but neither used locally nor exported (no stock model yet: lost this month). */
  unsold?: number;
}

export interface WarSide { leader: string; members: string[] }
export interface WarGoal { by: string; type: string; target: string; regions?: string[]; /** WARGOAL-02: the subject a transfer_subject / liberate_subject goal is about. */ subject?: string }
export interface War {
  id: string; name: string; kind: 'conquest' | 'civil' | 'colonial' | 'independence' | 'great';
  /** WW-01b: id of a historical world war driven by data (no AI peace; ends on its historical date). */
  scripted?: string;
  /** WW-01b: members that declared war but do not fight (nominal belligerents): no armies, not targeted. */
  nominal?: string[];
  attackers: WarSide; defenders: WarSide; goals: WarGoal[];
  start: number; score: number; // +100 attackers win, -100 defenders win
  occupied: string[]; battles: number; exhaustion: { a: number; d: number }; historicalSeed?: boolean;
  /** MIL-02: latest battle reports. */
  reports?: import('./systems/commanders').BattleReport[];
  /** NAVY-01: fleet engagements won by each side. */
  navalWins?: { a: number; d: number };
  /** FRONT-01: each side's front order (absent = balanced). */
  orders?: { a?: import('./systems/fronts').FrontOrder; d?: import('./systems/fronts').FrontOrder };
}

export interface Treaty { id: string; type: 'alliance' | 'guarantee' | 'customs_union'; members: string[]; leader?: string; start: number; source?: string }

/** DIPLO-UN-01: the United Nations (Historical Mode founding 24 October 1945, UN Charter). */
export interface UnResolution {
  tick: number; war: string; attacker: string; defender: string;
  votes: Record<string, 'for' | 'against' | 'abstain'>; vetoedBy: string[]; passed: boolean;
}
export interface UnitedNations {
  founded: number; members: string[]; permanent: string[];
  /** The permanent seat given at founding to the strongest other member (owner 2026-11-23). */
  powerSeat?: string | null;
  /** Regions each permanent member held (refreshed yearly), to find a successor that inherits it whole. */
  seatTerritory?: Record<string, string[]>;
  elected: { id: string; until: number }[];
  resolutions: UnResolution[];
}

export interface LogEntry { tick: number; date: string; type: string; text: string; textVi?: string; actors: string[]; historical?: boolean; divergence?: boolean }

export interface TerritoryChange { tick: number; date: string; region: string; from: string; to: string; cause: string; historicalMatch: boolean | null }

export interface DivergenceState {
  milestones: Record<string, { status: 'pending' | 'achieved' | 'missed'; date?: string; credit?: number }>;
  entries: { tick: number; date: string; kind: string; text: string; actors: string[] }[];
  similarity: { date: string; territorial: number; milestones: number; combined: number }[];
}

export interface YearStat { y: number; pop: number; gdp: number; army: number; navy: number; literacy: number; power: number; regions: number; legitimacy: number }

export interface Counters { systemRuns: Record<string, number>; aiActions: Record<string, number>; aiActionsByCountry: Record<string, number>; decisionWindowsFired: number; historicalBiasApplied: number }

/** CO-1: a company owning building sites (`${regionId}|${building}`); an accounting layer, no money flows yet. */
export interface Company {
  id: string; kind: string; name: string; home: string; hq: string; founded: number;
  sites: string[];
  /** Smoothed operating margin of its sites, -1..1. */
  prosperity: number;
  lastRevenue: number; lastCost: number; lossMonths: number;
  /**
   * CO-2 (money): retained earnings on hand (carved out of the home country's private savings, so no
   * money is created), last month's operating profit (may be negative), dividend and retained share,
   * and cumulative funds put into its own construction projects.
   */
  cash: number; lastProfit: number; lastDividend: number; lastRetained: number; invested: number;
  /**
   * CO-3b: monopoly charter (tick granted, tick it lapses). While held, only this company may add new
   * sites or levels of its kind's buildings through private investment in its home country; the state
   * can still build. It ends at its term or by explicit revocation (CG-34), not by a law change.
   */
  charter?: { since: number; expires: number };
  /** Set only for companies seeded from verified historical evidence (CG-31). */
  historicalId?: string;
  /** CO-5: month since which prosperity has stayed at or above COMPANY_V3.prestigeAt (absent when below). */
  prosperSince?: number;
}

export interface GameState {
  version: number;
  /** REVOLT-01: local uprisings under way (absent when none). */
  revolts?: import('./systems/revolts').Revolt[];
  /** FOREIGN-INV-01: buildings paid for by foreign investors (absent when none). */
  foreignAssets?: import('./systems/foreignInvestment').ForeignAsset[];
  /** ECON-ORDERS-01: last month's sell/buy orders by source (report only; never read by the simulation, not saved). */
  orderBook?: Record<string, Partial<Record<Good, import('./systems/economy').OrderBook>>>;
  /** FLEET-01: `navy.strength`/`target` are ship counts; absent on older saves (migrated on load). */
  fleetUnit?: 'ships';
  seed: number; rng: [number, number, number, number];
  mode: GameMode;
  player: string | null;
  date: GameDate; tick: number;
  clock: ClockState;
  countries: Record<string, Country>;
  regions: Region[];
  population: PopulationState;
  wars: War[];
  treaties: Treaty[];
  relations: Record<string, number>;
  rivalries: string[]; // "A|B"
  worldPrices: Record<Good, number>;
  marketPrices: Record<string, Record<Good, number>>;
  /** Last month's market clearing per market and good (engine units; prices are indices, 1 = base price). */
  marketStats: Record<string, Record<Good, MarketGoodStats>>;
  /** Construction projects in state/private queues; normalized from legacy saves. */
  constructionProjects: ConstructionProject[];
  /** IND-02a operating state of building sites, keyed `${regionId}|${building}`; normalized from older saves. */
  industry: Record<string, import('./systems/industry').SiteOps>;
  /** CO-1 companies keyed by id; normalized to {} for older saves. */
  companies: Record<string, Company>;
  log: LogEntry[];
  territoryLog: TerritoryChange[];
  history: Record<string, YearStat[]>;
  divergence: DivergenceState;
  /** DECOL-01: Historical Mode independence records already applied (ids from db.decolonisation). */
  decolonised?: string[];
  /** DECOL-03: independence movements (key nation|owner) and embargoes. */
  movements?: Record<string, import('./systems/independence').MovementState>;
  embargoes?: import('./systems/independence').Embargo[];
  /** EVT-01: fired story events (event id or id|binding), flags, the player's pending events and running story journals. */
  storyFired?: string[];
  flags?: string[];
  pendingStory?: import('./systems/storyEvents').PendingStory[];
  storyJournals?: import('./systems/storyEvents').StoryJournalState[];
  /** PB-01: power blocs by id. */
  powerBlocs?: Record<string, import('./systems/powerBlocs').PowerBloc>;
  /** WW-01d: the League of Nations (Historical Mode, 1920–1946). */
  league?: import('./systems/league').LeagueOfNations;
  /** BLOC-03: members (country ids) of the historical economic blocs and political organisations. */
  organisations?: Record<string, string[]>;
  /** WW-01c: applied settlements, recorded border snapshots (region → owner) and states they formed. */
  settlements?: { applied: string[]; snapshots: Record<string, Record<string, string>>; formed: Record<string, string> };
  /** REGIME-02: journal entries (V3-style missions) of the player, e.g. a historical regime change to enact. */
  journal?: JournalEntry[];
  /** REGIME-01a: Historical Mode regime changes already applied (or found not applicable). */
  regimesApplied?: string[];
  /** WW-01b: progress of the historical world wars (Historical Mode). */
  worldWars?: Record<string, { war: string | null; ended: boolean; joined: Record<string, string> }>;
  /** DIPLO-PLAY-01: active diplomatic plays (crises before a war). Absent in older saves. */
  plays?: import('./systems/diplomaticPlays').DiplomaticPlay[];
  /** TREATY-01: treaties with articles. */
  pacts?: import('./systems/pacts').Pact[];
  /** DIPLO-UN-01: absent until the UN is founded. */
  un?: UnitedNations;
  counters: Counters;
  firedEvents: string[];
  pendingPlayerDecisions: { id: string; windowId: string; options: { id: string; historical: boolean }[] }[];
  nextId: number;
}

export interface Quality_ { q: Quality }
