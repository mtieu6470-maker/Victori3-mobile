// RULER-01: generated rulers have one or two traits (none for recorded historical persons); effects via modifiers.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { mod } from '../src/engine/mods';
import { RULER_TRAITS, rulerAggression, rulerTraits, rulersMonth } from '../src/engine/systems/rulers';
import { authorityOf } from '../src/engine/systems/decrees';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('RULER-01 ruler traits', () => {
  it('historical persons have no invented traits; generated rulers have one or two compatible traits; deterministic', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const gbr = st.countries.GBR;
    expect(gbr.leader.historical).toBe(true);
    expect(rulerTraits(gbr)).toEqual([]);
    const seen = new Set<string>();
    for (let y = 1836; y < 1936; y++) {
      gbr.leader = { name: 'Test Ruler', born: 1800, since: y, historical: false };
      const t = rulerTraits(gbr);
      expect(t.length === 1 || t.length === 2).toBe(true);
      expect(new Set(t).size).toBe(t.length);
      expect(t.includes('cautious') && t.includes('ambitious')).toBe(false);
      expect(t.includes('corrupt') && t.includes('able_administrator')).toBe(false);
      expect(rulerTraits(gbr)).toEqual(t);
      t.forEach((x) => seen.add(x));
    }
    expect(seen.size).toBe(Object.keys(RULER_TRAITS).length); // every trait occurs over a century of accessions
  });

  it('traits act through the modifiers, decree authority and the AI appetite for war', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const c = st.countries.FRA;
    const find = (trait: string) => { for (let y = 1836; y < 2000; y++) { c.leader = { name: 'Test Ruler', born: 1800, since: y, historical: false }; if (rulerTraits(c).includes(trait as never) && rulerTraits(c).length === 1) return; } throw new Error(trait); };
    c.leader = { ...c.leader, historical: true }; rulersMonth(st);
    const legit0 = mod(c, 'legitimacy'), auth0 = authorityOf(c), tax0 = mod(c, 'tax');
    const rng0 = JSON.stringify(st.rng);
    find('charismatic'); rulersMonth(st);
    expect(mod(c, 'legitimacy')).toBeCloseTo(legit0 + 5, 12);
    find('imperious'); rulersMonth(st);
    expect(authorityOf(c)).toBe(auth0 + 25);
    find('corrupt'); rulersMonth(st);
    expect(mod(c, 'tax')).toBeCloseTo(tax0 - 0.05, 12);
    find('ambitious'); expect(rulerAggression(c)).toBeCloseTo(0.15, 12);
    find('cautious'); expect(rulerAggression(c)).toBeCloseTo(-0.15, 12);
    expect(JSON.stringify(st.rng)).toBe(rng0);
    expect(() => validateNestedState(st)).not.toThrow();
  });
});
