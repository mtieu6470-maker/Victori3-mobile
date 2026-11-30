// MARKET-02: V3-style markets for every country: subjects in the overlord's market by type, chains of subjects,
// customs to the market owner only, incorporated / unincorporated states.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { marketOf, marketOwner, marketChain, MARKET_SUBJECTS } from '../src/engine/systems/economy';
import { marketTiers, incorporation } from '../src/engine/systems/marketTiers';
import { SUBJECT_TYPES } from '../src/engine/systems/subjects';

loadNodeData();

describe('MARKET-02 market tiers', () => {
  const st = createGame({ mode: 'historical', seed: 1, player: null });
  it('MARKET-02b: the market follows autonomy: levels 0-1 join the overlord\'s market, level 2 (protectorate, tributary) and personal unions keep their own', () => {
    for (const [t, d] of Object.entries(SUBJECT_TYPES)) expect(MARKET_SUBJECTS.has(t), t).toBe(d.autonomy < 2 && t !== 'personal_union');
    // a protectorate yields less to its overlord than a dominion or a colony
    expect(SUBJECT_TYPES.protectorate.pay).toBeLessThan(SUBJECT_TYPES.dominion.pay); expect(SUBJECT_TYPES.protectorate.pay).toBeLessThan(SUBJECT_TYPES.colony.pay);
  });
  it('subjects of market types trade in the top overlord\'s market (through chains); the others keep their own', () => {
    for (const c of Object.values(st.countries).filter((x) => x.alive && x.overlord && !x.customsUnion)) {
      const o = st.countries[c.overlord!];
      if (MARKET_SUBJECTS.has(c.subjectType ?? '')) expect(marketOf(st, c), c.id).toBe(marketOf(st, o));
      else expect(marketOf(st, c), c.id).toBe(c.id);
    }
    expect(marketOf(st, st.countries.EIC)).toBe('GBR'); expect(marketOf(st, st.countries.HYD)).toBe('GBR'); expect(marketChain(st, st.countries.HYD)).toEqual(['HYD', 'EIC', 'GBR']);
    // released (no overlord any more): back to its own market
    const s3 = createGame({ mode: 'historical', seed: 1, player: null }); s3.countries.HYD.overlord = null; s3.countries.HYD.subjectType = null; expect(marketOf(s3, s3.countries.HYD)).toBe('HYD');
    // a chain: a puppet of the Company trades in the British market through it
    const s2 = createGame({ mode: 'historical', seed: 1, player: null }); s2.countries.HYD.subjectType = 'puppet';
    expect(marketOf(s2, s2.countries.HYD)).toBe('GBR'); expect(marketChain(s2, s2.countries.HYD)).toEqual(['HYD', 'EIC', 'GBR']);
    expect(marketTiers(s2, 'GBR')!.subjects.find((g) => g.type === 'puppet')!.members.find((m) => m.id === 'HYD')!.via).toBe('EIC');
    expect(marketOf(st, st.countries.HAN)).toBe('HAN'); expect(marketOf(st, st.countries.RYU)).toBe('RYU'); expect(marketOf(st, st.countries.ION)).toBe('ION'); expect(marketOf(st, st.countries.EGY)).toBe('TUR');
  });
  it('the tiers of the British market, and the same structure for other countries', () => {
    const t = marketTiers(st, 'GBR')!;
    expect(t.owner).toBe('GBR');
    const types = Object.fromEntries(t.subjects.map((g) => [g.type, g.members.map((m) => m.id)]));
    expect(types.chartered_company).toEqual(['EIC']); expect(types.protectorate).toBeUndefined();
    expect(types.princely_state).toContain('HYD'); expect(t.subjects.find((g) => g.type === 'princely_state')!.members.every((m) => m.via === 'EIC')).toBe(true);
    expect(t.outside.map((x) => x.id)).toEqual(expect.arrayContaining(['HAN', 'ION'])); // personal union, protectorate
    expect(t.incorporated + t.unincorporated).toBe(st.regions.filter((r) => r.owner === 'GBR').length);
    const tur = marketTiers(st, 'TUR')!; expect(tur.subjects.find((g) => g.type === 'autonomous_vassal')!.members.map((m) => m.id)).toEqual(expect.arrayContaining(['EGY', 'SER']));
    const zv = marketTiers(st, 'zollverein')!; expect(zv.owner).toBe('PRU'); expect(zv.union).toContain('BAV');
    for (const m of Object.keys(st.marketPrices).length ? Object.keys(st.marketPrices) : ['GBR']) { const x = marketTiers(st, m); if (x) expect(x.owner).toBe(marketOwner(st, m)); }
  });
  it('incorporation: home and nearby states are incorporated, distant colonies are not; land empires stay whole', () => {
    const gbr = incorporation(st, 'GBR'); expect(gbr.incorporated).toContain('GBR_DUB'); expect(gbr.unincorporated).toEqual(expect.arrayContaining(['GBR_MLT', 'GBR_JAM']));
    const spa = incorporation(st, 'SPA'); expect(spa.unincorporated).toContain('SPA_CUB');
    expect(incorporation(st, 'DEN').incorporated).toContain('DEN_HOL');
    for (const id of ['QNG', 'MEX', 'PRU', 'SWI']) expect(incorporation(st, id).unincorporated, id).toEqual([]);
  });
  it('customs go to the market owner only; members and market subjects collect none', () => {
    const s = createGame({ mode: 'historical', seed: 1, player: null }); stepMonth(s);
    for (const c of Object.values(s.countries).filter((x) => x.alive)) {
      const own = marketOwner(s, marketOf(s, c)) === c.id;
      if (!own) expect(c.tariffIncome, c.id).toBe(0);
    }
    expect(s.countries.GBR.tariffIncome).toBeGreaterThan(0); expect(s.countries.PRU.tariffIncome).toBeGreaterThan(0);
  });
});
