// DIPACT-01: improving or damaging relations is an ongoing action that holds diplomatic influence, not an instant +3.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { RELACT, relationsActionsMonth } from '../src/engine/systems/relationsActions';
import { INFLUENCE, influenceCapacity, influenceUse } from '../src/engine/systems/influence';
import { getRel, setRel } from '../src/engine/core';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('DIPACT-01 relations actions', () => {
  it('a click starts an action (no instant change); relations move a step a month up to the cap; a second click stops it', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    const c = st.countries.FRA; delete c.relActions;
    setRel(st, 'FRA', 'SPA', RELACT.cap - 3);
    const used = influenceUse(st, c).total;
    expect(execute(st, { type: 'improve_relations', target: 'SPA' }).ok).toBe(true);
    expect(getRel(st, 'FRA', 'SPA')).toBe(RELACT.cap - 3); // no instant gain however often one clicks
    expect(c.relActions).toEqual({ SPA: 'improve' });
    expect(influenceUse(st, c).total).toBe(used + INFLUENCE.relations);
    for (let i = 0; i < 5; i++) relationsActionsMonth(st);
    expect(getRel(st, 'FRA', 'SPA')).toBe(RELACT.cap); // capped
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).countries.FRA.relActions).toEqual({ SPA: 'improve' });
    // switching to damage keeps the slot; it lowers relations a step a month
    expect(execute(st, { type: 'damage_relations', target: 'SPA' }).ok).toBe(true);
    expect(c.relActions).toEqual({ SPA: 'damage' });
    relationsActionsMonth(st); relationsActionsMonth(st);
    expect(getRel(st, 'FRA', 'SPA')).toBe(RELACT.cap - 2 * RELACT.step);
    expect(execute(st, { type: 'damage_relations', target: 'SPA' }).ok).toBe(true); // stop
    expect(c.relActions).toBeUndefined();
    expect(influenceUse(st, c).total).toBe(used);
  });

  it('needs free diplomatic influence; actions on a vanished country end', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    const c = st.countries.FRA; delete c.relActions;
    const others = Object.values(st.countries).filter((x) => x.alive && x.id !== 'FRA').map((x) => x.id).sort();
    let started = 0;
    for (const t of others) { if (!execute(st, { type: 'improve_relations', target: t }).ok) break; started++; }
    expect(started).toBeGreaterThan(0);
    expect(influenceUse(st, c).total).toBeLessThanOrEqual(influenceCapacity(st, c) + 1e-9);
    const r = execute(st, { type: 'improve_relations', target: others[started] });
    expect(r.ok).toBe(false); expect(r.reason).toMatch(/influence/);
    st.countries[others[0]].alive = false;
    relationsActionsMonth(st);
    expect(c.relActions?.[others[0]]).toBeUndefined();
  });
});
