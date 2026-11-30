// NEEDS-01: population needs with substitutable goods, the needs basket, standard of living by stratum.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { NEEDS, SOL_EFFECT, basketCost, explainSol, needMet, needPrice, solLabel, solLevel, strataSol, substitute } from '../src/engine/systems/needs';
import { solExplainFor } from '../src/engine/systems/solContext';
import { STRATA, type Good } from '../src/engine/types';

loadNodeData();
const ones = (): Partial<Record<Good, number>> => ({ grain: 1, textiles: 1, clothes: 1, coal: 1, cash_crops: 1, opium: 1, furniture: 1, luxury: 1 });

describe('NEEDS-01 population needs', () => {
  it('goods substitute within a need by price, keeping its units; base prices change nothing', () => {
    const base = { textiles: 12, clothes: 3 };
    expect(substitute(base, ones(), 1.5)).toEqual({ textiles: 12, clothes: 3 });
    const dear = substitute(base, { ...ones(), textiles: 2 }, 1.5);
    expect(dear.textiles!).toBeLessThan(12); expect(dear.clothes!).toBeGreaterThan(3);
    expect(dear.textiles! + dear.clothes!).toBeCloseTo(15);
    expect(substitute({ grain: 5 }, { grain: 3 }, 0)).toEqual({ grain: 5 });
  });

  it('the needs basket costs 212 at base prices (the old grain + textiles basket) and follows each need price', () => {
    const shares = { grain: 200, textiles: 12, clothes: 1, coal: 1, cash_crops: 2, opium: 0.1 };
    expect(basketCost(ones(), shares)).toBeCloseTo(212);
    expect(basketCost({ ...ones(), coal: 2 }, shares)).toBeCloseTo(213.25); // coal ×2 → consumer fuel ×1.5: 200 + 8 + 2.5 × 1.5 + 1.5 (SOL-CAL-01)
    expect(basketCost({ ...ones(), grain: 0.5 }, shares)).toBeCloseTo(162); // grain at half price: bread at 3/4
    const clothing = NEEDS.find((n) => n.id === 'clothing')!;
    // a substitute caps the cost: textiles twice as dear raise the clothing index by less than ×2
    const pc = needPrice(clothing, { textiles: 1, clothes: 1 }, { ...ones(), textiles: 2 });
    expect(pc).toBeGreaterThan(1); expect(pc).toBeLessThan(2);
    expect(needMet(clothing, { textiles: { demand: 100, used: 80, short: 0.2 }, clothes: { demand: 0, short: 0 } })).toBeCloseTo(0.8);
  });

  it('running world: standards of living stay sane for ten years; owners live better than labourers', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    const sol0 = st.countries.GBR.stats.sol;
    for (let i = 0; i < 120; i++) stepMonth(st);
    // SOL-CAL-01 / ECON-FREIGHT-01: Britain no longer jumps to ~0.97 after the 1845 free-trade switch (Hungry Forties)
    expect(st.countries.GBR.stats.sol).toBeLessThan(0.92);
    for (const id of ['GBR', 'FRA', 'USA', 'QNG', 'RUS']) { const s = st.countries[id].stats.sol; expect(s).toBeGreaterThan(0.1); expect(s).toBeLessThanOrEqual(1); }
    expect(Math.abs(st.countries.GBR.stats.sol - sol0)).toBeLessThan(0.3);
    const r = st.regions.find((x) => x.owner === 'GBR' && (x.wages?.some((w) => w > 0) ?? false))!;
    const s = strataSol(r); const ar = STRATA.indexOf('aristocrats' as never), lab = STRATA.indexOf('laborers' as never);
    if (s[ar] !== null && s[lab] !== null) expect(s[ar]!).toBeGreaterThan(s[lab]!);
  }, 600_000);

  it('SOL-SCALE-01: V3-style level without a ceiling, +5 per doubling of real income', () => {
    expect(solLevel(0.5)).toBeCloseTo(10); expect(solLevel(0.5 + 0.33 * Math.LN2)).toBeCloseTo(15);
    expect(solLabel(3)).toBe('Bần cùng'); expect(solLabel(12)).toBe('Tạm đủ'); expect(solLabel(31)).toBe('Giàu có');
    const st = createGame({ mode: 'historical', seed: 1, player: null }); stepMonth(st);
    const g = st.countries.GBR.stats.solLevel!, q = st.countries.QNG.stats.solLevel!;
    expect(g).toBeGreaterThan(13); expect(g).toBeLessThan(20); expect(q).toBeLessThan(g);
    expect(st.regions.some((r) => r.solRaw !== undefined && Math.abs(r.solRaw - r.sol) < 1e-9)).toBe(true); // same index below the old ceiling
  });

  it('SOL-EFFECT-01: each standard of living explains its causes and its effects with the simulation coefficients', () => {
    const poor = explainSol({ sol: 0.3, solRaw: 0.3, coastal: true }, { income: 300, basket: 212, famine: 0.2, taxRate: 0.1, laborShare: 0.72, serfdom: false, poorSol: 0.35 });
    expect(poor.effects.find((e) => e.label.startsWith('Dân cực đoan'))!.value).toBe(`+${(0.2 * SOL_EFFECT.radical * 100).toFixed(1)} điểm %`);
    expect(poor.effects.some((e) => e.label.startsWith('Di cư'))).toBe(true); expect(poor.effects.some((e) => e.label.startsWith('Nguy cơ nổi loạn'))).toBe(true);
    expect(poor.drivers.find((d) => d.label.startsWith('Nạn đói'))!.level).toBeLessThan(0);
    const rich = explainSol({ sol: 0.8, solRaw: 1.2, coastal: true }, { income: 3000, basket: 212, famine: 0, taxRate: 0.05, laborShare: 0.72, serfdom: false, poorSol: 0.35 });
    expect(rich.level).toBeGreaterThan(solLevel(1)); expect(rich.effects.some((e) => e.label.startsWith('Thu hút'))).toBe(true);
    const st = createGame({ mode: 'historical', seed: 1, player: null }); stepMonth(st);
    const e = solExplainFor(st, st.regions.find((r) => r.id === 'GBR_LON')!)!; expect(e.drivers.length).toBeGreaterThan(0); expect(e.effects.length).toBeGreaterThan(2);
  });
});
