// ASSIM-01: foreign-culture regions slowly adopt the owner's primary culture; schools speed it, homelands slow it.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { data } from '../src/engine/data/db';
import { ASSIM, CONVERT, assimilationMonth, assimilationRate, conversionMonth, conversionRate } from '../src/engine/systems/assimilation';
import { serialize, deserialize } from '../src/engine/save';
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

describe('REL-01 religious conversion', () => {
  it('starts with the source religious minorities; a state religion converts others, secularism stops it', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const uls = st.regions.find((r) => r.id === 'GBR_ULS')!;
    expect(uls.religion2).toBe('protestant');
    expect(uls.r2).toBeCloseTo(0.48, 6);
    const gbr = st.countries.GBR;
    gbr.laws.church = 'state_religion';
    const rate = conversionRate(st, gbr, uls, uls.religion);
    expect(rate).toBeGreaterThan(0);
    gbr.laws.church = 'freedom_of_conscience';
    expect(conversionRate(st, gbr, uls, uls.religion)).toBeCloseTo(rate * CONVERT.church.freedom_of_conscience, 12);
    gbr.laws.church = 'secularism';
    expect(conversionRate(st, gbr, uls, uls.religion)).toBe(0);
    gbr.laws.church = 'state_religion';
    // the state religion itself never converts
    expect(conversionRate(st, gbr, uls, 'protestant')).toBe(0);
    // swap past half; deterministic without RNG draws
    const rng0 = JSON.stringify(st.rng);
    uls.r2 = 0.49999; uls.nationalism = 0;
    conversionMonth(st);
    expect(JSON.stringify(st.rng)).toBe(rng0);
    expect(uls.religion).toBe('protestant');
    expect(uls.religion2).toBe('catholic');
    expect(uls.r2).toBeLessThanOrEqual(0.5);
    // a protestant region sheds a tiny catholic minority
    uls.r2 = CONVERT.minShare * 1.0001; conversionMonth(st);
    expect(uls.religion2).toBeNull();
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('older saves without religion fields still load and run', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    for (const r of st.regions) { delete r.religion2; delete r.r2; }
    const b = deserialize(serialize(st));
    expect(() => conversionMonth(b)).not.toThrow();
    expect(() => validateNestedState(b)).not.toThrow();
  });
});
