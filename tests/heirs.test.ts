// HEIR-01: heirs of historical monarchs.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { heirOf } from '../src/engine/systems/heirs';

loadNodeData();

describe('HEIR-01', () => {
  it('1836 heirs come from the historical records; republics have none', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    expect(heirOf(st, st.countries.GBR)?.name).toBe('Victoria');
    expect(heirOf(st, st.countries.RUS)?.name).toBe('Alexander II');
    expect(heirOf(st, st.countries.VNM)?.name).toBe('Thiệu Trị');
    expect(heirOf(st, st.countries.USA)).toBeNull();
  });
});
