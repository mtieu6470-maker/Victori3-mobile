// Types of the compiled Historical Database (src/generated/db.json), produced by tools/build-data.ts
// from the independent datasets in historical_data/. The simulation engine only reads this structure.

export type Quality = 'verified' | 'supported' | 'estimated' | 'uncertain' | 'missing';
export const QUALITY_ORDER: Quality[] = ['verified', 'supported', 'estimated', 'uncertain', 'missing'];

export interface SourceRef { id: string; locator?: string; upstream?: string | null }

export interface Fact<T> {
  value: T;
  quality: Quality;
  sources: SourceRef[];
  range?: [number, number];
  method?: string;
  note?: string;
  alternatives?: { value: unknown; source: string; note?: string }[];
  needs_source?: boolean;
  /** Set by the builder when the value is a gameplay fallback for missing data. */
  fallback?: boolean;
}

export type LawGroup = 'power' | 'governance' | 'economy' | 'trade' | 'labor' | 'church' | 'press' | 'education' | 'army'
  // LAW-EXT-01 (src/engine/lawsExtended.ts)
  | 'taxation' | 'internal_security' | 'policing' | 'bureaucracy' | 'citizenship' | 'migration' | 'colonization' | 'welfare' | 'health' | 'women' | 'children';
export type Laws = Record<LawGroup, string>;
/** The original nine law groups (historical data, regime changes and calibration use these). */
export const CORE_LAW_GROUPS: LawGroup[] = ['power', 'governance', 'economy', 'trade', 'labor', 'church', 'press', 'education', 'army'];
export const LAW_GROUPS: LawGroup[] = [...CORE_LAW_GROUPS, 'taxation', 'internal_security', 'policing', 'bureaucracy', 'citizenship', 'migration', 'colonization', 'welfare', 'health', 'women', 'children'];

export interface Personality {
  aggression: number; expansionism: number; reformism: number; commerce: number;
  naval: number; isolationism: number; risk: number; rationale?: string;
}

export interface Condition { type: string; [k: string]: unknown }

export interface StrategicPriority {
  id: string; goal: string; target?: unknown; weight: number; window: [string, string];
  conditions?: Condition[]; rationale?: string; sources?: (string | SourceRef)[];
}

export interface LeaderRecord {
  name: string; title?: string; born?: string; died?: string; from: string; to: string;
  end: string; governance: string; after_regime_change?: boolean; note?: string; quality?: Quality;
}

export interface SectionStatus { section: string; status: 'complete' | 'partial' | 'missing'; facts: number; worst_quality: Quality | null; notes?: string }

export interface EntityRecord {
  id: string; en: string; vi: string; kind: string; tier: string; model: string;
  overlord?: string; subject_type?: string; cow?: number; capital?: string; color: string;
  hist_from?: string | null; hist_to?: string | null; note?: string;
  group?: string; // for decentralized polities: registry group
  government?: string;
  head_of_state?: Fact<{ name: string; title?: string; born?: string; since?: string } | null>;
  heir?: { name: string; born?: string } | null;
  laws?: Fact<Laws>;
  personality: Personality;
  personality_source: 'profile' | 'derived';
  priorities: StrategicPriority[];
  relations: { with: string; value: number }[];
  claims: string[];
  population: Fact<number>;
  army?: Fact<number>;
  literacy?: Fact<number>;
  industrialization?: string;
  tech_level: string;
  profile_sections: SectionStatus[];
  research_completeness: number; // 0..1
  profile: Record<string, unknown> | null; // full authored profile for UI display
}

export interface RegionRecord {
  id: string; name: string; lat: number; lon: number; owner: string; controller: string | null;
  culture: string; culture2: string | null; c2: number; religion: string; religion2: string | null; r2: number;
  terrain: string; pop: number; pop_quality: Quality; pop_group: string | null; res: string[]; note?: string;
}

export interface WarSeed {
  id: string; name: string; attackers: string[]; defenders: string[]; start: string; kind: string;
  war_goals: { by: string; type: string; target: string; regions?: string[] }[]; supporters?: Record<string, string[]>;
  /** REVOLT-01: recorded end and winner; in Historical Mode the war ends then, as recorded. */
  end?: string; winner?: 'attackers' | 'defenders';
}

/**
 * REVOLT-02: a rising recorded in history (Historical Mode). On its start date a rebel state rises in the recorded
 * regions of the government's country and fights a civil war against it; dated milestones give the rebels a new
 * capital or take it from them; the war ends on the recorded date with the recorded winner.
 */
