// Economy Engine (shared by both modes): production by sector, national/customs-union markets blended with a
// world market, prices, food security, standard of living, state finance and private investment.
import { navyCapital, shipCostAt } from './fleet';
import { OPENNESS_PER_TARIFF } from './tariffs';
import { routeOpenBonus } from './tradeRoutes';
import { COMPANY_V3 } from './companies';
import { revoltFactor } from './revolts';
import { mobCost, mobGoods } from './mobilization';
import { decreeFactor } from './decrees';
import { consumptionSolCost, consumptionTaxIncome } from './consumptionTax';
import { NEEDS, basketCost, substitute } from './needs';
import { WAVE, forcedOpen } from './greatWave';
import { mod } from '../mods';
import { data } from '../data/db';
import { GOODS, STRATA, S, type Country, type GameState, type Good, type Region, type Building, type MarketGoodStats, type ConstructionFunding, type ConstructionProject } from '../types';
import { clamp, log, newId } from '../core';
import { regionsOf } from '../cache';
import { decideSite, ECONOMY_FLAGS, newSiteOps, siteKey, type SiteOps } from './industry';
import { activeMethod } from './productionMethods';
import { opennessFromTariff, TARIFF_EVIDENCE_1836 } from '../data/tradePolicy1836';
import { armyFactors } from './armyComposition';
import { institutionCostShare } from './institutions';

export const OPENNESS: Record<string, number> = { isolationism: 0.03, protectionism: 0.3, free_trade: 0.7 };
const TARIFF: Record<string, number> = { isolationism: 0.35, protectionism: 0.2, free_trade: 0.04 };
const TERRAIN_AGRI: Record<string, number> = { pl: 1.15, hi: 0.95, mo: 0.65, fo: 0.8, de: 0.45, st: 0.75, ju: 0.75, tu: 0.35, ma: 0.85, sa: 0.8 };
export const LEVEL_WORKERS = 2000;
export const BUILD_COST: Record<Building, number> = {
  plantation: 4e6, mine: 6e6, logging: 3e6, textile_mill: 10e6, ironworks: 14e6, tool_works: 11e6, arms_works: 12e6, luxury_workshop: 8e6, railway: 25e6, university: 6e6,
  clothing_workshop: 8e6, furniture_workshop: 7e6, paper_mill: 9e6, chemical_plant: 14e6, motor_industry: 16e6, power_plant: 20e6, port: 12e6, shipyard: 18e6,
};
/** Factory recipes: annual output per worker and inputs per unit of output. */
/**
 * IND-01 PM-1: the recipe a country's building actually uses: RECIPES' output and output per worker with
 * the input mix of its active production method (systems/productionMethods.ts).
 */
export function recipeFor(c: Pick<Country, 'techs' | 'pm'> | undefined, b: Building) {
  const base = RECIPES[b]; if (!base) return undefined;
  const m = c ? activeMethod(c, b) : null;
  return m ? { ...base, inputs: m.inputs } : base;
}

export const RECIPES: Partial<Record<Building, { out: Good; perWorker: number; inputs: Partial<Record<Good, number>> }>> = {
  // ECON-CAL-02: cotton input 0.21 per unit (was 0.45). With the 1836 baseline techs (steam engines,
  // mechanised spinning) and British physical productivity a mill hand then uses ~820 lb of raw cotton
  // a year: England's 1834-35 use of ~297m lb (CG-23) over 355,373 textile factory hands (CG-24). At
  // base prices raw cotton is ~21% of the value of finished textiles; the 0.45 coefficient matched the
  // cost of yarn (Kennedy 1830, ~44%), not of cloth/clothing, which is what the textiles good is.
  textile_mill: { out: 'textiles', perWorker: 1800, inputs: { cotton: 0.21, coal: 0.01 } },
  // ECON-CAL-03 (CG-25, Kane 1845 / French Commission, Staffordshire 1828-37): per ton of merchant bar
  // iron, ore ~21% and fuel ~37% of cost, labour/management ~38%. Was iron 0.5 + coal 0.4 (90% inputs).
  ironworks: { out: 'steel', perWorker: 1500, inputs: { iron: 0.21, coal: 0.37 } },
  tool_works: { out: 'tools', perWorker: 1700, inputs: { steel: 0.4, timber: 0.15 } },
  arms_works: { out: 'arms', perWorker: 1600, inputs: { steel: 0.35, tools: 0.15 } },
  luxury_workshop: { out: 'luxury', perWorker: 1500, inputs: { cash_crops: 0.3 } },
  // CG72-S1 (CG-72 supply chains; original coefficients: inputs ~30-50% of output value, as above)
  clothing_workshop: { out: 'clothes', perWorker: 1600, inputs: { textiles: 0.45, tools: 0.02 } },
  furniture_workshop: { out: 'furniture', perWorker: 1500, inputs: { timber: 0.35, tools: 0.05 } },
  paper_mill: { out: 'paper', perWorker: 1500, inputs: { timber: 0.3, coal: 0.05 } },
  chemical_plant: { out: 'chemicals', perWorker: 1700, inputs: { coal: 0.3, iron: 0.05 } },
  motor_industry: { out: 'engines', perWorker: 1600, inputs: { steel: 0.35, tools: 0.12 } },
  power_plant: { out: 'electricity', perWorker: 2500, inputs: { coal: 0.4 } },
};
/**
 * CG72-S1: households and industry take up a new good gradually after its enabling invention (30 years to full
 * demand, never before 1836), so the 1836 economy and its calibration are unchanged.
 */
export const eraRamp = (year: number, from: number) => clamp((year - Math.max(1836, from)) / 30, 0, 1);
export const NEW_INDUSTRY_TECH: Partial<Record<Building, string>> = { clothing_workshop: 'sewing_machine', furniture_workshop: 'interchangeable_parts', paper_mill: 'steam_press', chemical_plant: 'chemical_fertilizers', motor_industry: 'bessemer_steel', power_plant: 'electricity' };

/**
 * ECON-CAL-02: how the Maddison-calibrated country productivity factor enters the economy.
 * Productivity is fitted so 1836 GDP matches Maddison per-capita values, so most of the gap between
 * rich and poor economies must show up as value added per unit (prices, quality, skill), not as
 * physical tonnage: before ECON-CAL-02 Britain's mills got ×2.55 physical output from productivity
 * alone and consumed ~2× the whole world cotton crop (CG-23 says ~1/3). Physical elasticity is now
 * small; value elasticity carries the rest, so GDP sensitivity is ~1.0 for every sector.
 */
/** ECON-GROWTH: upper bound of the household wealth index driving consumption (design parameter). */
export const WEALTH_CAP = 12;
/** ECON-CAL-04: income elasticity of household cash-crop demand (Engel; design parameter). */
export const CASH_CROP_INCOME_ELASTICITY = 0.5;

export const PRODUCTIVITY_ELASTICITY = { physical: 0.15, value: 0.85, services: 1.0 } as const;
export const physicalProductivity = (c: Pick<Country, 'productivity'>) => Math.pow(Math.max(0, c.productivity), PRODUCTIVITY_ELASTICITY.physical);
export const valueProductivity = (c: Pick<Country, 'productivity'>) => Math.pow(Math.max(0, c.productivity), PRODUCTIVITY_ELASTICITY.value);
/** DIV-01: effective productivity of a region = owner's national productivity x the region's relative level. */
export const regionProductivity = (c: Pick<Country, 'productivity'>, r: Pick<Region, 'prodRel'>) => ({ productivity: Math.max(0, c.productivity) * (r.prodRel ?? 1) });

// PERF-01: the summed effect per (technology list, key) is cached. Technology lists only grow (push) or are
// replaced, so the array identity plus its length identifies the content; the sum is computed in the same order,
// so results are bit-identical.
const techSumCache = new WeakMap<readonly string[], { n: number; db: unknown; m: Map<string, number> }>();
export function techEffect(c: Country, key: string, r?: Pick<Region, 'literacy'>): number {
  const d = data(); let e = techSumCache.get(c.techs);
  if (!e || e.n !== c.techs.length || e.db !== d) { e = { n: c.techs.length, db: d, m: new Map() }; techSumCache.set(c.techs, e); }
  let s = e.m.get(key);
  if (s === undefined) { s = 0; for (const t of c.techs) { const v = d.tech.get(t)?.effects[key]; if (typeof v === 'number') s += v; } e.m.set(key, s); }
  // Intensity of use depends on the skills where the technology is used: the region's literacy when
  // known (a colony does not run machines with the metropole's schooling), else the country's.
  return INTENSITY_KEYS.has(key) ? s * techUseIntensity(r ? r.literacy : c.stats?.literacy) : s;
}

/**
 * DIV-02: intensity of use. Adoption lags converged across countries but the intensity with which
 * technologies are used did not, and that gap accounts for much of the 19th-20th century income
 * divergence (Comin & Mestieri 2018, "If Technology Has Arrived Everywhere, Why Has Income Diverged?",
 * AEJ: Macroeconomics 10(3)). Production-efficiency effects therefore scale with a use intensity that
 * rises with literacy (skills to run the machines): 1 at literacy >= INTENSITY.fullAt, down to
 * INTENSITY.floor. Leaders (literacy above ~0.6 from the mid-19th century) keep full effects, so their
 * calibration is unchanged. Military, mortality and administrative effects are not scaled here.
 */
export const INTENSITY = { enabled: true, fullAt: 0.6, floor: 0.2 } as const;
const INTENSITY_KEYS = new Set(['factory_efficiency', 'farm_efficiency', 'textile_efficiency', 'mine_efficiency', 'iron_efficiency', 'steel_efficiency', 'arms_efficiency', 'energy_efficiency']);
export function techUseIntensity(literacy: number | undefined): number {
  if (!INTENSITY.enabled) return 1;
  const lit = Number.isFinite(literacy) ? (literacy as number) : 0;
  return Math.min(1, Math.max(INTENSITY.floor, lit / INTENSITY.fullAt));
}
export function hasTech(c: Country, id: string) { return c.techs.includes(id); }

/**
 * MARKET-01: the country that owns a market (V3 market owner). A national market is owned by its country; a common
 * market (customs union) by the union's leader while it is alive and a member, else by its first living member.
 * The owner's trade law and per-good tariffs govern the whole common market.
 */
export function marketOwner(st: GameState, marketId: string): string | null {
  if (st.countries[marketId]) return marketId;
  const u = st.treaties.find((t) => t.id === marketId && t.type === 'customs_union'); if (!u) return null;
  if (u.leader && u.members.includes(u.leader) && st.countries[u.leader]?.alive) return u.leader;
  return u.members.find((m) => st.countries[m]?.alive) ?? null;
}
/**
 * MARKET-02b (owner rule 2026-11-30): the market follows the subject's level of autonomy (SUBJECT_TYPES.autonomy).
 * Level 0 (puppet, vassal, colony, princely state) and level 1 (chartered company, dominion, autonomous vassal) trade
 * inside the overlord's market; level 2 (protectorate, tributary) keeps its own. A personal union is a separate crown
 * and keeps its own market. Kept as a list here (economy.ts must not import subjects.ts); a test checks it against
 * SUBJECT_TYPES.
 */
export const MARKET_SUBJECTS: ReadonlySet<string> = new Set(['puppet', 'vassal', 'colony', 'princely_state', 'chartered_company', 'dominion', 'autonomous_vassal']);
/** CAL-COTTON-02: market access of subjects' plantations: base + per unit of the region's rail coverage. The Berar and
 * Deccan cotton boom historically came with the railways of the 1850s-60s, not before. Design values. */
export const SUBJECT_ACCESS = { base: 0.05, rail: 0.5 };
export const joinsOverlordMarket = (c: Country) => !!c.overlord && MARKET_SUBJECTS.has(c.subjectType ?? '');
/**
 * The market a country trades in. Its own customs union first; otherwise up the chain of market subjects (a princely
 * state of the East India Company trades in the British market) to the top, whose customs union or own market it is.
 */
export function marketOf(st: GameState, c: Country): string {
  if (c.customsUnion) return c.customsUnion;
  let x = c;
  for (let i = 0; i < 8 && joinsOverlordMarket(x); i++) { const o = st.countries[x.overlord!]; if (!o?.alive) break; x = o; if (x.customsUnion) return x.customsUnion; }
  return x.id;
}
/** The chain from a country up to its market's top country (itself first), for the UI's market tiers. */
export function marketChain(st: GameState, c: Country): string[] {
  const out = [c.id]; let x = c;
  for (let i = 0; i < 8 && !x.customsUnion && joinsOverlordMarket(x); i++) { const o = st.countries[x.overlord!]; if (!o?.alive) break; x = o; out.push(x.id); }
  return out;
}

export function openness(c: Country, coastal: boolean): number {
  let o = OPENNESS[c.laws.trade] ?? 0.3;
  o *= 1 + 0.3 * techEffect(c, 'trade_capacity') + 0.2 * (hasTech(c, 'railways') ? 1 : 0) + mod(c, 'trade');
  o *= (1 - (c.embargoed ?? 0)) * (1 - (c.blockaded ?? 0)); // DECOL-03 embargoes, FLEET-03 blockades
  if (!coastal) o *= 0.6;
  return clamp(o, 0.01, 0.92);
}

