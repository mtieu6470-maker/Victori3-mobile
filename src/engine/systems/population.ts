// Population Engine (shared): births/deaths, famine and epidemics, strata change following jobs and laws,
// literacy, migration (internal and international) and nationalism.
import { DECREE } from './decrees';
import { mod } from '../mods';
import { data } from '../data/db';
import { S, type Country, type GameState, type Region } from '../types';
import { clamp } from '../core';
import { techEffect, LEVEL_WORKERS } from './economy';
import { regionsOf } from '../cache';
import { DISCRIMINATION, discriminatedShare } from './acceptance';
import { eraWave, overseasColonial } from './independence';
/** DECOL-03: nationalism added in overseas colonies at the anti-colonial wave's peak (see systems/independence). */
export const WAVE_NATIONALISM = 0.6;

/** DEMO-01 design parameters (calibrated on world population benchmarks; not historical data). */
export const MORTALITY_TECH_SCALE = 0.04;
export const DEATH_RATE_FLOOR = 0.008;
export const FERTILITY_TRANSITION_DROP = 0.022;
/** DEMO-02 design parameters: medical knowledge lowers mortality only as far as it reaches people. The share
 * reached rises with the region's literacy (hygiene, maternal schooling, trained staff): full at `reachFullAt`,
 * never below `reachFloor`. `scale` multiplies MORTALITY_TECH_SCALE. Calibrated on Maddison world population
 * 1870-1913 and CoW country totals (not historical data). Mass medicine (tech effect `mortality_mass`: antibiotics,
 * vaccines, insecticide campaigns) reaches at least `massFloor` of people whatever their schooling.
 * `solDeath`: fall in the death rate per unit of standard of living (DEMO-01 had 0.02). */
export const DEMO2 = { reachFullAt: 0.9, reachFloor: 0.05, scale: 0.5, solDeath: 0.01, massFloor: 0.8 };
export const healthReach = (literacy: number) => clamp(literacy / DEMO2.reachFullAt, DEMO2.reachFloor, 1);
/** DEMO-02: the fall in a region's yearly death rate from the medical technologies its owner holds. */
export function medicalMortality(c: Country, literacy: number): number {
  const reach = healthReach(literacy);
  return (techEffect(c, 'mortality') * reach + techEffect(c, 'mortality_mass') * Math.max(DEMO2.massFloor, reach)) * MORTALITY_TECH_SCALE * DEMO2.scale;
}