export interface RecordedRising {
  id: string; name: string; country: string; start: string; regions: string[];
  rebel: {
    name_en: string; name_vi: string; laws: Partial<Record<LawGroup, string>>;
    leader?: { name: string; born: number | null; died?: string; title_en?: string; title_vi?: string };
    heir?: { name: string; born: number | null; female?: boolean };
  };
  milestones?: { date: string; type: 'capital_taken' | 'capital_lost'; region: string }[];
  end: string; winner: 'attackers' | 'defenders';
}

export interface AllianceSeed { id: string; type: string; members: string[]; start: string; end: string | null; defense: boolean; entente: boolean }

export interface DecisionWindow {
  id: string; entity: string; window: [string, string]; conditions: Condition[];
  options: { id: string; historical: boolean; effects: Record<string, unknown>[] }[];
  historical_weight: number; date_historical: string;
}

export interface ExogenousEvent {
  id: string; name: string; date: string; duration_months?: number; type: string; regions: string[];
  mortality?: number; yield_loss?: number; severity_by_region?: Record<string, number>; resource?: string; sandbox_analogue?: string;
}

export interface Milestone { id: string; check_date: string; tolerance_years: number; weight: number; label: string; test: Condition }

export interface TechRecord { id: string; tree: string; cost: number; historical_year: number; prereqs: string[]; effects: Record<string, number | string>; source?: string; note?: string }

/** CO-1b: a company kind unlocked by technology (CG-32). `buildings` empty = dormant until its goods exist. */
export interface CompanyKindRecord {
  id: string; sector: string; unlocked_by: string[]; buildings: string[];
  rights: { id: string; right_class: 'CHARTER' | 'LICENSE' | 'CONTRACT' | 'CAPABILITY'; active: boolean }[];
  source_ids: string[];
}

