// MILACC-01: a military-access article lets the receiver strike an enemy across the grantor's territory.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { data } from '../src/engine/data/db';
import { accessGrantors, frontTargets } from '../src/engine/systems/military';
import { ARTICLES, articleValue, pactsMonth, signPact } from '../src/engine/systems/pacts';
import { declareWar } from '../src/engine/systems/diplomacy';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('MILACC-01 military access', () => {
  it('without a shared border there is no front; access through a neighbour of the enemy opens one', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const d = data();
    const owners = (id: string) => new Set(st.regions.filter((r) => r.controller === id).map((r) => d.regionIndex.get(r.id)!));
    const touches = (a: string, b: string) => [...owners(a)].some((i) => d.landNeighbors[i].some((n) => st.regions[d.regionIndex.get(n)!].controller === b));
    // find a triple: X and Z do not touch, Y touches both (all alive, not decentralized)
    const alive = Object.values(st.countries).filter((c) => c.alive && !c.decentralized).map((c) => c.id).sort();
    let trip: [string, string, string] | null = null;
    for (const y of alive) {
      const ns = alive.filter((o) => o !== y && touches(y, o));
      for (const x of ns) { for (const z of ns) if (x < z && !touches(x, z)) { trip = [x, y, z]; break; } if (trip) break; }
      if (trip) break;
    }
    expect(trip).not.toBeNull();
    const [x, y, z] = trip!;
    expect(frontTargets(st, [x], [z], false)).toEqual([]);
    signPact(st, y, x, [{ type: 'military_access', from: y, to: x }], 10, 'test');
    expect(accessGrantors(st, [x])).toEqual([y]);
    const t = frontTargets(st, [x], [z], false);
    expect(t.length).toBeGreaterThan(0);
    for (const i of t) expect(st.regions[i].controller).toBe(z);
    expect(frontTargets(st, [z], [x], false)).toEqual([]); // one-way: the enemy gains nothing
    expect(accessGrantors(st, [z])).toEqual([]);
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).pacts?.some((p) => p.articles.some((a) => a.type === 'military_access'))).toBe(true);
    // an expired treaty grants nothing
    for (const p of st.pacts ?? []) p.until = st.tick;
    expect(accessGrantors(st, [x])).toEqual([]);
  });

  it('the receiver values access; the grantor is reluctant unless close', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    expect(ARTICLES.military_access.mutual).toBe(false);
    const ar = { type: 'military_access' as const, from: 'SPA', to: 'FRA' };
    st.relations[['FRA', 'SPA'].sort().join('|')] = 0;
    expect(articleValue(st, ar, 'FRA')).toBeGreaterThan(0);
    const cold = articleValue(st, ar, 'SPA');
    expect(cold).toBeLessThan(0);
    st.relations[['FRA', 'SPA'].sort().join('|')] = 80;
    expect(articleValue(st, ar, 'SPA')).toBeGreaterThan(cold);
  });

  it('an AI war leader without a land front asks a willing neutral neighbour of the enemy for access', () => {
    const run = () => {
      const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
      const d = data();
      const owned = (id: string) => st.regions.map((r, i) => (r.controller === id ? i : -1)).filter((i) => i >= 0);
      const touches = (a: string, b: string) => owned(a).some((i) => d.landNeighbors[i].some((n) => st.regions[d.regionIndex.get(n)!].controller === b));
      const alive = Object.values(st.countries).filter((c) => c.alive && !c.decentralized && !c.overlord).map((c) => c.id).sort();
      let trip: [string, string, string] | null = null;
      for (const y of alive) { const ns = alive.filter((o) => o !== y && touches(y, o)); for (const x of ns) { for (const z of ns) if (x !== z && !touches(x, z)) { trip = [x, y, z]; break; } if (trip) break; } if (trip) break; }
      const [x, y, z] = trip!;
      st.wars = []; (st as { pacts?: unknown[] }).pacts = [];
      const w = declareWar(st, x, z, [{ by: x, type: 'humiliate', target: z }]);
      expect(w).toBeTruthy();
      w!.attackers.members = [x]; w!.defenders.members = [z]; w!.attackers.leader = x; w!.defenders.leader = z;
      expect(frontTargets(st, [x], [z], false)).toEqual([]);
      st.relations[[x, y].sort().join('|')] = 100;
      while (st.tick % 6 !== 0) st.tick++;
      const rng0 = JSON.stringify(st.rng);
      pactsMonth(st);
      expect(JSON.stringify(st.rng)).toBe(rng0);
      const acc = (st.pacts ?? []).filter((p) => p.articles.some((a) => a.type === 'military_access' && a.to === x));
      expect(acc.length).toBe(1);
      expect(frontTargets(st, [x], [z], false).length).toBeGreaterThan(0);
      return acc[0].articles[0].from;
    };
    expect(run()).toEqual(run());
  });
});
