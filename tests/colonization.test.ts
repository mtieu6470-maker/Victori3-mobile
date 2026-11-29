// COLONY-01: the player establishes colonies peacefully.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth, SYSTEMS } from '../src/engine/simulation';
import { COLONY, colonyTargets } from '../src/engine/systems/colonization';
import { authorityFree } from '../src/engine/systems/decrees';
import { execute } from '../src/engine/commands';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('COLONY-01', () => {
  it('a colonial power colonises a reachable unincorporated region over months', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const c = st.countries.GBR; (c.laws as Record<string, string>).colonization = 'colonial_exploitation';
    const t = colonyTargets(st, c); expect(t.length).toBeGreaterThan(0);
    const a0 = authorityFree(c);
    expect(execute(st, { type: 'colony_start', region: t[0] }).ok).toBe(true);
    expect(authorityFree(c)).toBe(a0 - COLONY.authority);
    expect(execute(st, { type: 'colony_start', region: t[0] }).ok).toBe(false);
    expect(deserialize(serialize(st)).countries.GBR.colonyProjects?.length).toBe(1);
    const until = c.colonyProjects![0].until;
    while (st.tick < until + 1) stepMonth(st);
    const r = st.regions.find((x) => x.id === t[0])!;
    // either ours, or someone else took it first (then the project lapsed)
    expect(r.owner === 'GBR' || !st.countries[r.owner]?.decentralized).toBe(true);
    // read the country again: events may replace the country object during the run
    expect(st.countries.GBR.colonyProjects).toBeUndefined();
    expect(() => validateNestedState(st)).not.toThrow();
  }, 180_000);

  it('no colonial law, no colonies; Historical AI never starts colony projects', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'PRU' });
    (st.countries.PRU.laws as Record<string, string>).colonization = 'no_colonial_affairs';
    expect(colonyTargets(st, st.countries.PRU)).toEqual([]);
    for (let i = 0; i < 6; i++) stepMonth(st);
    expect(Object.values(st.countries).some((c) => c.colonyProjects)).toBe(false);
    void SYSTEMS;
  }, 120_000);
});