/**
 * ECON-CAL-01b: import openness of a market for one good. Starts from the trade-law base, replaced by
 * the 1836 tariff evidence for that market/good when it exists — part of the shared 1836 starting
 * world, so it applies in both modes — but only while the market leader keeps the trade law it had
 * at the start (once the law changes, the law governs again),
 * then applies the same technology and coastal access factors as `openness`.
 */
export function goodOpenness(_st: GameState, marketId: string, leader: Country, coastal: boolean, good: Good): number {
  let base = OPENNESS[leader.laws.trade] ?? 0.3;
  const startLaw = data().entity.get(leader.id)?.laws?.value.trade;
  const ev = startLaw !== undefined && leader.laws.trade === startLaw ? TARIFF_EVIDENCE_1836[marketId]?.[good] : undefined;
  if (ev) base = opennessFromTariff(ev.tariff);
  const gt = leader.goodTariffs?.[good]; if (gt) base = clamp(base - OPENNESS_PER_TARIFF * gt, 0.03, 0.9); // TARIFF-02 (player's tariff on this good)
  let o = base * (1 + 0.3 * techEffect(leader, 'trade_capacity') + 0.2 * (hasTech(leader, 'railways') ? 1 : 0) + mod(leader, 'trade')) * (1 - (leader.embargoed ?? 0)) * (1 - (leader.blockaded ?? 0));
  if (!coastal) o *= 0.6;
  if (forcedOpen(_st, leader)) o = Math.max(o, WAVE.openFloor); // WAVE-01: opened by a show of force
  return clamp(o, 0.01, 0.92);
}

interface RegionCalc {
  supply: Record<Good, number>;
  demand: Record<Good, number>;
  services: number;
  inputsNeed: Record<Good, number>;
  factoryOut: Record<Good, number>;
  factoryInputs: Partial<Record<Good, Partial<Record<Good, number>>>>;
  factoryWorkersByGood: Partial<Record<Good, number>>;
  marketId: string;
  employment: number[];
  grainLocal: number;
  grainNeed: number;
  /** IND-02a: what each building site produced, consumed and employed this month. */
  sites: SiteCalc[];
}
interface SiteCalc { b: Building; outputs: Partial<Record<Good, number>>; inputs: Partial<Record<Good, number>>; workers: number; stratum: number; plannedFactoryOut?: number }

/**
 * ECON-CAL-01b cottage industry (PROJECT DESIGN, not historical data): artisans keep the base product
 * mix 55/25/20 (textiles/tools/luxury) at base prices; the mix tilts toward better-priced goods
 * (weights × price²) and total marketed output falls when their goods are cheap (value-weighted price
 * index, floor 0.5): unprofitable hours go to own use rather than to an unsold glut. Price 1 for every
 * good reproduces the former fixed mix exactly.
 */
/**
 * ECON-CAL-03: share of household fuel that can be coal. Before this every person on earth demanded
 * coal for heating, so Qing alone (602) out-demanded the whole world's mines (762) and coal was
 * "short" almost everywhere. In the 1830s household coal was burned where it was mined or cheaply
 * carried: coalfields, railways, and coasts of coal-mining countries (London's sea-coal from the
 * Tyne, CG-25 McCulloch). Elsewhere wood, charcoal and dung dominated. PROJECT ASSUMPTION (shares).
 */
export function householdCoalAccess(r: Pick<Region, 'res' | 'buildings' | 'coastal'>, ownerMinesCoal: boolean): number {
  if (r.res.includes('coal')) return 1;
  if (r.buildings.railway > 0) return 0.7;
  if (ownerMinesCoal) return r.coastal ? 0.5 : 0.15;
  return 0.03;
}

/**
 * CAL-COTTON-01: raw cotton used per unit of cottage (hand-loom) textiles. Before this, only mills consumed cotton,
 * so India's crop (the Company and princely states, inside the British market since MARKET-02) all went to British
 * mills, while historically most of it fed India's own hand-loom weavers and Britain bought ~4/5 of its raw cotton
 * from the United States. Design value, fitted to the CG-22/23 targets (see tests/cotton-calibration.test.ts).
 */
// Cotton-growing regions ('cott' resource: India, China, Egypt, Brazil...) spin and weave mostly their own cotton;
// elsewhere homespun is mostly wool and linen. Fit (historical 1836, month 3): world cotton use ≈ world crop
// (890 vs 886 M lb), British mills take ~77 % of their cotton from imports (USA first), India ~23 %.
export const HANDLOOM = { cotton: 0.004, cottonBelt: 0.07 };
export const COTTAGE_BASE_MIX = { textiles: 0.7, tools: 0.1, luxury: 0.2 } as const;
export function cottageOutput(prices: Record<Good, number> | undefined): { textiles: number; tools: number; luxury: number } {
  const p = (g: 'textiles' | 'tools' | 'luxury') => { const v = prices?.[g]; return Number.isFinite(v) && (v as number) > 0 ? (v as number) : 1; };
  const w = { textiles: COTTAGE_BASE_MIX.textiles * p('textiles') ** 2, tools: COTTAGE_BASE_MIX.tools * p('tools') ** 2, luxury: COTTAGE_BASE_MIX.luxury * p('luxury') ** 2 };
  const wsum = w.textiles + w.tools + w.luxury;
  const index = COTTAGE_BASE_MIX.textiles * p('textiles') + COTTAGE_BASE_MIX.tools * p('tools') + COTTAGE_BASE_MIX.luxury * p('luxury');
  const volume = clamp(index, 0.5, 1);
  return { textiles: (volume * w.textiles) / wsum, tools: (volume * w.tools) / wsum, luxury: (volume * w.luxury) / wsum };
}

/** Utilization of a site decided last month (1 when the site has no operating record yet). */
function siteUtil(st: GameState, regionId: string, b: Building): number {
  if (!ECONOMY_FLAGS.siteOperations) return 1;
  const ops = st.industry?.[siteKey(regionId, b)];
  return ops ? ops.util : 1;
}
interface MarketAggregate { s: Record<Good, number>; dm: Record<Good, number>; open: Record<Good, number>; members: string[] }
interface MarketClearing {
  world: Record<Good, { surplus: number; deficit: number }>;
  short: Record<string, Record<Good, number>>;
  imports: Record<string, Record<Good, number>>;
  /** ECON-01a: world imports are sourced pro rata from markets offering a surplus. */
  exports: Record<string, Record<Good, number>>;
}

const zero = () => Object.fromEntries(GOODS.map((g) => [g, 0])) as Record<Good, number>;

/**
 * ECON-03a (PROJECT DESIGN): share of a market's deficit (or surplus) that can be traded through the
 * world market at a given import openness. Tariffs make imports dearer; they do not physically block
 * most of the goods. The former rule traded exactly `openness × deficit`, so a market wholly dependent
 * on imported raw material (Britain and raw cotton: ≈61% from the USA in 1836, CG-22) could never be
 * supplied. Saturating at TRADE_FULL_ACCESS: free-trade markets clear fully, a 20% protective
 * tariff (openness ≈0.31) clears ≈62%, isolation (≈0.03) ≈6%.
 */
/**
 * PRICE-01: supply and demand set prices. Local price index = (demand / available)^local, clamped; world price =
 * (world deficit / world surplus)^world, clamped. A glut makes a good cheap, a shortage dear.
 */
/**
 * ECON-FREIGHT-01: freight and handling between markets as a share of the world price, by bulk (design values), for
 * 1836–1850, then falling with steamships and railways to 30 % of it by 1913 and 15 % by 1960 (O'Rourke & Williamson,
 * Globalization and History, 1999, ch. 3: the Liverpool–Chicago wheat price gap was 58 % in 1870 and 16 % in 1913).
 * An importing market pays the world price × (1 + freight), an exporting one receives it ÷ (1 + freight), and the
 * price never moves past the local one (no trade pays across a smaller gap).
 */
export const FREIGHT: Partial<Record<Good, number>> = { grain: 0.45, coal: 0.6, timber: 0.6, iron: 0.3, steel: 0.25, cotton: 0.15, cash_crops: 0.15, chemicals: 0.15, paper: 0.15, furniture: 0.2, engines: 0.1, tools: 0.08, arms: 0.08, textiles: 0.06, clothes: 0.05, luxury: 0.03, opium: 0.02, electricity: 0 };
export function freightRate(good: Good, year: number): number {
  const f = FREIGHT[good] ?? 0.1;
  const k = year <= 1850 ? 1 : year <= 1913 ? 1 - 0.7 * (year - 1850) / 63 : year <= 1960 ? 0.3 - 0.15 * (year - 1913) / 47 : 0.15;
  return f * k;
}
export const landedPrice = (local: number, world: number, freight: number) => (local >= world ? Math.min(local, world * (1 + freight)) : Math.max(local, world / (1 + freight)));
/** FAMINE-01: a poor wage that buys `none` times the food need cannot replace a lost crop at all; `full` replaces it
 * (design values; measured in 1837: London 4.4, Dublin 2.8, Posen 2.0, Qing 1.2 — the model's wages run high, so the
 * scale is set above 1: Irish cottiers could barely buy food at all). */
export const FAMINE_ENTITLEMENT = { none: 1.5, full: 6 };
/**
 * AGRI-02: diminishing returns to farm labour on fixed land (Ricardo / Malthus). Output per region grows with farm
 * workers to the power LAND_ELASTICITY relative to the start; land-share elasticity ~0.4 is the usual order for
 * pre-industrial agriculture (design value). Before this, food output rose one-for-one with population and the
 * world surplus doubled in ten years.
 */
export const LAND_ELASTICITY = 0.6;
export const landLimit = (workers: number, w0: number | undefined) => (w0 && w0 > 0 && workers > 0 ? Math.pow(workers / w0, LAND_ELASTICITY - 1) : 1);
export const PRICE_CURVE = { local: 0.6, localMin: 0.25, localMax: 3, world: 0.3, worldMin: 0.5, worldMax: 2.5 };
export const localPriceIndex = (demand: number, available: number) => clamp(Math.pow((demand + 1) / (available + 1), PRICE_CURVE.local), PRICE_CURVE.localMin, PRICE_CURVE.localMax);
/**
 * ECON-DEPTH-01: `depth` (a share of world demand) is added to both sides, so an imbalance that is small next to the
 * whole world's consumption moves the world price little. Without it, a world with almost no deficit markets put a
 * good on its price floor whatever the size of the surplus (grain sat at 0.50 from 1841 with a 3 % world surplus).
 */
export const WORLD_DEPTH = 0.05;
export const worldPriceIndex = (deficit: number, surplus: number, depth = 0) => clamp(Math.pow((deficit + 1 + depth) / (surplus + 1 + depth), PRICE_CURVE.world), PRICE_CURVE.worldMin, PRICE_CURVE.worldMax);
/** CO-4: company throughput bonus on owned sites = base + prosperity × max(0, company prosperity) (design values, V3 reference). */
export const COMPANY_THROUGHPUT = { base: 0.05, prosperity: 0.1 } as const;
export const TRADE_FULL_ACCESS = 0.5;
export const tradeShare = (open: number) => (Number.isFinite(open) ? clamp(open / TRADE_FULL_ACCESS, 0, 1) : 0);
// Primary factories compete in the same market-clearing stage; downstream stages only
// see realized upstream output. This avoids both phantom intermediate goods and arbitrary
// textile-vs-steel priority when primary factories share scarce inputs such as coal.
const FACTORY_PRODUCTION_STAGES: Good[][] = [
  ['textiles', 'steel', 'luxury', 'paper', 'chemicals', 'electricity'],
  ['tools'],
  ['arms', 'clothes', 'furniture', 'engines'],
];

/** TREATY-TRADE-01: a trade link between two markets from a treaty; `share` of what is left unsold on one side and
 * still missing on the other moves across after the pooled world trade. */
export interface TreatyLink { a: string; b: string; share: number }
/** Design values: share moved by a treaty with a trade-privilege article, and by a most-favoured-nation clause. */
export const TREATY_TRADE = { trade_privilege: 0.5, most_favoured_nation: 0.3 } as const;

/** Treaty trade links between distinct markets, in a stable order (pacts with trade articles, in force). */
export function treatyLinks(st: GameState): TreatyLink[] {
  const out = new Map<string, TreatyLink>();
  for (const p of st.pacts ?? []) {
    if (p.until <= st.tick) continue;
    const share = Math.max(0, ...p.articles.map((ar) => (ar.type === 'trade_privilege' ? TREATY_TRADE.trade_privilege : ar.type === 'most_favoured_nation' ? TREATY_TRADE.most_favoured_nation : 0)));
    if (share <= 0) continue;
    const A = st.countries[p.a], B = st.countries[p.b]; if (!A?.alive || !B?.alive) continue;
    const a = marketOf(st, A), b = marketOf(st, B); if (a === b) continue;
    const k = a < b ? `${a}|${b}` : `${b}|${a}`; const cur = out.get(k);
    if (!cur || share > cur.share) out.set(k, { a: a < b ? a : b, b: a < b ? b : a, share });
  }
  return [...out.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([, v]) => v);
}

