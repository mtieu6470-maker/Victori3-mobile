// TAX-01: consumption taxes by good.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { CONSUMPTION_TAX, consumptionTaxIncome } from '../src/engine/systems/consumptionTax';
import { marketOf } from '../src/engine/systems/economy';
import { authorityFree } from '../src/engine/systems/decrees';
import { execute } from '../src/engine/commands';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('TAX-01 consumption taxes', () => {
  it('a taxed good raises revenue, uses authority, lowers SoL and survives save', () => {
    const run = (tax: boolean) => {
      const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' }); stepMonth(st);
      const a0 = authorityFree(st.countries.GBR);
      if (tax) { expect(execute(st, { type: 'consumption_tax', good: 'grain', on: true }).ok).toBe(true); expect(authorityFree(st.countries.GBR)).toBe(a0 - CONSUMPTION_TAX.authority); }
      stepMonth(st); stepMonth(st);
      return st;
    };
    const a = run(false), b = run(true);
    expect(consumptionTaxIncome(b, b.countries.GBR, marketOf(b, b.countries.GBR))).toBeGreaterThan(0);
    expect(b.countries.GBR.finance?.consumption ?? 0).toBeGreaterThan(0);
    const sol = (st: typeof a) => st.regions.filter((r) => r.owner === 'GBR').reduce((s, r) => s + r.sol, 0);
    expect(sol(b)).toBeLessThan(sol(a));
    expect(deserialize(serialize(b)).countries.GBR.consumptionTaxes).toEqual(['grain']);
    expect(execute(b, { type: 'consumption_tax', good: 'grain', on: true }).ok).toBe(false);
    expect(execute(b, { type: 'consumption_tax', good: 'unobtainium', on: true }).ok).toBe(false);
    expect(execute(b, { type: 'consumption_tax', good: 'grain', on: false }).ok).toBe(true);
    expect(b.countries.GBR.consumptionTaxes).toBeUndefined();
  }, 60_000);
});
