// ASSIM-01: foreign-culture regions slowly adopt the owner's primary culture; schools speed it, homelands slow it.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { data } from '../src/engine/data/db';
import { ASSIM, assimilationMonth, assimilationRate } from '../src/engine/systems/assimilation';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('ASSIM-01 assimilation', () => {
  it('a foreign region gains the primary culture, swaps past half, then sheds the old minority; deterministic', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const gbr = st.countries.GBR;
    const cap = st.regions.find((r) => r.id === gbr.capital)!;
    const nation = data().cultureNation;
    const r = st.regions.find((x) => x.owner === 'GBR' && nation.get(x.culture) !== nation.get(cap.culture) && !x.culture2)!;
    expect(r).toBeDefined();
    const old = r.culture;
    const rng0 = JSON.stringify(st.rng);
    assimilationMonth(st);
    expect(r.culture2).toBe(cap.culture);
    expect(r.c2).toBeGreaterThan(0);
    expect(JSON.stringify(st.rng)).toBe(rng0);
    // schools: public schools assimilate faster than none
    gbr.laws.education = 'no_schools'; const slow = assimilationRate(st, gbr, r, r.culture);
    gbr.laws.education = 'public_schools'; const fast = assimilationRate(st, gbr, r, r.culture);
    expect(fast).toBeGreaterThan(slow);
    // nationalism slows it; a fully nationalist region does not assimilate
    const n0 = r.nationalism; r.nationalism = 1; expect(assimilationRate(st, gbr, r, r.culture)).toBe(0); r.nationalism = n0;
    // past half the majority flips to the primary culture
    r.c2 = 0.4999; r.nationalism = 0; r.literacy = 1;
    assimilationMonth(st);
    expect(r.culture).toBe(cap.culture);
    expect(r.culture2).toBe(old);
    expect(r.c2).toBeLessThanOrEqual(0.5);
    // the old culture shrinks and disappears below the threshold
    r.c2 = ASSIM.minShare * 1.0001; assimilationMonth(st);
    expect(r.culture2).toBeNull();
    expect(r.c2).toBe(0);
    // primary culture regions and decentralized owners are unaffected
    expect(assimilationRate(st, gbr, cap, cap.culture)).toBe(0);
    const dec = Object.values(st.countries).find((c) => c.alive && c.decentralized)!;
    const dr = st.regions.find((x) => x.owner === dec.id)!;
    expect(assimilationRate(st, dec, dr, dr.culture)).toBe(0);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('a homeland assimilates at half speed; an accepted culture at half speed', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const gbr = st.countries.GBR;
    const cap = st.regions.find((r) => r.id === gbr.capital)!;
    const nation = data().cultureNation;
    const r = st.regions.find((x) => x.owner === 'GBR' && nation.get(x.culture) !== nation.get(cap.culture))!;
    gbr.laws.citizenship = 'ethnostate';
    const home = assimilationRate(st, gbr, r, r.culture);
    const otherCulture = data().db.cultures.find((cu) => cu.id !== r.culture && nation.get(cu.id) !== nation.get(cap.culture))!.id;
    expect(assimilationRate(st, gbr, r, otherCulture)).toBeCloseTo(home / ASSIM.homeland, 12);
    gbr.laws.citizenship = 'multicultural';
    expect(assimilationRate(st, gbr, r, r.culture)).toBeCloseTo(home * ASSIM.accepted, 12);
  });
});
