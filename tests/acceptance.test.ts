// CULT-01: cultural acceptance and discrimination.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { acceptanceOf, discriminatedShare } from '../src/engine/systems/acceptance';
import { stepMonth } from '../src/engine/simulation';

loadNodeData();

describe('CULT-01 acceptance', () => {
  it('the citizenship law decides who is accepted; discrimination raises radicalism', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    const tur = st.countries.TUR;
    const cap = st.regions.find((r) => r.id === tur.capital)!;
    expect(acceptanceOf(st, tur, cap.culture, cap.religion)).toBe('primary');
    const foreign = st.regions.find((r) => r.owner === 'TUR' && acceptanceOf(st, tur, r.culture, r.religion) === 'discriminated');
    expect(foreign).toBeDefined();
    tur.laws.citizenship = 'multicultural';
    expect(discriminatedShare(st, tur, foreign!)).toBe(0);
    tur.laws.citizenship = 'ethnostate';
    expect(discriminatedShare(st, tur, foreign!)).toBeGreaterThan(0.4);
    // same start, ethnostate vs multicultural for a year: the minority region is more radical
    const run = (law: string) => { const s = createGame({ mode: 'historical', seed: 1, player: null }); s.countries.TUR.laws.citizenship = law; for (let i = 0; i < 12; i++) stepMonth(s); return s.regions.find((r) => r.id === foreign!.id)!.radical; };
    expect(run('ethnostate')).toBeGreaterThan(run('multicultural'));
  }, 300_000);
});
