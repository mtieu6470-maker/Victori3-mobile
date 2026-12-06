// DECREE-01: authority from the power structure, spent on state decrees with regional effects.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { DECREE, authorityOf, authorityUsed, decreeBlock, decreesMonth, hasDecree } from '../src/engine/systems/decrees';
import { assimilationRate } from '../src/engine/systems/assimilation';
import { updatePolitics } from '../src/engine/systems/politics';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('DECREE-01 decrees', () => {
  it('authority follows the laws; decrees cost authority; effects apply in the region; excess lapses', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const gbr = st.countries.GBR;
    const auto = { ...gbr, laws: { ...gbr.laws, power: 'autocracy' } } as typeof gbr;
    const dem = { ...gbr, laws: { ...gbr.laws, power: 'universal_suffrage' } } as typeof gbr;
    expect(authorityOf(auto)).toBeGreaterThan(authorityOf(dem));
    const r = st.regions.find((x) => x.owner === 'GBR' && assimilationRate(st, gbr, x, x.culture) > 0)!;
    expect(execute(st, { type: 'decree', region: st.regions.find((x) => x.owner === 'FRA')!.id, decree: 'violent_suppression', on: true }).ok).toBe(false);
    // promote national values doubles assimilation
    const a0 = assimilationRate(st, gbr, r, r.culture);
    expect(execute(st, { type: 'decree', region: r.id, decree: 'promote_national_values', on: true }).ok).toBe(true);
    expect(assimilationRate(st, gbr, r, r.culture)).toBeCloseTo(a0 * DECREE.assimilation, 12);
    expect(decreeBlock(st, gbr, r.id, 'promote_national_values')).toMatch(/Already/);
    // violent suppression lowers the radicalism target
    const s = deserialize(serialize(st)); const rs = s.regions.find((x) => x.id === r.id)!;
    for (let i = 0; i < 60; i++) updatePolitics(s, s.countries.GBR);
    const base = rs.radical;
    expect(execute(s, { type: 'decree', region: r.id, decree: 'violent_suppression', on: true }).ok).toBe(true);
    for (let i = 0; i < 60; i++) updatePolitics(s, s.countries.GBR);
    expect(rs.radical).toBeLessThan(base);
    // fill the authority, then lose it: the newest decrees lapse
    while (!decreeBlock(st, gbr, r.id, 'greener_grass') || !decreeBlock(st, gbr, r.id, 'violent_suppression')) {
      if (!decreeBlock(st, gbr, r.id, 'greener_grass')) execute(st, { type: 'decree', region: r.id, decree: 'greener_grass', on: true });
      else execute(st, { type: 'decree', region: r.id, decree: 'violent_suppression', on: true });
    }
    expect(authorityUsed(gbr)).toBeLessThanOrEqual(authorityOf(gbr));
    gbr.laws.power = 'universal_suffrage'; gbr.laws.governance = 'republic'; gbr.laws.internal_security = 'guaranteed_liberties'; gbr.laws.bureaucracy = 'elected_bureaucrats';
    decreesMonth(st);
    expect(authorityUsed(gbr)).toBeLessThanOrEqual(authorityOf(gbr));
    expect(hasDecree(gbr, r.id, 'promote_national_values')).toBe(true); // the oldest stays
    // revoking
    expect(execute(st, { type: 'decree', region: r.id, decree: 'promote_national_values', on: false }).ok).toBe(true);
    expect(hasDecree(gbr, r.id, 'promote_national_values')).toBe(false);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('the AI suppresses its most radical region and lifts it when calm; deterministic', () => {
    const run = () => {
      const st = createGame({ mode: 'sandbox', seed: 2, player: null });
      const fra = st.countries.FRA;
      const r = st.regions.filter((x) => x.owner === 'FRA').sort((a, b) => b.pop - a.pop)[0]; // the AI targets the most radicals by headcount
      r.radical = 0.6;
      const rng0 = JSON.stringify(st.rng);
      for (let i = 0; i < 12; i++) { st.tick++; decreesMonth(st); }
      expect(JSON.stringify(st.rng)).toBe(rng0);
      const on = hasDecree(fra, r.id, 'violent_suppression');
      r.radical = 0.05;
      for (let i = 0; i < 12; i++) { st.tick++; decreesMonth(st); }
      return { on, after: hasDecree(fra, r.id, 'violent_suppression'), decrees: fra.decrees };
    };
    const a = run();
    expect(a.on).toBe(true);
    expect(a.after).toBe(false);
    expect(run()).toEqual(a);
  });
});
