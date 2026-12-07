// WS-01: war support falls with exhaustion, occupation, a lost capital, a losing war and time; a side whose support
// collapses while losing gives up; a war without support radicalises the country and lowers army morale.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { declareWar } from '../src/engine/systems/diplomacy';
import { WS, lowestWarSupport, supportCollapse, updateWarSupport, warSupportParts, warWeariness } from '../src/engine/systems/warSupport';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';
import type { GameState, War } from '../src/engine/types';

loadNodeData();

const setup = (): { st: GameState; w: War; a: string; d: string } => {
  const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
  st.wars = []; st.plays = []; st.treaties = st.treaties.filter((t) => t.type !== 'alliance' && t.type !== 'guarantee');
  const live = Object.values(st.countries).filter((c) => c.alive && !c.decentralized && !c.overlord).map((c) => c.id).sort();
  const a = live[0], d = live.find((x) => x !== a && st.regions.filter((r) => r.owner === x).length >= 3)!;
  for (const id of [a, d]) delete st.countries[id].truce;
  const w = declareWar(st, a, d, [{ by: a, type: 'humiliate', target: d }], 'test war')!;
  for (const id of [...w.attackers.members, ...w.defenders.members]) st.countries[id].warExhaustion = 0;
  return { st, w, a, d };
};

describe('WS-01 war support', () => {
  it('parts add up from their causes; occupation, a lost capital, exhaustion and time lower it', () => {
    const { st, w, a, d } = setup();
    const fresh = warSupportParts(st, w, 'd');
    expect(fresh.homeland).toBe(WS.homeland);
    expect(fresh.total).toBe(100);
    expect(warSupportParts(st, w, 'a').total).toBe(100);
    // the defender loses its capital, is exhausted, losing and the war is old
    const cap = st.regions.find((r) => r.id === st.countries[d].capital)!; cap.controller = a;
    st.countries[d].warExhaustion = 40; w.score = 30; w.start = st.tick - 48;
    const p = warSupportParts(st, w, 'd');
    expect(p.capital).toBe(-WS.capital);
    expect(p.exhaustion).toBe(-40);
    expect(p.occupation).toBeLessThan(0);
    expect(p.course).toBeCloseTo(-30 * WS.losing);
    expect(p.duration).toBeCloseTo(-(48 - WS.durationFrom) * WS.perMonth);
    expect(p.total).toBeCloseTo(Math.max(-100, 100 + p.exhaustion + p.occupation + p.capital + p.course + p.duration + p.homeland));
    expect(warSupportParts(st, w, 'a').course).toBeCloseTo(30 * WS.winning);
    updateWarSupport(st, w);
    expect(w.support!.d).toBeCloseTo(p.total, 1);
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).wars[0].support).toEqual(w.support);
  });

  it('a side whose support collapsed gives up only while losing; low support breeds radicalism', () => {
    const { st, w, a, d } = setup();
    w.support = { a: 80, d: WS.capitulate }; w.score = WS.losingScore + 1;
    expect(supportCollapse(w)).toBe('attackers');
    w.score = WS.losingScore - 1;
    expect(supportCollapse(w)).toBeNull();
    w.score = -5;
    expect(supportCollapse(w)).toBeNull();
    w.support = { a: -60, d: 50 }; w.score = -WS.losingScore - 1;
    expect(supportCollapse(w)).toBe('defenders');
    expect(lowestWarSupport(st, a)).toBe(-60);
    expect(lowestWarSupport(st, d)).toBe(50);
    expect(warWeariness(st, a)).toBeCloseTo(0.6 * WS.radical);
    expect(warWeariness(st, d)).toBe(0);
  });
});
