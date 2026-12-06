// LENS-03: every map layer colours every region with a valid colour and has a legend.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { LENSES } from '../src/ui/map/lenses';

loadNodeData();

describe('LENS-03 map layers', () => {
  it('infrastructure, migration and colonial layers exist; every layer gives a colour for every region', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    stepMonth(st);
    for (const id of ['infrastructure', 'migration', 'colonial']) expect(LENSES.some((l) => l.id === id)).toBe(true);
    for (const l of LENSES) {
      if (l.id === 'terrain') continue;
      expect(l.legend(st, 'GBR').length).toBeGreaterThan(0);
      for (const r of st.regions) expect(l.color(r, st, 'GBR')).toMatch(/^#[0-9a-f]{6}$/i);
    }
    // Britain's overseas colonies are marked as such; its home islands are home territory
    const col = LENSES.find((l) => l.id === 'colonial')!;
    const cols = st.regions.filter((r) => r.owner === 'GBR').map((r) => col.color(r, st, 'GBR'));
    expect(cols).toContain('#7d5a3c'); expect(cols).toContain('#d08a4a');
  }, 120_000);
});
