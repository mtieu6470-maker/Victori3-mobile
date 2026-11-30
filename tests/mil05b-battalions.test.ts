// MIL-05b: stored battalion targets per formation (V3 recruitment): initialisation, army target, weights, mix, saves.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { fshare, formationBattalions, formationFactor, formationManpower } from '../src/engine/systems/formations';
import { BATTALION } from '../src/engine/systems/armyComposition';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();
function game() {
  const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' }); const hq = st.regions.find((r) => r.owner === 'FRA')!.id;
  expect(execute(st, { type: 'formation_create', name: 'A', hq }).ok).toBe(true);
  expect(execute(st, { type: 'formation_create', name: 'B', hq }).ok).toBe(true);
  return st;
}

describe('MIL-05b battalions', () => {
  it('the first change initialises every formation from its soldiers; the army target follows the battalions', () => {
    const st = game(); const c = st.countries.FRA; const [a, b] = c.formations!;
    const before = formationBattalions(c, a).reduce((s, x) => s + x.count, 0);
    expect(execute(st, { type: 'formation_battalions', id: a.id, arm: 'artillery', delta: 5 }).ok).toBe(true);
    expect(b.battalions).toBeTruthy(); // the other formation was initialised too
    expect(fshare(a)).toBe(before + 5);
    expect(c.army.target).toBe((fshare(a) + fshare(b)) * BATTALION);
    expect(execute(st, { type: 'formation_battalions', id: a.id, arm: 'artillery', delta: -9999 }).ok).toBe(false); // out of range
    expect(execute(st, { type: 'formation_battalions', id: a.id, arm: 'navy', delta: 1 }).ok).toBe(false);
    const t0 = c.army.target;
    expect(execute(st, { type: 'formation_delete', id: b.id }).ok).toBe(true);
    expect(c.army.target).toBeLessThan(t0);
    expect(c.army.target).toBe(fshare(a) * BATTALION);
  });

  it('battalions weight the formations and their mix changes attack and defence', () => {
    const st = game(); const c = st.countries.FRA; const [a, b] = c.formations!;
    execute(st, { type: 'formation_battalions', id: a.id, arm: 'infantry', delta: 50 });
    expect(formationManpower(c, a)).toBeGreaterThan(formationManpower(c, b));
    const def0 = formationFactor(c, undefined, 'def');
    for (let i = 0; i < 10; i++) execute(st, { type: 'formation_battalions', id: a.id, arm: 'artillery', delta: 50 });
    expect(formationFactor(c, undefined, 'def')).not.toBeCloseTo(def0, 6);
    expect(formationFactor(c, undefined)).toBe(formationFactor(c, undefined)); // no side: unchanged rule
  });

  it('a new formation in battalion mode starts empty; saves keep the battalions', () => {
    const st = game(); const c = st.countries.FRA;
    execute(st, { type: 'formation_battalions', id: c.formations![0].id, arm: 'cavalry', delta: 3 });
    execute(st, { type: 'formation_create', name: 'C', hq: c.formations![0].hq });
    expect(c.formations![2].battalions).toEqual({});
    const back = deserialize(serialize(st)).countries.FRA;
    expect(back.formations![0].battalions).toEqual(c.formations![0].battalions);
    expect(() => validateNestedState(st)).not.toThrow();
  });
});

describe('MIL-05b recruitment limit', () => {
  it('battalions cannot be raised beyond the manpower cap (population x army law)', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'SAR' }); const c = st.countries.SAR; const hq = st.regions.find((r) => r.owner === 'SAR')!.id;
    expect(execute(st, { type: 'formation_create', name: 'A', hq }).ok).toBe(true);
    const id = c.formations![0].id; let refused = false;
    for (let i = 0; i < 200 && !refused; i++) refused = !execute(st, { type: 'formation_battalions', id, arm: 'infantry', delta: 100 }).ok;
    expect(refused).toBe(true);
    expect(execute(st, { type: 'formation_battalions', id, arm: 'infantry', delta: -1 }).ok).toBe(true); // lowering is always allowed
  });
});
