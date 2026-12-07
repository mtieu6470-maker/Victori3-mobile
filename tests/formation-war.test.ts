// FORM-02: the leader of a nation's unification may demand that a whole state of the same nation join it.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { FORM, homelandOf, nationShareOf, unificationOf, unifyBlocker } from '../src/engine/systems/formation';
import { enforceGoal } from '../src/engine/systems/military';
import { startPlay } from '../src/engine/systems/diplomaticPlays';
import { warInfamy } from '../src/engine/systems/diplomacy';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';
import type { GameState } from '../src/engine/types';

loadNodeData();
const fresh = (player: string | null): GameState => {
  const st = createGame({ mode: 'sandbox', seed: 1, player: player as unknown as string });
  st.wars = []; st.plays = []; st.pacts = [];
  for (const c of Object.values(st.countries)) delete c.truce;
  return st;
};

describe('FORM-02 unification war goal', () => {
  it('only a leader holding enough of the homeland may demand a whole state of the nation, never a multinational empire', () => {
    const st = fresh(null);
    expect(homelandOf(st, 'PRU', 'german').share).toBeGreaterThanOrEqual(FORM.leadShare);
    expect(unificationOf(st, st.countries.PRU)?.id).toBe('GER');
    expect(unifyBlocker(st, 'PRU', 'HAN')).toBeNull();
    expect(homelandOf(st, 'BAV', 'german').share).toBeLessThan(FORM.leadShare);
    expect(unifyBlocker(st, 'BAV', 'WUR')).toBe('Not leading a unification');
    expect(unifyBlocker(st, 'PRU', 'FRA')).toBe('Not a state of the nation');
    // Austria's capital is German but most of its people are not: no annexation by unification
    expect(nationShareOf(st, 'AUS', 'german')).toBeLessThan(FORM.targetShare);
    expect(unifyBlocker(st, 'PRU', 'AUS')).toBe('Not a state of the nation');
    // Italy has two leaders (Two Sicilies and Sardinia); a subject leads nothing
    expect(unifyBlocker(st, 'SIC', 'SAR')).toBeNull();
    expect(unifyBlocker(st, 'SAR', 'SIC')).toBeNull();
    st.countries.SAR.overlord = 'AUS'; st.countries.SAR.subjectType = 'vassal';
    expect(unifyBlocker(st, 'SAR', 'TUS')).toBe('Not leading a unification');
    const goal = { by: 'PRU', type: 'unify_state', target: 'HAN' };
    expect(warInfamy(st, [goal])).toBe(2);
    expect(startPlay(st, 'BAV', 'WUR', [{ by: 'BAV', type: 'unify_state', target: 'WUR' }])).toBe('Not a unification target');
    expect(typeof startPlay(st, 'PRU', 'HAN', [goal])).toBe('object');
    expect(deserialize(serialize(st)).plays![0].goals[0].type).toBe('unify_state');
  });

  it('a won war annexes the whole state; a lost one changes nothing; the player can demand it too', () => {
    const st = fresh(null);
    const regs = st.regions.filter((r) => r.owner === 'HAN').map((r) => r.id);
    enforceGoal(st, 'test war', ['PRU'], { by: 'PRU', type: 'unify_state', target: 'HAN' }, false);
    expect(st.countries.HAN.alive).toBe(true);
    enforceGoal(st, 'test war', ['PRU'], { by: 'PRU', type: 'unify_state', target: 'HAN' }, true);
    expect(st.countries.HAN.alive).toBe(false);
    for (const r of regs) expect(st.regions.find((x) => x.id === r)!.owner).toBe('PRU');
    expect(() => validateNestedState(st)).not.toThrow();
    const ps = fresh('SIC');
    expect(execute(ps, { type: 'declare_war', target: 'TUS', goals: [{ by: 'SIC', type: 'unify_state', target: 'TUS' }] }).ok).toBe(true);
    expect(execute(ps, { type: 'declare_war', target: 'FRA', goals: [{ by: 'SIC', type: 'unify_state', target: 'FRA' }] }).reason).toBe('Not a unification target');
  });
});
