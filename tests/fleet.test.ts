// FLEET-01: navy.strength is a ship count; the ship price rises with the era; old saves are re-expressed in ships.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { SHIP_COST_BASE, capitalFactor, migrateFleetUnits, navyCapital, shipCost, shipCostAt } from '../src/engine/systems/fleet';
import { navalStrength } from '../src/engine/systems/military';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('FLEET-01 ship price', () => {
  it('rises monotonically through the campaign and is continuous', () => {
    let prev = 0;
    for (let y = 1836; y <= 2026; y += 0.25) { const p = shipCost(y); expect(p).toBeGreaterThanOrEqual(prev); prev = p; }
    expect(shipCost(1700)).toBe(shipCost(1836)); expect(shipCost(3000)).toBeCloseTo(shipCost(2026), 0);
    expect(shipCost(1914)).toBeCloseTo(23.5e6, 0); // NAVY-CAL-01 recalibration (was 35e6)
    expect(capitalFactor(1914)).toBeCloseTo(23.5e6 / SHIP_COST_BASE, 6);
  });
  it('capital-equivalent keeps the pre-FLEET-01 magnitude for the same invested capital', () => {
    const c = { navy: { strength: 10, target: 10, quality: 1 } };
    expect(navyCapital(c, 1900)).toBeCloseTo(10 * shipCost(1900) / SHIP_COST_BASE, 6);
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    expect(navalStrength(st.countries.GBR, 1900)).toBeGreaterThan(navalStrength(st.countries.GBR, 1850));
  });
});

describe('FLEET-01 counts and saves', () => {
  it('new games are in ship units and the AI no longer targets thousands of ships', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    expect(st.fleetUnit).toBe('ships');
    for (let i = 0; i < 24; i++) stepMonth(st);
    const gbr = st.countries.GBR;
    expect(gbr.navy.target).toBeGreaterThan(50); expect(gbr.navy.target).toBeLessThan(1000);
    expect(gbr.navy.strength).toBeLessThan(1000);
    // upkeep is ships x price: the monthly navy line matches the formula within the shipyard discount
    const f = gbr.finance!; expect(f.navy).toBeGreaterThan(0);
    // the finance line is booked before the navy moves toward its target, which can shrink it by at most 3 % a month
    expect(f.navy).toBeLessThanOrEqual(gbr.navy.strength / 0.97 * shipCostAt(st) / 12 * 1.0001);
    expect(f.navy).toBeGreaterThanOrEqual(gbr.navy.strength * shipCostAt(st) / 12 * 0.8 / 1.03);
  });
  it('re-expresses a legacy save in ships, keeps the invested capital and is idempotent', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    const legacy = JSON.parse(serialize(st)); delete legacy.state.fleetUnit; // a pre-FLEET-01 save
    const capital0 = st.countries.GBR.navy.strength * 1; // legacy numbers meant capital / 150 000
    const loaded = deserialize(JSON.stringify(legacy));
    expect(loaded.fleetUnit).toBe('ships');
    expect(loaded.countries.GBR.navy.strength * shipCostAt(loaded)).toBeCloseTo(capital0 * SHIP_COST_BASE, 3);
    const again = deserialize(serialize(loaded));
    expect(again.countries.GBR.navy.strength).toBeCloseTo(loaded.countries.GBR.navy.strength, 9);
    const snap = loaded.countries.GBR.navy.strength; migrateFleetUnits(loaded);
    expect(loaded.countries.GBR.navy.strength).toBe(snap);
  });
});
