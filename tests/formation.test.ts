// FORM-01: a country of a divided nation forms the united nation once it holds enough of the nation's homeland.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { createNation, makeSubject } from '../src/engine/world';
import { FORM, formableById, formablesOf, formationBlocker, formationMonth, formedBy, homelandOf } from '../src/engine/systems/formation';
import { applyRegimeEvent, regimeEvent } from '../src/engine/systems/regimes';
import { data } from '../src/engine/data/db';
import { shortName } from '../src/ui/game/names';
import { alertsFor } from '../src/ui/guide/alerts';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();
const GER = () => formableById('GER')!;

describe('FORM-01 forming a nation-state', () => {
  it('needs half of the homeland (subjects count); forming renames, merges same-nation subjects and claims the rest', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' });
    const pru = st.countries.PRU;
    expect(formablesOf(st, pru).map((f) => f.id)).toEqual(['GER']);
    expect(formablesOf(st, st.countries.FRA)).toEqual([]);
    const h0 = homelandOf(st, 'PRU', 'german');
    expect(h0.share).toBeGreaterThan(0.3);
    expect(h0.share).toBeLessThan(FORM.minShare);
    expect(execute(st, { type: 'form_nation', formable: 'GER' }).reason).toBe('Holds too little of the homeland');
    expect(execute(st, { type: 'form_nation', formable: 'ITA' }).reason).toBe('Not of this nation');
    expect(execute(st, { type: 'form_nation', formable: 'XXX' }).reason).toBe('No such nation');
    const merged = ['HAN', 'SAX', 'WUR'];
    for (const s of merged) makeSubject(st, s, 'PRU', 'vassal');
    const h1 = homelandOf(st, 'PRU', 'german');
    expect(h1.share).toBeGreaterThanOrEqual(FORM.minShare);
    expect(h1.subjects).toBeGreaterThan(0);
    expect(alertsFor(st, pru).some((a) => a.id === 'form_GER' && a.go[0] === 'chronicle')).toBe(true);
    const prestige = pru.prestige, legit = pru.legitimacy;
    const regs = st.regions.filter((r) => r.owner === 'PRU' || merged.includes(r.owner)).length;
    expect(execute(st, { type: 'form_nation', formable: 'GER' }).ok).toBe(true);
    expect(pru.name).toBe('Germany');
    expect(pru.nameVi).toBe('Đức');
    expect(shortName(st, 'PRU')).toBe('Đức');
    expect(pru.color).toBe(data().entity.get('GER')!.color);
    for (const s of merged) expect(st.countries[s].alive).toBe(false);
    expect(st.regions.filter((r) => r.owner === 'PRU').length).toBe(regs);
    expect(pru.prestige).toBe(prestige + FORM.prestige);
    expect(pru.legitimacy).toBeCloseTo(Math.min(100, legit + FORM.legitimacy));
    // claims on the rest of the homeland, never on another state's capital
    const caps = new Set(Object.values(st.countries).filter((c) => c.alive).map((c) => c.capital));
    const rest = st.regions.filter((r) => r.owner !== 'PRU' && data().cultureNation.get(r.culture) === 'german');
    expect(rest.filter((r) => !caps.has(r.id)).length).toBeGreaterThan(0);
    for (const r of rest) expect(pru.claims.includes(r.id)).toBe(!caps.has(r.id));
    // once formed, nobody else forms it
    expect(formedBy(st, GER())).toBe('PRU');
    expect(formationBlocker(st, st.countries.BAV, GER())).toBe('Formed by another state');
    expect(execute(st, { type: 'form_nation', formable: 'GER' }).reason).toBe('Already formed');
    expect(alertsFor(st, pru).some((a) => a.id === 'form_GER')).toBe(false);
    expect(() => validateNestedState(st)).not.toThrow();
    expect(deserialize(serialize(st)).formedNations).toEqual({ GER: 'PRU' });
  });

  it('a subject cannot form; the AI forms in Sandbox, not in Historical Mode where the record drives it', () => {
    const st0 = createGame({ mode: 'sandbox', seed: 1, player: 'SAR' });
    for (const s of ['SIC', 'TUS']) makeSubject(st0, s, 'SAR', 'vassal');
    makeSubject(st0, 'SAR', 'AUS', 'vassal');
    expect(execute(st0, { type: 'form_nation', formable: 'ITA' }).reason).toBe('A subject cannot form a nation');
    for (const mode of ['sandbox', 'historical'] as const) {
      const st = createGame({ mode, seed: 1, player: null as unknown as string });
      for (const s of ['SIC', 'TUS']) makeSubject(st, s, 'SAR', 'vassal');
      formationMonth(st);
      if (mode === 'sandbox') {
        expect(st.formedNations?.ITA).toBe('SAR');
        expect(st.countries.SAR.nameVi).toBe('Ý');
        expect(st.countries.SIC.alive).toBe(false);
      } else {
        expect(st.formedNations?.ITA).toBeUndefined();
        expect(st.countries.SIC.alive).toBe(true);
      }
    }
  });

  it('a state created for the nation or a unification of the record counts as formed', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null as unknown as string });
    const rom = formableById('ROM')!;
    expect(formedBy(st, rom)).toBeNull();
    const id = createNation(st, 'romanian', ['MOL_IAS'], 'MOL', 'test');
    expect(id).toBe('ROM');
    expect(formedBy(st, rom)).toBe('ROM');
    expect(formationBlocker(st, st.countries.WAL, rom)).toBe('Formed by another state');
    const hs = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    applyRegimeEvent(hs, regimeEvent('GER-1871-01')!, hs.countries.PRU);
    expect(hs.formedNations?.GER).toBe('PRU');
    expect(shortName(hs, 'PRU')).toBe('Đức');
    applyRegimeEvent(hs, regimeEvent('ITA-1861-03')!, hs.countries.SAR);
    expect(shortName(hs, 'SAR')).toBe('Ý');
    expect(formedBy(hs, formableById('ITA')!)).toBe('SAR');
  });
});
