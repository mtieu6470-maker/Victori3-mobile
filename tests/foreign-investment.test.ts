// FOREIGN-INV-01: investors build abroad under investment rights, are paid dividends, lose assets on war.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { signPact } from '../src/engine/systems/pacts';
import { constructionMonth, committedConstructionFunds } from '../src/engine/systems/economy';
import { FOREIGN, foreignAssetsMonth, foreignInvestment, investmentHosts } from '../src/engine/systems/foreignInvestment';
import { declareWar } from '../src/engine/systems/diplomacy';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();
const setup = (mode: 'sandbox' | 'historical') => {
  const st = createGame({ mode, seed: 1, player: null });
  signPact(st, 'MEX', 'GBR', [{ type: 'investment_rights', from: 'MEX', to: 'GBR' }], 10); // Mexico lets British capital in (returns there beat Britain's)
  st.countries.GBR.privatePool = 1e12; return st;
};
const tryInvest = (st: ReturnType<typeof createGame>) => { for (let i = 0; i < FOREIGN.period * 2 && !(st.constructionProjects ?? []).some((p) => p.investor === 'GBR'); i++) { st.tick++; foreignInvestment(st, st.countries.GBR); } };

describe('FOREIGN-INV-01 foreign investment', () => {
  it('investment rights let the investor fund a project in the host; the investor pays and owes it; on completion it holds an asset', () => {
    const st = setup('sandbox'); expect(investmentHosts(st, 'GBR')).toEqual(['MEX']); expect(investmentHosts(st, 'MEX')).toEqual([]);
    tryInvest(st);
    const p = (st.constructionProjects ?? []).find((x) => x.investor === 'GBR'); expect(p).toBeDefined(); expect(p!.countryId).toBe('MEX');
    expect(committedConstructionFunds(st, 'GBR', 'private')).toBeGreaterThan(0);
    const mexPool = st.countries.MEX.privatePool, gbrPool = st.countries.GBR.privatePool;
    for (let i = 0; i < 14 && (st.constructionProjects ?? []).some((x) => x.id === p!.id); i++) constructionMonth(st);
    expect(st.countries.GBR.privatePool).toBeLessThan(gbrPool); expect(st.countries.MEX.privatePool).toBeGreaterThanOrEqual(mexPool - 1e-6);
    const a = st.foreignAssets?.find((x) => x.investor === 'GBR'); expect(a).toBeDefined(); expect(a!.host).toBe('MEX');
    expect(() => validateNestedState(JSON.parse(JSON.stringify(st)))).not.toThrow();
    // dividends move money from host savings to investor savings (conserved)
    st.countries.MEX.privatePool = 1e9; const before = st.countries.MEX.privatePool + st.countries.GBR.privatePool;
    foreignAssetsMonth(st); expect(st.countries.MEX.privatePool).toBeLessThan(1e9);
    expect(st.countries.MEX.privatePool + st.countries.GBR.privatePool).toBeCloseTo(before, 0);
    // war expropriates
    declareWar(st, 'GBR', 'MEX', [{ by: 'GBR', type: 'humiliate', target: 'MEX' }]); foreignAssetsMonth(st);
    expect(st.foreignAssets?.find((x) => x.investor === 'GBR')).toBeUndefined();
  });
  it('Historical Mode AI does not invest abroad', () => {
    const st = setup('historical'); tryInvest(st); expect((st.constructionProjects ?? []).some((p) => p.investor === 'GBR')).toBe(false);
  });
  it('investors only go abroad when it pays better than at home (Egypt yields less than Britain)', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null }); st.countries.GBR.privatePool = 1e12;
    signPact(st, 'EGY', 'GBR', [{ type: 'investment_rights', from: 'EGY', to: 'GBR' }], 10);
    tryInvest(st); expect((st.constructionProjects ?? []).some((p) => p.investor === 'GBR')).toBe(false);
  });
});
