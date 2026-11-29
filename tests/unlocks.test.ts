// UNLOCK-01: player tools need a law, a technology or a story-event unlock.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { toolOk, unlockFlag } from '../src/engine/unlocks';

loadNodeData();

describe('UNLOCK-01', () => {
  it('a locked tool is refused; the right law or an event flag unlocks it', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'RUS' });
    const c = st.countries.RUS; const L = c.laws as Record<string, string>;
    L.welfare = 'no_social_security';
    const r = st.regions.find((x) => x.owner === 'RUS')!;
    expect(toolOk(st, c, 'decree:emergency_relief')).toBe(false);
    expect(execute(st, { type: 'issue_decree', id: 'emergency_relief', region: r.id }).ok).toBe(false);
    L.welfare = 'poor_laws';
    expect(execute(st, { type: 'issue_decree', id: 'emergency_relief', region: r.id }).ok).toBe(true);
    L.taxation = 'land_tax';
    expect(execute(st, { type: 'consumption_tax', good: 'grain', on: true }).ok).toBe(false);
    (st.flags ??= []).push(unlockFlag('RUS', 'consumption_tax')); // an event choice granted it
    expect(execute(st, { type: 'consumption_tax', good: 'grain', on: true }).ok).toBe(true);
    expect(execute(st, { type: 'consumption_tax', good: 'grain', on: false }).ok).toBe(true); // lifting is always allowed
  });
});
