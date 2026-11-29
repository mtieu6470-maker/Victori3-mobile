// IG-02: interest-group traits and the bolster / suppress stance.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth, SYSTEMS } from '../src/engine/simulation';
import { IG_STANCE, IG_TRAIT_AT, activeTraits, igTraitsMonth, stanceCost } from '../src/engine/systems/igTraits';
import { updatePolitics } from '../src/engine/systems/politics';
import { execute } from '../src/engine/commands';
import { mod } from '../src/engine/mods';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('IG-02 interest-group traits and stance', () => {
  it('traits switch on at their thresholds and feed mod() for the player only in Historical Mode', () => {
    expect(activeTraits('clergy', IG_TRAIT_AT.loyal).map((t) => t.when)).toEqual(['loyal']);
    expect(activeTraits('clergy', IG_TRAIT_AT.devoted).map((t) => t.when)).toEqual(['loyal', 'devoted']);
    expect(activeTraits('clergy', IG_TRAIT_AT.angry).map((t) => t.when)).toEqual(['angry']);
    expect(activeTraits('clergy', 0)).toEqual([]);
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    st.countries.GBR.igs.armed_forces = { clout: 0.2, approval: 8 };
    st.countries.FRA.igs.armed_forces = { clout: 0.2, approval: 8 };
    igTraitsMonth(st);
    expect(st.countries.GBR.igMods?.army).toBeGreaterThan(0);
    expect(mod(st.countries.GBR, 'army')).toBeGreaterThanOrEqual(st.countries.GBR.igMods!.army);
    expect(st.countries.FRA.igMods).toBeUndefined(); // Historical AI untouched
  });

  it('bolster raises clout, suppress lowers it; at most two groups; each costs legitimacy; save keeps it', () => {
    const st = createGame({ mode: 'sandbox', seed: 2, player: 'FRA' });
    const c = st.countries.FRA;
    updatePolitics(st, c, true); const before = c.igs.industrialists.clout; const legit0 = c.legitimacy;
    expect(execute(st, { type: 'ig_stance', ig: 'industrialists', stance: 'bolster' }).ok).toBe(true);
    updatePolitics(st, c, true);
    expect(c.igs.industrialists.clout).toBeGreaterThan(before);
    expect(stanceCost(c)).toBe(IG_STANCE.legitimacyCost);
    void legit0;
    expect(execute(st, { type: 'ig_stance', ig: 'clergy', stance: 'suppress' }).ok).toBe(true);
    expect(execute(st, { type: 'ig_stance', ig: 'landowners', stance: 'suppress' }).ok).toBe(false); // max two
    expect(execute(st, { type: 'ig_stance', ig: 'nobody', stance: 'bolster' } as any).ok).toBe(false);
    const back = deserialize(serialize(st));
    expect(back.countries.FRA.igStance).toEqual({ industrialists: 'bolster', clergy: 'suppress' });
    expect(execute(st, { type: 'ig_stance', ig: 'clergy', stance: null }).ok).toBe(true);
    expect(c.igStance).toEqual({ industrialists: 'bolster' });
  });

  it('Historical Mode without a player is unchanged by the traits system', () => {
    const a = createGame({ mode: 'historical', seed: 1, player: null }); const b = createGame({ mode: 'historical', seed: 1, player: null });
    stepMonth(a); stepMonth(a);
    const i = SYSTEMS.findIndex((s) => s.name === 'ig-traits'); const sys = SYSTEMS.splice(i, 1)[0];
    try { stepMonth(b); stepMonth(b); } finally { SYSTEMS.splice(i, 0, sys); }
    expect(JSON.stringify(a.countries)).toBe(JSON.stringify(b.countries));
  });
});
