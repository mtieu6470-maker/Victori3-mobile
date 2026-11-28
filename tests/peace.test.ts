// PEACE-01: negotiated peace enforcing chosen war goals.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { declareWar } from '../src/engine/systems/diplomacy';
import { peaceAcceptance } from '../src/engine/systems/military';

loadNodeData();

describe('PEACE-01 negotiated peace', () => {
  it('a winning attacker gets the goals its war score covers, and only those', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' });
    const r1 = st.regions.filter((r) => r.owner === 'BAV' && r.id !== st.countries.BAV.capital)[0].id;
    const w = declareWar(st, 'PRU', 'BAV', [{ by: 'PRU', type: 'conquer', target: 'BAV', regions: [r1] }, { by: 'PRU', type: 'reparations', target: 'BAV' }])!;
    w.score = 25;
    expect(peaceAcceptance(st, w, 'PRU', [0, 1]).accept).toBe(false); // 20 + 15 > 25
    expect(peaceAcceptance(st, w, 'PRU', [0]).accept).toBe(true);
    expect(execute(st, { type: 'negotiate_peace', war: w.id, goals: [0] }).ok).toBe(true);
    expect(st.regions.find((r) => r.id === r1)!.owner).toBe('PRU');
    expect(st.wars.includes(w)).toBe(false);
  });

  it('a losing defender can end the war by conceding enough', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'BAV' });
    const w = declareWar(st, 'PRU', 'BAV', [{ by: 'PRU', type: 'reparations', target: 'BAV' }, { by: 'PRU', type: 'humiliate', target: 'BAV' }])!;
    w.score = 20;
    expect(peaceAcceptance(st, w, 'BAV', []).accept).toBe(false);
    expect(peaceAcceptance(st, w, 'BAV', [0, 1]).accept).toBe(true);
    expect(execute(st, { type: 'negotiate_peace', war: w.id, goals: [0, 1] }).ok).toBe(true);
  });
});
