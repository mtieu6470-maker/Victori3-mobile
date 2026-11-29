// INST-01: institutions with investment levels.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { stepMonth } from '../src/engine/simulation';
import { mod } from '../src/engine/mods';
import { setLaw } from '../src/engine/systems/politics';
import { institutionCap, institutionsMonth, institutionCostShare } from '../src/engine/systems/institutions';

loadNodeData();

describe('INST-01 institutions', () => {
  it('the law caps the level; levels cost revenue and add effects', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'GBR' });
    const c = st.countries.GBR;
    setLaw(st, c, 'policing', 'local_police', 'test');
    expect(institutionCap(c, 'police')).toBe(2);
    expect(execute(st, { type: 'set_institution', institution: 'police', level: 3 }).ok).toBe(false);
    const p0 = mod(c, 'police');
    expect(execute(st, { type: 'set_institution', institution: 'police', level: 2 }).ok).toBe(true);
    expect(mod(c, 'police')).toBeCloseTo(p0 + 0.05);
    expect(institutionCostShare(c)).toBeCloseTo(0.012);
    setLaw(st, c, 'policing', 'no_police', 'test'); institutionsMonth(st);
    expect(c.institutions?.police ?? 0).toBe(0);
  });

  it('AI countries invest over time and the budget records the cost', () => {
    const st = createGame({ mode: 'sandbox', seed: 2, player: null });
    for (let i = 0; i < 36; i++) stepMonth(st);
    const invested = Object.values(st.countries).filter((c) => c.institutions && Object.keys(c.institutions).length);
    expect(invested.length).toBeGreaterThan(0);
    expect(invested.some((c) => (c.finance?.institutions ?? 0) > 0)).toBe(true);
  }, 300_000);
});
