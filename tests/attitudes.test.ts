// DIPLO-ATT-01: AI diplomatic attitudes.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { attitude, ATTITUDES } from '../src/engine/systems/attitudes';
import { allianceAcceptance, declareRivalry, declareWar } from '../src/engine/systems/diplomacy';
import { setRel } from '../src/engine/core';

loadNodeData();

describe('DIPLO-ATT-01 attitudes', () => {
  it('war is belligerent, rivalry antagonistic, an overlord protective, warm relations genial', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'FRA' });
    declareWar(st, 'PRU', 'AUS', [{ by: 'PRU', type: 'humiliate', target: 'AUS' }]);
    expect(attitude(st, 'AUS', 'PRU')).toBe('belligerent');
    declareRivalry(st, 'FRA', 'GBR');
    expect(attitude(st, 'GBR', 'FRA')).toBe('antagonistic');
    const sub = Object.values(st.countries).find((c) => c.alive && c.overlord)!;
    expect(attitude(st, sub.overlord!, sub.id)).toBe('protective');
    setRel(st, 'FRA', 'SPA', 80);
    expect(attitude(st, 'SPA', 'FRA')).toBe('genial');
    for (const a of Object.keys(ATTITUDES)) expect(ATTITUDES[a as keyof typeof ATTITUDES].vi.length).toBeGreaterThan(0);
  });

  it('attitude shifts alliance acceptance', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'FRA' });
    setRel(st, 'FRA', 'USA', 5); expect(attitude(st, 'USA', 'FRA')).toBe('disinterested'); const cool = allianceAcceptance(st, 'FRA', 'USA');
    setRel(st, 'FRA', 'USA', 60); expect(attitude(st, 'USA', 'FRA')).toBe('genial'); const warm = allianceAcceptance(st, 'FRA', 'USA');
    expect(warm - cool).toBeCloseTo(5.5 + ATTITUDES.genial.ally - ATTITUDES.disinterested.ally, 5);
  });
});
