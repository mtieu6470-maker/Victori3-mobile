// ECON-DEBT-01: credit limit, risk-based interest and bankruptcy.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { CREDIT, creditLimit, interestRate } from '../src/engine/systems/economy';
import { stepMonth } from '../src/engine/simulation';

loadNodeData();

describe('ECON-DEBT-01 public credit', () => {
  it('interest rises with debt against the credit limit', () => {
    expect(interestRate(0, 100)).toBeCloseTo(CREDIT.base);
    expect(interestRate(creditLimit(100) * 0.5, 100)).toBeGreaterThan(CREDIT.base);
    expect(interestRate(creditLimit(100), 100)).toBeCloseTo(CREDIT.base + CREDIT.risk);
    expect(interestRate(creditLimit(100) * 1.5, 100)).toBeCloseTo(CREDIT.base + CREDIT.risk);
  });

  it('debt beyond the default threshold bankrupts the state with a five-year modifier', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    stepMonth(st);
    const c = st.countries.FRA;
    c.debt = creditLimit(c.income) * CREDIT.defaultAt * 3;
    const before = c.debt;
    stepMonth(st);
    expect(c.debt).toBeLessThan(before * 0.6);
    expect(c.modifiers?.some((m) => m.id === 'bankruptcy' && m.until - st.tick >= CREDIT.bankruptMonths - 2)).toBe(true);
  }, 120_000);
});
