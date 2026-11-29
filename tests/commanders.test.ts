// MIL-02: generals and battle reports.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { commandersMonth, generalFactor, GENERALS, TRAITS } from '../src/engine/systems/commanders';
import { declareWar } from '../src/engine/systems/diplomacy';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('MIL-02 commanders', () => {
  it('rosters follow army size, are deterministic and named by culture', () => {
    const a = createGame({ mode: 'sandbox', seed: 1, player: null }); const b = createGame({ mode: 'sandbox', seed: 9, player: null });
    commandersMonth(a); commandersMonth(b);
    const fra = a.countries.FRA.generals!;
    expect(fra.length).toBe(Math.min(GENERALS.max, Math.max(1, Math.ceil(a.countries.FRA.army.manpower / GENERALS.perManpower))));
    expect(JSON.stringify(fra)).toBe(JSON.stringify(b.countries.FRA.generals)); // independent of the seed
    expect(a.countries.VNM.generals![0].name).toMatch(/[Đđăâêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]|Nguyễn|Lê|Trần|Phạm|Hoàng|Tôn|Đoàn/);
    for (const g of fra) for (const t of g.traits) expect(TRAITS[t]).toBeDefined();
    expect(generalFactor(undefined, true)).toBeLessThan(1);
  });

  it('wars produce battle reports; generals gain experience; the state stays valid', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    commandersMonth(st);
    expect(declareWar(st, 'PRU', 'AUS', [{ by: 'PRU', type: 'humiliate', target: 'AUS' }])).toBeTruthy();
    for (let i = 0; i < 6; i++) stepMonth(st);
    const w = st.wars.find((x) => x.attackers.leader === 'PRU');
    const reports = w?.reports ?? [];
    if (w) expect(reports.length).toBeGreaterThan(0);
    const xp = [...(st.countries.PRU.generals ?? []), ...(st.countries.AUS.generals ?? [])].reduce((s, g) => s + g.xp, 0);
    expect(xp).toBeGreaterThan(0);
    expect(() => validateNestedState(st)).not.toThrow();
  }, 120_000);
});

describe('MIL-02b historical commanders (CG-73)', () => {
  it('a country of 1836 is led by its historical commanders of serving age', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    commandersMonth(st);
    const names = (st.countries.GBR.generals ?? []).filter((g) => g.historical).map((g) => g.name);
    expect(names.length).toBeGreaterThan(0);
    expect(names.some((n) => /Wellington|Napier|Raglan/.test(n))).toBe(true);
  });
});
