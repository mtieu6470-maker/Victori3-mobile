// ECON-FREIGHT-01: freight between markets falls over time; landed prices stay between the world and local price.
import { describe, expect, it } from 'vitest';
import { FREIGHT, freightRate, landedPrice } from '../src/engine/systems/economy';

describe('ECON-FREIGHT-01 freight', () => {
  it('bulky goods pay more; freight falls after 1850 to 30 % by 1913 and 15 % by 1960', () => {
    expect(FREIGHT.grain!).toBeGreaterThan(FREIGHT.textiles!); expect(FREIGHT.coal!).toBeGreaterThan(FREIGHT.luxury!);
    expect(freightRate('grain', 1840)).toBeCloseTo(0.45);
    expect(freightRate('grain', 1913)).toBeCloseTo(0.45 * 0.3);
    expect(freightRate('grain', 2000)).toBeCloseTo(0.45 * 0.15);
    expect(freightRate('grain', 1880)).toBeLessThan(freightRate('grain', 1860));
  });
  it('an importer pays world × (1 + freight), an exporter gets world ÷ (1 + freight), never past the local price', () => {
    expect(landedPrice(0.8, 0.5, 0.4)).toBeCloseTo(0.7);
    expect(landedPrice(0.6, 0.5, 0.4)).toBeCloseTo(0.6); // gap smaller than freight: no trade moves the price
    expect(landedPrice(0.3, 1, 0.25)).toBeCloseTo(0.8);
    expect(landedPrice(1, 1, 0.4)).toBe(1);
  });
});
