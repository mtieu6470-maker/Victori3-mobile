// TAX-CONS-01: consumption taxes on household goods.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { consumptionTaxBurden, consumptionTaxSlots } from '../src/engine/systems/economy';
import { stepMonth } from '../src/engine/simulation';

loadNodeData();

describe('TAX-CONS-01 consumption taxes', () => {
  it('slots by taxation law; a taxed good raises revenue and burdens the basket', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    stepMonth(st);
    const c = st.countries.FRA;
    c.laws.taxation = 'land_tax';
    expect(consumptionTaxSlots(c)).toBe(1);
    expect(execute(st, { type: 'consumption_tax', good: 'steel', on: true }).ok).toBe(false);
    expect(execute(st, { type: 'consumption_tax', good: 'textiles', on: true }).ok).toBe(true);
    expect(execute(st, { type: 'consumption_tax', good: 'luxury', on: true }).ok).toBe(false);
    expect(consumptionTaxBurden(c)).toBeGreaterThan(0);
    stepMonth(st);
    expect(c.finance?.consumption).toBeGreaterThan(0);
    expect(execute(st, { type: 'consumption_tax', good: 'textiles', on: false }).ok).toBe(true);
    expect(c.consumptionTaxes).toBeUndefined();
    expect(consumptionTaxBurden(c)).toBe(0);
  }, 120_000);
});
