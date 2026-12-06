// SUBSIDY-01: subsidised buildings stay open; the state pays their losses.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { stepMonth } from '../src/engine/simulation';

loadNodeData();

describe('SUBSIDY-01 subsidies', () => {
  it('a subsidised loss-making site keeps its utilisation and the bill reaches the budget', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    for (let i = 0; i < 2; i++) stepMonth(st);
    const loser = Object.entries(st.industry).find(([k, o]) => k.split('|')[1] !== 'railway' && st.regions.find((r) => r.id === k.split('|')[0])?.owner === 'GBR' && o.cost > o.revenue && o.util > 0);
    expect(loser).toBeDefined();
    const [key] = loser!; const b = key.split('|')[1];
    expect(execute(st, { type: 'subsidize', building: b, on: true }).ok).toBe(true);
    expect(execute(st, { type: 'subsidize', building: 'nope', on: true } as never).ok).toBe(false);
    const u0 = st.industry[key].util;
    for (let i = 0; i < 6; i++) stepMonth(st);
    expect(st.industry[key]?.util ?? 0).toBeGreaterThanOrEqual(u0);
    expect(st.countries.GBR.finance?.subsidies ?? 0).toBeGreaterThan(0);
    expect(execute(st, { type: 'subsidize', building: b, on: false }).ok).toBe(true);
    expect(st.countries.GBR.subsidies).toBeUndefined();
  }, 180_000);
});

describe('SUBSIDY-02 AI subsidies', () => {
  it('a solvent AI at war subsidises its arms works; a debt-free AI in surplus its railways; dropped when the reason ends', async () => {
    const { budgetAI } = await import('../src/engine/ai/ai');
    const { declareWar } = await import('../src/engine/systems/diplomacy');
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const fra = st.countries.FRA;
    st.wars = st.wars.filter((w) => !w.attackers.members.includes('FRA') && !w.defenders.members.includes('FRA')); // France fights in Algeria in 1836
    const reg = st.regions.find((r) => r.owner === 'FRA')!;
    reg.buildings.arms_works = Math.max(1, reg.buildings.arms_works); reg.buildings.railway = Math.max(1, reg.buildings.railway);
    fra.debt = 0; fra.income = 100; fra.expense = 50;
    budgetAI(st, fra);
    expect(fra.subsidies).toEqual(['railway']);
    declareWar(st, 'FRA', 'SPA', [{ by: 'FRA', type: 'humiliate', target: 'SPA' }]);
    fra.debt = 0; fra.income = 100; fra.expense = 50;
    budgetAI(st, fra);
    expect(fra.subsidies).toEqual(['arms_works', 'railway']);
    st.wars = []; fra.debt = 1e12; fra.income = 100; fra.expense = 50;
    budgetAI(st, fra);
    expect(fra.subsidies).toBeUndefined();
  });
});
