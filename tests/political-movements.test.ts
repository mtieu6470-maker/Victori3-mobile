// POL-04: political movements and agitators.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth, SYSTEMS } from '../src/engine/simulation';
import { MOVEMENT, MOVEMENTS, movementDemand, movementSupport, movementsMonth } from '../src/engine/systems/politicalMovements';
import { execute as applyCommand } from '../src/engine/commands';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('POL-04 political movements', () => {
  it('movements form from interest groups, demand an unmet law and are deterministic', () => {
    const a = createGame({ mode: 'sandbox', seed: 1, player: null }); const b = createGame({ mode: 'sandbox', seed: 5, player: null });
    for (let i = 0; i < 3; i++) { movementsMonth(a); movementsMonth(b); }
    expect(JSON.stringify(a.countries.RUS.polMovements)).toBe(JSON.stringify(b.countries.RUS.polMovements));
    // USA 1836 keeps slavery: an abolitionist movement has a demand of free labour
    expect(movementDemand(a.countries.USA, 'abolitionist')).toEqual(['labor', 'free_labor']);
    const any = Object.values(a.countries).filter((c) => c.alive && c.polMovements && Object.keys(c.polMovements).length);
    expect(any.length).toBeGreaterThan(5);
    for (const c of any) for (const [id, m] of Object.entries(c.polMovements!)) {
      expect(MOVEMENTS[id]).toBeDefined();
      expect(m.activism).toBeGreaterThanOrEqual(0); expect(m.activism).toBeLessThanOrEqual(1);
    }
    // a satisfied demand gives no support
    const c = a.countries.GBR; c.laws.press = 'free_press'; c.laws.church = 'freedom_of_conscience'; c.laws.power = 'census_suffrage';
    expect(movementSupport(a, c, 'liberal')).toBe(0);
  });

  it('activism grows under an unmet demand; the player can repress it; save keeps it', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const c = st.countries.GBR; // 1836: a strong liberal movement (press, conscience, franchise)
    for (let i = 0; i < 24; i++) movementsMonth(st);
    const m = c.polMovements?.liberal; expect(m).toBeDefined();
    expect(m!.activism).toBeGreaterThan(0.1);
    const legit = c.legitimacy; const act = m!.activism;
    expect(applyCommand(st, { type: 'suppress_movement', id: 'liberal' }).ok).toBe(true);
    expect(c.polMovements!.liberal.activism).toBeCloseTo(act * 0.3, 6);
    expect(c.legitimacy).toBe(Math.max(0, legit - MOVEMENT.suppressLegit));
    expect(applyCommand(st, { type: 'suppress_movement', id: 'liberal' }).ok).toBe(false); // already repressed
    expect(applyCommand(st, { type: 'suppress_movement', id: 'nope' } as any).ok).toBe(false);
    const back = deserialize(serialize(st));
    expect(JSON.stringify(back.countries.GBR.polMovements)).toBe(JSON.stringify(c.polMovements));
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('Historical Mode AI countries feel no pressure (calibrated law timeline)', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    const before = st.regions.filter((r) => r.owner === 'FRA').map((r) => r.radical);
    stepMonth(st); stepMonth(st);
    const st2 = createGame({ mode: 'historical', seed: 1, player: null });
    // run the same months without the movements system: radicalism identical
    const i = SYSTEMS.findIndex((s: { name: string }) => s.name === 'political-movements'); const sys = SYSTEMS.splice(i, 1)[0];
    try { stepMonth(st2); stepMonth(st2); } finally { SYSTEMS.splice(i, 0, sys); }
    expect(st.regions.map((r) => r.radical)).toEqual(st2.regions.map((r) => r.radical));
    expect(before.length).toBeGreaterThan(0);
  });
});

describe('AGIT-01 exiled agitators', () => {
  it('the player invites a foreign figure of the movement ideology; support rises; authority is held', async () => {
    const { exiledAgitators, AGITATOR_INVITE, movementSupport, movementsMonth: mm } = await import('../src/engine/systems/politicalMovements');
    const { authorityFree } = await import('../src/engine/systems/decrees');
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    for (let i = 0; i < 2; i++) mm(st);
    const c = st.countries.GBR; const id = Object.keys(c.polMovements ?? {})[0]; expect(id).toBeDefined();
    const ex = exiledAgitators(st, c, id);
    if (!ex.length) return; // no CG-75 figure of this ideology abroad in 1836
    expect(ex.every((x) => x.from !== 'GBR')).toBe(true);
    const s0 = movementSupport(st, c, id); const a0 = authorityFree(c);
    expect(applyCommand(st, { type: 'invite_agitator', movement: id, name: ex[0].name }).ok).toBe(true);
    expect(movementSupport(st, c, id)).toBeGreaterThanOrEqual(Math.min(1, s0 + AGITATOR_INVITE.support) - 1e-9);
    expect(authorityFree(c)).toBe(a0 - AGITATOR_INVITE.authority);
    expect(applyCommand(st, { type: 'invite_agitator', movement: id, name: ex[0].name }).ok).toBe(false);
    expect(deserialize(serialize(st)).countries.GBR.polMovements![id].invited?.name).toBe(ex[0].name);
  });
});