function clearMarkets(markets: Record<string, MarketAggregate>, marketIds: string[], links: TreatyLink[] = []): MarketClearing {
  const world = Object.fromEntries(GOODS.map((g) => [g, { surplus: 0, deficit: 0 }])) as MarketClearing['world'];
  for (const id of marketIds) {
    const market = markets[id];
    for (const good of GOODS) {
      const difference = market.s[good] - market.dm[good];
      if (difference > 0) world[good].surplus += difference * tradeShare(market.open[good]);
      else world[good].deficit += -difference * tradeShare(market.open[good]);
    }
  }

  const short: MarketClearing['short'] = {};
  const imports: MarketClearing['imports'] = {};
  for (const id of marketIds) {
    const market = markets[id];
    const marketShort = zero();
    const marketImports = zero();
    for (const good of GOODS) {
      const balance = world[good];
      const importAvailability = balance.deficit > 0 ? clamp(balance.surplus / balance.deficit, 0, 1) : 1;
      const deficit = Math.max(0, market.dm[good] - market.s[good]);
      const imported = deficit * tradeShare(market.open[good]) * importAvailability;
      const available = market.s[good] + imported;
      marketImports[good] = imported;
      marketShort[good] = market.dm[good] > 0 ? clamp(1 - available / market.dm[good], 0, 1) : 0;
    }
    short[id] = marketShort;
    imports[id] = marketImports;
  }
  // ECON-01a: close the material ledger. Total imports of a good equal min(world deficit, world
  // surplus); each surplus market exports its offered share (surplus × openness) of that total.
  const exports: MarketClearing['exports'] = {};
  for (const id of marketIds) exports[id] = zero();
  for (const good of GOODS) {
    let totalImports = 0;
    for (const id of marketIds) totalImports += imports[id][good];
    const offered = world[good].surplus;
    if (totalImports <= 0 || offered <= 0) continue;
    for (const id of marketIds) {
      const market = markets[id];
      const offer = Math.max(0, market.s[good] - market.dm[good]) * tradeShare(market.open[good]);
      if (offer > 0) exports[id][good] = totalImports * (offer / offered);
    }
  }
  // TREATY-TRADE-01: after the pooled trade, treaty partners sell each other part of what is still unsold / missing.
  for (const L of links) {
    const A = markets[L.a], B = markets[L.b]; if (!A || !B) continue;
    for (const good of GOODS) {
      for (const [x, y, X, Y] of [[L.a, L.b, A, B], [L.b, L.a, B, A]] as const) {
        const unsold = Math.max(0, X.s[good] - X.dm[good]) - exports[x][good];
        const missing = Math.max(0, Y.dm[good] - Y.s[good]) - imports[y][good];
        if (unsold <= 0 || missing <= 0) continue;
        const q = L.share * Math.min(unsold, missing);
        exports[x][good] += q; imports[y][good] += q;
        short[y][good] = Y.dm[good] > 0 ? clamp(1 - (Y.s[good] + imports[y][good]) / Y.dm[good], 0, 1) : 0;
      }
    }
  }
  return { world, short, imports, exports };
}

