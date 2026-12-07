// CONFED-01: in Historical Mode the German Confederation (1815–1866) bars its AI members from making war on one another.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { confederationOf } from '../src/engine/systems/blocs';
import { joinPlay, startPlay } from '../src/engine/systems/diplomaticPlays';
import { warSides } from '../src/engine/systems/diplomacy';
import { data } from '../src/engine/data/db';
import type { GameState } from '../src/engine/types';

loadNodeData();
const fresh = (mode: 'historical' | 'sandbox', player: string | null): GameState => {
  const st = createGame({ mode, seed: 1, player: player as unknown as string });
  st.wars = []; st.plays = []; st.pacts = [];
  for (const c of Object.values(st.countries)) delete c.truce;
  return st;
};
const conquer = (by: string, target: string, st: GameState) => [{ by, type: 'conquer', target, regions: [st.regions.find((r) => r.owner === target)!.id] }];

describe('CONFED-01 German Confederation', () => {
  it('is recorded with sources and covers the German states, not Denmark or France', () => {
    const o = data().db.organisations!.find((x) => x.id === 'GERMAN_CONFED')!;
    expect(o.type).toBe('confederation');
    expect(o.dissolved).toBe('1866-06-14');
    expect(o.members.length).toBeGreaterThanOrEqual(36);
    const st = fresh('historical', null);
    expect(confederationOf(st, 'PRU', 'HAN')).toBe('GERMAN_CONFED');
    expect(confederationOf(st, 'AUS', 'BAV')).toBe('GERMAN_CONFED');
    expect(confederationOf(st, 'PRU', 'DEN')).toBeNull();
    expect(confederationOf(st, 'PRU', 'FRA')).toBeNull();
  });

  it('an AI member may not open a play against a member; the player is protected but free; Sandbox and 1866 lift it', () => {
    const st = fresh('historical', null);
    expect(startPlay(st, 'PRU', 'HAN', conquer('PRU', 'HAN', st))).toBe('Confederation members may not make war on each other');
    expect(typeof startPlay(st, 'PRU', 'DEN', conquer('PRU', 'DEN', st))).toBe('object');
    // the player's state is protected from AI members, but the player may attack
    const ps = fresh('historical', 'HAN');
    expect(startPlay(ps, 'PRU', 'HAN', conquer('PRU', 'HAN', ps))).toBe('Confederation members may not make war on each other');
    expect(typeof startPlay(ps, 'HAN', 'OLD', conquer('HAN', 'OLD', ps))).toBe('object');
    // no confederation in Sandbox, nor after the war of 1866
    const sb = fresh('sandbox', null);
    expect(confederationOf(sb, 'PRU', 'HAN')).toBeNull();
    expect(typeof startPlay(sb, 'PRU', 'HAN', conquer('PRU', 'HAN', sb))).toBe('object');
    const late = fresh('historical', null);
    late.date = { y: 1866, m: 7 }; late.tick += 1;
    expect(confederationOf(late, 'PRU', 'HAN')).toBeNull();
  });

  it('an AI member is not drawn into a war against a member by alliance, guarantee or crisis; the player decides', () => {
    const st = fresh('historical', null);
    st.treaties = st.treaties.filter((t) => t.type !== 'alliance' && t.type !== 'guarantee');
    st.treaties.push({ id: 't1', type: 'alliance', members: ['HAN', 'DEN'], start: st.tick }, { id: 't2', type: 'guarantee', members: ['AUS', 'DEN'], start: st.tick });
    const s = warSides(st, 'PRU', 'DEN', conquer('PRU', 'DEN', st));
    expect(s.defenders).not.toContain('HAN');
    expect(s.defenders).not.toContain('AUS');
    expect(s.refused).not.toContain('HAN'); // barred, so no penalty for declining
    const p = startPlay(st, 'PRU', 'DEN', conquer('PRU', 'DEN', st));
    if (typeof p === 'string') throw new Error(p);
    expect(joinPlay(st, p.id, 'BAV', 'd')).toBe('Confederation members may not make war on each other');
    expect(joinPlay(st, p.id, 'BAV', 'a')).toBeNull(); // Denmark is not a member
    expect(joinPlay(st, p.id, 'SWE', 'd')).toBeNull();
    // the player's state is free to choose
    const ps = fresh('historical', 'HAN');
    ps.treaties = ps.treaties.filter((t) => t.type !== 'alliance' && t.type !== 'guarantee');
    ps.treaties.push({ id: 't1', type: 'alliance', members: ['HAN', 'DEN'], start: ps.tick });
    expect(warSides(ps, 'PRU', 'DEN', conquer('PRU', 'DEN', ps)).called).toContain('HAN');
    const pp = startPlay(ps, 'PRU', 'DEN', conquer('PRU', 'DEN', ps));
    if (typeof pp === 'string') throw new Error(pp);
    expect(joinPlay(ps, pp.id, 'HAN', 'd')).toBeNull();
  });
});
