import { describe, it, expect } from 'vitest';
import { fresh, run } from './helpers';
import { politicalOverview, loyalistShare } from '../src/engine/systems/politicalOverview';
import { IGS } from '../src/engine/types';

describe('POL-OVERVIEW-01 political overview', () => {
  it('shares are valid and add up to one for every country, early and later', () => {
    for (const st of [fresh('historical', 1, 'GBR'), run('historical', 1, 24, 'GBR')]) {
      for (const c of Object.values(st.countries).filter((x) => x.alive && !x.decentralized).slice(0, 80)) {
        const o = politicalOverview(st, c);
        expect(o.loyalists).toBeGreaterThanOrEqual(0); expect(o.radicals).toBeGreaterThanOrEqual(0); expect(o.neutral).toBeGreaterThanOrEqual(0);
        expect(o.loyalists + o.neutral + o.radicals).toBeCloseTo(1, 9);
        expect(o.groups.length).toBe(IGS.length);
        for (let i = 1; i < o.groups.length; i++) expect(o.groups[i - 1].clout).toBeGreaterThanOrEqual(o.groups[i].clout);
        if (o.electionIn !== null) expect(o.electionIn).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it('is read-only and follows approval: all groups content raises loyalists, all angry gives none', () => {
    const st = fresh('historical', 1, 'GBR'); const c = st.countries.GBR; const before = JSON.stringify(c);
    politicalOverview(st, c); expect(JSON.stringify(c)).toBe(before);
    const real = JSON.parse(JSON.stringify(c.igs)); c.radicalism = 0.1;
    for (const g of IGS) c.igs[g].approval = -8; expect(loyalistShare(c)).toBe(0);
    for (const g of IGS) c.igs[g].approval = 10; expect(loyalistShare(c)).toBeCloseTo(0.9, 6);
    c.igs = real;
  });
});
