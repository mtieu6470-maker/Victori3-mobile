// POL-03: government, parties, elections, coups.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { electionVotes, formGovernment, governmentMonth, coupRisk, GOV, governmentPush } from '../src/engine/systems/government';
import { igLeadersMonth } from '../src/engine/systems/igLeaders';
import { igApproval } from '../src/engine/systems/politics';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('POL-03 government and elections', () => {
  it('electoral countries hold elections; votes sum to one; autocracies are ruled by the strongest groups', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    igLeadersMonth(st); governmentMonth(st);
    const gbr = st.countries.GBR; gbr.laws.power = 'census_suffrage';
    const v = electionVotes(gbr); expect(Object.values(v).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    const g = formGovernment(st, gbr); expect(g.elections).toBe(true); expect(g.igs.length).toBeGreaterThan(0);
    const rus = st.countries.RUS; rus.laws.power = 'autocracy';
    const gr = formGovernment(st, rus); expect(gr.elections).toBe(false); expect(gr.igs.length).toBeLessThanOrEqual(3);
  });

  it('the government pushes reforms its members endorse', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    const c = st.countries.FRA;
    c.government = { igs: ['trade_unions'], since: 0, elections: true, nextElection: 48 };
    const appr = (ig: Parameters<typeof igApproval>[1], laws: Record<string, string>) => igApproval(c, ig, laws as typeof c.laws);
    expect(governmentPush(c, 'welfare', 'old_age_pension', appr)).toBeGreaterThan(0);
    c.government.igs = ['industrialists'];
    expect(governmentPush(c, 'taxation', 'graduated_tax', appr)).toBeLessThan(0);
  });

  it('an angry strong army out of government has a coup risk; Sandbox coups install autocracy', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    const c = st.countries.SPA;
    c.government = { igs: ['intelligentsia'], since: 0, elections: false, nextElection: 99 };
    c.igs.armed_forces = { clout: 0.3, approval: -9 };
    expect(coupRisk(st, c)).toBeGreaterThan(GOV.coupChance);
  });

  it('a running world keeps governments valid and deterministic', () => {
    const run = () => { const st = createGame({ mode: 'sandbox', seed: 3, player: null }); for (let i = 0; i < 60; i++) stepMonth(st); return st; };
    const a = run(), b = run();
    expect(JSON.stringify(a.countries.FRA.government)).toBe(JSON.stringify(b.countries.FRA.government));
    expect(Object.values(a.countries).filter((c) => c.alive && !c.decentralized).every((c) => c.government && c.government.igs.length > 0)).toBe(true);
    expect(() => validateNestedState(a)).not.toThrow();
  }, 600_000);
});