export function computeEconomy(st: GameState, calibrate = false, iter = 0, foodProbe?: (r: Region, local: number, need: number) => void): void {
  const d = data();
  const regionsBy: Record<string, Region[]> = {};
  for (const r of st.regions) (regionsBy[r.owner] ??= []).push(r);
  const calc: RegionCalc[] = new Array(st.regions.length);
  const markets: Record<string, MarketAggregate> = {};

  // ECON-CAL-03: countries with working coal mines (household coal reaches their coasts and railways).
  const coalProducers = new Set<string>();
  for (const r of st.regions) if (r.buildings.mine > 0 && r.res.includes('coal')) coalProducers.add(r.owner);
  // CO-4 (V3 companies): sites a company owns produce more (throughput: output and inputs together), more when the
  // company prospers. Built once per month from the companies' site lists.
  const coBonus = new Map<string, number>();
  for (const co of Object.values(st.companies ?? {})) for (const site of co.sites) coBonus.set(site, 1 + COMPANY_THROUGHPUT.base + COMPANY_THROUGHPUT.prosperity * clamp(co.prosperity, 0, 1));
  // CO-5: headquarters regions, and country-wide bonuses for the building types of prosperous companies' kinds.
  const hqRegions = new Set<string>(); const kindB = new Set<string>();
  const kinds = new Map(d.db.company_kinds.map((k) => [k.id, k.buildings]));
  for (const co of Object.values(st.companies ?? {})) {
    hqRegions.add(co.hq);
    if (co.prosperity >= COMPANY_V3.kindBonusAt) for (const b of kinds.get(co.kind) ?? []) kindB.add(`${co.home}|${b}`);
  }
  const cob = (regionId: string, b: Building, owner?: string) => (coBonus.get(siteKey(regionId, b)) ?? 1) * (hqRegions.has(regionId) ? 1 + COMPANY_V3.hqBonus : 1) * (owner && kindB.has(`${owner}|${b}`) ? 1 + COMPANY_V3.kindBonus : 1);
  // ---- 1. physical production and demand per region
  for (let i = 0; i < st.regions.length; i++) {
    const r = st.regions[i]; const c = st.countries[r.owner]; if (!c) continue;
    const rp = regionProductivity(c, r); const A = physicalProductivity(rp); const Am = A;
    const LF = r.pop * 0.45;
    const sh = r.strata;
    const rail = railCoverage(r);
    const infra = (1 + 0.05 * rail + PORT.infra * Math.min(PORT.max, r.buildings.port ?? 0)) * (1 + decreeFactor(st, r, 'infra')); // AUTH-01 road maintenance; CG72-S2 port
    const occupied = (r.controller !== r.owner ? 0.7 : 1) * revoltFactor(st, r.id); // REVOLT-01: a rising cuts output
    const dev = 1 - r.devastation;
    const blight = r.blight && r.blight.until > st.tick ? 1 - r.blight.severity : 1;
    const supply = zero(), demand = zero(), inputsNeed = zero(), factoryOut = zero();
    const factoryInputs: RegionCalc['factoryInputs'] = {};
    const factoryWorkersByGood: RegionCalc['factoryWorkersByGood'] = {};
    const employment = new Array(STRATA.length).fill(0);
    // agriculture
    const terr = TERRAIN_AGRI[r.terrain] ?? 0.8;
    const agriWorkers = LF * (sh[S.peasants] + 0.3 * sh[S.laborers]);
    employment[S.peasants] = LF * sh[S.peasants];
    employment[S.laborers] = LF * sh[S.laborers] * 0.3;
    employment[S.slaves] = LF * sh[S.slaves];
    const agriK = (r.agriK ?? 1) * landLimit(agriWorkers, r.agriW0); // AGRI-01, AGRI-02
    const grain = agriK * agriWorkers * 650 * terr * (1 + (r.res.includes('grain') ? 0.15 : 0) + (r.res.includes('live') ? 0.05 : 0)) * (1 + techEffect(c, 'farm_efficiency', r)) * infra * A * dev * blight * occupied * (1 + decreeFactor(st, r, 'farm'));
    supply.grain += grain;
    // plantations
    const sites: SiteCalc[] = [];
    const plantCap = r.buildings.plantation * LEVEL_WORKERS * siteUtil(st, r.id, 'plantation');
    const plantWorkers = Math.min(plantCap, LF * (sh[S.slaves] + 0.25 * sh[S.laborers]));
    const plantSlaveWorkers = Math.min(plantWorkers, LF * sh[S.slaves]);
    const plantLaborerWorkers = Math.max(0, plantWorkers - plantSlaveWorkers);
    employment[S.laborers] += Math.min(plantLaborerWorkers, Math.max(0, LF * sh[S.laborers] - employment[S.laborers]));
    if (plantWorkers > 0) {
      const kinds: Good[] = []; if (r.res.includes('cott')) kinds.push('cotton'); if (r.res.includes('opium')) kinds.push('opium'); if (r.res.includes('cash')) kinds.push('cash_crops');
      if (!kinds.length) kinds.push('cash_crops');
      const outputs: Partial<Record<Good, number>> = {};
      for (const k of kinds) { const q = (plantWorkers * 900 * A * infra * dev * occupied * (1 + decreeFactor(st, r, 'farm')) * cob(r.id, 'plantation', r.owner)) / kinds.length; supply[k] += q; outputs[k] = (outputs[k] ?? 0) + q; }
      sites.push({ b: 'plantation', outputs, inputs: {}, workers: plantWorkers, stratum: plantSlaveWorkers >= plantLaborerWorkers ? S.slaves : S.laborers });
    }
    // slaves outside plantations work the fields
    const slaveGrain = agriK * Math.max(0, LF * sh[S.slaves] - plantWorkers) * 500 * terr * A * dev;
    supply.grain += slaveGrain;
    // mines and logging
    const laborAvailable = Math.max(0, LF * sh[S.laborers] - employment[S.laborers]);
    const mineWorkers = Math.min(r.buildings.mine * LEVEL_WORKERS * siteUtil(st, r.id, 'mine'), laborAvailable * 0.6);
    employment[S.laborers] += mineWorkers;
    if (mineWorkers > 0) {
      const kinds: Good[] = []; if (r.res.includes('coal')) kinds.push('coal'); if (r.res.includes('iron')) kinds.push('iron'); if (r.res.includes('gold') || r.res.includes('silv')) kinds.push('luxury');
      if (!kinds.length) kinds.push('iron');
      const outputs: Partial<Record<Good, number>> = {};
      for (const k of kinds) { const q = (mineWorkers * 900 * (1 + techEffect(c, 'mine_efficiency', r)) * A * infra * dev * occupied * (1 + decreeFactor(st, r, 'extraction')) * cob(r.id, 'mine', r.owner)) / kinds.length; supply[k] += q; outputs[k] = (outputs[k] ?? 0) + q; }
      sites.push({ b: 'mine', outputs, inputs: {}, workers: mineWorkers, stratum: S.laborers });
    }
    const logWorkers = Math.min(r.buildings.logging * LEVEL_WORKERS * siteUtil(st, r.id, 'logging'), Math.max(0, LF * sh[S.laborers] - employment[S.laborers]));
    employment[S.laborers] += logWorkers;
    const loggedTimber = logWorkers * 900 * A * dev * occupied * (1 + decreeFactor(st, r, 'extraction')) * cob(r.id, 'logging', r.owner);
    supply.timber += loggedTimber + LF * sh[S.peasants] * 15 * A; // farm-side timber
    if (logWorkers > 0) sites.push({ b: 'logging', outputs: { timber: loggedTimber }, inputs: {}, workers: logWorkers, stratum: S.laborers });
    // Factories compete for the same worker pool. Allocate scarce workers proportionally
    // across requested factory jobs instead of giving the first RECIPES entry priority.
    const factoryBuildings = Object.keys(RECIPES) as Building[];
    const requestedFactoryWorkers = factoryBuildings.reduce(
      (total, b) => total + Math.max(0, r.buildings[b]) * LEVEL_WORKERS,
      0,
    );
    const availableFactoryWorkers = Math.max(0, LF * sh[S.workers]);
    const factoryStaffing = requestedFactoryWorkers > 0
      ? clamp(availableFactoryWorkers / requestedFactoryWorkers, 0, 1)
      : 0;
    let factoryWorkersEmployed = 0;
    const facEff = 1 + techEffect(c, 'factory_efficiency', r);
    for (const b of factoryBuildings) {
      const rec = recipeFor(c, b)!;
      const w = Math.max(0, r.buildings[b]) * LEVEL_WORKERS * factoryStaffing * siteUtil(st, r.id, b);
      factoryWorkersEmployed += w;
      if (w <= 0) continue;
      const eff = facEff * (1 + (b === 'textile_mill' ? techEffect(c, 'textile_efficiency', r) : b === 'ironworks' ? techEffect(c, 'iron_efficiency', r) + techEffect(c, 'steel_efficiency', r) : b === 'arms_works' ? techEffect(c, 'arms_efficiency', r) : 0));
      const out = w * rec.perWorker * eff * Am * infra * dev * occupied * (1 + decreeFactor(st, r, 'factory')) * cob(r.id, b, r.owner);
      factoryOut[rec.out] += out;
      factoryWorkersByGood[rec.out] = (factoryWorkersByGood[rec.out] ?? 0) + w;
      const recipeInputs = (factoryInputs[rec.out] ??= {});
      const siteInputs: Partial<Record<Good, number>> = {};
      for (const [g, q] of Object.entries(rec.inputs)) {
        const input = g as Good;
        const amount = out * (q as number);
        recipeInputs[input] = (recipeInputs[input] ?? 0) + amount;
        siteInputs[input] = amount;
      }
      // Planned figures; scaled by realized input availability after the production stages.
      sites.push({ b, outputs: { [rec.out]: out }, inputs: siteInputs, workers: w, stratum: S.workers, plannedFactoryOut: out });
    }
    employment[S.workers] = factoryWorkersEmployed;
    // artisans (cottage industry)
    const artWorkers = LF * sh[S.artisans];
    employment[S.artisans] = artWorkers;
    const art = artWorkers * 700 * Am * dev * occupied;
    // ECON-CAL-01b: cottage industry responds to last month's local prices instead of a fixed mix.
    const cottage = cottageOutput(st.marketPrices[marketOf(st, c)]);
    supply.textiles += art * cottage.textiles; supply.tools += art * cottage.tools; supply.luxury += art * cottage.luxury;
    demand.cotton += art * cottage.textiles * (r.res.includes('cott') ? HANDLOOM.cottonBelt : HANDLOOM.cotton); // CAL-COTTON-01: hand spinning and weaving use raw cotton too
    // services
    const svc = LF * (sh[S.middle] + sh[S.capitalists] + sh[S.aristocrats] + sh[S.clergy]) * 1600 * infra * occupied;
    // demand
    // Last month's wages feed next month's household purchasing power.
    const oldEmployment = r.employment ?? [];
    const oldWages = r.wages ?? [];
    let wageMass = 0, wageWorkers = 0;
    for (let si = 0; si < STRATA.length; si++) {
      const workers = Math.max(0, oldEmployment[si] ?? 0);
      wageMass += workers * Math.max(0, oldWages[si] ?? 0);
      wageWorkers += workers;
    }
    const previousAverageWage = wageWorkers > 0 ? wageMass / wageWorkers : 0;
    const wagePower = clamp(previousAverageWage / 50, 0.5, 2);
    const outputWealth = Math.max(0.3, (r.output > 0 ? (r.output * 12) / Math.max(1, r.pop) : 600 * regionProductivity(c, r).productivity) / 600);
    // ECON-GROWTH: the cap was 3, which Britain already reached in 1836, so rising income never raised
    // consumption and growth stalled in gluts. 12 leaves room for the whole 1836-2026 range.
    const wealth = clamp(outputWealth * (0.85 + wagePower * 0.15), 0.3, WEALTH_CAP);
    const grainNeed = r.pop * 200 * (1 + 0.25 * Math.log(wealth));
    demand.grain += grainNeed;
    // NEEDS-01: household textiles go through the clothing need below
    // ECON-CAL-04 (Engel): colonial goods (tea, coffee, sugar, tobacco) are income-inelastic; linear
    // demand made rich markets absorb ever more and drove a worldwide plantation boom.
    // Base-year calibration: 2.4 per person (was 6) so the 1836 market roughly clears at base prices,
    // as every base price index = 1 assumes; at 6 it opened 62% short and drove a plantation boom.
    const hh: Partial<Record<Good, number>> = {}; // NEEDS-01: household units of substitutable needs, re-split by price below
    hh.cash_crops = r.pop * 2.4 * Math.pow(wealth, CASH_CROP_INCOME_ELASTICITY);
    hh.luxury = r.pop * (sh[S.aristocrats] + sh[S.capitalists] + sh[S.middle] * 0.4) * 160 * wealth;
    demand.tools += agriWorkers * 2 + (LF * sh[S.workers]) * 8 + mineWorkers * 6;
    demand.coal += r.pop * 1.5 * wealth * householdCoalAccess(r, coalProducers.has(r.owner));
    hh.opium = r.pop * (c.id === 'QNG' ? 0.6 : 0.03);
    // CG72-S1: the new industries' goods (gradual uptake after each invention; see eraRamp)
    const yr = st.date.y; const upper = sh[S.aristocrats] + sh[S.capitalists] + sh[S.middle];
    hh.clothes = r.pop * 1.5 * Math.pow(wealth, 0.9) * eraRamp(yr, 1850);
    hh.furniture = r.pop * (1 + 6 * upper) * Math.pow(wealth, 1) * eraRamp(yr, 1853);
    // NEEDS-01: within each need, goods substitute by last month's local prices (units kept; base prices → unchanged)
    hh.textiles = r.pop * 12 * Math.pow(wealth, 0.8);
    const lastPrices = st.marketPrices[marketOf(st, c)];
    for (const n of NEEDS) {
      if (n.goods.length < 2) continue;
      const base: Partial<Record<Good, number>> = {}; for (const g of n.goods) base[g] = hh[g] ?? 0;
      const sub = substitute(base, lastPrices, n.sigma);
      for (const g of n.goods) demand[g] += sub[g] ?? 0;
    }
    demand.paper += r.pop * (0.1 + 0.6 * r.literacy) * Math.pow(wealth, 0.8) * eraRamp(yr, 1836);
    demand.chemicals += (agriWorkers * 0.4 + LF * sh[S.workers] * 1.2) * eraRamp(yr, 1850);
    demand.engines += (LF * sh[S.workers] * 1.5 + r.buildings.railway * 300) * eraRamp(yr, 1860);
    demand.electricity += r.pop * (upper + sh[S.workers]) * 2 * wealth * eraRamp(yr, 1882);
    const marketId = marketOf(st, c);
    calc[i] = { supply, demand, services: svc, inputsNeed, factoryOut, factoryInputs, factoryWorkersByGood, marketId, employment, grainLocal: grain + slaveGrain, grainNeed, sites };
    foodProbe?.(r, grain + slaveGrain, grainNeed);
    const mk = marketId;
    const m = (markets[mk] ??= { s: zero(), dm: zero(), open: zero(), members: [] });
    for (const g of GOODS) { m.s[g] += supply[g]; m.dm[g] += demand[g]; }
    if (!m.members.includes(c.id)) m.members.push(c.id);
  }
  // military demand
  for (const c of Object.values(st.countries)) {
    if (!c.alive) continue;
    const m = markets[marketOf(st, c)]; if (!m) continue;
    const atWar = st.wars.some((w) => w.attackers.members.includes(c.id) || w.defenders.members.includes(c.id));
    m.dm.arms += c.army.manpower * 15 * (atWar ? 3 : 1);
    if (c.mobOptions) for (const [g, q] of Object.entries(mobGoods(c))) m.dm[g as Good] += q ?? 0; // MIL-05 options
    m.dm.steel += navyCapital(c, st.date.y) * 1500;
  }
  // ---- 2. markets: local clearing blended with a world market
  const mIds = Object.keys(markets);
  const links = treatyLinks(st); // TREATY-TRADE-01
  const routeBonus = routeOpenBonus(st, (c) => marketOf(st, c)); // TRADE-01 (empty unless the player opened routes)
  for (const id of mIds) {
    const m = markets[id];
    const leader = st.countries[marketOwner(st, id) ?? ''] ?? st.countries[m.members[0]]; // MARKET-01: the union leader's policy
    const coastal = st.regions.some((r) => m.members.includes(r.owner) && r.coastal);
    const rb = routeBonus.get(id);
    for (const g of GOODS) m.open[g] = rb?.[g] ? Math.min(0.92, goodOpenness(st, id, leader, coastal, g) + rb[g]!) : goodOpenness(st, id, leader, coastal, g);
  }
  // Preserve the demand ledger separately from the active stage. Only the current stage's
  // requested inputs participate in its clearing snapshot; downstream factories must not
  // pre-empt steel/tools before upstream output has been realized.
  const baseDemand: Record<string, Record<Good, number>> = {};
  const requestedFactoryDemand: Record<string, Record<Good, number>> = {};
  for (const id of mIds) {
    baseDemand[id] = { ...markets[id].dm };
    requestedFactoryDemand[id] = zero();
  }
  for (const k of calc) {
    if (!k) continue;
    for (const outputGood of GOODS) {
      const recipeInputs = k.factoryInputs[outputGood];
      if (!recipeInputs) continue;
      for (const [input, amount] of Object.entries(recipeInputs)) {
        requestedFactoryDemand[k.marketId][input as Good] += amount ?? 0;
      }
    }
  }

  // IND-02a: planned factory output per region and good, to derive each site's realized share.
  const plannedFactoryTotals = calc.map((k) => (k ? { ...k.factoryOut } : null));
  // Resolve factories in dependency stages. All factories in one stage share the same
  // market-clearing snapshot. After the snapshot, replace that stage's planned input demand
  // with actual consumption so later stages do not reserve inputs that were never consumed.
  for (const stage of FACTORY_PRODUCTION_STAGES) {
    for (const k of calc) {
      if (!k) continue;
      const market = markets[k.marketId];
      for (const outputGood of stage) {
        const recipeInputs = k.factoryInputs[outputGood];
        if (!recipeInputs) continue;
        for (const [input, amount] of Object.entries(recipeInputs)) market.dm[input as Good] += amount ?? 0;
      }
    }
    const stageClearing = clearMarkets(markets, mIds, links);
    for (const outputGood of stage) {
      for (const k of calc) {
        if (!k) continue;
        const plannedOutput = k.factoryOut[outputGood];
        const recipeInputs = k.factoryInputs[outputGood];
        if (!recipeInputs || plannedOutput <= 0) continue;
        const market = markets[k.marketId];
        let inputAvailability = 1;
        for (const [input, amount] of Object.entries(recipeInputs)) {
          if ((amount ?? 0) > 0) inputAvailability = Math.min(inputAvailability, 1 - stageClearing.short[k.marketId][input as Good]);
        }
        inputAvailability = clamp(inputAvailability, 0, 1);

        // Actual input consumption is proportional to this factory's realized output.
        for (const [input, plannedAmount] of Object.entries(recipeInputs)) {
          const good = input as Good;
          const requestedAmount = plannedAmount ?? 0;
          const actualAmount = requestedAmount * inputAvailability;
          // All outputs in the stage use the immutable stageClearing snapshot above, but only
          // actual consumption remains active when the next dependency stage is resolved.
          market.dm[good] = Math.max(0, market.dm[good] - requestedAmount + actualAmount);
          k.inputsNeed[good] += actualAmount;
          recipeInputs[good] = actualAmount;
        }

        const actualOutput = plannedOutput * inputAvailability;
        k.factoryOut[outputGood] = actualOutput;
        k.supply[outputGood] += actualOutput;
        market.s[outputGood] += actualOutput;
        // Unavailable inputs leave the corresponding factory workers idle for this month.
        // STAB-01: floored at zero — when every factory of a region loses all inputs, floating-point rounding of the
        // sum of subtractions left a value like -1e-12, which the state contract rejects (a Sandbox campaign could no
        // longer be saved from ~2015).
        k.employment[S.workers] = Math.max(0, k.employment[S.workers] + (k.factoryWorkersByGood[outputGood] ?? 0) * (inputAvailability - 1));
      }
    }
  }

  // Final reporting restores full requested intermediate demand (including unmet requests),
  // while production stages above used only current-stage demand and prior actual consumption.
  for (const id of mIds) {
    for (const good of GOODS) {
      markets[id].dm[good] = baseDemand[id][good] + requestedFactoryDemand[id][good];
    }
  }
  // Final prices, shortages and market statistics use realized factory output and full requested
  // intermediate demand, keeping unfilled demand visible without starving upstream stages early.
  const finalClearing = clearMarkets(markets, mIds, links);
  for (const g of GOODS) {
    const balance = finalClearing.world[g];
    let worldDemand = 0; for (const id of mIds) worldDemand += markets[id].dm[g];
    const target = worldPriceIndex(balance.deficit, balance.surplus, WORLD_DEPTH * worldDemand); // ECON-DEPTH-01
    st.worldPrices[g] = st.worldPrices[g] * 0.8 + target * 0.2;
  }
  const marketShort = finalClearing.short;
  const marketImports: Record<string, number> = {};
  const marketTariffExtra: Record<string, number> = {};
  // Rebuilt every month from the markets that exist now: a dissolved market (annexation, customs
  // union) must not keep last month's figures (ECON-01a found such stale entries breaking the ledger).
  const freshStats: GameState['marketStats'] = {};
  st.marketStats = freshStats;
  for (const id of mIds) {
    const m = markets[id]; const prices = (st.marketPrices[id] ??= { ...st.worldPrices });
    let importsValue = 0; let goodTariffValue = 0;
    const leaderT = st.countries[marketOwner(st, id) ?? '']?.goodTariffs; // MARKET-01: the owner's tariffs cover the common market
    const stats = (freshStats[id] = {} as Record<Good, MarketGoodStats>);
    for (const good of GOODS) {
      const imports = finalClearing.imports[id][good];
      importsValue += imports * st.worldPrices[good];
      if (leaderT?.[good]) goodTariffValue += imports * st.worldPrices[good] * leaderT[good]!; // TARIFF-02
      const available = m.s[good] + imports;
      const local = localPriceIndex(m.dm[good], available);
      const target = (1 - m.open[good]) * local + m.open[good] * landedPrice(local, st.worldPrices[good], freightRate(good, st.date.y)); // ECON-FREIGHT-01
      prices[good] = calibrate ? target : prices[good] * 0.7 + target * 0.3;
      const exports = finalClearing.exports[id][good];
      const used = Math.min(m.dm[good], available);
      const unsold = Math.max(0, available - used - exports);
      stats[good] = { supply: m.s[good], demand: m.dm[good], imports, short: marketShort[id][good], exports, used, unsold };
    }
    marketImports[id] = importsValue; marketTariffExtra[id] = goodTariffValue;
  }

  // ---- 3. value added, food security, SoL per region; country GDP
  const gdp: Record<string, number> = {};
  for (let i = 0; i < st.regions.length; i++) {
    const r = st.regions[i]; const c = st.countries[r.owner]; const k = calc[i]; if (!c || !k) continue;
    const mk = marketOf(st, c); const p = st.marketPrices[mk]; const short = marketShort[mk];
    const rp = regionProductivity(c, r); const Av = valueProductivity(rp);
    let value = k.services * Math.pow(rp.productivity, PRODUCTIVITY_ELASTICITY.services);
    // ECON-GROWTH (MSG-041): real value added at constant base prices (index 1 = 1836 base) next to
    // the nominal figure, so growth can be compared with real-GDP benchmarks (MPD2023).
    let valueReal = value;
    for (const g of GOODS) {
      // k.supply contains base output plus realized factory output; inputsNeed contains
      // only intermediate inputs actually consumed by factories that could operate.
      value += (k.supply[g] - k.inputsNeed[g]) * p[g] * Av;
      valueReal += (k.supply[g] - k.inputsNeed[g]) * Av; // every 1836 base price index is 1 (init.ts BASE_PRICES)
    }
    r.output = Math.max(0, value) / 12;
    r.outputReal = Math.max(0, valueReal) / 12;
    r.employment = k.employment;

    // A fixed share of value added becomes wages; skill and class determine the wage premium.
    const wagePremium = [0.55, 0.12, 0.78, 0.9, 1.12, 1.28, 0.82, 1.5, 1.75];
    let weightedWorkers = 0;
    for (let si = 0; si < STRATA.length; si++) weightedWorkers += k.employment[si] * wagePremium[si];
    const monthlyWageBill = r.output * 0.34;
    const baseWage = weightedWorkers > 0 ? monthlyWageBill / weightedWorkers : 0;
    r.wages = wagePremium.map((premium, si) => k.employment[si] > 0 ? baseWage * premium : 0);
    gdp[r.owner] = (gdp[r.owner] ?? 0) + value;
    // food security: market shortage plus local deficit where transport access is poor
    const access = clamp(0.25 + 0.12 * railCoverage(r) + (r.coastal ? 0.35 : 0) + 0.3 * openness(c, r.coastal), 0, 1);
    const localDef = Math.max(0, 1 - k.grainLocal / Math.max(1, k.grainNeed));
    // FAMINE-01 (entitlement): the poor cannot buy what a failed own harvest no longer gives them, whatever the market
    // holds (Sen; Ireland 1845–49 exported grain while it starved). Transport access only saves those who can pay.
    // exchange entitlement of the poor: how many times a peasant's (else a labourer's) yearly wage per head buys the
    // food need at this market's grain price; 1 = only just, nothing left to replace a lost crop
    const wPoor = (r.wages?.[S.peasants] ?? 0) > 0 ? r.wages![S.peasants] : (r.wages?.[S.laborers] ?? 0);
    const buys = wPoor > 0 ? (0.45 * 12 * wPoor) / (200 * Math.max(0.05, p.grain)) : FAMINE_ENTITLEMENT.full;
    const afford = clamp((buys - FAMINE_ENTITLEMENT.none) / (FAMINE_ENTITLEMENT.full - FAMINE_ENTITLEMENT.none), 0, 1);
    // only the harvest a blight destroyed counts here: a region that normally imports food (Britain) is not starving
    const bf = r.blight && r.blight.until > st.tick ? 1 - r.blight.severity : 1;
    const lost = bf < 1 && bf > 0 ? Math.min(localDef, (k.grainLocal * (1 / bf - 1)) / Math.max(1, k.grainNeed)) : 0;
    const famine = clamp(short.grain + (localDef * (1 - access) + lost * access * (1 - afford)) * 0.9 - (c.budget.health * 0.5), 0, 1);
    const gdpPc = (value / Math.max(1, r.pop));
    // NEEDS-01: cost of the needs basket (food, clothing, heating fuel, colonial goods); 212 at base prices as before
    const basket = basketCost(p, k.demand);
    const laborShare = r.strata[S.slaves] > 0.3 ? 0.45 : 0.72;
    const wageIncomePerCapita = (r.wages ?? []).reduce((sum, wage, si) => sum + wage * (r.employment?.[si] ?? 0), 0) * 12 / Math.max(1, r.pop);
    const disposableIncome = gdpPc * 0.7 + wageIncomePerCapita * 0.3;
    const raw = 0.5 + 0.33 * Math.log(Math.max(1e-3, (disposableIncome * (1 - c.taxRate) * laborShare) / (basket * 2)));
    const targetRaw = raw - famine * 0.6 - (c.laws.labor === 'serfdom' ? 0.05 : 0) + decreeFactor(st, r, 'sol') - consumptionSolCost(c); // AUTH-01, TAX-01
    const target = clamp(targetRaw, 0, 1);
    r.sol = calibrate ? target : r.sol * 0.85 + target * 0.15;
    r.solRaw = calibrate || r.solRaw === undefined ? targetRaw : r.solRaw * 0.85 + targetRaw * 0.15; // SOL-SCALE-01
    (r as Region & { famine?: number }).famine = famine;
  }
  // ---- 3b. IND-02a: site profitability and next month's utilization (not during calibration)
  if (!calibrate && ECONOMY_FLAGS.siteOperations) updateSiteOperations(st, calc, plannedFactoryTotals);
  if (!calibrate) recordOrderBook(st, calc, plannedFactoryTotals, baseDemand, finalClearing, markets, mIds); // ECON-ORDERS-01 (report only)
  // ---- 4. calibration: productivity so that GDP matches the Maddison-based starting value
  if (calibrate) {
    for (const c of Object.values(st.countries)) {
      const pop = (regionsBy[c.id] ?? []).reduce((s, r) => s + r.pop, 0);
      const target = pop * (d.db.gdp_pc_1836[c.id]?.value ?? 450);
      const got = gdp[c.id] ?? 0;
      if (got > 0 && target > 0) c.productivity *= target / got;
    }
    if (iter < 4) return computeEconomy(st, true, iter + 1);
    (st as any).calibratedPrices = JSON.parse(JSON.stringify(st.marketPrices));
    return computeEconomy(st, false);
  }
  // ---- 5. state finance and investment
  for (const c of Object.values(st.countries)) {
    if (!c.alive) continue;
    const g = gdp[c.id] ?? 0;
    c.gdp = c.gdp ? c.gdp * 0.9 + g * 0.1 : g;
    const pop = (regionsBy[c.id] ?? []).reduce((s, r) => s + r.pop, 0);
    const famine = (regionsBy[c.id] ?? []).reduce((s, r) => s + ((r as any).famine ?? 0) * r.pop, 0) / Math.max(1, pop);
    c.famine = famine;
    // MARKET-02 (V3): customs are collected by the market owner for the whole market; members of a common market and
    // subjects trading in their overlord's market collect none (before, every union member took 20 % of the union's imports).
    { const mk = marketOf(st, c); const own = marketOwner(st, mk) === c.id ? 1 : 0;
      financeMonth(st, c, g, pop, (marketImports[mk] ?? 0) * own, (marketTariffExtra[mk] ?? 0) * own); }
  }
  constructionMonth(st);
}

