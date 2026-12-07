// IGACT-01: authority bolsters or suppresses an interest group (clout and approval), and actions lapse without authority.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { IGACT, authorityOf, authorityUsed, decreesMonth } from '../src/engine/systems/decrees';
import { updatePolitics } from '../src/engine/systems/politics';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('IGACT-01 bolster and suppress interest groups', () => {
  it('bolstering raises clout and approval, suppressing lowers them; each holds authority', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    const c = st.countries.FRA; delete c.decrees; delete c.igActions;
    updatePolitics(st, c, true);
    const base = { ...c.igs.industrialists }, baseC = { ...c.igs.clergy };
    expect(execute(st, { type: 'ig_action', ig: 'industrialists', action: 'bolster' }).ok).toBe(true);
    expect(execute(st, { type: 'ig_action', ig: 'clergy', action: 'suppress' }).ok).toBe(true);
    expect(authorityUsed(c)).toBe(2 * IGACT.cost);
    updatePolitics(st, c, true);
    expect(c.igs.industrialists.clout).toBeGreaterThan(base.clout);
    expect(c.igs.industrialists.approval).toBeGreaterThanOrEqual(base.approval);
    expect(c.igs.clergy.clout).toBeLessThan(baseC.clout);
    expect(c.igs.clergy.approval).toBeLessThan(baseC.approval);
    expect(execute(st, { type: 'ig_action', ig: 'clergy', action: 'suppress' }).ok).toBe(false); // already
    expect(execute(st, { type: 'ig_action', ig: 'no_such' as never, action: 'bolster' }).ok).toBe(false);
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).countries.FRA.igActions).toEqual({ industrialists: 'bolster', clergy: 'suppress' });
    expect(execute(st, { type: 'ig_action', ig: 'clergy', action: null }).ok).toBe(true);
    expect(c.igActions).toEqual({ industrialists: 'bolster' });
  });

  it('actions cannot exceed authority and lapse when authority falls', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    const c = st.countries.FRA; delete c.decrees; delete c.igActions;
    const room = Math.floor(authorityOf(c) / IGACT.cost);
    const igs = ['landowners', 'industrialists', 'intelligentsia', 'petty_bourgeoisie', 'clergy', 'armed_forces', 'rural_folk', 'trade_unions'] as const;
    let ok = 0; for (const g of igs) if (execute(st, { type: 'ig_action', ig: g, action: 'bolster' }).ok) ok++;
    expect(ok).toBe(Math.min(room, igs.length));
    expect(authorityUsed(c)).toBeLessThanOrEqual(authorityOf(c));
    // decrees beyond the authority lapse first, then interest-group actions
    c.decrees = Array.from({ length: 2 }, (_, i) => ({ region: st.regions.filter((r) => r.owner === 'FRA')[i].id, type: 'promote_national_values' as const, since: 0 }));
    decreesMonth(st);
    expect(authorityUsed(c)).toBeLessThanOrEqual(authorityOf(c));
    expect(c.decrees?.length ?? 0).toBe(0);
    expect(Object.keys(c.igActions ?? {}).length).toBe(ok);
    for (const g of igs) (c.igActions ??= {})[g] = 'suppress'; // more than the authority allows
    decreesMonth(st);
    expect(authorityUsed(c)).toBeLessThanOrEqual(authorityOf(c));
    expect(Object.keys(c.igActions ?? {}).length).toBe(Math.min(room, igs.length));
  });
});
