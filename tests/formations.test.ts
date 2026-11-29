// FORM-01: army formations with commanders.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { commandersMonth } from '../src/engine/systems/commanders';
import { FORMATION, formationFactor, formationManpower } from '../src/engine/systems/formations';
import { execute } from '../src/engine/commands';
import { declareWar } from '../src/engine/systems/diplomacy';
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

describe('FORM-02 formations on fronts', () => {
  it('a front fights with its formations and the reserve; an unmanned front is weak; fronts end with the war', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'RUS' });
    commandersMonth(st);
    const c = st.countries.RUS;
    for (const n of ['A', 'B']) expect(execute(st, { type: 'formation_create', name: n, hq: c.capital }).ok).toBe(true);
    const [a, b] = c.formations!;
    execute(st, { type: 'formation_update', id: a.id, addGeneral: c.generals![0].id });
    execute(st, { type: 'formation_update', id: b.id, addGeneral: c.generals![1].id });
    expect(declareWar(st, 'RUS', 'TUR', [{ by: 'RUS', type: 'humiliate', target: 'TUR' }])).toBeTruthy();
    expect(execute(st, { type: 'formation_update', id: a.id, front: 'TUR' }).ok).toBe(true);
    const all = formationFactor(c, 'TUR');
    expect(execute(st, { type: 'formation_update', id: b.id, front: 'PRS' }).ok).toBe(true);
    expect(formationFactor(c, 'TUR')).toBeLessThan(all); // half the army left this front
    execute(st, { type: 'formation_update', id: a.id, front: 'PRS' });
    expect(formationFactor(c, 'TUR')).toBe(FORMATION.unmanned);
    expect(execute(st, { type: 'formation_update', id: a.id, front: 'NOPE' }).ok).toBe(false);
    st.wars = []; stepMonth(st);
    expect(c.formations!.every((f) => !f.front)).toBe(true); // back to the reserve
  });
});

describe('FORM-04 formations march to a new headquarters', () => {
  it('a moved formation is in transit (does not fight) for the march time, then arrives', async () => {
    const { marchMonths } = await import('../src/engine/systems/formations');
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'RUS' }); commandersMonth(st);
    const c = st.countries.RUS;
    execute(st, { type: 'formation_create', name: 'A', hq: c.capital });
    const f = c.formations![0]; execute(st, { type: 'formation_update', id: f.id, addGeneral: c.generals![0].id });
    const far = st.regions.filter((r) => r.owner === 'RUS' && r.id !== c.capital).map((r) => r.id).sort((a, b) => marchMonths(c.capital, b) - marchMonths(c.capital, a))[0];
    const m = marchMonths(c.capital, far); expect(m).toBeGreaterThanOrEqual(1); expect(m).toBeLessThanOrEqual(6);
    const before = formationFactor(c);
    expect(execute(st, { type: 'formation_move', id: f.id, hq: far }).ok).toBe(true);
    expect(formationFactor(c)).toBe(FORMATION.unmanned); // the only formation is marching
    expect(execute(st, { type: 'formation_move', id: f.id, hq: st.regions.find((r) => r.owner === 'GBR')!.id }).ok).toBe(false);
    for (let i = 0; i < m; i++) stepMonth(st);
    expect(f.transitUntil).toBeUndefined();
    expect(formationFactor(c)).toBeCloseTo(before, 9);
  });
});
