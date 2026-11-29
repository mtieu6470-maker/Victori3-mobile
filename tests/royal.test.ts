// ROYAL-01: royal prerogatives of monarchies; autocratic ones need autocracy; timed, resting, lapse on a new reign.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { execute } from '../src/engine/commands';
import { mod } from '../src/engine/mods';
import { authorityFree } from '../src/engine/systems/decrees';
import { PREROGATIVES, ROYAL, royalMonth } from '../src/engine/systems/royal';
import { serialize, deserialize } from '../src/engine/save';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();
const game = (player: string) => createGame({ mode: 'historical', seed: 1, player });

describe('ROYAL-01 royal prerogatives', () => {
  it('an autocratic monarch invokes prerogatives; authority, modifiers and the limit of two apply', () => {
    const st = game('RUS'); const c = st.countries.RUS;
    expect(c.laws.governance).toBe('monarchy'); expect(c.laws.power).toBe('autocracy');
    const a0 = authorityFree(c), t0 = mod(c, 'tax');
    expect(execute(st, { type: 'invoke_prerogative', id: 'crown_levy' }).ok).toBe(true);
    expect(authorityFree(c)).toBe(a0 - PREROGATIVES.crown_levy.cost);
    expect(mod(c, 'tax')).toBeCloseTo(t0 + 0.06, 9);
    expect(execute(st, { type: 'invoke_prerogative', id: 'crown_levy' }).ok).toBe(false);
    expect(execute(st, { type: 'invoke_prerogative', id: 'royal_tour' }).ok).toBe(true);
    expect(execute(st, { type: 'invoke_prerogative', id: 'amnesty' }).ok).toBe(false); // max two
    const back = deserialize(serialize(st));
    expect(back.countries.RUS.prerogatives?.length).toBe(2); expect(back.countries.RUS.royalMods?.tax).toBeCloseTo(0.04, 9);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('the effect reaches the simulation: a royal tour raises legitimacy against a control game', () => {
    const st = game('RUS'); const control = deserialize(serialize(st));
    expect(execute(st, { type: 'invoke_prerogative', id: 'royal_tour' }).ok).toBe(true);
    for (let i = 0; i < 6; i++) { stepMonth(st); stepMonth(control); }
    expect(st.countries.RUS.legitimacy).toBeGreaterThan(control.countries.RUS.legitimacy);
  }, 120_000);

  it('expiry, rest period, new reign and loss of autocracy end prerogatives', () => {
    const st = game('RUS'); const c = st.countries.RUS;
    expect(execute(st, { type: 'invoke_prerogative', id: 'reform_edict' }).ok).toBe(true);
    st.tick += ROYAL.duration; royalMonth(st, authorityFree);
    expect(c.prerogatives).toBeUndefined(); expect(c.royalMods).toBeUndefined();
    expect(execute(st, { type: 'invoke_prerogative', id: 'reform_edict' }).ok).toBe(false); // resting
    st.tick += ROYAL.cooldown; royalMonth(st, authorityFree);
    expect(execute(st, { type: 'invoke_prerogative', id: 'reform_edict' }).ok).toBe(true);
    c.leader = { ...c.leader, name: 'A new ruler' }; royalMonth(st, authorityFree);
    expect(c.prerogatives).toBeUndefined();
    st.tick += ROYAL.cooldown; royalMonth(st, authorityFree);
    expect(execute(st, { type: 'invoke_prerogative', id: 'imperial_guard' }).ok).toBe(true);
    (c.laws as Record<string, string>).power = 'oligarchy'; royalMonth(st, authorityFree);
    expect(c.prerogatives).toBeUndefined();
  });

  it('constitutional monarchies get only ceremonial ones; republics none; the AI never invokes', () => {
    const st = game('USA');
    expect(execute(st, { type: 'invoke_prerogative', id: 'royal_tour' }).ok).toBe(false);
    const mon = Object.values(st.countries).find((x) => x.alive && x.laws.governance === 'monarchy' && x.laws.power !== 'autocracy')!;
    st.player = mon.id;
    expect(execute(st, { type: 'invoke_prerogative', id: 'crown_levy' }).ok).toBe(false);
    expect(execute(st, { type: 'invoke_prerogative', id: 'royal_tour' }).ok).toBe(true);
    st.player = 'USA'; for (let i = 0; i < 3; i++) stepMonth(st);
    expect(Object.values(st.countries).some((x) => x.id !== mon.id && x.prerogatives)).toBe(false);
  }, 120_000);
});
