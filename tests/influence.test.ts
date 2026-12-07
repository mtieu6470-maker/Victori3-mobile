// INFLUENCE-01: diplomatic influence — commitments tie up capacity; no new commitment beyond it; AI sheds the excess.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { allied, formAlliance } from '../src/engine/systems/diplomacy';
import { INFLUENCE, influenceBlocker, influenceCapacity, influenceMonth, influenceUse } from '../src/engine/systems/influence';
import { declareInterest } from '../src/engine/systems/interests';
import { proposePact, signPact } from '../src/engine/systems/pacts';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('INFLUENCE-01 diplomatic influence', () => {
  it('commitments count; a commitment beyond the capacity is refused for the player and in the rules', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    const c = st.countries.FRA;
    const u0 = influenceUse(st, c);
    signPact(st, 'FRA', 'SPA', [{ type: 'most_favoured_nation', from: 'FRA', to: 'SPA' }], 10, 'test');
    expect(influenceUse(st, c).pact).toBe(u0.pact + INFLUENCE.pact);
    expect(influenceUse(st, st.countries.SPA).pact).toBeGreaterThanOrEqual(INFLUENCE.pact);
    // fill the capacity with declared interests' worth of commitments: pacts with many partners
    const others = Object.values(st.countries).filter((o) => o.alive && !o.decentralized && !o.overlord && o.id !== 'FRA' && o.id !== 'SPA').map((o) => o.id);
    let i = 0;
    while (influenceUse(st, c).total + INFLUENCE.pact <= influenceCapacity(st, c)) signPact(st, 'FRA', others[i++], [{ type: 'most_favoured_nation', from: 'FRA', to: others[i - 1] }], 10, 'test');
    expect(influenceBlocker(st, 'FRA', 'pact')).not.toBeNull();
    const target = others[i + 1];
    expect(proposePact(st, 'FRA', target, [{ type: 'most_favoured_nation', from: 'FRA', to: target }], 10)).toMatch(/influence/);
    st.relations[[target, 'FRA'].sort().join('|')] = 100;
    expect(formAlliance(st, 'FRA', target)).toBe(false);
    expect(allied(st, 'FRA', target)).toBe(false);
    const g = execute(st, { type: 'guarantee', target });
    if (influenceUse(st, c).total + INFLUENCE.guarantee > influenceCapacity(st, c)) expect(g.ok).toBe(false);
    if (influenceUse(st, c).total + INFLUENCE.interest > influenceCapacity(st, c)) expect(declareInterest(st, c, 'east_asia')).toMatch(/influence|slot|Already/);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('an AI country over its capacity drops a declared interest, then its weakest alliance, once a year; deterministic', () => {
    const run = () => {
      const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
      const c = st.countries.SPA;
      const partners = Object.values(st.countries).filter((o) => o.alive && !o.decentralized && !o.overlord && o.id !== 'SPA' && !allied(st, 'SPA', o.id)).slice(0, 12).map((o) => o.id);
      partners.forEach((o, k) => { st.treaties.push({ id: `t${k}`, type: 'alliance', members: ['SPA', o], start: 0 }); st.relations[['SPA', o].sort().join('|')] = 10 + k; });
      c.interests = ['east_asia'];
      const over0 = influenceUse(st, c).total - influenceCapacity(st, c);
      expect(over0).toBeGreaterThan(0);
      const rng0 = JSON.stringify(st.rng);
      for (let m = 0; m < 12; m++) { influenceMonth(st); st.tick++; }
      expect(c.interests).toBeUndefined(); // the interest goes first
      for (let m = 0; m < 12; m++) { influenceMonth(st); st.tick++; }
      expect(allied(st, 'SPA', partners[0])).toBe(false); // then the alliance with the lowest relations
      expect(allied(st, 'SPA', partners[11])).toBe(true);
      expect(JSON.stringify(st.rng)).toBe(rng0);
      return partners.filter((o) => allied(st, 'SPA', o));
    };
    expect(run()).toEqual(run());
  });

  it('INFLUENCE-02: long-distance communication technology adds capacity', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const c = st.countries.SPA;
    c.techs = c.techs.filter((t) => t !== 'telegraph' && t !== 'radio_telegraphy');
    const cap0 = influenceCapacity(st, c);
    c.techs.push('telegraph');
    expect(influenceCapacity(st, c)).toBeCloseTo(cap0 + INFLUENCE.tech.telegraph, 12);
    c.techs.push('radio_telegraphy');
    expect(influenceCapacity(st, c)).toBeCloseTo(cap0 + INFLUENCE.tech.telegraph + INFLUENCE.tech.radio_telegraphy, 12);
  });
});
