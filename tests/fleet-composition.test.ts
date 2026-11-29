// FLEET-02: role shares come from the sourced CSV; composition sums to the strength and respects unlocked classes.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../tools/lib/csv';
import { FLEET_ROLES, ROLE_MIX, CLASS_ROLE, fleetComposition, principalRole, roleShares } from '../src/engine/systems/fleet';
import { SHIP_CLASSES } from '../src/engine/systems/armyComposition';

const csv = parseCsv(readFileSync('historical_data/navy/naval_counts_by_class.csv', 'utf8')).slice(1);
const BASIS: Record<number, string[] | null> = { 1836: ['Russian Empire'], 1900: ['United States'], 1914: ['United Kingdom', 'France', 'German Empire', 'Empire of Japan', 'United States'], 1930: ['United States'], 1945: ['United States'], 1980: ['United States'], 2026: null };

describe('FLEET-02 fleet composition', () => {
  it('ROLE_MIX equals the shares recomputed from the sourced counts', () => {
    for (const [y, n, sh] of ROLE_MIX) {
      const t: Record<string, number> = {};
      for (const [year, , ent, cls, count, , , , , sub] of csv) {
        if (Number(year) !== y || !count || sub || (BASIS[y] && !BASIS[y]!.includes(ent))) continue;
        const r = principalRole(cls, y); if (r) t[r] = (t[r] ?? 0) + Number(count);
      }
      const tot = Object.values(t).reduce((a, b) => a + b, 0);
      expect(tot).toBe(n);
      for (const r of FLEET_ROLES) expect(sh[r] ?? 0).toBeCloseTo((t[r] ?? 0) / tot, 3);
    }
  });
  it('every ship class has a role; shares sum to 1 in every year', () => {
    for (const k of SHIP_CLASSES) expect(CLASS_ROLE[k.id]).toBeTruthy();
    for (let y = 1836; y <= 2026; y += 5) expect(FLEET_ROLES.reduce((s, r) => s + roleShares(y)[r], 0)).toBeCloseTo(1, 2);
  });
  it('composition sums to the strength and drops roles without a class', () => {
    const c = { navy: { strength: 300, target: 300, quality: 1 } };
    const early = fleetComposition(c, 1950, [{ id: 'ship_of_the_line' }]);
    expect(early.some((p) => p.role === 'submarine' || p.role === 'carrier')).toBe(false);
    expect(early.reduce((s, p) => s + p.ships, 0)).toBeCloseTo(300, 6);
    const late = fleetComposition(c, 1950, SHIP_CLASSES);
    expect(late.find((p) => p.role === 'carrier')?.lead).toBe([...SHIP_CLASSES].reverse().find((k) => CLASS_ROLE[k.id] === 'carrier')!.id); // newest carrier class
    expect(late.reduce((s, p) => s + p.ships, 0)).toBeCloseTo(300, 6);
  });
});
