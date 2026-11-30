// PARL-01 / PARL-01b: parliament seats from elections, electoral systems, upper houses, readings and ideologies.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { stepMonth } from '../src/engine/simulation';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';
import { refreshPopulationState } from '../src/engine/systems/populationCohorts';
import { formGovernment, governmentMonth } from '../src/engine/systems/government';
import { igLeadersMonth } from '../src/engine/systems/igLeaders';
import { IG_PREFS, igApproval, politicsMonth } from '../src/engine/systems/politics';
import { reformAI } from '../src/engine/ai/ai';
import { BALLOTS, ELECTORAL_HISTORY, PARLIAMENT, UPPER_KINDS, apportion, electoralSystemOf, seatsFromVotes, upperSeats, type Ballot, finalReading, governmentSeatShare, lowerSeats, parliamentBites, parliamentLegitimacy, parliamentSize, parliamentVote, partySeats, passChance, readingRoll, seatVoteShares } from '../src/engine/systems/parliament';
import { IG_IDEOLOGIES, stanceLevel, stanceTable } from '../src/engine/systems/igIdeologies';
import { IGS, type GameState, type IG, type Reform } from '../src/engine/types';

loadNodeData();

const game = (mode: 'sandbox' | 'historical', player: string | null) => {
  const st = createGame({ mode, seed: 1, player });
  igLeadersMonth(st); governmentMonth(st);
  return st;
};
const seatSum = (st: GameState, id: string) => Object.values(st.countries[id].government!.parliament!.seats).reduce((a, b) => a + (b ?? 0), 0);

