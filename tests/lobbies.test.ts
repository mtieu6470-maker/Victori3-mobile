// LOBBY-01: political lobbies.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth, SYSTEMS } from '../src/engine/simulation';
import { LOBBY, lobbiesMonth } from '../src/engine/systems/lobbies';
import { getRel } from '../src/engine/core';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('LOBBY-01 lobbies', () => {
  it('lobbies form from relations, at most three, deterministic; save keeps them', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'RUS' }); lobbiesMonth(st);
    const withL = Object.values(st.countries).filter((c) => c.lobbies?.length);
    expect(withL.length).toBeGreaterThan(20);
    for (const c of withL) { expect(c.lobbies!.length).toBeLessThanOrEqual(LOBBY.max); for (const l of c.lobbies!) expect(st.countries[l.target]).toBeDefined(); }
    expect(deserialize(serialize(st)).countries.RUS.lobbies).toEqual(st.countries.RUS.lobbies);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('a lobby pulls relations its way for the player; Historical AI relations are untouched', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'RUS' }); lobbiesMonth(st);
    const l = st.countries.RUS.lobbies![0]; const r0 = getRel(st, 'RUS', l.target);
    lobbiesMonth(st);
    const r1 = getRel(st, 'RUS', l.target);
    if (l.pro) expect(r1).toBeGreaterThanOrEqual(r0); else expect(r1).toBeLessThanOrEqual(r0);
    const a = createGame({ mode: 'historical', seed: 1, player: null }), b = createGame({ mode: 'historical', seed: 1, player: null });
    stepMonth(a); stepMonth(a);
    const i = SYSTEMS.findIndex((s) => s.name === 'lobbies'); const sys = SYSTEMS.splice(i, 1)[0];
    try { stepMonth(b); stepMonth(b); } finally { SYSTEMS.splice(i, 0, sys); }
    expect(a.relations).toEqual(b.relations);
  });
});
