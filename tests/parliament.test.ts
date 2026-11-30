// PARL-01: parliament seats from elections and the final vote on laws.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';
import { refreshPopulationState } from '../src/engine/systems/populationCohorts';
import { governmentMonth } from '../src/engine/systems/government';
import { igLeadersMonth } from '../src/engine/systems/igLeaders';
import { igApproval, politicsMonth } from '../src/engine/systems/politics';
import { reformAI } from '../src/engine/ai/ai';
import { PARLIAMENT, apportion, governmentSeatShare, parliamentBites, parliamentLegitimacy, parliamentSize, parliamentVote, partySeats } from '../src/engine/systems/parliament';
import { IGS, type GameState, type Reform } from '../src/engine/types';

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

  it('a reform at 100 % goes to a vote: a rejected bill is sent back, a second defeat kills it; a passing bill is enacted', () => {
    const st = game('sandbox', null); const c = st.countries.GBR;
    c.reform = { group: 'power', value: 'universal_male_suffrage', progress: 1.2, startedTick: st.tick };
    politicsMonth(st);
    expect(c.laws.power).toBe('census_suffrage');
    expect(c.reform?.votes).toBe(1); expect(c.reform?.progress).toBeLessThan(1); expect(c.reform?.lastVote?.passed).toBe(false);
    expect(() => validateNestedState(st)).not.toThrow();
    c.reform!.progress = 1.2; politicsMonth(st);
    expect(c.reform).toBeNull(); expect(c.laws.power).toBe('census_suffrage');
    expect(c.ai.cooldowns['reform:power']).toBeGreaterThan(st.tick);
    const ok = ([['trade', 'free_trade'], ['economy', 'interventionism'], ['education', 'public_schools'], ['church', 'freedom_of_conscience'], ['army', 'mass_conscription'], ['press', 'free_press'], ['economy', 'mercantilism']] as const).find(([g, v]) => c.laws[g] !== v && parliamentVote(c, g, v)?.passes)!;
    expect(ok).toBeTruthy();
    c.reform = { group: ok[0], value: ok[1], progress: 1.2, startedTick: st.tick };
    politicsMonth(st);
    expect(c.laws[ok[0]]).toBe(ok[1]); expect(c.reform).toBeNull();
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