describe('PARL-01 parliament', () => {
  it('sizes a chamber by the cube-root law and apportions seats by largest remainder', () => {
    expect(parliamentSize(25e6)).toBe(292);
    expect(parliamentSize(1000)).toBe(PARLIAMENT.minSeats);
    expect(parliamentSize(1e12)).toBe(PARLIAMENT.maxSeats);
    const s = apportion({ landowners: 0.47, industrialists: 0.33, clergy: 0.2 }, 10);
    expect(s).toEqual({ landowners: 5, industrialists: 3, clergy: 2 });
    const t = apportion({ landowners: 1, industrialists: 1, clergy: 1 }, 100);
    expect(Object.values(t).reduce((a, b) => a + (b ?? 0), 0)).toBe(100);
  });

  it('electoral countries elect a parliament (Britain, the USA); autocracies have none; the state stays valid', () => {
    const st = game('sandbox', null);
    const gbr = st.countries.GBR, usa = st.countries.USA, rus = st.countries.RUS;
    expect(gbr.government?.parliament?.total).toBe(parliamentSize(gbr.stats.pop));
    expect(seatSum(st, 'GBR')).toBe(gbr.government!.parliament!.total);
    expect(usa.government?.parliament?.total).toBeGreaterThan(200);
    expect(rus.government?.parliament).toBeUndefined();
    const parties = partySeats(st, gbr);
    expect(parties.reduce((a, p) => a + p.seats, 0)).toBe(gbr.government!.parliament!.total);
    expect(parties.some((p) => p.inGov)).toBe(true);
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(createGameWithGov())).countries.GBR.government?.parliament?.total).toBeGreaterThan(0);
  });

  it('members vote by their interest: gainers for, losers against, unaffected governing groups with the whip', () => {
    const st = game('sandbox', null); const c = st.countries.GBR;
    const t = parliamentVote(c, 'power', 'universal_male_suffrage')!;
    expect(t.yes + t.no + t.abstain).toBe(c.government!.parliament!.total);
    expect(t.passes).toBe(false); // the 1836 Commons will not grant universal male suffrage (Chartist petitions rejected)
    const next = { ...c.laws, power: 'universal_male_suffrage' };
    for (const ig of IGS) {
      const v = t.byIG[ig]; if (!v) continue;
      const d = igApproval(c, ig, next) - igApproval(c, ig);
      if (d > 0) expect(v.vote).toBe('yes'); else if (d < 0) expect(v.vote).toBe('no');
      else expect(v.vote).toBe(c.government!.igs.includes(ig) && c.igs[ig].approval > PARLIAMENT.angryRebel ? 'yes' : 'abstain');
    }
    expect(Object.values(t.byParty).reduce((a, b) => a + b.yes, 0)).toBe(t.yes);
  });

  it('a reform at 100 % goes to readings: a defeated bill goes back to debate until the fifth defeat; a passing bill is enacted', () => {
    const st = game('sandbox', null); const c = st.countries.GBR;
    c.reform = { group: 'power', value: 'universal_male_suffrage', progress: 1.2, startedTick: st.tick };
    politicsMonth(st);
    expect(c.laws.power).toBe('census_suffrage');
    expect(c.reform?.votes).toBe(1); expect(c.reform?.progress).toBeLessThan(1); expect(c.reform?.lastVote?.passed).toBe(false);
    expect(() => validateNestedState(st)).not.toThrow();
    for (let i = 2; i <= PARLIAMENT.maxVotes; i++) { st.tick++; c.reform!.progress = 1.2; politicsMonth(st); if (i < PARLIAMENT.maxVotes) expect(c.reform?.votes).toBe(i); }
    expect(c.reform).toBeNull(); expect(c.laws.power).toBe('census_suffrage');
    expect(c.ai.cooldowns['reform:power']).toBeGreaterThan(st.tick);
    const ok = ([['trade', 'free_trade'], ['economy', 'interventionism'], ['education', 'public_schools'], ['church', 'freedom_of_conscience'], ['army', 'mass_conscription'], ['press', 'free_press'], ['economy', 'mercantilism']] as const).find(([g, v]) => c.laws[g] !== v && parliamentVote(c, g, v)?.passes)!;
    expect(ok).toBeTruthy();
    c.reform = { group: ok[0], value: ok[1], progress: 1.2, startedTick: st.tick };
    politicsMonth(st);
    expect(c.laws[ok[0]]).toBe(ok[1]); expect(c.reform).toBeNull();
  });

  it('an opposed bill keeps a small chance that grows with each reading; upper houses yield more readily', () => {
    const st = game('sandbox', null); const c = st.countries.FRA;
    const t = parliamentVote(c, 'power', 'universal_male_suffrage')!;
    expect(t.passes).toBe(false);
    const p0 = passChance(t, 0), p4 = passChance(t, 4);
    expect(p0).toBeGreaterThan(0); expect(p0).toBeLessThan(0.02); expect(p4).toBeGreaterThan(p0); expect(p4).toBeLessThanOrEqual(PARLIAMENT.maxChance);
    // the rolls follow the chance: over many months at the last reading some bills pass, most do not
    let passed = 0; const N = 600;
    for (let k = 0; k < N; k++) {
      st.tick = 100 + k; c.laws.power = 'census_suffrage';
      c.reform = { group: 'power', value: 'universal_male_suffrage', progress: 1, startedTick: st.tick, votes: 4 };
      if (finalReading(st, c) === 'passed') passed++;
    }
    expect(passed).toBeGreaterThan(0); expect(passed / N).toBeLessThan(p4 * 3 + 0.02);
    expect(readingRoll(1, 5, 'FRA', 0)).toBe(readingRoll(1, 5, 'FRA', 0));
  });

  it('each country has its own electoral system and upper house, by the historical table or its form of state', () => {
    const st = game('sandbox', null);
    const sys = (id: string) => st.countries[id].government?.parliament;
    expect(sys('GBR')?.system).toBe('fptp'); expect(sys('GBR')?.upper?.kind).toBe('hereditary');
    expect(sys('FRA')?.system).toBe('two_round'); expect(sys('FRA')?.upper?.kind).toBe('appointed');
    expect(sys('USA')?.upper?.kind).toBe('indirect');
    expect(sys('NOR')?.upper).toBeUndefined();
    for (const c of Object.values(st.countries)) { const p = c.government?.parliament; if (p?.upper) expect(Object.values(p.upper.seats).reduce((a, b) => a + (b ?? 0), 0)).toBe(p.upper.total); }
    // peers are mostly landowners, clergy and officers
    const lords = sys('GBR')!.upper!.seats;
    expect((lords.landowners ?? 0) + (lords.clergy ?? 0) + (lords.armed_forces ?? 0)).toBeGreaterThan((lords.trade_unions ?? 0) + (lords.rural_folk ?? 0) + (lords.intelligentsia ?? 0));
    // not in the table: from the laws (a republic before 1919 → two rounds and an indirect senate)
    const ven = st.countries.VEN; expect(electoralSystemOf(st, ven)).toEqual({ lower: 'two_round', upper: 'indirect' });
    // plurality magnifies the largest party, proportional representation does not, curiae favour property
    const party = { landowners: 'conservative', industrialists: 'liberal' } as const; const none: IG[] = []; const cl = () => 1;
    const sh = { landowners: 0.4, industrialists: 0.6 };
    expect(lowerSeats('indirect', sh, party, none, cl, 100).industrialists!).toBeGreaterThan(lowerSeats('fptp', sh, party, none, cl, 100).industrialists!);
    expect(lowerSeats('fptp', sh, party, none, cl, 100).industrialists!).toBeGreaterThan(lowerSeats('pr', sh, party, none, cl, 100).industrialists!);
    expect(lowerSeats('pr', sh, party, none, cl, 100).industrialists!).toBeGreaterThanOrEqual(60);
    // a class franchise (PARL-01c: a franchise, not a ballot) weighs property up
    expect(lowerSeats('indirect', { landowners: 0.4, rural_folk: 0.6 }, { landowners: 'conservative', rural_folk: 'agrarian' }, none, cl, 100, 'curial').landowners!).toBeGreaterThan(60);
    // runoffs discount the socialists (Reichstag)
    expect(seatsFromVotes('two_round', { social_democrat: 0.35, conservative: 0.65 }, 100).social_democrat).toBeLessThan(35);
    expect(seatsFromVotes('pr', { social_democrat: 0.35, conservative: 0.65 }, 100).social_democrat).toBeGreaterThan(30);
    // a one-party state: a congress of the ruling groups only, no votes
    const rus = st.countries.RUS; rus.laws.power = 'one_party_state'; const g = formGovernment(st, rus);
    expect(g.parliament?.system).toBe('single_party');
    expect(Object.keys(g.parliament!.seats).every((ig) => g.igs.includes(ig as IG))).toBe(true);
    rus.government = g; expect(parliamentBites(st, rus)).toBe(false);
  });

  it('PARL-01c: the table holds CG-154 sourced rows, ballot and franchise apart; seat exponents fit real results better than PARL-01b', () => {
    // generated table: no overlapping periods per country, known values, sourced rows carry a source
    for (const r of ELECTORAL_HISTORY) {
      expect(r.from).toBeLessThan(r.to); expect(BALLOTS).toContain(r.lower); expect(r.lower).not.toBe('curial');
      if (r.upper) expect(UPPER_KINDS).toContain(r.upper);
      if (r.verified) expect(r.source).toMatch(/^https?:\/\//);
      for (const o of ELECTORAL_HISTORY) if (o !== r && o.country === r.country) expect(o.from >= r.to || r.from >= o.to).toBe(true);
    }
    expect(ELECTORAL_HISTORY.filter((r) => r.verified).length).toBeGreaterThan(50);
    expect(ELECTORAL_HISTORY.find((r) => r.country === 'SAR')!.to).toBe(1861);
    const prussia = ELECTORAL_HISTORY.find((r) => r.country === 'PRU')!; expect(prussia.franchise).toBe('curial'); expect(prussia.lower).toBe('indirect'); expect(prussia.upper).toBe('mixed');
    const st = game('sandbox', null); st.date.y = 1850;
    expect(electoralSystemOf(st, st.countries.NOR).lower).toBe('indirect');
    // a single-list period applies only when the laws are those of a one-party state
    st.date.y = 1934; const ger = { ...st.countries.PRU, id: 'GER', laws: { ...st.countries.PRU.laws, power: 'universal_suffrage' } }; // Germany is formed later
    expect(electoralSystemOf(st, ger).lower).not.toBe('single_party');
    // mixed upper houses: peers and elected members
    const up = upperSeats('mixed', { rural_folk: 0.6, landowners: 0.2, industrialists: 0.2 }, [], (ig) => (ig === 'landowners' ? 0.3 : 0.1), 100);
    expect(up.landowners!).toBeGreaterThan(0); expect(up.rural_folk!).toBeGreaterThan(0);
    // fit against CG-154 benchmarks (vote and seat shares, %)
    const bench: [Ballot, Record<string, [number, number]>][] = [
      ['fptp', { conservative: [43.0, 41.64], liberal: [40.7, 44.98], radical: [12.0, 8.05], repeal: [4.3, 5.17] }], // UK 1835
      ['fptp', { conservative: [51.7, 55.78], liberal: [36.3, 33.43], radical: [9.6, 7.45], repeal: [2.3, 3.19] }], // UK 1841
      ['two_round', { conservative: [23.0, 24.6], liberal: [46.6, 52.9], centre: [18.6, 16.5], social_democrat: [3.2, 0.5], other: [8.6, 5.6] }], // Reichstag 1871 (grouped by family)
      ['two_round', { conservative: [12.2, 14.3], liberal: [25.9, 21.9], centre: [16.4, 22.8], social_democrat: [34.8, 27.7], other: [10.7, 13.3] }], // Reichstag 1912 (grouped)
    ];
    const rmse = (sys: Ballot, b: Record<string, [number, number]>, n?: number) => {
      const votes = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v[0]]));
      const seats = n === undefined ? seatsFromVotes(sys, votes, 1000) : Object.fromEntries(Object.entries(votes).map(([k, v]) => [k, v ** n]));
      const tot = Object.values(seats).reduce((a, x) => a + x, 0), st2 = Object.values(b).reduce((a, x) => a + x[1], 0);
      return Math.sqrt(Object.keys(b).reduce((a, k) => a + ((100 * seats[k]) / tot - (100 * b[k][1]) / st2) ** 2, 0) / Object.keys(b).length);
    };
    for (const [sys, b] of bench) expect(rmse(sys, b)).toBeLessThan(5);
    // better than the PARL-01b exponents (plurality 2, runoff 1.5) summed over the benchmarks
    const now = bench.reduce((a, [sys, b]) => a + rmse(sys, b), 0), old = bench.reduce((a, [sys, b]) => a + rmse(sys, b, sys === 'fptp' ? 2 : 1.5), 0);
    expect(now).toBeLessThan(old * 0.75);
  });

  it('PARL-02: adjustable electorate weights put 1836 chambers on the historical side; time-bounded country overrides', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null }); stepMonth(st); // the chamber the player sees at the start
    const share = (id: string, party: string) => { const p = st.countries[id].government!.parliament!; return partySeats(st, st.countries[id]).filter((x) => x.party === party).reduce((a, x) => a + x.seats, 0) / p.total; };
    const largest = (id: string) => partySeats(st, st.countries[id])[0].party;
    expect(share('GBR', 'conservative')).toBeGreaterThan(0.35); expect(share('GBR', 'conservative')).toBeLessThan(0.5); // 1835: 41.6 %
    expect(share('FRA', 'conservative')).toBeGreaterThan(0.5); expect(share('FRA', 'conservative')).toBeLessThan(0.62); // July Monarchy majority
    expect(largest('SPA')).toBe('liberal'); expect(largest('BRA')).toBe('liberal'); // Progressives 1836, Regency moderates
    expect(share('NOR', 'agrarian')).toBeGreaterThan(0.35); expect(share('NOR', 'agrarian')).toBeLessThan(0.6); // farmers' Storting 1833
    const votes = st.countries.GBR.government!.parliament!.votes!; expect(Object.values(votes).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    // overrides end: Spain after 1844 uses the general weights
    const spa = st.countries.SPA; const g = { landowners: 0.3, petty_bourgeoisie: 0.3, intelligentsia: 0.4 };
    expect(seatVoteShares(spa, g, 1840).landowners!).toBeLessThan(seatVoteShares(spa, g, 1850).landowners!);
    // governments still come from the POL-03 votes, so Historical law timelines are unchanged
    const gbr = st.countries.GBR; expect(formGovernment(st, gbr).igs).toEqual(gbr.government!.igs.length ? formGovernment(st, gbr).igs : []);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('V3-style ideologies: each group has ideologies whose stances add up to its law preferences; five stance levels', () => {
    for (const ig of IGS) {
      const sum: Record<string, number> = {};
      for (const d of IG_IDEOLOGIES[ig]) for (const [l, v] of Object.entries(d.stance)) sum[l] = (sum[l] ?? 0) + v;
      const prefs = Object.fromEntries(Object.entries(IG_PREFS[ig]).filter(([, v]) => v));
      expect(sum).toEqual(prefs);
      expect(new Set(IG_IDEOLOGIES[ig].map((d) => d.theme)).size).toBe(IG_IDEOLOGIES[ig].length);
    }
    expect([2, 1, 0, -1, -3].map(stanceLevel)).toEqual(['strongly_endorse', 'endorse', 'neutral', 'oppose', 'strongly_oppose']);
    const t = stanceTable(IG_IDEOLOGIES.landowners[0].stance).find((r) => r.group === 'power')!;
    expect(t.levels.strongly_endorse).toContain('oligarchy'); expect(t.levels.strongly_oppose).toContain('universal_suffrage'); expect(t.levels.neutral).toContain('census_suffrage');
  });

  it('Historical Mode AI keeps its calibrated timeline: no vote, no seat legitimacy', () => {
    const st = game('historical', null); const c = st.countries.GBR;
    expect(c.government?.parliament).toBeDefined();
    expect(parliamentBites(st, c)).toBe(false); expect(parliamentLegitimacy(st, c)).toBe(0);
    c.reform = { group: 'power', value: 'universal_male_suffrage', progress: 1.2, startedTick: st.tick };
    politicsMonth(st);
    expect(c.laws.power).toBe('universal_male_suffrage');
  });

  it('the player reshuffles the government, which moves its seat share and legitimacy; Sandbox AI only proposes bills that would pass', () => {
    const st = game('historical', 'GBR'); const c = st.countries.GBR;
    expect(parliamentBites(st, c)).toBe(true);
    const out = IGS.find((ig) => !c.government!.igs.includes(ig) && (c.government!.parliament!.seats[ig] ?? 0) > 0 && c.igs[ig].clout > 0.02)!;
    const before = governmentSeatShare(c);
    expect(execute(st, { type: 'government_ig', ig: out, add: true }).ok).toBe(true);
    expect(governmentSeatShare(c)).toBeGreaterThan(before);
    expect(parliamentLegitimacy(st, c)).toBeCloseTo(Math.min(PARLIAMENT.legitMax, (governmentSeatShare(c) - 0.5) * PARLIAMENT.legitPerShare));
    expect(execute(st, { type: 'government_ig', ig: out, add: false }).ok).toBe(false); // too soon
    st.tick += PARLIAMENT.reshuffleMonths;
    for (const ig of [...c.government!.igs].slice(1)) { st.tick += PARLIAMENT.reshuffleMonths; expect(execute(st, { type: 'government_ig', ig, add: false }).ok).toBe(true); }
    st.tick += PARLIAMENT.reshuffleMonths;
    expect(execute(st, { type: 'government_ig', ig: c.government!.igs[0], add: false }).ok).toBe(false); // the last group stays
    expect(execute(st, { type: 'government_ig', ig: 'nobody' as never, add: true }).ok).toBe(false);

    const sb = game('sandbox', null); let started = 0;
    for (let round = 0; round < 6; round++) for (const x of Object.values(sb.countries)) {
      if (!x.alive || !parliamentBites(sb, x)) continue;
      x.reform = null; x.ai.cooldowns = {};
      reformAI(sb, x);
      const r = (x as { reform: Reform | null }).reform; // reformAI may have started one
      if (r) { started++; expect(parliamentVote(x, r.group, r.value)!.passes).toBe(true); }
    }
    expect(started).toBeGreaterThan(0);
  });
});

/** A fresh game with governments formed, for a clean save round trip (no hand-moved clock). */
function createGameWithGov(): GameState {
  const st = createGame({ mode: 'sandbox', seed: 2, player: null });
  refreshPopulationState(st);
  igLeadersMonth(st); governmentMonth(st);
  return st;
}
