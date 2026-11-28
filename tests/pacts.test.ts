// TREATY-01: treaties with articles.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { stepMonth } from '../src/engine/simulation';
import { mod } from '../src/engine/mods';
import { declareWar } from '../src/engine/systems/diplomacy';
import { startPlay } from '../src/engine/systems/diplomaticPlays';
import { acceptance, pactsMonth, signPact } from '../src/engine/systems/pacts';
import { setRel } from '../src/engine/core';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('TREATY-01 treaties with articles', () => {
  it('articles take effect: trade, research, payments; the state stays valid', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    st.countries.FRA.income = 1e6; st.countries.FRA.treasury = 1e7;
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
});