export function populationMonth(st: GameState) {
  const d = data();
  const emig: { from: Region; n: number }[] = [];
  for (const r of st.regions) {
    const c = st.countries[r.owner]; if (!c || r.pop <= 0) continue;
    const famine = (r as Region & { famine?: number }).famine ?? 0;
    const urban = r.strata[S.workers] + r.strata[S.middle] + r.strata[S.capitalists] * 0.5;
    const density = r.pop / Math.max(50, r.area);
    const frontier = clamp(1 - density / 30, 0, 1);
    const epi = r.epidemic && r.epidemic.until > st.tick ? r.epidemic.rate * 12 : 0;
    // DEMO-01: medical technology lowers mortality gradually (scale 0.04, was 0.1, which pushed death
    // rates to the floor by the 1880s); the floor is a modern crude death rate.
    let death = 0.033 - DEMO2.solDeath * (r.sol - 0.5) + medicalMortality(c, r.literacy) - c.budget.health * 0.02 + famine * 0.16 + epi + r.devastation * 0.02;
    if (r.terrain === 'ju' || r.terrain === 'ma') death += 0.002;
    death = Math.max(DEATH_RATE_FLOOR, death);
    // DEMO-01 demographic transition: fertility falls once mortality has fallen and literacy is high,
    // so births follow deaths down with a lag instead of staying at pre-industrial levels forever.
    const transition = clamp((r.literacy - 0.55) / 0.4, 0, 1) * clamp(1 - (death - DEATH_RATE_FLOOR) / 0.017, 0, 1);
    const birth = mod(c, 'birth') + 0.037 - 0.008 * r.literacy - 0.006 * urban + 0.012 * frontier + ((c as any).fertilityAdj ?? 0) - FERTILITY_TRANSITION_DROP * transition;
    r.pop = Math.max(100, r.pop * (1 + (birth - death) / 12));
    // emigration from distress (coastal regions can reach overseas destinations)
    if ((r.sol < 0.42 || famine > 0.1) && r.coastal && c.laws.labor !== 'serfdom' && c.laws.trade !== 'isolationism') {
      const n = r.pop * ((Math.max(0, 0.42 - r.sol) * 0.004 + famine * 0.012) / 12);
      if (n > 50) { r.pop -= n; emig.push({ from: r, n }); }
    }
    // literacy
    const edu = c.laws.education === 'public_schools' ? 0.012 : c.laws.education === 'religious_schools' ? 0.004 : 0.0005;
    const target = clamp(0.03 + c.budget.education * 3 + (c.laws.education === 'public_schools' ? 0.45 : c.laws.education === 'religious_schools' ? 0.15 : 0), 0, 0.98);
    r.literacy = clamp(r.literacy + ((target - r.literacy) * (edu + 0.01 * techEffect(c, 'literacy_growth')) * (1 + c.budget.education * 4) * (1 + mod(c, 'literacy'))) / 12, 0, 0.99);
    shiftStrata(st, c, r);
    r.devastation = Math.max(0, r.devastation - 0.01);
    // nationalism: non-core nations under foreign rule, raised by literacy and the press
    const core = coreNationOf(st, c);
    const foreign = d.cultureNation.get(r.culture) !== core;
    const press = c.laws.press === 'free_press' ? 1 : c.laws.press === 'limited_press' ? 0.7 : 0.4;
    // DECOL-03: in colonies the anti-colonial wave mobilises people beyond the literate elite
    const wave = foreign && overseasColonial(st, r) ? eraWave(st.date.y) * WAVE_NATIONALISM : 0;
    const nTarget = foreign ? clamp(0.1 + r.literacy * 0.6 * press + (1 - r.sol) * 0.2 + wave + DISCRIMINATION.nationalism * discriminatedShare(st, c, r), 0, 1) : 0.02; // CULT-01
    r.nationalism = clamp(r.nationalism + (nTarget - r.nationalism) * 0.01, 0, 1);
  }
  // international migration: to open, attractive, low-density destinations
  if (emig.length) {
    const dests: { c: Country; w: number; regions: Region[] }[] = [];
    for (const c of Object.values(st.countries)) {
      if (!c.alive || c.decentralized || c.laws.trade === 'isolationism') continue;
      const regs = regionsOf(st, c.id).filter((r) => r.controller === c.id);
      if (!regs.length) continue;
      const sol = regs.reduce((s, r) => s + r.sol * r.pop, 0) / Math.max(1, regs.reduce((s, r) => s + r.pop, 0));
      const space = regs.reduce((s, r) => s + Math.max(0, 1 - r.pop / Math.max(50, r.area) / 25) * r.area, 0);
      const grass = Math.min(2, c.decrees?.filter((d) => d.type === 'greener_grass').length ?? 0) * DECREE.attraction; // DECREE-01
      const w = Math.max(0, sol - 0.55) * Math.sqrt(space) * (1 + mod(c, 'attraction') + grass);
      if (w > 0) dests.push({ c, w, regions: regs.filter((r) => r.pop / Math.max(50, r.area) < 25) });
    }
    dests.sort((a, b) => b.w - a.w);
    const top = dests.slice(0, 4).filter((x) => x.regions.length);
    // PB-02 freedom of movement: emigrants prefer destinations in their own power bloc
    const pull = (e: { from: Region }, t: { c: Country; w: number }) => { const o = st.countries[e.from.owner]; return t.w * (o?.bloc && o.bloc === t.c.bloc ? 1 + (o.blocMods?.migration ?? 0) : 1); };
    if (top.length) for (const e of emig) {
      const tw = top.reduce((s, x) => s + pull(e, x), 0); if (tw <= 0) continue;
      for (const t of top) {
      const share = (e.n * pull(e, t)) / tw; const rs = t.regions;
      const campaign = t.c.decrees?.find((d) => d.type === 'greener_grass' && rs.some((x) => x.id === d.region)); // DECREE-01: immigrants go to the campaign region
      const tgt = campaign ? rs.find((x) => x.id === campaign.region)! : rs[(st.tick + rs.length) % rs.length];
      tgt.pop += share;
      if (tgt.culture !== e.from.culture && tgt.c2 < 0.5) { tgt.culture2 = tgt.culture2 ?? e.from.culture; tgt.c2 = clamp(tgt.c2 + share / tgt.pop * 0.5, 0, 0.5); }
      }
    }
  }
}

