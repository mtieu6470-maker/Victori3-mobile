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

describe('IGACT-02 the AI lobbies for the law it debates', () => {
  it('suppresses the main opponent, bolsters the main supporter, keeps a decree of authority free and lifts both afterwards', async () => {
    const { aiReformLobbying, igApproval, startReform } = await import('../src/engine/systems/politics');
    const { DECREE } = await import('../src/engine/systems/decrees');
    const { IGS } = await import('../src/engine/types');
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const c = st.countries.FRA; delete c.decrees; delete c.igActions; c.reform = null;
    expect(startReform(st, c, 'press', c.laws.press === 'free_press' ? 'censorship' : 'free_press') || startReform(st, c, 'trade', c.laws.trade === 'free_trade' ? 'protectionism' : 'free_trade')).toBe(true);
    const next = { ...c.laws, [c.reform!.group]: c.reform!.value } as typeof c.laws;
    const w = IGS.map((g) => [g, c.igs[g].clout * (igApproval(c, g, next) - igApproval(c, g))] as const);
    const pro = [...w].sort((a, b) => b[1] - a[1])[0], con = [...w].sort((a, b) => a[1] - b[1])[0];
    aiReformLobbying(st, c);
    if (con[1] < -0.01) expect(c.igActions?.[con[0]]).toBe('suppress');
    if (pro[1] > 0.01) expect(c.igActions?.[pro[0]]).toBe('bolster');
    expect(Object.keys(c.igActions ?? {}).length).toBeGreaterThan(0);
    expect(authorityOf(c) - authorityUsed(c)).toBeGreaterThanOrEqual(DECREE.cost);
    // the player's own country is never touched
    const p = st.countries.GBR; p.reform = { group: 'press', value: 'free_press', progress: 0, startedTick: st.tick }; delete p.igActions;
    aiReformLobbying(st, p);
    expect(p.igActions).toBeUndefined();
    // the debate ends: actions are lifted
    c.reform = null; aiReformLobbying(st, c);
    expect(c.igActions).toBeUndefined();
  });
});
