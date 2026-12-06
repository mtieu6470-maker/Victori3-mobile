// FISC-01: gold-reserve limit — treasury above FISC.reserveMonths of income is lost.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { FISC, computeEconomy, reserveCap } from '../src/engine/systems/economy';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('FISC-01 gold-reserve limit', () => {
  it('reserves above the limit are lost (earmarks included); below it nothing changes', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const c = st.countries.GBR;
    computeEconomy(st);
    expect(c.finance?.reserveLoss).toBeUndefined(); // the 1836 treasuries are far below the limit
    c.treasury = c.income * FISC.reserveMonths * 3; c.statePool = c.treasury;
    computeEconomy(st);
    expect(c.treasury).toBeCloseTo(reserveCap(c.income), 0);
    expect(c.statePool).toBeLessThanOrEqual(c.treasury);
    expect(c.finance?.reserveLoss).toBeGreaterThan(0);
    expect(() => validateNestedState(st)).not.toThrow();
  });
});
