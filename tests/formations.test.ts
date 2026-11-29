// FORM-01: army formations with commanders.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { commandersMonth } from '../src/engine/systems/commanders';
import { FORMATION, formationFactor, formationManpower } from '../src/engine/systems/formations';
import { execute } from '../src/engine/commands';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('FORM-01 formations', () => {
  it('no formations = factor 1; overloading a commander costs; enough commanders pays; save keeps them', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'RUS' });
    commandersMonth(st);
    const c = st.countries.RUS;
    expect(formationFactor(c)).toBe(1);
    expect(execute(st, { type: 'formation_create', name: 'Quân đoàn 1', hq: c.capital }).ok).toBe(true);
    const f = c.formations![0];
    expect(formationManpower(c, f)).toBeCloseTo(c.army.manpower);
    expect(formationFactor(c)).toBeLessThan(1); // no commander
    const g = c.generals![0];
    expect(execute(st, { type: 'formation_update', id: f.id, addGeneral: g.id }).ok).toBe(true);
    const overloaded = formationFactor(c);
    if (c.army.manpower > FORMATION.commandLimit[g.rank]) expect(overloaded).toBeLessThan(1);
    // every general joins the formation: more command capacity, never worse
    for (const x of c.generals!.slice(1)) expect(execute(st, { type: 'formation_update', id: f.id, addGeneral: x.id }).ok).toBe(true);
    expect(formationFactor(c)).toBeGreaterThanOrEqual(overloaded);
    if (c.army.manpower <= c.generals!.reduce((t, x) => t + FORMATION.commandLimit[x.rank], 0)) expect(formationFactor(c)).toBeGreaterThan(1); // well organised pays
    // a general serves in one formation only
    execute(st, { type: 'formation_create', name: 'Q2', hq: c.capital });
    const f2 = c.formations![1]; execute(st, { type: 'formation_update', id: f2.id, addGeneral: g.id });
    expect(f.generals).not.toContain(g.id); expect(f2.generals).toEqual([g.id]);
    expect(execute(st, { type: 'formation_create', name: 'x', hq: st.regions.find((r) => r.owner === 'GBR')!.id }).ok).toBe(false);
    stepMonth(st);
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).countries.RUS.formations?.length).toBe(c.formations!.length);
    for (const x of [...c.formations!]) execute(st, { type: 'formation_delete', id: x.id });
    expect(c.formations).toBeUndefined();
    expect(formationFactor(c)).toBe(1);
  });
});
