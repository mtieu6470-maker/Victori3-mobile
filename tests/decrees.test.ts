// AUTH-01: authority and decrees.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { DECREES, eligibleRegions, authorityCapacity, authorityFree, decreeFactor } from '../src/engine/systems/decrees';
import { execute } from '../src/engine/commands';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('AUTH-01 decrees', () => {
  it('issuing costs authority, acts on the region, survives save, and can be revoked', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'RUS' });
    const c = st.countries.RUS; const r = st.regions.find((x) => x.owner === 'RUS')!;
    const free0 = authorityFree(c);
    expect(authorityCapacity(c)).toBeGreaterThan(0);
    expect(execute(st, { type: 'issue_decree', id: 'encourage_manufacturing', region: r.id }).ok).toBe(true);
    expect(authorityFree(c)).toBe(free0 - DECREES.encourage_manufacturing.cost);
    expect(decreeFactor(st, r, 'factory')).toBeCloseTo(0.12);
    expect(execute(st, { type: 'issue_decree', id: 'encourage_manufacturing', region: r.id }).ok).toBe(false); // duplicate
    const foreign = st.regions.find((x) => x.owner === 'GBR')!;
    expect(execute(st, { type: 'issue_decree', id: 'road_maintenance', region: foreign.id }).ok).toBe(false);
    stepMonth(st);
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).countries.RUS.decrees?.length).toBe(1);
    expect(execute(st, { type: 'revoke_decree', id: 'encourage_manufacturing', region: r.id }).ok).toBe(true);
    expect(c.decrees).toBeUndefined();
  });

  it('authority runs out: decrees beyond capacity are refused', () => {
    const st = createGame({ mode: 'sandbox', seed: 2, player: 'FRA' });
    const regs = st.regions.filter((x) => x.owner === 'FRA');
    let ok = 0; for (const r of regs) if (execute(st, { type: 'issue_decree', id: 'violent_suppression', region: r.id }).ok) ok++;
    expect(ok).toBeLessThan(regs.length);
    expect(authorityFree(st.countries.FRA)).toBeGreaterThanOrEqual(0);
  });

  it('UI-STATEPICK-01: eligible states are the player\'s own, not already under the decree, most populous first; each one the command accepts', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'GBR' });
    const all = eligibleRegions(st, 'road_maintenance');
    expect(all.length).toBeGreaterThan(5); expect(all.every((r) => r.owner === 'GBR')).toBe(true);
    for (let i = 1; i < all.length; i++) expect(all[i - 1].pop).toBeGreaterThanOrEqual(all[i].pop);
    expect(execute(st, { type: 'issue_decree', id: 'road_maintenance', region: all[0].id }).ok).toBe(true);
    const after = eligibleRegions(st, 'road_maintenance');
    expect(after.length).toBe(all.length - 1); expect(after.some((r) => r.id === all[0].id)).toBe(false);
    expect(eligibleRegions(st, 'encourage_agriculture').length).toBe(all.length); // other decrees unaffected
    const obs = createGame({ mode: 'sandbox', seed: 1, player: null }); expect(eligibleRegions(obs, 'road_maintenance')).toEqual([]);
  });
});
