// AI-COL-01: in Historical Mode, AI colonial wars against placeholder polities follow the historical owner
// (Historical seed 1 used to let Egypt conquer from the Sudan to the Congo, the Niger Delta and Angola).
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { colonialTargetAllowed } from '../src/engine/ai/ai';

loadNodeData();

describe('AI-COL-01 historical colonial targets', () => {
  it('Sandbox allows any adjacent placeholder land; Historical only land the attacker historically took', () => {
    const sb = createGame({ mode: 'sandbox', seed: 1, player: null });
    expect(colonialTargetAllowed(sb, sb.countries.EGY, 'DZ_IGBO')).toBe(true);
    const h = createGame({ mode: 'historical', seed: 1, player: null });
    h.date = { y: 1877, m: 11 };
    expect(colonialTargetAllowed(h, h.countries.EGY, 'DZ_IGBO')).toBe(false);
    expect(colonialTargetAllowed(h, h.countries.EGY, 'DZ_CONGO_W')).toBe(false);
    // the region's real colonial owner within the lookahead is allowed (borders data: Shona → GBR by 1900)
    h.date = { y: 1892, m: 1 };
    expect(colonialTargetAllowed(h, h.countries.GBR, 'DZ_SHONA')).toBe(true);
    h.date = { y: 1870, m: 1 };
    expect(colonialTargetAllowed(h, h.countries.GBR, 'DZ_SHONA')).toBe(false);
  });
});
