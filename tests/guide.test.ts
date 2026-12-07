// TUTORIAL-01: the first-steps guide is ticked off from the game state as the player uses each lever.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { GUIDE, guideProgress } from '../src/ui/guide/steps';
import { availableTechs } from '../src/engine/systems/technology';

loadNodeData();

describe('TUTORIAL-01 guide', () => {
  it('steps tick off as the player acts; every step links to a screen', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    const c = st.countries.FRA;
    for (const s of GUIDE) expect(s.go[0]).toMatch(/^(tech|economy|politics|diplomacy|military|society)$/);
    c.research = { current: null, progress: 0 }; delete c.researchQueue; delete c.interests; delete c.tradePolicy; delete c.consumptionTaxes;
    st.pacts = []; c.reform = null;
    const p0 = guideProgress(st, c);
    expect(p0.done.has('research')).toBe(false); expect(p0.next?.id).toBe('research');
    expect(execute(st, { type: 'set_research', tech: availableTechs(c)[0] }).ok).toBe(true);
    expect(guideProgress(st, c).done.has('research')).toBe(true);
    expect(guideProgress(st, c).done.has('interest')).toBe(false);
    expect(execute(st, { type: 'interest', region: 'east_asia', on: true }).ok).toBe(true);
    expect(guideProgress(st, c).done.has('interest')).toBe(true);
    expect(execute(st, { type: 'trade_policy', good: 'textiles', stance: c.laws.trade === 'free_trade' ? 'open' : 'protect' }).ok).toBe(true);
    expect(guideProgress(st, c).done.has('trade')).toBe(true);
    expect(guideProgress(st, undefined).next).toBeNull();
  });
});
