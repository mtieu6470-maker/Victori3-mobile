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

describe('COLONY-02 native uprisings', () => {
  it('some colonies meet an uprising at the halfway mark; growth stops during the war; the outcome decides the colony', async () => {
    const { hash } = await import('../src/engine/systems/commanders');
    const { endWar } = await import('../src/engine/systems/military');
    const { UPRISING, establishColony } = await import('../src/engine/systems/colonization');
    const { validateNestedState } = await import('../src/engine/stateContract');
    const setup = (rising: boolean) => {
      const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
      const c = st.countries.GBR; c.laws.colonization = 'colonial_exploitation';
      const r = st.regions.find((x) => st.countries[x.owner]?.decentralized && !colonizeBlock(st, c, x.id) && (hash(`${x.id}|uprising|GBR`) % UPRISING.odds === 0) === rising)!;
      expect(establishColony(st, c, r.id)).toBeNull();
      c.colonies![0].progress = 0.5;
      const rng0 = JSON.stringify(st.rng);
      st.tick++; colonizationMonth(st);
      if (!rising) expect(JSON.stringify(st.rng)).toBe(rng0); // declaring the war lets allies decide with the seeded RNG
      return { st, c, r, k: c.colonies![0] };
    };
    // no uprising: resistance is met once and the colony grows on
    const calm = setup(false);
    expect(calm.k.rose).toBe(true);
    expect(calm.k.uprising).toBeUndefined();
    expect(calm.k.progress).toBeGreaterThan(0.5);
    // natives win: the colony is abandoned
    const a = setup(true);
    const w = a.st.wars.find((x) => x.id === a.k.uprising?.war)!;
    expect(w).toMatchObject({ kind: 'colonial', attackers: { leader: a.r.owner } });
    expect(() => validateNestedState(a.st)).not.toThrow();
    a.st.tick++; colonizationMonth(a.st);
    expect(a.k.progress).toBe(0.5);
    endWar(a.st, w, 'attackers', 'test'); a.st.tick++; colonizationMonth(a.st);
    expect(a.c.colonies).toBeUndefined();
    expect(a.r.owner).not.toBe('GBR');
    // the colonisers win: the war goal annexes the region
    const b = setup(true);
    endWar(b.st, b.st.wars.find((x) => x.id === b.k.uprising?.war)!, 'defenders', 'test');
    expect(b.r.owner).toBe('GBR');
    b.st.tick++; colonizationMonth(b.st);
    expect(b.c.colonies).toBeUndefined();
  });
});