const SOLDIER_COST = (gdpPc: number) => 0.35 * gdpPc + 20;
export { SHIP_COST_BASE as SHIP_COST } from './fleet'; // FLEET-01: legacy flat price; the era price is shipCost()
/** CG72-S2 design parameters: port infrastructure per level (coastal regions, at most `max` levels); shipyards add
 * navy growth and cut navy upkeep per level country-wide, capped. */
export const PORT = { infra: 0.03, max: 5, yardGrowth: 0.1, yardCost: 0.02, yardGrowthCap: 1, yardCostCap: 0.2 } as const;
export const shipyardLevels = (st: GameState, c: Country) => { let n = 0; for (const r of st.regions) if (r.owner === c.id) n += r.buildings.shipyard ?? 0; return n; };
export function shipyardEffect(st: GameState, c: Country): { growth: number; cost: number } {
  const n = shipyardLevels(st, c); if (!n) return { growth: 0, cost: 0 };
  return { growth: Math.min(PORT.yardGrowthCap, PORT.yardGrowth * n), cost: Math.min(PORT.yardCostCap, PORT.yardCost * n) };
}

function financeMonth(st: GameState, c: Country, gdpYear: number, pop: number, importsValue: number, goodTariffExtra = 0) {
  const gdpPc = pop > 0 ? gdpYear / pop : 0;
  const taxEff = clamp(0.45 + 1.4 * c.budget.admin + 0.1 * (c.laws.power === 'autocracy' ? 0 : 1) + techEffect(c, 'admin_efficiency') + mod(c, 'tax'), 0.25, 1.05);
  const tax = (c.taxRate * gdpYear * taxEff) / 12;
  const tariff = Math.max(0, (importsValue * (TARIFF[c.laws.trade] ?? 0.2) * (1 + mod(c, 'tariff')) + goodTariffExtra) / 12); // PB-03b bloc external tariff; TARIFF-02 per-good rates
  c.tariffIncome = tariff;
  const consumption = consumptionTaxIncome(st, c, marketOf(st, c)); // TAX-01 (player only)
  const income = tax + tariff + consumption;
  const armyCost = (c.army.manpower * SOLDIER_COST(gdpPc)) / 12 * armyFactors(c).cost * (c.army.mobilized ? 1.4 + mobCost(c) : 1); // MIL-03, MIL-05 options
  const navyCost = (c.navy.strength * shipCostAt(st)) / 12 * (1 - shipyardEffect(st, c).cost); // CG72-S2 shipyards
  const instCost = income * institutionCostShare(c); // INST-01
  const civil = income * (c.budget.admin + c.budget.education + c.budget.health) + instCost;
  const plannedConstruction = income * c.budget.construction;
  const interest = (c.debt * 0.05) / 12;
  const operatingExpense = armyCost + navyCost + civil + interest;

  // Treasury is gross cash-on-hand; statePool is the earmarked subset of that cash.
  // Apply operating costs first, then preserve existing earmarks through debt service.
  c.treasury += income - operatingExpense;
  if (c.treasury < 0) {
    c.debt += -c.treasury;
    c.treasury = 0;
  }
  // A fiscal deficit can consume previously reserved but not yet invested construction cash.
  if (c.statePool > c.treasury) c.statePool = c.treasury;
  const uncommittedTreasury = Math.max(0, c.treasury - c.statePool);
  if (c.debt > 0 && uncommittedTreasury > income * 6) {
    const pay = Math.min(c.debt, uncommittedTreasury - income * 6);
    c.debt -= pay;
    c.treasury -= pay;
  }

  // Only cash remaining after operating costs and debt service can be earmarked.
  const construction = Math.min(plannedConstruction, Math.max(0, c.treasury - c.statePool));
  c.statePool += construction;
  const expense = operatingExpense + construction;
  c.income = income; c.expense = expense;
  c.finance = { tax, tariff, army: armyCost, navy: navyCost, admin: income * c.budget.admin, education: income * c.budget.education, health: income * c.budget.health, construction, interest, ...(instCost ? { institutions: instCost } : {}), ...(consumption ? { consumption } : {}) };
  // private investment from the savings of property-owning strata
  c.privatePool = (c.privatePool ?? 0) + (gdpYear * privateSavingsRate(c)) / 12;
  // REGIME-01b: under a command economy there is no private investment; the state plans and funds
  // construction from the surplus that owners would otherwise have invested (V3-style).
  if (c.laws.economy === 'command_economy') { const planned = (gdpYear * COMMAND_ECONOMY_STATE_SAVINGS * (1 + techEffect(c, 'investment'))) / 12; c.treasury += planned; c.statePool += planned; }
  // default
  if (income > 0 && c.debt > income * 12 * 4) {
    c.debt *= 0.5; c.legitimacy = clamp(c.legitimacy - 15, 0, 100); c.prestige -= 10;
    log(st, { type: 'economy', text: `${c.name} defaults on its public debt.`, textVi: `${c.nameVi} vỡ nợ công.`, actors: [c.id] });
  }
}

/**
 * ECON-GROWTH: routine construction news is logged only for the player's country. With parallel
 * construction, AI build orders would otherwise flood the capped event log and evict wars,
 * revolutions and other history (counters still record every action).
 */
function logConstruction(st: GameState, c: Country, e: Parameters<typeof log>[1]): void {
  if (st.player === c.id) log(st, e);
}

/**
 * ECON-GROWTH rail density: a railway level is a network serving about RAIL_LEVEL_KM2 of territory.
 * Before, one level gave every region the same +5% output whatever its size, so a 30-million-person
 * Chinese province 150,000 km² across gained as much from one line as a small English county, and
 * Qing built 155 levels in the 1860s (historically it had almost no railways before the 1890s).
 * Coverage (0..5) is levels per region-sized network; large regions need proportionally more levels.
 */
export const RAIL_LEVEL_KM2 = 25_000;
/**
 * CO-2b design value: railway operating costs as a share of revenue (the "operating ratio"). Historical
 * operating ratios of 19th-century railways commonly lay around 0.5-0.7; 0.6 is a project value pending
 * a sourced series (to be checked by research).
 */
export const RAIL_OPERATING_RATIO = 0.6;
/**
 * CO-2b design value: share of the output gain enabled by railways that railway operators capture as
 * fares and freight charges (the rest accrues to shippers and consumers). With full attribution railway
 * revenue would be ~20% of GDP; 0.3 gives ~6%, inside the rough 4-8% range of 19th-century
 * gross railway receipts in industrial economies (memory estimate, pending sourced series: CG-35).
 */
