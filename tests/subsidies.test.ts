// SUBSIDY-01: subsidised buildings stay open; the state pays their losses.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { stepMonth } from '../src/engine/simulation';

loadNodeData();

describe('SUBSIDY-01 subsidies', () => {
  it('a subsidised loss-making site keeps its utilisation and the bill reaches the budget', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    for (let i = 0; i < 2; i++) stepMonth(st);
    const loser = Object.entries(st.industry).find(([k, o]) => k.split('|')[1] !== 'railway' && st.regions.find((r) => r.id === k.split('|')[0])?.owner === 'GBR' && o.cost > o.revenue && o.util > 0);
    expect(loser).toBeDefined();
    const [key] = loser!; const b = key.split('|')[1];
    expect(execute(st, { type: 'subsidize', building: b, on: true }).ok).toBe(true);
    expect(execute(st, { type: 'subsidize', building: 'nope', on: true } as never).ok).toBe(false);
    const u0 = st.industry[key].util;
    for (let i = 0; i < 6; i++) stepMonth(st);
    expect(st.industry[key]?.util ?? 0).toBeGreaterThanOrEqual(u0);
    expect(st.countries.GBR.finance?.subsidies ?? 0).toBeGreaterThan(0);
    expect(execute(st, { type: 'subsidize', building: b, on: false }).ok).toBe(true);
    expect(st.countries.GBR.subsidies).toBeUndefined();
  }, 180_000);
});
