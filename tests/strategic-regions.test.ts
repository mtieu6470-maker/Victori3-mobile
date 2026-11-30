// MIL-05c: strategic regions (lat/lon boxes) and one HQ per strategic region where a country owns land.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { data } from '../src/engine/data/db';
import { STRATEGIC_BY_ID, countryHQs, hqOfRegion, strategicRegionOf } from '../src/engine/systems/strategicRegions';

loadNodeData();

describe('MIL-05c strategic regions and HQs', () => {
  it('every region has a named strategic region; known regions fall where expected', () => {
    for (const r of data().db.regions) expect(STRATEGIC_BY_ID[strategicRegionOf(r.id)], r.id).toBeTruthy();
    expect(data().db.regions.filter((r) => strategicRegionOf(r.id) === 'pacific_and_other').length).toBe(0);
    const at = (re: RegExp) => strategicRegionOf(data().db.regions.find((r) => re.test(r.name))!.id);
    expect(at(/^London/)).toBe('british_isles');
    expect(at(/Île-de-France/)).toBe('western_europe');
    expect(at(/^Languedoc/)).toBe('western_europe');
    expect(at(/^Moscow/)).toBe('russia');
    expect(at(/Congress Poland west/)).toBe('eastern_europe');
    expect(at(/Lower Egypt/)).toBe('north_africa');
    expect(at(/Zhili/)).toBe('china');
    expect(at(/West Java/)).toBe('east_indies');
  });

  it('a country has one HQ per strategic region it owns land in, the capital first, at an owned region', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    for (const id of ['GBR', 'RUS', 'FRA']) {
      const c = st.countries[id]; const hqs = countryHQs(st, c);
      expect(hqs[0].region).toBe(c.capital);
      expect(new Set(hqs.map((h) => h.sr)).size).toBe(hqs.length);
      for (const h of hqs) { expect(st.regions.find((r) => r.id === h.region)!.owner).toBe(id); expect(hqOfRegion(st, c, h.region)?.region).toBe(h.region); }
    }
    expect(countryHQs(st, st.countries.GBR).length).toBeGreaterThan(3); // home islands plus colonies
  });
});