export const RAIL_REVENUE_CAPTURE = 0.3;
export function railCoverage(r: Pick<Region, 'buildings' | 'area'>): number {
  const levels = Math.max(0, r.buildings.railway);
  return Math.min(5, (levels * RAIL_LEVEL_KM2) / Math.max(RAIL_LEVEL_KM2, r.area || RAIL_LEVEL_KM2));
}
/** Levels needed to reach full coverage (5) in a region, capped for very large regions. */
export function maxRailLevels(r: Pick<Region, 'area'>): number {
  return Math.min(60, Math.max(5, Math.ceil((5 * Math.max(RAIL_LEVEL_KM2, r.area || 0)) / RAIL_LEVEL_KM2)));
}

/** REGIME-01b: share of GDP the state invests under a command economy (design parameter, ~private rate under interventionism). */
export const COMMAND_ECONOMY_STATE_SAVINGS = 0.009;

/** Share of GDP saved by property owners and offered for private construction each year. */
export function privateSavingsRate(c: Country): number {
  const lawF = { laissez_faire: 1, interventionism: 0.75, mercantilism: 0.5, traditionalism: 0.25, command_economy: 0 }[c.laws.economy] ?? 0.4;
  return 0.012 * lawF * (1 + techEffect(c, 'investment'));
}

/** Funds still owed to queued projects of one funding stream. */
export function committedConstructionFunds(st: GameState, countryId: string, funding: ConstructionFunding): number {
  // CO-2: company projects are paid from the company's own cash, not from the country's pool.
  // FOREIGN-INV-01: a foreign-funded project is owed by its investor, not by the host.
  return (st.constructionProjects ?? []).reduce((s, p) => s + ((p.investor ?? p.countryId) === countryId && p.funding === funding && !p.company ? Math.max(0, p.totalCost - p.invested) : 0), 0);
}

/** Upper bound on parallel projects per funding stream (performance guard; design parameter). */
export const CONSTRUCTION_MAX_PARALLEL = 60;

/**
 * ECON-GROWTH: how many projects one funding stream may run at once. Before, a single project per
 * stream advanced each month (at most ~2 new building levels a year for a whole country), so savings
 * piled up unused and industrial employment fell behind population for the whole century. Projects
 * now run in parallel, bounded by money: the cap is the number of typical projects (a textile mill)
 * that one year of the stream's funding can pay for, plus a small base queue.
 */
export function constructionQueueCap(st: GameState, c: Country, funding: ConstructionFunding): number {
  const annual = funding === 'private' ? Math.max(0, c.gdp) * privateSavingsRate(c) : Math.max(0, c.income) * 12 * Math.max(0, c.budget.construction);
  const typical = buildCost(c, 'textile_mill', st);
  const affordable = Number.isFinite(typical) && typical > 0 ? Math.floor(annual / typical) : 0;
  return clamp(5 + affordable, 5, CONSTRUCTION_MAX_PARALLEL);
}

/** Number of active/waiting projects in a country's funding stream. */
export function constructionQueueLength(st: GameState, countryId: string, funding?: ConstructionFunding): number {
  return (st.constructionProjects ?? []).filter((p) => p.countryId === countryId && (!funding || p.funding === funding)).length;
}

/** Place a project in a queue. Funding is invested over time; the building is not created immediately. */
export function enqueueConstruction(
  st: GameState, c: Country, r: Region, b: Building, funding: ConstructionFunding,
): ConstructionProject | null {
  if (!canBuild(st, c, r, b)) return null;
  if ((st.constructionProjects ?? []).some((p) => p.countryId === c.id && p.regionId === r.id && p.building === b)) return null;
  if (constructionQueueLength(st, c.id, funding) >= constructionQueueCap(st, c, funding)) return null;
  const totalCost = buildCost(c, b, st);
  if (!Number.isFinite(totalCost) || totalCost <= 0) return null;
  const project: ConstructionProject = {
    id: newId(st, 'construction'), countryId: c.id, regionId: r.id, building: b,
    funding, totalCost, invested: 0, createdTick: st.tick,
  };
  (st.constructionProjects ??= []).push(project); bumpProjects(st);
  logConstruction(st, c, {
    type: 'construction',
    text: `${c.name} orders ${b} construction in ${r.id}.`,
    textVi: `${c.nameVi} đưa dự án ${b} tại ${r.id} vào hàng đợi xây dựng.`,
    actors: [c.id],
  });
  return project;
}

/** Players can cancel state-funded projects; invested funds are sunk. */
export function cancelConstruction(st: GameState, c: Country, projectId: string): boolean {
  const index = (st.constructionProjects ?? []).findIndex((p) => p.id === projectId && p.countryId === c.id && p.funding === 'state');
  if (index < 0) return false;
  const [project] = st.constructionProjects.splice(index, 1); bumpProjects(st);
  logConstruction(st, c, {
    type: 'construction',
    text: `${c.name} cancels ${project.building} construction in ${project.regionId}; invested funds are not refunded.`,
    textVi: `${c.nameVi} hủy dự án ${project.building} tại ${project.regionId}; vốn đã chi không được hoàn lại.`,
    actors: [c.id],
  });
  return true;
}

/** Projects of each funding stream advance in parallel while it has money; each needs at least 12 monthly instalments. */
export function constructionMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive) continue;
    for (const funding of ['state', 'private'] as const) {
      const projects = (st.constructionProjects ?? [])
        .filter((p) => p.countryId === c.id && p.funding === funding)
        .sort((a, b) => a.createdTick - b.createdTick || a.id.localeCompare(b.id));
      const poolKey = funding === 'state' ? 'statePool' : 'privatePool';
      // ECON-GROWTH: projects run in parallel (oldest first) while the stream has money; each still
      // needs at least 12 monthly instalments.
      for (const project of projects) {
        const region = st.regions[data().regionIndex.get(project.regionId) ?? -1];
        if (!region || region.owner !== c.id || region.controller !== c.id || !canBuild(st, c, region, project.building, project.id)) {
          st.constructionProjects = st.constructionProjects.filter((p) => p.id !== project.id); bumpProjects(st);
          logConstruction(st, c, {
            type: 'construction',
            text: `${c.name}'s ${project.building} project in ${project.regionId} is halted because the site is no longer eligible.`,
            textVi: `Dự án ${project.building} của ${c.nameVi} tại ${project.regionId} bị dừng vì vùng không còn đủ điều kiện.`,
            actors: [c.id],
          });
          continue;
        }
        // A reserve ledger is not permission to spend cash that no longer exists.
        // Reconcile legacy or deficit-damaged reserves before processing a state project.
        if (funding === 'state' && c.statePool > c.treasury) c.statePool = Math.max(0, c.treasury);
        // CO-2: a company project draws on the company's retained earnings; if the company has been
        // dissolved, its investors (the private pool) carry the project on.
        const payer = project.company ? st.companies?.[project.company] : undefined;
        const investor = project.investor ? st.countries[project.investor] : undefined; // FOREIGN-INV-01
        const fund = investor?.alive ? investor : c;
        const available = payer ? Math.max(0, payer.cash) : Math.min(
          Math.max(0, fund[poolKey] ?? 0),
          funding === 'state' ? Math.max(0, c.treasury) : Number.POSITIVE_INFINITY,
        );
        const spend = Math.min(available, project.totalCost / 12, project.totalCost - project.invested);
        if (spend > 0) {
          if (payer) { payer.cash = Math.max(0, available - spend); payer.invested += spend; }
          else fund[poolKey] = Math.max(0, available - spend);
          if (funding === 'state') c.treasury = Math.max(0, c.treasury - spend);
          // PB-02: a bloc's construction principles make the same money go further
          project.invested = Math.min(project.totalCost, project.invested + spend * (1 + mod(c, 'construction')));
        }
        if (project.invested + 1e-6 < project.totalCost) continue;
        st.constructionProjects = st.constructionProjects.filter((p) => p.id !== project.id); bumpProjects(st);
        region.buildings[project.building] += 1;
        if (investor?.alive) (st.foreignAssets ??= []).push({ investor: investor.id, host: c.id, region: region.id, building: project.building, value: project.totalCost, since: st.tick });
        // CO-2: the company that paid for a new site owns it (an expansion of its own site needs nothing).
        if (payer) {
          const key = `${region.id}|${project.building}`;
          const owned = Object.values(st.companies).some((co) => co.sites.includes(key));
          if (!owned && payer.home === c.id) payer.sites.push(key);
        }
        logConstruction(st, c, {
          type: 'construction',
          text: `${c.name} completes ${project.building} in ${project.regionId}.`,
          textVi: `${c.nameVi} hoàn thành ${project.building} tại ${project.regionId}.`,
          actors: [c.id],
        });
      }
    }
  }
}


// PERF-01: index of queued construction project ids by (country, region, building). Every mutation of
// st.constructionProjects in this module bumps a version; the index is rebuilt when the version, the array or
// its length differs (covers saves loaded into a new state and changes made elsewhere that alter the length).
const projectVersion = new WeakMap<GameState, number>();
export const bumpProjects = (st: GameState) => projectVersion.set(st, (projectVersion.get(st) ?? 0) + 1);
let siteIndex: { st: GameState; arr: unknown; len: number; ver: number; map: Map<string, Map<string, Map<string, string[]>>> } | null = null;
const NO_IDS: string[] = [];
function siteProjects(st: GameState, country: string, region: string, b: Building): string[] {
  const arr = st.constructionProjects ?? []; const ver = projectVersion.get(st) ?? 0;
  if (!siteIndex || siteIndex.st !== st || siteIndex.arr !== arr || siteIndex.len !== arr.length || siteIndex.ver !== ver) {
    const map: Map<string, Map<string, Map<string, string[]>>> = new Map();
    for (const p of arr) {
      let byR = map.get(p.countryId); if (!byR) map.set(p.countryId, (byR = new Map()));
      let byB = byR.get(p.regionId); if (!byB) byR.set(p.regionId, (byB = new Map()));
      const l = byB.get(p.building); if (l) l.push(p.id); else byB.set(p.building, [p.id]);
    }
    siteIndex = { st, arr, len: arr.length, ver, map };
  }
  return siteIndex.map.get(country)?.get(region)?.get(b) ?? NO_IDS;
}
export function canBuild(st: GameState, c: Country, r: Region, b: Building, ignoreProjectId?: string): boolean {
  if (r.owner !== c.id || r.controller !== c.id) return false;
  // The project's own reservation must not make that project ineligible during monthly processing.
  // PERF-01: site lookups use an index of queued projects (rebuilt when the project list changes)
  const queuedForSite = siteProjects(st, c.id, r.id, b).filter((id) => id !== ignoreProjectId);
  if (queuedForSite.length > 0) return false;
  if (b === 'railway') {
    const queued = siteProjects(st, c.id, r.id, 'railway').filter((id) => id !== ignoreProjectId).length;
    return hasTech(c, 'railways') && r.buildings.railway + queued < maxRailLevels(r);
  }
  if (b === 'university') return r.buildings.university < 10;
  if (b === 'mine') return r.res.some((x) => ['coal', 'iron', 'gold', 'silv'].includes(x));
  if (b === 'plantation') return r.res.some((x) => ['cash', 'cott', 'opium'].includes(x));
  if (b === 'logging') return r.res.includes('timb');
  if (b === 'ironworks') return hasTech(c, 'puddling_iron') || hasTech(c, 'steam_engines');
  if (b === 'textile_mill') return hasTech(c, 'mechanized_spinning');
  if (b === 'arms_works' || b === 'tool_works') return hasTech(c, 'steam_engines');
  if (b === 'port' || b === 'shipyard') return r.coastal && (r.buildings[b] ?? 0) < PORT.max && (b === 'port' || hasTech(c, 'steamships')); // CG72-S2
  const t = NEW_INDUSTRY_TECH[b]; if (t) return hasTech(c, t); // CG72-S1
  return true;
}
export function buildCost(c: Country, b: Building, st: GameState): number {
  const p = st.marketPrices[marketOf(st, c)] ?? st.worldPrices;
  return BUILD_COST[b] * (0.5 + 0.3 * p.tools + 0.2 * p.steel) * Math.sqrt(Math.max(0.3, c.productivity));
}

interface QueuedFactoryLedger {
  supply: Partial<Record<Good, number>>;
  inputs: Partial<Record<Good, number>>;
}

/**
 * Estimates the market footprint of already queued factory levels.
 * The 50%-100% commitment weight reflects that projects are funded over multiple months.
 */
// Performance (ECON-GROWTH): during the AI phase buildingReturn is evaluated for every region and
// building of every country, up to several times a month. The queued-project ledger only changes when
// a project is added, completed or invested, so it is memoised per market inside withInvestmentCache()
// and invalidated whenever the project list changes. Outside that scope nothing is cached.
let ledgerCache: { st: GameState; tick: number; projects: unknown; length: number; byMarket: Map<string, QueuedFactoryLedger> } | null = null;

