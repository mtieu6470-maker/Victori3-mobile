// POP-NEEDS-01: the household basket per country.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { HOUSEHOLD_GOODS } from '../src/engine/systems/economy';

loadNodeData();

describe('POP-NEEDS-01 household basket', () => {
  it('each living country has a basket of household goods; richer pops buy more beyond food', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    stepMonth(st);
    const gbr = st.countries.GBR.basket!, qng = st.countries.QNG.basket!;
    expect(gbr.grain![0]).toBeGreaterThan(0);
    for (const g of Object.keys(gbr)) expect(HOUSEHOLD_GOODS as readonly string[]).toContain(g);
    const share = (b: typeof gbr) => { const tot = Object.values(b).reduce((s, x) => s + x![0] * x![1], 0); return (b.grain![0] * b.grain![1]) / tot; };
    expect(share(gbr)).toBeLessThan(share(qng));
    expect(gbr.textiles![0]).toBeGreaterThan(qng.textiles![0]);
  }, 120_000);
});