export function coreNationOf(st: GameState, c: Country): string | undefined {
  const idx = data().regionIndex.get(c.capital);
  const cap = idx === undefined ? undefined : st.regions[idx];
  return cap ? data().cultureNation.get(cap.culture) : undefined;
}

function shiftStrata(st: GameState, c: Country, r: Region) {
  const s = r.strata; const LF = r.pop * 0.45;
  const factoryCap = (r.buildings.textile_mill + r.buildings.ironworks + r.buildings.tool_works + r.buildings.arms_works + r.buildings.luxury_workshop) * LEVEL_WORKERS;
  const extractCap = (r.buildings.mine + r.buildings.logging + r.buildings.plantation) * LEVEL_WORKERS;
  const wages = r.wages ?? [];
  const farmWage = Math.max(1, wages[S.peasants] ?? 0);
  const workerPremium = clamp((wages[S.workers] || farmWage) / farmWage, 0.7, 1.5);
  const laborerPremium = clamp((wages[S.laborers] || farmWage) / farmWage, 0.7, 1.35);
  const wTarget = clamp(factoryCap / Math.max(1, LF), 0, 0.6);
  const lTarget = clamp(extractCap / Math.max(1, LF) * 0.7 + 0.04, 0.02, 0.5);
  const gdpPc = (r.output * 12) / Math.max(1, r.pop);
  const mTarget = clamp(0.02 + 0.22 * r.literacy * Math.sqrt(Math.max(0.1, gdpPc / 2000)), 0.01, 0.3);
  const rate = 0.03 / 12;
  const move = (from: number, to: number, amt: number) => { const a = Math.min(s[from], Math.max(0, amt)); s[from] -= a; s[to] += a; };
  // slaves only change through law
  if (c.laws.labor !== 'slavery' && s[S.slaves] > 0) { const a = s[S.slaves] * 0.05; s[S.slaves] -= a; s[S.peasants] += a * 0.6; s[S.laborers] += a * 0.4; }
  if (s[S.workers] < wTarget) move(S.peasants, S.workers, (wTarget - s[S.workers]) * rate * workerPremium * (c.laws.labor === 'serfdom' ? 0.3 : 1));
  else move(S.workers, S.laborers, (s[S.workers] - wTarget) * rate * 2);
  if (s[S.laborers] < lTarget) move(S.peasants, S.laborers, (lTarget - s[S.laborers]) * rate * laborerPremium * (c.laws.labor === 'serfdom' ? 0.4 : 1));
  if (s[S.middle] < mTarget) move(S.peasants, S.middle, (mTarget - s[S.middle]) * rate * 0.5);
  // artisans lose ground where factories make cheap textiles
  const p = st.marketPrices[c.customsUnion ?? c.id] ?? st.worldPrices;
  if (p.textiles < 0.85) move(S.artisans, S.laborers, s[S.artisans] * (0.85 - p.textiles) * rate);
  const capTarget = clamp(0.004 + factoryCap / Math.max(1, LF) * 0.04, 0.003, 0.04);
  if (s[S.capitalists] < capTarget) move(S.peasants, S.capitalists, (capTarget - s[S.capitalists]) * rate);
  const sum = s.reduce((a, b) => a + b, 0); for (let i = 0; i < s.length; i++) s[i] /= sum;
}
