// WARGOAL-LIB: a war goal that liberates a nation living in the enemy's territory.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { releasableNations } from '../src/engine/systems/independence';
import { enforceGoal } from '../src/engine/systems/military';
import { startPlay } from '../src/engine/systems/diplomaticPlays';
import { warInfamy } from '../src/engine/systems/diplomacy';
import { liberationGoal } from '../src/engine/ai/ai';
import { getRel } from '../src/engine/core';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';
import type { GameState } from '../src/engine/types';

loadNodeData();

const setup = (): { st: GameState; target: string; by: string } => {
  const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
  const target = Object.values(st.countries).filter((c) => c.alive && !c.decentralized).map((c) => c.id).sort().find((id) => releasableNations(st, id).length > 0)!;
  const by = Object.values(st.countries).filter((c) => c.alive && !c.decentralized && c.id !== target && c.overlord !== target && st.countries[target].overlord !== c.id).map((c) => c.id).sort()[0];
  st.wars = []; st.plays = []; st.pacts = [];
  for (const id of [target, by]) delete st.countries[id].truce;
  return { st, target, by };
};

describe('WARGOAL-LIB liberate a nation', () => {
  it('a play needs a nation the target holds; on success the nation becomes independent and friendly to the liberator', () => {
    const { st, target, by } = setup();
    const g = releasableNations(st, target)[0];
    expect(startPlay(st, by, target, [{ by, type: 'liberate_nation', target, nation: 'no_such_nation' }])).toBe('No such nation to liberate');
    expect(typeof startPlay(st, by, target, [{ by, type: 'liberate_nation', target, nation: g.nation }])).toBe('object');
    expect(warInfamy(st, [{ by, type: 'liberate_nation', target, nation: g.nation }])).toBe(1);
    const before = st.regions.filter((r) => r.owner === target).length;
    const relBefore = getRel(st, by, target);
    enforceGoal(st, 'test war', [by], { by, type: 'liberate_nation', target, nation: g.nation }, true);
    expect(st.regions.filter((r) => r.owner === target).length).toBe(before - g.regions.length);
    const nc = st.regions.find((r) => r.id === g.regions[0])!.owner;
    expect(nc).not.toBe(target);
    expect(st.countries[nc].alive).toBe(true);
    expect(st.countries[nc].overlord ?? null).toBeNull();
    expect(getRel(st, nc, by)).toBeGreaterThan(relBefore);
    expect(releasableNations(st, target).some((x) => x.nation === g.nation)).toBe(false);
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).plays![0].goals[0].nation).toBe(g.nation);
  });

  it('a lost war liberates nobody; the AI asks for a nation only where its movement is strong or supported', () => {
    const { st, target, by } = setup();
    const g = releasableNations(st, target)[0];
    const before = st.regions.filter((r) => r.owner === target).length;
    enforceGoal(st, 'test war', [by], { by, type: 'liberate_nation', target, nation: g.nation }, false);
    expect(st.regions.filter((r) => r.owner === target).length).toBe(before);
    st.movements = {};
    expect(liberationGoal(st, by, target)).toBeNull();
    st.movements.m = { nation: g.nation, owner: target, strength: 20, supporters: [], regions: g.regions, pop: g.pop };
    expect(liberationGoal(st, by, target)).toBeNull();
    st.movements.m.supporters = [by];
    expect(liberationGoal(st, by, target)?.nation).toBe(g.nation);
    st.movements.m.supporters = [];
    st.movements.m.strength = 70;
    expect(liberationGoal(st, by, target)).toEqual({ by, type: 'liberate_nation', target, nation: g.nation });
  });
});