/** Runs fn with queued-project ledgers memoised (read-only use; see ledgerCache). */
export function withInvestmentCache<T>(st: GameState, fn: () => T): T {
  const previous = ledgerCache;
  ledgerCache = { st, tick: st.tick, projects: st.constructionProjects, length: st.constructionProjects?.length ?? 0, byMarket: new Map() };
  try { return fn(); } finally { ledgerCache = previous; }
}

function queuedFactoryLedger(st: GameState, c: Country): QueuedFactoryLedger {
  const marketId = marketOf(st, c);
  const cache = ledgerCache;
  if (cache && cache.st === st) {
    if (cache.tick !== st.tick || cache.projects !== st.constructionProjects || cache.length !== (st.constructionProjects?.length ?? 0)) {
      cache.tick = st.tick; cache.projects = st.constructionProjects; cache.length = st.constructionProjects?.length ?? 0; cache.byMarket.clear();
    }
    const hit = cache.byMarket.get(marketId);
    if (hit) return hit;
    const fresh = computeQueuedFactoryLedger(st, marketId);
    cache.byMarket.set(marketId, fresh);
    return fresh;
  }
  return computeQueuedFactoryLedger(st, marketId);
}

function computeQueuedFactoryLedger(st: GameState, marketId: string): QueuedFactoryLedger {
  const supply: Partial<Record<Good, number>> = {};
  const inputs: Partial<Record<Good, number>> = {};
  const projects = (st.constructionProjects ?? []).filter((project) => {
    const owner = st.countries[project.countryId];
    return !!owner?.alive && marketOf(st, owner) === marketId && !!RECIPES[project.building];
  });
  if (!projects.length) return { supply, inputs };

  const projectsByRegion = new Map<string, typeof projects>();
  for (const project of projects) {
    const list = projectsByRegion.get(project.regionId) ?? [];
    list.push(project);
    projectsByRegion.set(project.regionId, list);
  }

  for (const project of projects) {
    const owner = st.countries[project.countryId];
    const regionIndex = data().regionIndex.get(project.regionId);
    const region = regionIndex === undefined ? undefined : st.regions[regionIndex];
    const recipe = recipeFor(owner, project.building);
    if (!owner || !region || region.owner !== owner.id || !recipe) continue;

    const queuedInRegion = projectsByRegion.get(project.regionId) ?? [];
    const existingFactoryLevels = (Object.keys(RECIPES) as Building[])
      .reduce((sum, building) => sum + Math.max(0, region.buildings[building] ?? 0), 0);
    const availableWorkers = Math.max(0, region.pop) * 0.45 * Math.max(0, region.strata[S.workers] ?? 0);
    const plannedJobs = (existingFactoryLevels + queuedInRegion.length) * LEVEL_WORKERS;
    const staffing = clamp(availableWorkers / Math.max(1, plannedJobs), 0, 1);
    if (staffing <= 0) continue;

    const specificEfficiency = project.building === 'textile_mill'
      ? techEffect(owner, 'textile_efficiency', region)
      : project.building === 'ironworks'
        ? techEffect(owner, 'iron_efficiency', region) + techEffect(owner, 'steel_efficiency', region)
        : project.building === 'arms_works'
          ? techEffect(owner, 'arms_efficiency', region)
          : 0;
    const output = LEVEL_WORKERS * staffing * recipe.perWorker
      * (1 + techEffect(owner, 'factory_efficiency', region)) * (1 + specificEfficiency)
      * physicalProductivity(regionProductivity(owner, region))
      * (1 + 0.05 * railCoverage(region))
      * Math.max(0, 1 - region.devastation)
      * (region.controller === region.owner ? 1 : 0.7);
    const progress = project.totalCost > 0
      ? clamp(project.invested / project.totalCost, 0, 1)
      : 0;
    const commitment = 0.5 + progress * 0.5;
    const committedOutput = Math.max(0, output * commitment);
    supply[recipe.out] = (supply[recipe.out] ?? 0) + committedOutput;
    for (const [rawGood, amount] of Object.entries(recipe.inputs)) {
      const good = rawGood as Good;
      inputs[good] = (inputs[good] ?? 0) + committedOutput * (amount ?? 0);
    }
  }
  return { supply, inputs };
}

/** Queued factory output committed to the market, by good. */
export function queuedFactorySupply(st: GameState, c: Country, goods: Good[]): Partial<Record<Good, number>> {
  const supply = queuedFactoryLedger(st, c).supply;
  return Object.fromEntries(goods.map((good) => [good, supply[good] ?? 0])) as Partial<Record<Good, number>>;
}

/** Marginal sale factor: unmet demand absorbs output; persistent surplus discounts the next unit. */
function marketDemandFactor(st: GameState, c: Country, good: Good, queuedSupply = 0): number {
  const stats = st.marketStats?.[marketOf(st, c)]?.[good];
  if (!stats) return 1; // no clearing snapshot yet (for example, a newly created game)
  const demand = Math.max(0, Number.isFinite(stats.demand) ? stats.demand : 0);
  const available = Math.max(0, Number.isFinite(stats.supply) ? stats.supply : 0)
    + Math.max(0, Number.isFinite(stats.imports) ? stats.imports : 0)
    + queuedSupply;
  if (demand <= 0) return 0.35;
  return clamp(demand / Math.max(1, available), 0.35, 1);
}

/** Fraction of one additional factory level's input demand covered by last month's free market surplus. */
function marketInputAvailability(st: GameState, c: Country, requiredInputs: Partial<Record<Good, number>>, queuedInputs: Partial<Record<Good, number>> = {}): number {
  let availability = 1;
  const stats = st.marketStats?.[marketOf(st, c)];
  for (const [rawGood, rawRequired] of Object.entries(requiredInputs)) {
    const good = rawGood as Good;
    const required = Math.max(0, Number.isFinite(rawRequired) ? rawRequired! : 0);
    if (required <= 0) continue;
    const entry = stats?.[good];
    if (!entry) continue; // no completed market snapshot yet; retain the pre-market estimate
    const supply = Math.max(0, Number.isFinite(entry.supply) ? entry.supply : 0);
    const imports = Math.max(0, Number.isFinite(entry.imports) ? entry.imports : 0);
    const demand = Math.max(0, Number.isFinite(entry.demand) ? entry.demand : 0);
    const queuedCommitment = queuedInputs[good] ?? 0;
    const freeSurplus = Math.max(0, supply + imports - demand - queuedCommitment);
    availability = Math.min(availability, clamp(freeSurplus / required, 0, 1));
  }
  return availability;
}

/** Expected annual return of one more level of a building in a region (used by private investors and the AI). */
export function buildingReturn(st: GameState, c: Country, r: Region, b: Building): number {
  // CG72-S2: ports and shipyards are infrastructure, appraised by a simple rule. Historical Mode AI never builds
  // them, so its calibrated construction budget is unchanged; the player and Sandbox AI do.
  if (b === 'port' || b === 'shipyard') {
    if (st.mode === 'historical' && c.id !== st.player) return -1;
    const lv = r.buildings[b] ?? 0;
    return b === 'port' ? 0.035 - 0.006 * lv + Math.min(0.02, r.pop / 5e7) : 0.02 + 0.03 * clamp(c.personality.naval, 0, 1) - 0.004 * shipyardLevels(st, c);
  }
  const p = st.marketPrices[marketOf(st, c)] ?? st.worldPrices;
  const queued = queuedFactoryLedger(st, c);
  const primaryProductivity = physicalProductivity(regionProductivity(c, r));
  const factoryProductivity = primaryProductivity;
  // ECON-CAL-02: physical output now scales with productivity^0.15. Investment appraisal stays
  // productivity-neutral as before (output and build cost both ~ sqrt(productivity)), so the private
  // investment threshold means the same thing in every country.
  const moneyScale = Math.sqrt(regionProductivity(c, r).productivity) / Math.max(1e-9, primaryProductivity);
  const infra = 1 + 0.05 * railCoverage(r);
  const condition = Math.max(0, 1 - r.devastation);
  const occupied = r.controller !== r.owner ? 0.7 : 1;
  const labourForce = Math.max(0, r.pop) * 0.45;
  let staffing = 1;

  if (RECIPES[b]) {
    // The production engine staffs factories exclusively from the worker stratum.
    const availableWorkers = labourForce * Math.max(0, r.strata[S.workers]);
    const existingFactoryJobs = LEVEL_WORKERS * (
      r.buildings.textile_mill + r.buildings.ironworks + r.buildings.tool_works
      + r.buildings.arms_works + r.buildings.luxury_workshop
    );
    staffing = clamp(availableWorkers / Math.max(1, existingFactoryJobs + LEVEL_WORKERS), 0, 1);
  } else if (b === 'plantation') {
    // Plantations draw slaves first, then up to 25% of the laborer stratum.
    const availablePlantationWorkers = labourForce * (
      Math.max(0, r.strata[S.slaves]) + Math.max(0, r.strata[S.laborers]) * 0.25
    );
    staffing = clamp(availablePlantationWorkers / Math.max(1, r.buildings.plantation * LEVEL_WORKERS + LEVEL_WORKERS), 0, 1);
  } else if (b === 'mine' || b === 'logging') {
    // Match the engine's extraction sequence: field work, plantations, mines, then logging.
    const laborers = labourForce * Math.max(0, r.strata[S.laborers]);
    const slaves = labourForce * Math.max(0, r.strata[S.slaves]);
    const fieldWorkers = laborers * 0.3;
    const plantCapacity = Math.max(0, r.buildings.plantation) * LEVEL_WORKERS;
    const plannedPlantWorkers = Math.min(plantCapacity, slaves + laborers * 0.25);
    const plantationLaborers = Math.min(
      Math.max(0, plannedPlantWorkers - slaves),
      Math.max(0, laborers - fieldWorkers),
    );
    const afterPlantations = Math.max(0, laborers - fieldWorkers - plantationLaborers);
    const mineWorkers = Math.min(
      Math.max(0, r.buildings.mine) * LEVEL_WORKERS,
      afterPlantations * 0.6,
    );
    if (b === 'mine') {
      staffing = clamp(
        (afterPlantations * 0.6) / Math.max(1, (r.buildings.mine + 1) * LEVEL_WORKERS),
        0,
        1,
      );
    } else {
      staffing = clamp(
        Math.max(0, afterPlantations - mineWorkers) / Math.max(1, (r.buildings.logging + 1) * LEVEL_WORKERS),
        0,
        1,
      );
    }
  }

  // Avoid recommending a building that cannot staff even half of its additional level.
  if (b !== 'railway' && b !== 'university' && staffing < 0.5) return 0;

  let value = 0;
  if (b === 'railway') {
    // One more level raises coverage by RAIL_LEVEL_KM2 / area (capped at full coverage): output gain per level.
    const gain = railCoverage({ ...r, buildings: { ...r.buildings, railway: r.buildings.railway + 1 } }) - railCoverage(r);
    value = (r.output * 12) * 0.05 * gain + 2e5;
  } else if (b === 'university') {
    value = r.pop * 0.45 * (0.2 + r.literacy * 1.2) * 3;
  } else if (RECIPES[b]) {
    const rec = recipeFor(c, b)!;
    const specificEfficiency = b === 'textile_mill'
      ? techEffect(c, 'textile_efficiency', r)
      : b === 'ironworks'
        ? techEffect(c, 'iron_efficiency', r) + techEffect(c, 'steel_efficiency', r)
        : b === 'arms_works'
          ? techEffect(c, 'arms_efficiency', r)
          : 0;
    const output = LEVEL_WORKERS * staffing * rec.perWorker
      * (1 + techEffect(c, 'factory_efficiency', r)) * (1 + specificEfficiency)
      * factoryProductivity * infra * condition * occupied;
    const plannedInputs = Object.fromEntries(
      Object.entries(rec.inputs).map(([good, amount]) => [good, output * (amount as number)]),
    ) as Partial<Record<Good, number>>;
    const inputAvailability = marketInputAvailability(st, c, plannedInputs, queued.inputs);
    const realizedOutput = output * inputAvailability;
    const inputCost = Object.entries(rec.inputs).reduce(
      (sum, [good, amount]) => sum + realizedOutput * (amount as number) * p[good as Good],
      0,
    );
    const saleFactor = marketDemandFactor(st, c, rec.out, queued.supply[rec.out] ?? 0);
    const labourCost = LEVEL_WORKERS * staffing * 650 * factoryProductivity
      * inputAvailability * p.grain * 0.5;
    value = realizedOutput * p[rec.out] * saleFactor - inputCost - labourCost;
  } else if (b === 'mine') {
    const kinds: Good[] = [];
    if (r.res.includes('coal')) kinds.push('coal');
    if (r.res.includes('iron')) kinds.push('iron');
    if (r.res.includes('gold') || r.res.includes('silv')) kinds.push('luxury');
    if (!kinds.length) kinds.push('iron');
    const output = LEVEL_WORKERS * staffing * 900
      * (1 + techEffect(c, 'mine_efficiency', r)) * primaryProductivity * infra * condition * occupied;
    value = kinds.reduce(
      (sum, good) => sum + (output / kinds.length) * p[good] * marketDemandFactor(st, c, good, queued.supply[good] ?? 0),
      0,
    ) - LEVEL_WORKERS * staffing * 650 * primaryProductivity * p.grain * 0.6;
  } else if (b === 'logging') {
    const output = LEVEL_WORKERS * staffing * 900 * primaryProductivity * condition * occupied;
    value = output * p.timber * marketDemandFactor(st, c, 'timber', queued.supply.timber ?? 0)
      - LEVEL_WORKERS * staffing * 650 * primaryProductivity * p.grain * 0.6;
  } else if (b === 'plantation') {
    const kinds: Good[] = [];
    if (r.res.includes('cott')) kinds.push('cotton');
    if (r.res.includes('opium')) kinds.push('opium');
    if (r.res.includes('cash')) kinds.push('cash_crops');
    if (!kinds.length) kinds.push('cash_crops');
    const output = LEVEL_WORKERS * staffing * 900 * primaryProductivity * infra * condition * occupied;
    value = kinds.reduce(
      (sum, good) => sum + (output / kinds.length) * p[good] * marketDemandFactor(st, c, good),
      0,
    ) - LEVEL_WORKERS * staffing * 650 * primaryProductivity * p.grain * 0.6;
  }
  // CAL-COTTON-02 (V3 market access): a subject's primary producers sell into the overlord's market over long and
  // costly routes (bullock tracks, sailing ships), so they get only part of its price; railways raise it.
  if (b === 'plantation' && value > 0 && joinsOverlordMarket(c)) value *= subjectMarketAccess(st, c, r);
  return (value * moneyScale) / buildCost(c, b, st);
}
/** Share of the overlord market's price a market subject's region receives (design values; see SUBJECT_ACCESS). */
export function subjectMarketAccess(st: GameState, c: Country, r: Region): number {
  if (!joinsOverlordMarket(c)) return 1;
  return clamp(SUBJECT_ACCESS.base + SUBJECT_ACCESS.rail * railCoverage(r), 0, 1);
}

