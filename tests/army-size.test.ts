// MIL-CAL-01: the AI sizes its army from its GDP (not from its current income, which the tax AI raises to pay for
// whatever is spent), at a soldier's price of about twice GDP per head; only borders at home count as a threat.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { SOLDIER, SOLDIER_COST } from '../src/engine/systems/economy';
import { budgetAI, threatLevel } from '../src/engine/ai/ai';
import { setRel } from '../src/engine/core';
import type { GameState } from '../src/engine/types';

const d = loadNodeData();
const fresh = (): GameState => createGame({ mode: 'historical', seed: 1, player: null as unknown as string });

describe('MIL-CAL-01 army size', () => {
  it('a soldier costs about twice GDP per head plus a base; unpaid levies a fifth of that', () => {
    expect(SOLDIER_COST(100)).toBeCloseTo(SOLDIER.costGdp * 100 + SOLDIER.costBase);
    expect(SOLDIER_COST(100)).toBe(300);
    expect(SOLDIER_COST(100, true)).toBeCloseTo(300 * SOLDIER.levyShare);
  });

  it('the army target follows GDP: doubling current income leaves it unchanged', () => {
    const st = fresh(); const c = st.countries.FRA;
    c.expense = 0; budgetAI(st, c); const t1 = c.army.target;
    c.income *= 2; c.expense = 0; budgetAI(st, c);
    expect(c.army.target).toBeCloseTo(t1, 6);
    c.gdp *= 2; c.expense = 0; budgetAI(st, c);
    expect(c.army.target).toBeGreaterThan(t1);
  });

  it('only neighbours of home and settler regions threaten, not those of colonies', () => {
    const st = fresh(), gbr = st.countries.GBR;
    gbr.army.manpower *= 100; // keep the threat below its cap of 3
    const home0 = threatLevel(st, gbr, true), all0 = threatLevel(st, gbr, false);
    // Mexico borders only British Honduras (a colony)
    setRel(st, 'GBR', 'MEX', -80);
    expect(threatLevel(st, gbr, false)).toBeGreaterThan(all0);
    expect(threatLevel(st, gbr, true)).toBe(home0);
    // the USA borders Upper Canada and New Brunswick, settled by the core population (DIV-01): a home border
    setRel(st, 'GBR', 'USA', -80);
    expect(threatLevel(st, gbr, true)).toBeGreaterThan(home0);
  });

  it('1836 targets of the European great powers are within 0.5–2.5× of CoW military personnel', () => {
    const st = fresh();
    const cow = new Map<string, number>();
    for (const b of d.db.benchmarks) if (b.field === 'military.personnel' && b.date === '1836') cow.set(b.entity, b.value);
    for (const id of ['GBR', 'FRA', 'PRU', 'AUS', 'RUS', 'TUR', 'SPA']) {
      const c = st.countries[id]; budgetAI(st, c);
      const r = c.army.target / cow.get(id)!;
      expect(r, id).toBeGreaterThan(0.5);
      expect(r, id).toBeLessThan(2.5);
    }
  });
});
