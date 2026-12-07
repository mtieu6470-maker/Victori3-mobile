// FORM-03: a great power may back the leader of a nation's unification (treaty article); its army comes with the
// leader's unification crises; the AI asks for and grants backing in Sandbox; backers share the prestige.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { FORM, formNation, formableById } from '../src/engine/systems/formation';
import { acceptance, pactsMonth, proposePact, signPact, supportBlocker, supportValue, unificationSupporters } from '../src/engine/systems/pacts';
import { warSides } from '../src/engine/systems/diplomacy';
import { getRel } from '../src/engine/core';
import { data } from '../src/engine/data/db';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';
import type { GameState, WarGoal } from '../src/engine/types';

loadNodeData();
const fresh = (mode: 'historical' | 'sandbox', player: string | null): GameState => {
  const st = createGame({ mode, seed: 1, player: player as unknown as string });
  st.wars = []; st.plays = []; st.pacts = [];
  for (const c of Object.values(st.countries)) delete c.truce;
  return st;
};
const back = (from: string, to: string) => [{ type: 'unification_support' as const, from, to }];
const unify = (by: string, target: string): WarGoal[] => [{ by, type: 'unify_state', target }];

describe('FORM-03 unification support', () => {
  it('only a unification leader can be backed; a rival of a holder of the homeland backs it, a holder or a state of the nation does not', () => {
    const st = fresh('sandbox', 'SIC');
    // a power backs a unification only where it has an interest (INTEREST-01): Sardinia is in France's home region, the Two Sicilies are not
    expect(supportValue(st, 'FRA', 'SIC')).toBe(-5);
    expect(supportBlocker(st, 'FRA', 'SIC')).toBe('No interest in the region');
    st.countries.FRA.interests = ['southern_europe'];
    expect(supportBlocker(st, 'FRA', 'SIC')).toBeNull();
    expect(proposePact(st, 'SIC', 'FRA', back('SIC', 'PAP'), 10)).toBe('Article parties must be the two signatories');
    expect(proposePact(st, 'PAP', 'FRA', back('FRA', 'PAP'), 10)).toBe('Not leading a unification');
    // France is Austria's rival and Austria holds Lombardy-Venetia: France backs Sardinia; Britain does not care
    expect(supportValue(st, 'FRA', 'SAR')).toBeGreaterThan(0);
    expect(supportValue(st, 'GBR', 'SAR')).toBeLessThan(0);
    expect(acceptance(st, 'SAR', 'FRA', back('FRA', 'SAR'), 10)).toBeGreaterThanOrEqual(0);
    expect(acceptance(st, 'SAR', 'GBR', back('GBR', 'SAR'), 10)).toBeLessThan(0);
    // Austria holds part of the homeland; Tuscany is a state of the nation; France holds German-speaking lands
    for (const [g, l] of [['AUS', 'SAR'], ['TUS', 'SAR'], ['FRA', 'PRU']]) expect(supportValue(st, g, l)).toBe(-5);
    expect([supportBlocker(st, 'AUS', 'SAR'), supportBlocker(st, 'TUS', 'SAR'), supportBlocker(st, 'FRA', 'PRU')]).toEqual(['Holds lands of the nation', 'A state of the nation', 'Holds lands of the nation']);
    // Sardinia's influence is taken up by its alliances (Austria, the Two Sicilies): it cannot sign more treaties
    expect(proposePact(st, 'SAR', 'FRA', back('FRA', 'SAR'), 10)).toMatch(/lacks diplomatic influence/);
    // the player (the Two Sicilies) asks France: signed, and France then backs no other Italian leader
    expect(proposePact(st, 'SIC', 'FRA', back('FRA', 'SIC'), 10)).toBeNull();
    expect(unificationSupporters(st, 'SIC')).toEqual(['FRA']);
    expect(supportValue(st, 'FRA', 'SAR')).toBe(-5);
    expect(supportBlocker(st, 'FRA', 'SAR')).toBe('Backs another leader');
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).pacts![0].articles[0].type).toBe('unification_support');
  });

  it('the backer joins its leader when it demands a state or lands of its nation, not in other wars; a player backer decides for itself', () => {
    const st = fresh('sandbox', null);
    signPact(st, 'FRA', 'SAR', back('FRA', 'SAR'), 10);
    expect(warSides(st, 'SAR', 'TUS', unify('SAR', 'TUS')).attackers).toContain('FRA');
    expect(warSides(st, 'SAR', 'TUS', [{ by: 'SAR', type: 'humiliate', target: 'TUS' }]).attackers).not.toContain('FRA');
    // lands of the nation held by another state (Austria's Italian regions, as in 1859), but not its other lands
    const it = st.regions.find((r) => r.owner === 'AUS' && data().cultureNation.get(r.culture) === 'italian')!.id;
    const de = st.regions.find((r) => r.owner === 'AUS' && data().cultureNation.get(r.culture) !== 'italian')!.id;
    expect(warSides(st, 'SAR', 'AUS', [{ by: 'SAR', type: 'conquer', target: 'AUS', regions: [it] }]).attackers).toContain('FRA');
    expect(warSides(st, 'SAR', 'AUS', [{ by: 'SAR', type: 'conquer', target: 'AUS', regions: [it, de] }]).attackers).not.toContain('FRA');
    const ps = fresh('sandbox', 'FRA');
    signPact(ps, 'FRA', 'SAR', back('FRA', 'SAR'), 10);
    expect(warSides(ps, 'SAR', 'TUS', unify('SAR', 'TUS')).attackers).not.toContain('FRA');
  });

  it('in Sandbox the AI leaders with diplomatic room ask; a power backs one leader per nation; Historical Mode leaves it to the record', () => {
    const st = fresh('sandbox', null);
    st.tick = Math.ceil(st.tick / 6) * 6; // the AI makes treaties every six months
    st.countries.FRA.interests = ['southern_europe']; st.countries.RUS.interests = ['central_europe'];
    pactsMonth(st);
    expect(unificationSupporters(st, 'SIC')).toEqual(['FRA']);
    expect(unificationSupporters(st, 'SAR')).toEqual([]); // no influence left for a treaty
    expect(unificationSupporters(st, 'PRU')).toEqual(['RUS']);
    const h = fresh('historical', null);
    h.tick = Math.ceil(h.tick / 6) * 6;
    h.countries.FRA.interests = ['southern_europe']; h.countries.RUS.interests = ['central_europe'];
    pactsMonth(h);
    expect((h.pacts ?? []).some((p) => p.articles.some((a) => a.type === 'unification_support'))).toBe(false);
  });

  it('when the nation forms, its backers gain prestige and relations', () => {
    const st = fresh('sandbox', null);
    signPact(st, 'FRA', 'SAR', back('FRA', 'SAR'), 10);
    const ita = formableById('ITA')!;
    for (const id of ['SIC', 'PAP', 'TUS']) for (const r of st.regions) if (r.owner === id) { r.owner = 'SAR'; r.controller = 'SAR'; }
    const prestige = st.countries.FRA.prestige, rel = getRel(st, 'FRA', 'SAR');
    expect(formNation(st, st.countries.SAR, ita)).toBeNull();
    expect(st.countries.FRA.prestige).toBe(prestige + FORM.backerPrestige);
    expect(getRel(st, 'FRA', 'SAR')).toBe(Math.min(100, rel + FORM.backerRelation));
  });
});
