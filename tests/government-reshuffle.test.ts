// GOV-02: the player chooses the groups in government (majority of the last vote with elections, enough clout without).
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { GOV, RESHUFFLE, governmentMonth, voteShareOf } from '../src/engine/systems/government';
import { IGS, type IG } from '../src/engine/types';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('GOV-02 government reshuffle', () => {
  it('without elections: enough clout is needed; it costs legitimacy, has a cooldown and stands until changed', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'RUS' });
    const c = st.countries.RUS; c.laws.power = 'autocracy'; delete c.government;
    governmentMonth(st);
    expect(st.countries[c.id].government?.elections).toBe(false);
    const byClout = [...IGS].filter((ig) => c.igs[ig].clout > RESHUFFLE.minGroupClout).sort((a, b) => c.igs[b].clout - c.igs[a].clout);
    const weak = byClout.slice(-1) as IG[];
    expect(c.igs[weak[0]].clout).toBeLessThan(RESHUFFLE.minClout);
    expect(execute(st, { type: 'reshuffle_government', igs: weak }).reason).toBe('Too little clout to rule');
    const pick = [byClout[1], byClout[2]].filter(Boolean) as IG[];
    const enough = pick.reduce((s, x) => s + c.igs[x].clout, 0) >= RESHUFFLE.minClout ? pick : byClout.slice(0, 2) as IG[];
    const legit = c.legitimacy;
    expect(execute(st, { type: 'reshuffle_government', igs: enough }).ok).toBe(true);
    expect([...c.government!.igs].sort()).toEqual([...enough].sort());
    expect(c.government!.manual).toBe(true);
    expect(c.legitimacy).toBeCloseTo(Math.max(0, legit - RESHUFFLE.legitimacy));
    expect(execute(st, { type: 'reshuffle_government', igs: byClout.slice(0, 2) as IG[] }).ok).toBe(false); // cooldown
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).countries.RUS.government?.manual).toBe(true);
    // the yearly reshuffle of a government without elections keeps the player's choice
    st.tick = c.government!.nextElection; governmentMonth(st);
    expect([...c.government!.igs].sort()).toEqual([...enough].sort());
    st.tick += RESHUFFLE.cooldown;
    expect(execute(st, { type: 'reshuffle_government', igs: byClout.slice(0, 2) as IG[] }).ok).toBe(true);
  });

  it('with elections: the chosen parties need a majority of the last vote; the next election replaces the government', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const c = st.countries.GBR; c.laws.power = 'census_suffrage'; delete c.government;
    governmentMonth(st);
    expect(st.countries[c.id].government?.elections).toBe(true);
    const all = IGS.filter((ig) => c.igs[ig].clout > RESHUFFLE.minGroupClout);
    const minority = all.filter((ig) => voteShareOf(c, [ig]) < GOV.majority).slice(0, 1);
    expect(minority.length).toBe(1);
    expect(execute(st, { type: 'reshuffle_government', igs: minority }).reason).toBe('No majority from the last election');
    const sorted = [...all].sort((a, b) => voteShareOf(c, [b]) - voteShareOf(c, [a]));
    const majority: IG[] = []; for (const ig of sorted) { if (voteShareOf(c, majority) >= GOV.majority || majority.length >= RESHUFFLE.maxGroups) break; majority.push(ig); }
    expect(voteShareOf(c, majority)).toBeGreaterThanOrEqual(GOV.majority);
    expect(execute(st, { type: 'reshuffle_government', igs: majority }).ok).toBe(true);
    st.tick = c.government!.nextElection; governmentMonth(st);
    expect(c.government!.manual).toBeUndefined();
  });
});
