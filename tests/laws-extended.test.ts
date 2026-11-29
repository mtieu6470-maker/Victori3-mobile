// LAW-EXT-01: eleven further law groups with effects, interest-group stances and starting laws.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { stepMonth } from '../src/engine/simulation';
import { mod } from '../src/engine/mods';
import { serialize, deserialize } from '../src/engine/save';
import { setLaw, updatePolitics, igApproval } from '../src/engine/systems/politics';
import { EXT_LAW_GROUPS, EXT_LAWS, LAW_MODS, defaultExtLaws } from '../src/engine/lawsExtended';
import { REFORMABLE_LAWS } from '../src/engine/laws';

loadNodeData();

describe('LAW-EXT-01 extended laws', () => {
  it('every country starts with a valid value in every extended group, from documented rules', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    for (const c of Object.values(st.countries)) for (const g of EXT_LAW_GROUPS) expect(EXT_LAWS[g], `${c.id}.${g}`).toContain(c.laws[g]);
    // CG69 UPDATED (2026-11-29, confidence B): Tokugawa Japan kept limited, controlled foreign trade — not closed borders
    expect(st.countries.JAP.laws.migration).toBe('migration_controls');
    expect(st.countries.GBR.laws.colonization).toBe('colonial_resettlement');
    expect(st.countries.RUS.laws.internal_security).toBe(defaultExtLaws('RUS', st.countries.RUS.laws).internal_security);
    for (const g of EXT_LAW_GROUPS) expect(REFORMABLE_LAWS[g]).toEqual(EXT_LAWS[g]);
    for (const v of Object.values(EXT_LAWS).flat()) expect(LAW_MODS[v], v).toBeDefined();
  });

  it('laws in force change the simulation through modifiers; interest groups judge changes', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    const c = st.countries.FRA;
    updatePolitics(st, c, true);
    const police = mod(c, 'police'); const unions = igApproval(c, 'trade_unions');
    setLaw(st, c, 'internal_security', 'secret_police', 'test');
    expect(mod(c, 'police')).toBeGreaterThan(police);
    setLaw(st, c, 'welfare', 'old_age_pension', 'test');
    expect(igApproval(c, 'trade_unions')).toBeGreaterThan(unions);
  });

  it('starting approvals are unchanged by the extended groups (relative to starting laws)', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    const c = st.countries.GBR;
    const before = igApproval(c, 'landowners');
    const laws = { ...c.laws }; for (const g of EXT_LAW_GROUPS) delete (laws as Record<string, string>)[g];
    expect(igApproval(c, 'landowners', { ...laws, ...c.extLawBase } as typeof c.laws)).toBe(before);
  });

  it('the player reforms an extended law; a locked one needs its idea', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'GBR' });
    expect(execute(st, { type: 'start_reform', group: 'policing', value: 'dedicated_police' }).ok).toBe(st.countries.GBR.techs.includes('telegraph'));
    st.countries.GBR.reform = null;
    // GBR starts with poor_laws since CG69 UPDATED (Poor Law Amendment Act 1834); reform toward another unlocked value
    expect(st.countries.GBR.laws.welfare).toBe('poor_laws');
    expect(execute(st, { type: 'start_reform', group: 'welfare', value: 'no_social_security' }).ok).toBe(true);
  });

  it('a save without extended laws loads with documented starting values', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    for (const c of Object.values(st.countries)) { for (const g of EXT_LAW_GROUPS) delete (c.laws as Record<string, string>)[g]; delete c.extLawBase; }
    const back = deserialize(serialize(st));
    for (const c of Object.values(back.countries)) for (const g of EXT_LAW_GROUPS) expect(typeof c.laws[g]).toBe('string');
  });

  it('AI countries take up extended laws over the decades', () => {
    const st = createGame({ mode: 'sandbox', seed: 2, player: null });
    for (let i = 0; i < 12 * 30; i++) stepMonth(st);
    const changed = Object.values(st.countries).flatMap((c) => c.ai.lawHistory.filter((h) => (EXT_LAW_GROUPS as readonly string[]).includes(h.group)));
    expect(changed.length).toBeGreaterThan(0);
  }, 600_000);
});

describe('LAW-EXT-02 sourced 1836 laws and dated changes (CG-69)', () => {
  it('sourced starting values replace the derived rule where present', async () => {
    const { data } = await import('../src/engine/data/db');
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    const src = data().db.ext_laws!.start_1836;
    let checked = 0;
    for (const [cid, groups] of Object.entries(src)) { const c = st.countries[cid]; if (!c) continue; for (const [g, v] of Object.entries(groups)) { expect((c.laws as Record<string, string>)[g], `${cid}.${g}`).toBe(v.value); checked++; } }
    expect(checked).toBeGreaterThan(100);
  });
  it('Historical Mode enacts dated changes for AI countries in their year', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    while (st.date.y < 1871) stepMonth(st);
    expect((st.flags ?? []).some((f) => f.startsWith('extlaw:GBR:women:1870'))).toBe(true);
    expect(st.countries.GBR.laws.women).toBe('women_own_property');
  }, 600_000);
});
