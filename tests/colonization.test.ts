// COLONY-01: peaceful colonisation.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { colonizationMonth, colonizeBlock, colonyGrowth } from '../src/engine/systems/colonization';

loadNodeData();

describe('COLONY-01 colonisation', () => {
  it('needs a colonial law and reach; grows monthly; the region is incorporated on completion', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const c = st.countries.GBR;
    const target = st.regions.find((r) => st.countries[r.owner]?.decentralized && r.coastal && !Object.values(st.countries).some((x) => x.colonies?.some((k) => k.region === r.id)))!;
    c.laws.colonization = 'no_colonial_affairs';
    expect(colonizeBlock(st, c, target.id)).toMatch(/law/);
    expect(execute(st, { type: 'colonize', region: target.id, on: true }).ok).toBe(false);
    c.laws.colonization = 'colonial_exploitation';
    expect(execute(st, { type: 'colonize', region: target.id, on: true }).ok).toBe(true);
    expect(colonizeBlock(st, c, st.regions.find((r) => r.owner === 'FRA')!.id)).toMatch(/peoples without a state/);
    const g = colonyGrowth(st, c, target.id);
    expect(g).toBeGreaterThan(0);
    st.tick++; colonizationMonth(st);
    expect(c.colonies?.[0].progress).toBeCloseTo(g, 6);
    c.colonies![0].progress = 0.9999;
    st.tick++; colonizationMonth(st);
    expect(target.owner).toBe('GBR');
    expect(c.colonies).toBeUndefined();
  });

  it('the AI colonises only in Sandbox', () => {
    for (const mode of ['historical', 'sandbox'] as const) {
      const st = createGame({ mode, seed: 1, player: null });
      for (let i = 0; i < 24; i++) { st.tick++; colonizationMonth(st); }
      const n = Object.values(st.countries).reduce((s, c) => s + (c.colonies?.length ?? 0), 0) + st.territoryLog.filter((t) => t.cause === 'colonization').length;
      if (mode === 'historical') expect(n).toBe(0); else expect(n).toBeGreaterThan(0);
    }
  });
});
