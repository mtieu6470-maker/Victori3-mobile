// INTEREST-01: strategic regions, declared interests and their effects.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { INTEREST, STRATEGIC_IDS, hasInterest, homeRegion, interestSlots, interestsMonth, strategicRegionOf } from '../src/engine/systems/interests';
import { declareWar, greatPowers } from '../src/engine/systems/diplomacy';
import { attitude } from '../src/engine/systems/attitudes';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('INTEREST-01 strategic interests', () => {
  it('every map region has a strategic region; capitals fall where expected', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    expect(strategicRegionOf('GBR_LON')).toBe('western_europe');
    expect(strategicRegionOf('JAP_TOK')).toBe('east_asia');
    expect(strategicRegionOf('KOR_GYE')).toBe('east_asia');
    expect(strategicRegionOf('TUR_ANC')).toBe('middle_east');
    expect(strategicRegionOf('EIC_BEN')).toBe('india');
    expect(st.regions.filter((r) => strategicRegionOf(r.id) === 'other').length).toBeLessThanOrEqual(3);
    expect(hasInterest(st, 'GBR', 'western_europe')).toBe(true);
  });

  it('the player declares interests within the slots; a war outside them costs more infamy', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const gbr = st.countries.GBR;
    expect(greatPowers(st)).toContain('GBR');
    const slots = interestSlots(st, gbr);
    expect(slots).toBe(INTEREST.greatPowerSlots);
    const choices = STRATEGIC_IDS.filter((x) => x !== homeRegion(gbr));
    delete gbr.interests;
    for (let i = 0; i < slots; i++) expect(execute(st, { type: 'interest', region: choices[i], on: true }).ok).toBe(true);
    expect(execute(st, { type: 'interest', region: choices[slots], on: true }).ok).toBe(false);
    expect(execute(st, { type: 'interest', region: homeRegion(gbr), on: true }).ok).toBe(false);
    expect(execute(st, { type: 'interest', region: choices[0], on: false }).ok).toBe(true);
    expect(hasInterest(st, 'GBR', choices[0])).toBe(false);
    expect(() => validateNestedState(st)).not.toThrow();
    // infamy: the same war with and without an interest in the target's region
    const infamyOf = (interest: boolean) => {
      const s = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
      const g = s.countries.GBR; const target = 'SIA';
      const sr = homeRegion(s.countries[target]);
      g.interests = interest ? [sr] : (g.interests ?? []).filter((x) => x !== sr);
      const i0 = g.infamy; declareWar(s, 'GBR', target, [{ by: 'GBR', type: 'humiliate', target }]);
      return g.infamy - i0;
    };
    expect(infamyOf(true)).toBeGreaterThan(0);
    expect(infamyOf(false)).toBeCloseTo(infamyOf(true) * (1 + INTEREST.infamy), 6);
  });

  it('AI countries declare interests where their stake is; an interest removes disinterest', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    for (let i = 0; i < 12; i++) { st.tick++; interestsMonth(st); }
    const gps = greatPowers(st);
    expect(gps.some((g) => (st.countries[g].interests?.length ?? 0) > 0)).toBe(true);
    for (const c of Object.values(st.countries)) expect(c.interests?.length ?? 0).toBeLessThanOrEqual(interestSlots(st, c));
    // pick a far, cool pair and give an interest
    const a = 'SWE', b = 'SIA';
    if (attitude(st, a, b) === 'disinterested') {
      st.countries[a].interests = [homeRegion(st.countries[b])];
      expect(attitude(st, a, b)).not.toBe('disinterested');
    }
    expect(() => validateNestedState(st)).not.toThrow();
  });
});
