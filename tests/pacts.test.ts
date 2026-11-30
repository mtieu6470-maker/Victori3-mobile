// TREATY-01: treaties with articles.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { stepMonth } from '../src/engine/simulation';
import { mod } from '../src/engine/mods';
import { declareWar } from '../src/engine/systems/diplomacy';
import { startPlay } from '../src/engine/systems/diplomaticPlays';
import { acceptance, pactsMonth, signPact, pactStanding, pactLeaver, PACT_LEAVE_AT, homePressure, articleValue } from '../src/engine/systems/pacts';
import { setRel } from '../src/engine/core';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('TREATY-01 treaties with articles', () => {
  it('articles take effect: trade, research, payments; the state stays valid', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    st.countries.FRA.income = 1e6; st.countries.FRA.treasury = 1e7; setRel(st, 'FRA', 'BEL', 80); // good relations: FRA is willing to pay
    const trade = mod(st.countries.BEL, 'trade'), research = mod(st.countries.BEL, 'research'), t0 = st.countries.BEL.treasury;
    signPact(st, 'FRA', 'BEL', [{ type: 'trade_privilege', from: 'FRA', to: 'BEL' }, { type: 'technology_sharing', from: 'FRA', to: 'BEL' }, { type: 'money_transfer', from: 'FRA', to: 'BEL', amount: 5e4 }], 10);
    expect(mod(st.countries.BEL, 'trade')).toBeCloseTo(trade + 0.05);
    expect(mod(st.countries.BEL, 'research')).toBeCloseTo(research + 0.1);
    st.tick++; pactsMonth(st);
    expect(st.countries.BEL.treasury).toBeCloseTo(t0 + 5e4);
    expect(() => validateNestedState(JSON.parse(JSON.stringify(st)))).not.toThrow();
  });

  it('non-aggression blocks war and crises; expiry ends the pact', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    signPact(st, 'PRU', 'AUS', [{ type: 'non_aggression', from: 'PRU', to: 'AUS' }], 5);
    expect(declareWar(st, 'PRU', 'AUS', [{ by: 'PRU', type: 'humiliate', target: 'AUS' }])).toBeNull();
    expect(typeof startPlay(st, 'AUS', 'PRU', [{ by: 'AUS', type: 'humiliate', target: 'PRU' }])).toBe('string');
    st.tick += 61; pactsMonth(st);
    expect(st.pacts ?? []).toHaveLength(0);
  });

  it('the AI weighs proposals; the player can propose and break (with a cost before the term)', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'FRA' });
    setRel(st, 'FRA', 'BEL', 80);
    const gift = [{ type: 'technology_sharing' as const, from: 'FRA', to: 'BEL' }];
    expect(acceptance(st, 'FRA', 'BEL', gift, 10)).toBeGreaterThan(acceptance(st, 'FRA', 'BEL', [{ type: 'technology_sharing', from: 'BEL', to: 'FRA' }], 10));
    expect(execute(st, { type: 'propose_pact', target: 'BEL', articles: gift, years: 10 }).ok).toBe(true);
    const inf = st.countries.FRA.infamy;
    expect(execute(st, { type: 'break_pact', pact: st.pacts![0].id }).ok).toBe(true);
    expect(st.countries.FRA.infamy).toBeGreaterThan(inf);
    expect(execute(st, { type: 'propose_pact', target: 'BEL', articles: gift, years: 99 }).ok).toBe(false);
  });

  it('AI countries conclude treaties deterministically over the years', () => {
    const run = () => { const st = createGame({ mode: 'sandbox', seed: 2, player: null }); for (let i = 0; i < 48; i++) stepMonth(st); return st; };
    const a = run(), b = run();
    expect(JSON.stringify(a.pacts ?? [])).toBe(JSON.stringify(b.pacts ?? []));
  }, 600_000);

  it('TREATY-02: a treaty is bilateral; an AI side that stops wanting it leaves, even if the other still does', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'FRA' });
    setRel(st, 'PRU', 'AUS', 70);
    signPact(st, 'PRU', 'AUS', [{ type: 'most_favoured_nation', from: 'PRU', to: 'AUS' }], 10, 'ai');
    const p = st.pacts![0];
    expect(pactStanding(st, p, 'PRU')).toBeGreaterThan(0); expect(pactLeaver(st, p)).toBeNull();
    st.tick++; pactsMonth(st); expect(st.pacts).toHaveLength(1); // content on both sides: nothing happens
    // relations collapse for AUS only in effect: make PRU the one that wants out (rivalry)
    st.rivalries.push(['AUS', 'PRU'].sort().join('|')); setRel(st, 'PRU', 'AUS', 10);
    const inf = st.countries.PRU.infamy, rel = pactStanding(st, p, 'PRU');
    expect(rel).toBeLessThan(PACT_LEAVE_AT);
    st.tick++; pactsMonth(st);
    expect(st.pacts).toHaveLength(0);
    expect(st.countries.PRU.infamy + st.countries.AUS.infamy).toBeGreaterThan(inf); // the leaver paid the cost
  });

  it('TREATY-02: the player is never forced out by the check; a war between the sides voids the treaty without a cost', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' });
    setRel(st, 'PRU', 'AUS', 70);
    signPact(st, 'PRU', 'AUS', [{ type: 'most_favoured_nation', from: 'PRU', to: 'AUS' }], 10);
    st.rivalries.push(['AUS', 'PRU'].sort().join('|')); setRel(st, 'PRU', 'AUS', 10);
    const p = st.pacts![0]; expect(pactLeaver(st, p)).toBe('AUS'); // only the AI side can leave
    st.rivalries.pop();
    st.wars.push({ id: 'w_test', kind: 'conquest', attackers: { members: ['AUS'], leader: 'AUS' }, defenders: { members: ['PRU'], leader: 'PRU' } } as any);
    const inf = st.countries.AUS.infamy; st.tick++; pactsMonth(st);
    expect(st.pacts).toHaveLength(0); expect(st.countries.AUS.infamy).toBe(inf);
  });

  it('TREATY-02b: the economy and trouble at home change what a country wants from a treaty', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'FRA' });
    setRel(st, 'PRU', 'AUS', 60);
    const fr = st.countries.PRU; fr.income = 1e6; fr.expense = 1e6; fr.treasury = 1e7; fr.legitimacy = 70; fr.radicalism = 0;
    signPact(st, 'PRU', 'AUS', [{ type: 'money_transfer', from: 'PRU', to: 'AUS', amount: 3e4 }, { type: 'guarantee_independence', from: 'PRU', to: 'AUS' }], 10, 'ai');
    const p = st.pacts![0];
    expect(homePressure(st, 'PRU')).toEqual({ fiscal: 0, unrest: 0, war: 0 });
    const calm = pactStanding(st, p, 'PRU'); expect(pactLeaver(st, p)).toBeNull();
    fr.expense = 1.5e6; // a deficit of half the income
    const broke = pactStanding(st, p, 'PRU'); expect(broke).toBeLessThan(calm);
    expect(pactStanding(st, p, 'AUS')).toBeGreaterThan(0); // the payee still wants it
    expect(pactLeaver(st, p)).toBe('PRU');
    fr.expense = 1e6; fr.legitimacy = 20; fr.radicalism = 0.4; // unrest only
    expect(homePressure(st, 'PRU').unrest).toBeGreaterThan(2); expect(pactStanding(st, p, 'PRU')).toBeLessThan(calm);
    // the receiving side of a transfer values it more in a deficit
    const ar = p.articles[0]; const au = st.countries.AUS; au.income = 1e6; au.expense = 1e6; const base = articleValue(st, ar, 'AUS'); au.expense = 2e6;
    expect(articleValue(st, ar, 'AUS')).toBeGreaterThan(base);
  });
});
