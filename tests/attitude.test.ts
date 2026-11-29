// ATT-01: AI attitudes are derived, read-only and sensible.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { attitude, ATTITUDES } from '../src/engine/systems/attitude';
import { declareWar } from '../src/engine/systems/diplomacy';

loadNodeData();

describe('ATT-01 attitudes', () => {
  it('every pair has a known attitude; war makes belligerent; nothing is mutated', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' });
    const before = JSON.stringify(st);
    const seen = new Set<string>();
    for (const a of Object.values(st.countries).filter((c) => c.alive && !c.decentralized)) seen.add(attitude(st, a.id, 'PRU'));
    expect(JSON.stringify(st)).toBe(before);
    for (const k of seen) expect(ATTITUDES[k as keyof typeof ATTITUDES]).toBeDefined();
    expect(seen.size).toBeGreaterThan(3);
    expect(declareWar(st, 'PRU', 'AUS', [{ by: 'PRU', type: 'humiliate', target: 'AUS' }])).toBeTruthy();
    expect(attitude(st, 'AUS', 'PRU')).toBe('belligerent');
  });
});