/** CO-3b: building types covered by a monopoly charter in a country (computed here to avoid an import cycle). */
function charteredBuildings(st: GameState, countryId: string): Set<Building> {
  const out = new Set<Building>();
  const kinds = data().db.company_kinds;
  for (const co of Object.values(st.companies ?? {})) {
    if (co.home !== countryId || !co.charter) continue;
    for (const b of kinds.find((k) => k.id === co.kind)?.buildings ?? []) out.add(b as Building);
  }
  return out;
}

/** ECON-GROWTH: new private projects a country's investors may start in one month (design parameter). */
export const PRIVATE_PROJECTS_PER_MONTH = 3;

export function privateInvestment(st: GameState, c: Country) {
  const queued = constructionQueueLength(st, c.id, 'private');
  if (c.privatePool <= 0 || queued >= constructionQueueCap(st, c, 'private')) return;
  // Investors already busy whose spare savings cannot pay even the cheapest project do not look.
  if (queued > 0 && c.privatePool - committedConstructionFunds(st, c.id, 'private') < buildCost(c, 'logging', st)) return;
  // Score every option once per month (performance); the queued-supply discount inside
  // buildingReturn makes next month's scores account for what is started now.
  const options: { r: Region; b: Building; v: number }[] = [];
  const chartered = charteredBuildings(st, c.id);
  for (const r of regionsOf(st, c.id)) {
    for (const b of ['textile_mill', 'ironworks', 'tool_works', 'mine', 'plantation', 'logging', 'luxury_workshop', 'railway', 'university'] as Building[]) {
      if (!canBuild(st, c, r, b)) continue;
      if (b === 'plantation' && c.laws.labor !== 'slavery' && r.strata[S.laborers] < 0.05) continue;
      // CO-3b: a chartered monopoly excludes other private investors from its buildings.
      if (chartered.has(b)) continue;
      const v = buildingReturn(st, c, r, b);
      if (v > 0.08) options.push({ r, b, v });
    }
  }
  options.sort((a, b) => b.v - a.v); // stable: ties keep region/building order
  let started = 0; const types = new Set<Building>();
  for (const o of options) {
    if (started >= PRIVATE_PROJECTS_PER_MONTH) return;
    if (constructionQueueLength(st, c.id, 'private') >= constructionQueueCap(st, c, 'private')) return;
    // At most one new project per building type a month, so one glut signal is not over-answered.
    if (types.has(o.b)) continue;
    // Beyond the first project of the month, investors only start what uncommitted savings can carry.
    if (started > 0 && c.privatePool - committedConstructionFunds(st, c.id, 'private') < buildCost(c, o.b, st)) return;
    if (enqueueConstruction(st, c, o.r, o.b, 'private')) { started++; types.add(o.b); }
  }
}

/** ECON-01a audit: per-market balance residuals and per-good world import/export gaps (engine units). */
export function marketLedgerAudit(st: GameState): { worstMarketResidual: number; worstWorldGap: number; negative: string[] } {
  let worstMarketResidual = 0; const negative: string[] = [];
  const imp: Record<string, number> = {}; const exp: Record<string, number> = {};
  for (const [id, goods] of Object.entries(st.marketStats ?? {})) {
    for (const [good, s] of Object.entries(goods)) {
      if (s.exports === undefined || s.used === undefined || s.unsold === undefined) continue;
      for (const [k, v] of Object.entries(s)) if (typeof v === 'number' && (!Number.isFinite(v) || v < -1e-6)) negative.push(`${id}/${good}/${k}`);
      const scale = Math.max(1, s.supply + s.imports);
      worstMarketResidual = Math.max(worstMarketResidual, Math.abs(s.supply + s.imports - s.used - s.exports - s.unsold) / scale);
      imp[good] = (imp[good] ?? 0) + s.imports; exp[good] = (exp[good] ?? 0) + s.exports;
    }
  }
  let worstWorldGap = 0;
  for (const good of Object.keys(imp)) worstWorldGap = Math.max(worstWorldGap, Math.abs(imp[good] - exp[good]) / Math.max(1, imp[good]));
  return { worstMarketResidual, worstWorldGap, negative };
}


/**
 * IND-02a: monthly profit of every building site from realized sales (market sell-through), actual
 * input use and wages, then the next month's utilization decision (industry.ts). Sites whose
 * building no longer exists are dropped.
 */
/**
 * ECON-ORDERS-01: last month's sell and buy orders of each market and good, by source (V3 goods window: who sells,
 * who buys). Sellers: each building type (realized output), smaller producers (the rest of the market's supply), and
 * imports; buyers: each building type (realized inputs), households/army/construction, and exports. A report only:
 * kept beside the state (never in it: save/load determinism compares whole states). The simulation host sends it with
 * each snapshot and the UI copy carries it as `GameState.orderBook` (left out of saves); empty after a load until the
 * next month.
 */
export interface OrderBook { sell: Record<string, number>; buy: Record<string, number> }
const orderBooks = new WeakMap<GameState, Record<string, Partial<Record<Good, OrderBook>>>>();
/** The whole order book of a state (simulation side), for the host to send with snapshots. */
export const orderBookFor = (st: GameState) => orderBooks.get(st);
export const orderBookOf = (st: GameState, market: string, good: Good): OrderBook | null => (st.orderBook ?? orderBooks.get(st))?.[market]?.[good] ?? null;
function recordOrderBook(st: GameState, calc: RegionCalc[], plannedFactoryTotals: (Record<Good, number> | null)[], baseDemand: Record<string, Record<Good, number>>,
  clearing: MarketClearing, markets: Record<string, MarketAggregate>, mIds: string[]): void {
  const out: Record<string, Partial<Record<Good, OrderBook>>> = {};
  const add = (mk: string, g: Good, side: 'sell' | 'buy', key: string, q: number) => {
    if (!(q > 1e-9) || !Number.isFinite(q)) return;
    const b = ((out[mk] ??= {})[g] ??= { sell: {}, buy: {} }); b[side][key] = (b[side][key] ?? 0) + q;
  };
  for (let i = 0; i < calc.length; i++) {
    const k = calc[i]; if (!k) continue;
    for (const site of k.sites) {
      let realized = 1;
      if (site.plannedFactoryOut !== undefined) {
        const good = Object.keys(site.outputs)[0] as Good; const planned = plannedFactoryTotals[i]?.[good] ?? 0;
        realized = planned > 0 ? clamp(k.factoryOut[good] / planned, 0, 1) : 0;
      }
      for (const [g, q] of Object.entries(site.outputs)) add(k.marketId, g as Good, 'sell', site.b, (q ?? 0) * realized);
      for (const [g, q] of Object.entries(site.inputs)) add(k.marketId, g as Good, 'buy', site.b, (q ?? 0) * realized);
    }
  }
  for (const mk of mIds) for (const g of GOODS) {
    const bySites = Object.values(out[mk]?.[g]?.sell ?? {}).reduce((a, b) => a + b, 0);
    add(mk, g, 'sell', 'small_producers', markets[mk].s[g] - bySites);
    add(mk, g, 'sell', 'imports', clearing.imports[mk][g]);
    add(mk, g, 'buy', 'households', baseDemand[mk]?.[g] ?? 0);
    add(mk, g, 'buy', 'exports', clearing.exports[mk][g]);
  }
  orderBooks.set(st, out);
}

function updateSiteOperations(st: GameState, calc: RegionCalc[], plannedFactoryTotals: (Record<Good, number> | null)[]): void {
  const next: Record<string, SiteOps> = {};
  for (let i = 0; i < st.regions.length; i++) {
    const r = st.regions[i]; const c = st.countries[r.owner]; const k = calc[i];
    if (!c || !k) continue;
    const stats = st.marketStats[k.marketId]; const prices = st.marketPrices[k.marketId];
    if (!stats || !prices) continue;
    const Av = valueProductivity(regionProductivity(c, r));
    const seen = new Set<Building>();
    for (const site of k.sites) {
      seen.add(site.b);
      // Factories: scale planned output/inputs by the realized share of this region's planned output.
      let realized = 1;
      if (site.plannedFactoryOut !== undefined) {
        const good = Object.keys(site.outputs)[0] as Good;
        const planned = plannedFactoryTotals[i]?.[good] ?? 0;
        realized = planned > 0 ? clamp(k.factoryOut[good] / planned, 0, 1) : 0;
      }
      let revenue = 0; let sell = 0; let supplyW = 0; let shortage = 0;
      for (const [g, q] of Object.entries(site.outputs)) {
        const good = g as Good; const qty = (q ?? 0) * realized; const s = stats[good];
        const through = s && s.supply > 0 ? clamp(((s.used ?? s.supply) + (s.exports ?? 0)) / s.supply, 0, 1) : 1;
        // Output is sold at the market price, which already falls under oversupply (CG-17: surplus
        // sells at depressed prices). Sell-through only gates expansion; it does not ration this
        // site's revenue, so a glut made by other producers (e.g. cottage industry) is priced in once.
        revenue += (qty * prices[good] * Av) / 12;
        sell += through * qty; supplyW += qty; shortage = Math.max(shortage, s?.short ?? 0);
      }
      let inputCost = 0;
      for (const [g, q] of Object.entries(site.inputs)) inputCost += ((q ?? 0) * realized * prices[g as Good] * Av) / 12;
      const wages = site.workers * realized * Math.max(0, r.wages?.[site.stratum] ?? 0);
      const cost = inputCost + wages;
      const key = siteKey(r.id, site.b);
      const prev = st.industry[key] ?? newSiteOps(cost);
      next[key] = decideSite(prev, { revenue, cost, sellThrough: supplyW > 0 ? sell / supplyW : 1, shortage });
    }
    // CO-2b: railway sites earn transport revenue: a captured share of the regional value added the
    // network makes possible (the infra multiplier's share of output), with
    // costs at RAIL_OPERATING_RATIO of revenue. This is an attribution of value already in GDP, not new
    // output, so railway companies have accounts like other sites.
    if (r.buildings.railway > 0) {
      seen.add('railway');
      const rail = railCoverage(r);
      const revenue = RAIL_REVENUE_CAPTURE * Math.max(0, r.output) * (0.05 * rail) / (1 + 0.05 * rail);
      const key = siteKey(r.id, 'railway');
      const prev = st.industry[key] ?? newSiteOps(revenue * RAIL_OPERATING_RATIO);
      next[key] = { ...prev, util: 1, idleMonths: 0, revenue, cost: revenue * RAIL_OPERATING_RATIO };
    }
    // Idle sites produce nothing this month but keep their record (and may reopen).
    for (const b of Object.keys(r.buildings) as Building[]) {
      const key = siteKey(r.id, b);
      const prev = st.industry[key];
      if (!prev || seen.has(b) || r.buildings[b] <= 0) continue;
      if (prev.util <= 0) {
        let shortage = 0;
        const rec = RECIPES[b];
        const goods: Good[] = rec ? [rec.out] : b === 'logging' ? ['timber'] : b === 'mine' ? ['coal', 'iron', 'luxury'] : ['cash_crops', 'cotton', 'opium'];
        for (const g of goods) shortage = Math.max(shortage, stats[g]?.short ?? 0);
        next[key] = decideSite(prev, { revenue: 0, cost: 0, sellThrough: 1, shortage });
      } else {
        next[key] = prev; // staffed by nobody this month (no labour): keep state unchanged
      }
    }
  }
  st.industry = next;
}
