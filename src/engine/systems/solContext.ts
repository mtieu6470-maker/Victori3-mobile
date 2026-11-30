// SOL-EFFECT-01: the figures behind a region's standard of living, recomputed from engine state for the UI with the
// same rules as economy.ts (income per head from output and wages, the needs basket at market prices, tax, famine).
import type { GameState, Region } from '../types';
import { S } from '../types';
import { marketOf } from './economy';
import { basketCost, explainSol, type SolExplain } from './needs';
import { REVOLT } from './revolts';

const BASE_SHARES = { grain: 200, textiles: 12, clothes: 1, coal: 1, cash_crops: 2, opium: 0.1 };
export function solExplainFor(st: GameState, r: Region): SolExplain | null {
  const c = st.countries[r.owner]; if (!c || r.pop <= 0) return null;
  const p = st.marketPrices[marketOf(st, c)] ?? st.worldPrices;
  const gdpPc = (r.output * 12) / r.pop;
  const wagePc = (r.wages ?? []).reduce((s, w, i) => s + w * (r.employment?.[i] ?? 0), 0) * 12 / r.pop;
  const income = gdpPc * 0.7 + wagePc * 0.3;
  return explainSol(r, {
    income, basket: basketCost(p, BASE_SHARES), famine: (r as Region & { famine?: number }).famine ?? 0, taxRate: c.taxRate,
    laborShare: r.strata[S.slaves] > 0.3 ? 0.45 : 0.72, serfdom: c.laws.labor === 'serfdom', poorSol: REVOLT.poorSol,
  });
}
