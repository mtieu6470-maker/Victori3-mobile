// BUREAU-01: administrative need grows with territory and population; a shortfall lowers tax efficiency; AI funds it.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { BUREAU, adminCoverage, adminNeed, adminShortfall, aiAdminBudget } from '../src/engine/systems/bureaucracy';
import { computeEconomy } from '../src/engine/systems/economy';
import { budgetAI } from '../src/engine/ai/ai';

loadNodeData();

describe('BUREAU-01 administrative capacity', () => {
  it('a larger, more populous state needs more administration; hereditary office costs more than appointed', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const small = Object.values(st.countries).find((c) => c.alive && !c.decentralized && st.regions.filter((r) => r.owner === c.id).length === 1 && (c.laws as Record<string, string>).bureaucracy === 'appointed_bureaucrats')!;
    const gbr = st.countries.GBR;
    expect(adminNeed(st, gbr)).toBeGreaterThan(adminNeed(st, small));
    const before = adminNeed(st, gbr);
    (gbr.laws as Record<string, string>).bureaucracy = 'hereditary_bureaucrats';
    expect(adminNeed(st, gbr)).toBeCloseTo(before * BUREAU.law.hereditary_bureaucrats, 12);
    (gbr.laws as Record<string, string>).bureaucracy = 'elected_bureaucrats';
    expect(adminNeed(st, gbr)).toBeLessThan(before);
  });

  it('an administration below its need collects less tax; the AI funds the need', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'RUS' });
    const c = st.countries.RUS;
    c.budget.admin = adminNeed(st, c);
    expect(adminCoverage(st, c)).toBeCloseTo(1, 12);
    expect(adminShortfall(st, c)).toBe(0);
    computeEconomy(st);
    const taxFull = c.finance!.tax;
    c.budget.admin = adminNeed(st, c) * 0.5;
    expect(adminShortfall(st, c)).toBeCloseTo(BUREAU.shortfall * 0.5, 12);
    computeEconomy(st);
    expect(c.finance!.tax).toBeLessThan(taxFull);
    const ai = st.countries.QNG;
    budgetAI(st, ai);
    expect(ai.budget.admin).toBeCloseTo(aiAdminBudget(st, ai), 12);
    expect(adminCoverage(st, ai)).toBe(1);
    expect(ai.budget.admin).toBeGreaterThanOrEqual(0.15);
  });
});
