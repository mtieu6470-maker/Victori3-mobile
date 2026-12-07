// RELEASE-01: a state releases a nation living in its territory, as a subject (dominion) or outright.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { releasableNations } from '../src/engine/systems/independence';
import { getRel } from '../src/engine/core';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

const pick = () => {
  const st0 = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
  const owner = Object.values(st0.countries).filter((c) => c.alive && !c.decentralized).map((c) => c.id).sort().find((id) => releasableNations(st0, id).length > 0)!;
  return owner;
};

describe('RELEASE-01 release a nation', () => {
  it('lists other nations in the territory (never the capital); releasing as a subject creates a dominion', () => {
    const owner = pick();
    const st = createGame({ mode: 'historical', seed: 1, player: owner });
    st.wars = st.wars.filter((w) => !w.attackers.members.includes(owner) && !w.defenders.members.includes(owner));
    const list = releasableNations(st, owner);
    expect(list.length).toBeGreaterThan(0);
    for (const g of list) expect(g.regions).not.toContain(st.countries[owner].capital);
    const g = list[0];
    const before = st.regions.filter((r) => r.owner === owner).length;
    expect(execute(st, { type: 'release_nation', nation: g.nation, subject: true }).ok).toBe(true);
    expect(st.regions.filter((r) => r.owner === owner).length).toBe(before - g.regions.length);
    const nc = st.regions.find((r) => r.id === g.regions[0])!.owner;
    expect(nc).not.toBe(owner);
    expect(st.countries[nc].alive).toBe(true);
    expect(st.countries[nc].overlord).toBe(owner);
    expect(getRel(st, nc, owner)).toBeGreaterThan(0);
    expect(releasableNations(st, owner).some((x) => x.nation === g.nation)).toBe(false);
    expect(execute(st, { type: 'release_nation', nation: g.nation, subject: true }).ok).toBe(false); // nothing left
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).countries[nc].overlord).toBe(owner);
  });

  it('releasing outright leaves no overlord; refused while at war', () => {
    const owner = pick();
    const st = createGame({ mode: 'historical', seed: 1, player: owner });
    st.wars = st.wars.filter((w) => !w.attackers.members.includes(owner) && !w.defenders.members.includes(owner));
    const g = releasableNations(st, owner)[0];
    st.wars.push({ ...(JSON.parse(JSON.stringify(st.wars[0] ?? null)) ?? {}), id: 'w-test', attackers: { leader: owner, members: [owner] }, defenders: { leader: 'X', members: ['X'] } } as never);
    expect(execute(st, { type: 'release_nation', nation: g.nation, subject: false }).ok).toBe(false);
    st.wars = st.wars.filter((w) => w.id !== 'w-test');
    expect(execute(st, { type: 'release_nation', nation: g.nation, subject: false }).ok).toBe(true);
    const nc = st.regions.find((r) => r.id === g.regions[0])!.owner;
    expect(st.countries[nc].overlord ?? null).toBeNull();
  });
});
