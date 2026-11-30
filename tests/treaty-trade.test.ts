// TREATY-TRADE-01: treaty partners sell each other what is left unsold / still missing after the pooled world trade.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { signPact } from '../src/engine/systems/pacts';
import { treatyLinks, marketLedgerAudit, TREATY_TRADE } from '../src/engine/systems/economy';
import { GOODS } from '../src/engine/types';

loadNodeData();
const run = (pact: boolean) => {
  const st = createGame({ mode: 'sandbox', seed: 1, player: null });
  if (pact) signPact(st, 'USA', 'QNG', [{ type: 'trade_privilege', from: 'USA', to: 'QNG' }], 10); // US surplus, Qing (isolationist) shortages
  stepMonth(st); stepMonth(st); return st;
};

describe('TREATY-TRADE-01 treaty trade', () => {
  it('a treaty with trade articles links the two markets (strongest article); no link inside one market or without trade articles', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    expect(treatyLinks(st).length).toBe(0);
    signPact(st, 'RUS', 'TUR', [{ type: 'most_favoured_nation', from: 'RUS', to: 'TUR' }, { type: 'trade_privilege', from: 'RUS', to: 'TUR' }], 10);
    signPact(st, 'FRA', 'SPA', [{ type: 'non_aggression', from: 'FRA', to: 'SPA' }], 10);
    signPact(st, 'PRU', 'BAV', [{ type: 'trade_privilege', from: 'PRU', to: 'BAV' }], 10); // both in the Zollverein
    expect(treatyLinks(st)).toEqual([{ a: 'RUS', b: 'TUR', share: TREATY_TRADE.trade_privilege }]);
  });
  it('surplus reaches the partner: the importer gets more and runs shorter of nothing; the exporter sells more; the ledger closes', () => {
    const a = run(false), b = run(true);
    let moved = 0;
    for (const g of GOODS) {
      for (const [x, y] of [['USA', 'QNG'], ['QNG', 'USA']] as const) {
        const ia = a.marketStats[y][g].imports, ib = b.marketStats[y][g].imports;
        const ea = a.marketStats[x][g].exports ?? 0, eb = b.marketStats[x][g].exports ?? 0;
        // a treaty flow: the partner imports more AND we export more of the same good; the partner is no shorter for it
        if (ib > ia * 1.001 + 1 && eb > ea * 1.001 + 1) { moved++; expect(b.marketStats[y][g].short).toBeLessThanOrEqual(a.marketStats[y][g].short + 1e-9); }
      }
    }
    expect(moved).toBeGreaterThan(0);
    const audit = marketLedgerAudit(b); expect(audit.negative).toEqual([]); expect(audit.worstMarketResidual).toBeLessThan(1e-6); expect(audit.worstWorldGap).toBeLessThan(1e-6);
  });
});
