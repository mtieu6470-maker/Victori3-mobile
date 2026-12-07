// FISC-01: gold-reserve limit — treasury above FISC.reserveMonths of income is lost.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { FISC, computeEconomy, reserveCap } from '../src/engine/systems/economy';
import { validateNestedState } from '../src/engine/stateContract';
import { FISC2, budgetAI } from '../src/engine/ai/ai';

loadNodeData();

describe('FISC-01 gold-reserve limit', () => {
  it('reserves above the limit are lost (earmarks included); below it nothing changes', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const c = st.countries.GBR;
    computeEconomy(st);
    expect(c.finance?.reserveLoss).toBeUndefined(); // the 1836 treasuries are far below the limit
    c.treasury = c.income * FISC.reserveMonths * 3; c.statePool = c.treasury;
    computeEconomy(st);
    expect(c.finance?.reserveLoss).toBeGreaterThan(0);
    // FISC-04: per month at most max(a month's income, FISC.drain of the excess) is lost; the excess drains to the limit
    expect(c.finance!.reserveLoss!).toBeLessThanOrEqual(Math.max(c.income, FISC.drain * c.income * FISC.reserveMonths * 2) * 1.05);
    expect(c.treasury).toBeGreaterThan(reserveCap(c.income, c.gdp) * 1.5); // not wiped in one month
    expect(c.statePool).toBeLessThanOrEqual(c.treasury);
    for (let i = 0; i < 200 && c.treasury > reserveCap(c.income, c.gdp) * 1.001; i++) computeEconomy(st);
    expect(c.treasury).toBeLessThanOrEqual(reserveCap(c.income, c.gdp) * 1.001);
    expect(c.treasury).toBeGreaterThan(reserveCap(c.income, c.gdp) * 0.9);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('FISC-02: an AI state at its reserve limit raises school and health spending', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const c = st.countries.FRA;
    computeEconomy(st);
    c.treasury = 0; budgetAI(st, c);
    const edu = c.budget.education, health = c.budget.health;
    c.treasury = reserveCap(c.income, c.gdp); budgetAI(st, c);
    expect(c.budget.education).toBeCloseTo(edu + FISC2.education, 12);
    expect(c.budget.health).toBeCloseTo(health + FISC2.health, 12);
  });

  it('FISC-03: an AI state at its reserve limit and in surplus lowers taxes even when calm', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const c = st.countries.FRA;
    computeEconomy(st);
    c.radicalism = 0; c.expense = c.income * 0.5; c.taxRate = 0.09;
    c.treasury = 0; budgetAI(st, c);
    expect(c.taxRate).toBe(0.09); // calm and below the limit: unchanged
    c.treasury = reserveCap(c.income, c.gdp); budgetAI(st, c);
    expect(c.taxRate).toBeCloseTo(0.088, 12);
  });

  it('FISC-05: the limit does not shrink below a share of GDP; a cut made only for the limit stops at the floor', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const c = st.countries.FRA;
    computeEconomy(st);
    expect(reserveCap(0, c.gdp)).toBeCloseTo(c.gdp * FISC.gdpShare, 6);
    expect(reserveCap(c.income, c.gdp)).toBeGreaterThanOrEqual(reserveCap(c.income * 0.1, c.gdp)); // a lower income
    expect(reserveCap(c.income * 0.1, c.gdp)).toBeGreaterThanOrEqual(c.gdp * FISC.gdpShare); // never below the GDP share
    c.radicalism = 0; c.expense = c.income * 0.5; c.taxRate = FISC.atCapFloor;
    c.treasury = reserveCap(c.income, c.gdp); budgetAI(st, c);
    expect(c.taxRate).toBe(FISC.atCapFloor); // calm: no cut below the floor
    c.radicalism = 0.3; budgetAI(st, c);
    expect(c.taxRate).toBeCloseTo(FISC.atCapFloor - 0.002, 12); // unrest still allows deeper cuts
  });
});
