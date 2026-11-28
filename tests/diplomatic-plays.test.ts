// DIPLO-PLAY-01: diplomatic plays (crisis before war).
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { stepMonth } from '../src/engine/simulation';
import { validateNestedState } from '../src/engine/stateContract';
import { PLAY, backDown, diplomaticPlaysMonth, joinPlay, playOf, startPlay, type DiplomaticPlay } from '../src/engine/systems/diplomaticPlays';
import type { GameState } from '../src/engine/types';

loadNodeData();

const regionOf = (st: GameState, c: string) => st.regions.filter((r) => r.owner === c && st.countries[c].capital !== r.id).sort((a, b) => b.pop - a.pop)[0].id;
function month(st: GameState, n = 1) { for (let i = 0; i < n; i++) { st.tick++; diplomaticPlaysMonth(st); } }

describe('DIPLO-PLAY-01 diplomatic plays', () => {
  it('the player declaring war opens a crisis instead of a war; the save stays valid', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' });
    const r = execute(st, { type: 'declare_war', target: 'BAV', goals: [{ by: 'PRU', type: 'conquer', target: 'BAV', regions: [regionOf(st, 'BAV')] }] });
    expect(r.ok).toBe(true);
    expect(st.wars.some((w) => w.attackers.members.includes('PRU') && w.defenders.members.includes('BAV'))).toBe(false);
    expect(st.plays?.length).toBe(1);
    expect(st.plays![0].phase).toBe('opening');
    expect(() => validateNestedState(JSON.parse(JSON.stringify(st)))).not.toThrow();
    // a second crisis by the same leader is refused
    expect(execute(st, { type: 'declare_war', target: 'AUS', goals: [{ by: 'PRU', type: 'conquer', target: 'AUS', regions: [regionOf(st, 'AUS')] }] }).ok).toBe(false);
  });

  it('no back-down during the opening; the target conceding enforces only the primary demand', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'BAV' });
    const primary = regionOf(st, 'BAV');
    const secondary = st.regions.find((r) => r.owner === 'BAV' && r.id !== primary && st.countries.BAV.capital !== r.id)?.id;
    const p = startPlay(st, 'PRU', 'BAV', [{ by: 'PRU', type: 'conquer', target: 'BAV', regions: [primary] }, ...(secondary ? [{ by: 'PRU', type: 'conquer', target: 'BAV', regions: [secondary] }] : [])]) as DiplomaticPlay;
    expect(typeof p).toBe('object');
    expect(backDown(st, p.id, 'BAV')).not.toBeNull();
    month(st);
    expect(playOf(st, p.id)?.phase).toBe('maneuvering');
    expect(execute(st, { type: 'play_back_down', play: p.id }).ok).toBe(true);
    expect(st.regions.find((r) => r.id === primary)!.owner).toBe('PRU');
    if (secondary) expect(st.regions.find((r) => r.id === secondary)!.owner).toBe('BAV');
    expect(st.plays?.length ?? 0).toBe(0);
    expect(st.wars.some((w) => w.attackers.members.includes('PRU') && w.defenders.members.includes('BAV'))).toBe(false);
  });

  it('a crisis nobody backs down from becomes exactly one war with the committed sides', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' });
    st.countries.BAV.army.manpower = st.countries.PRU.army.manpower; // evenly matched: the AI target does not concede
    const p = startPlay(st, 'PRU', 'BAV', [{ by: 'PRU', type: 'conquer', target: 'BAV', regions: [regionOf(st, 'BAV')] }]) as DiplomaticPlay;
    month(st);
    const third = Object.values(st.countries).find((c) => c.alive && !c.decentralized && !p.attackers.includes(c.id) && !p.defenders.includes(c.id) && c.id !== 'PRU')!.id;
    expect(joinPlay(st, p.id, third, 'a')).toBeNull();
    for (let i = 0; i < PLAY.maneuveringMonths + PLAY.countdownMonths + 1 && st.plays?.length; i++) month(st);
    const wars = st.wars.filter((w) => w.attackers.leader === 'PRU' && w.defenders.members.includes('BAV'));
    expect(wars.length).toBe(1);
    expect(wars[0].attackers.members).toContain(third);
    expect(st.plays?.length ?? 0).toBe(0);
    month(st);
    expect(st.wars.filter((w) => w.attackers.leader === 'PRU' && w.defenders.members.includes('BAV')).length).toBe(1);
  });

  it('an outmatched AI target concedes; an outmatched AI initiator withdraws', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    st.countries.BAV.army.manpower = 1000;
    const r = regionOf(st, 'BAV');
    startPlay(st, 'PRU', 'BAV', [{ by: 'PRU', type: 'conquer', target: 'BAV', regions: [r] }]);
    month(st, 2);
    expect(st.regions.find((x) => x.id === r)!.owner).toBe('PRU');
    const st2 = createGame({ mode: 'sandbox', seed: 1, player: null });
    st2.countries.BAV.army.manpower = 1000;
    const prestige = st2.countries.BAV.prestige;
    startPlay(st2, 'BAV', 'PRU', [{ by: 'BAV', type: 'conquer', target: 'PRU', regions: [regionOf(st2, 'PRU')] }]);
    month(st2, 2);
    expect(st2.plays?.length ?? 0).toBe(0);
    expect(st2.countries.BAV.prestige).toBeLessThan(prestige);
  });

  it('a running world opens crises, resolves them and stays deterministic and valid', () => {
    const run = () => { const st = createGame({ mode: 'sandbox', seed: 4, player: null }); for (let i = 0; i < 60; i++) stepMonth(st); return st; };
    const a = run(), b = run();
    expect(a.counters.aiActions.diplomatic_play ?? 0).toBeGreaterThan(0);
    expect(JSON.stringify(a.plays ?? [])).toBe(JSON.stringify(b.plays ?? []));
    expect(a.wars.length).toBe(b.wars.length);
    expect(() => validateNestedState(a)).not.toThrow();
  }, 240_000);
});
