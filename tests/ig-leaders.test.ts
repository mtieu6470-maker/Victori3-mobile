// POL-02: interest-group leaders and ideologies.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { IDEOLOGIES, igLeadersMonth } from '../src/engine/systems/igLeaders';
import { igApproval } from '../src/engine/systems/politics';
import { IGS } from '../src/engine/types';

loadNodeData();

describe('POL-02 interest-group leaders', () => {
  it('every group of a state has a leader whose ideology it may hold; seed-independent', () => {
    const a = createGame({ mode: 'sandbox', seed: 1, player: null }); const b = createGame({ mode: 'sandbox', seed: 7, player: null });
    igLeadersMonth(a); igLeadersMonth(b);
    for (const ig of IGS) {
      const L = a.countries.FRA.igLeaders![ig]!;
      expect(IDEOLOGIES[L.ideology].igs).toContain(ig);
      expect(L).toEqual(b.countries.FRA.igLeaders![ig]);
    }
    // ideas not yet known are not held in 1836
    // (generated leaders only: a historical figure of the period, e.g. an early socialist, keeps their recorded ideology)
    for (const c of Object.values(a.countries)) for (const L of Object.values(c.igLeaders ?? {})) if (!L!.historical) expect(['socialist', 'communist', 'anarchist', 'feminist', 'fascist']).not.toContain(L!.ideology);
  });

  it("a leader's ideology moves the group's approval of the laws in force", () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    igLeadersMonth(st);
    const c = st.countries.FRA; const L = c.igLeaders!.intelligentsia!;
    const base = igApproval(c, 'intelligentsia');
    L.ideology = 'republican'; const rep = igApproval(c, 'intelligentsia');
    L.ideology = 'royalist'; const roy = igApproval(c, 'intelligentsia');
    if (c.laws.governance === 'monarchy') expect(roy).toBeGreaterThan(rep); else expect(rep).toBeGreaterThan(roy);
    void base;
  });

  it('leaders change over the decades', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    for (let i = 0; i < 12 * 30; i++) stepMonth(st);
    expect(Object.values(st.countries.FRA.igLeaders ?? {}).some((L) => (L?.n ?? 0) > 1)).toBe(true);
  }, 600_000);
});

describe('POL-02b historical figures and parties (CG-75)', () => {
  it('historical figures lead their groups in their time; parties carry their historical names', async () => {
    const { partyName } = await import('../src/engine/systems/government');
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    igLeadersMonth(st);
    const hist = Object.values(st.countries).flatMap((c) => Object.values(c.igLeaders ?? {}).filter((L) => L?.historical));
    expect(hist.length).toBeGreaterThan(0);
    expect(partyName(st, st.countries.GBR, 'conservative')).toBe('Conservative Party');
  });
});