export interface HistoricalDB {
  meta: { start_date: string; built_at: string; counts: Record<string, number>; version: string };
  sources: { id: string; type: string; access: string; citation: string; url?: string }[];
  cultures: { id: string; nation: string; family: string; note?: string }[];
  religions: { id: string; family: string }[];
  entities: EntityRecord[];
  regions: RegionRecord[];
  alliances: AllianceSeed[];
  wars: WarSeed[];
  /** REVOLT-02: recorded risings (historical_events.json `recorded_risings`). */
  risings?: RecordedRising[];
  exogenous: ExogenousEvent[];
  decision_windows: DecisionWindow[];
  /** EVT-01: story events (docs/spec/STORY_EVENTS_SCHEMA_VI.md), flattened from historical_data/events/story/*.json. */
  story_events?: StoryEvent[];
  story_journals?: StoryJournal[];
  /** LAW-EXT-02 (CG-69): sourced starting extended laws (country → group → value) and dated historical changes. */
  /** POL-02b (CG-75): historical political figures (interest-group leaders) and parties. */
  political?: { figures: { country: string; name: string; born: number; died: number | null; ideology: string; ig: string; role?: string; source?: string }[]; parties: { country: string; name: string; from: number; to: number | null; family: string; source?: string }[] };
  /** MIL-02b (CG-73): historical commanders 1836–1914. */
  /** MIL-SUPPLY-02: sea links of the map that carry no supply and no landings before a year (ice-bound routes). */
  sea_closures?: { id: string; a: string; b: string; until: number }[];
  historical_generals?: { country: string; name: string; born: number; died: number | null; rank: number; traits: string[]; naval: boolean; source?: string }[];
  ext_laws?: { start_1836: Record<string, Record<string, { value: string; source?: string; confidence?: string }>>; changes: { country: string; group: string; value: string; year: number; source?: string; confidence?: string; note?: string }[] };
  structural_rules: Record<string, unknown>[];
  zollverein: { union_leader: string; members_at_start: string[]; historical_accessions: { entity: string; date: string }[] };
  leaders: Record<string, LeaderRecord[]>;
  technologies: TechRecord[];
  company_kinds: CompanyKindRecord[];
  /** TECH-02: Historical Mode earliest adoption years (documented political blocks). */
  tech_adoption_windows?: { country: string; tech: string; earliest: number }[];
  /** IND-01 PM-1: production methods per factory building. */
  production_methods?: Record<string, { id: string; name_vi: string; requires: string[]; inputs: Record<string, number> }[]>;
  /** WW-01b: historical world wars (CG-40). sides[0] is the Allied side (historical winner). */
  world_wars?: { id: string; start: string; end: string; winnerSide: number; sides: { name: string; members: { id: string; name: string; capitalRegion: string; entry: string; exit: string; exitType: string; status: string }[] }[] }[];
  league_of_nations?: { founded: string; dissolved: string; permanent: { entity: string; capitalRegion: string; start: string; end: string }[] };
  /** BLOC-01: Cold War military blocs (Historical Mode). */
  blocs?: { id: string; name_en: string; name_vi: string; camp?: 'west' | 'east'; founded: string; dissolved?: string; members: { capital: string; from: string; to?: string; name: string }[] }[];
  /** BLOC-03: economic blocs and political organisations (membership; the EEC customs union). */
  organisations?: { id: string; name_en: string; name_vi: string; type: string; founded: string; dissolved?: string; members: { capital: string; from: string; to?: string; name: string; customsUnionFrom?: string }[] }[];
  /** WW-01c: Historical Mode unifications and peace settlements. */
  settlements?: { id: string; date: string; actor?: string; war?: string; losers?: string[]; winners?: string[]; snapshot?: string; noPlayerActor?: boolean;
    steps: { type: 'cede' | 'annex_states' | 'new_state' | 'rename' | 'move_capital' | 'restore_snapshot' | 'make_subject' | 'release' | 'claim'; subjectType?: string; regions?: string[]; from?: string; to?: string; capitals?: string[]; key?: string;
      name_en?: string; name_vi?: string; laws?: Record<string, string>; target?: string; snapshot?: string; onlyIfFormedBySettlement?: string }[] }[];
  /** LEAD-01: 20th-century heads of state and effective leaders by capital region (CG-43). */
  leaders_20c?: { capitalRegion: string; name: string; born: string | null; died: string | null; from: string; to: string | null; role: 'head_of_state' | 'effective_leader'; title_vi: string; title_en: string }[];
  /** REGIME-01a: Historical Mode regime changes and state formations (CG-41). */
  regime_changes?: { id: string; date: string; capitalRegion: string; rename: boolean; name_en: string; name_vi: string; type: string; laws: Record<string, string>; independence: string[] | null; independenceRegions?: string[] | null; allies?: string[] }[];
  /** DECOL-01: Historical Mode independence events (CG-37). */
  decolonisation?: { id: string; iso: string; name: string; name_vi: string; power: string; date: string; regions: string[] }[];
  start_techs: Record<string, string[]>;
  historical_changes: { date: string; regions: string[]; to: string; event: string; partial?: boolean }[];
  equivalence: string[][];
  milestones: Milestone[];
  territorial_checkpoints: string[];
  european_powers: string[];
  benchmarks: { entity: string; field: string; date: string; value: number; quality: Quality }[];
  gdp_pc_1836: Record<string, Fact<number>>;
  coverage: {
    entities_total: number; by_tier: Record<string, number>; by_model: Record<string, number>;
    facts_by_quality: Record<Quality, number>; needs_source: string[]; gaps: { entity: string; section: string; note: string }[];
  };
}

/** EVT-01 story event (data; see docs/spec/STORY_EVENTS_SCHEMA_VI.md). Conditions and effects are open records. */
export interface StoryEventOption {
  id: string; label_vi: string; label_en?: string; historical?: boolean; ai_weight?: number;
  ai_modifiers?: { if: Record<string, unknown>; factor: number }[];
  effects: Record<string, unknown>[];
}
export interface StoryEvent {
  id: string; country: string; mode: 'historical' | 'both' | 'sandbox';
  window?: [string, string]; date_historical?: string;
  trigger?: { conditions?: Record<string, unknown>[]; mtth_months?: number; fire_date?: string };
  chain?: { after?: string[]; flag?: string };
  title_vi: string; title_en?: string; text_vi: string; text_en?: string;
  image?: { ref: string; credit?: string; license?: string };
  options: StoryEventOption[];
  sources?: unknown[];
}

/** EVT-01 story journal (V3-style journal entry): progress, complete/fail conditions and outcomes. */
export interface StoryJournal {
  id: string; country: string; mode: 'historical' | 'both' | 'sandbox'; window?: [string, string];
  title_vi: string; title_en?: string; text_vi: string; text_en?: string; image?: { ref: string; credit?: string; license?: string };
  trigger?: { conditions?: Record<string, unknown>[] };
  progress?: { start?: number; max?: number; label_vi?: string; monthly?: { if?: Record<string, unknown>; add: number; once?: boolean; id?: string }[] };
  complete?: Record<string, unknown>[]; fail?: Record<string, unknown>[];
  timeout_months?: number; on_timeout?: 'complete' | 'fail';
  on_complete?: Record<string, unknown>[]; on_fail?: Record<string, unknown>[];
}
