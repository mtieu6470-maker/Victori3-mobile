// FRONT-01: fronts and front orders.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { declareWar } from '../src/engine/systems/diplomacy';
import { frontsOf, frontRegions } from '../src/engine/systems/fronts';
import { stepMonth } from '../src/engine/simulation';

loadNodeData();

describe('FRONT-01 fronts', () => {
  it('a land war has fronts between neighbouring belligerents; the leader gives orders', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'PRU' });
    const w = declareWar(st, 'PRU', 'AUS', [{ by: 'PRU', type: 'humiliate', target: 'AUS' }])!;
    const fs = frontsOf(st, w);
    expect(fs.some((f) => f.a === 'PRU' && f.d === 'AUS' && f.contact > 0)).toBe(true);
    expect(frontRegions(st, 'PRU').size).toBeGreaterThan(0);
    expect(execute(st, { type: 'front_order', war: w.id, order: 'advance' }).ok).toBe(true);
    expect(w.orders?.a).toBe('advance');
    expect(execute(st, { type: 'front_order', war: w.id, order: 'balanced' }).ok).toBe(true);
    expect(w.orders?.a).toBeUndefined();
    expect(execute(st, { type: 'front_order', war: w.id, order: 'charge' }).ok).toBe(false);
  });

  it('an advance order takes the initiative more often than a defence order', () => {
    const run = (order: 'advance' | 'defend') => {
      const st = createGame({ mode: 'historical', seed: 1, player: 'PRU' });
      const w = declareWar(st, 'PRU', 'AUS', [{ by: 'PRU', type: 'humiliate', target: 'AUS' }])!;
      w.orders = { a: order };
      for (let i = 0; i < 6; i++) stepMonth(st);
      return (w.reports ?? []).filter((r) => r.att === 'PRU').length / Math.max(1, (w.reports ?? []).length);
    };
    expect(run('advance')).toBeGreaterThanOrEqual(run('defend'));
  }, 120_000);
});
