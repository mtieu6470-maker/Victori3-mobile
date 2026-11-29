// AI-MECH-01: Sandbox AI issues decrees and consumption taxes; Historical AI never does.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { authorityFree } from '../src/engine/systems/decrees';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('AI-MECH-01', () => {
  it('Sandbox AI uses decrees within its authority, deterministically', () => {
    const run = () => { const st = createGame({ mode: 'sandbox', seed: 4, player: null }); for (let i = 0; i < 18; i++) stepMonth(st); return st; };
    const a = run(), b = run();
    const users = Object.values(a.countries).filter((c) => c.decrees?.length);
    expect(users.length).toBeGreaterThan(10);
    for (const c of users) expect(authorityFree(c)).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(Object.values(a.countries).map((c) => [c.id, c.decrees ?? null, c.consumptionTaxes ?? null]))).toBe(JSON.stringify(Object.values(b.countries).map((c) => [c.id, c.decrees ?? null, c.consumptionTaxes ?? null])));
    expect(() => validateNestedState(a)).not.toThrow();
  }, 180_000);

  it('Historical AI never issues decrees or taxes', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    for (let i = 0; i < 12; i++) stepMonth(st);
    expect(Object.values(st.countries).some((c) => c.decrees || c.consumptionTaxes)).toBe(false);
  }, 120_000);
});
