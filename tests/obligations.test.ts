// OBLIG-01: obligations are earned by gifts and by coming to a country's defence, and called in for acceptance.
import { influenceBlocker } from '../src/engine/systems/influence';
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { OBLIG, giftCost, grantObligation, owes } from '../src/engine/systems/obligations';
import { allianceAcceptance, formAlliance, declareWar, allied } from '../src/engine/systems/diplomacy';
import { setRel, getRel } from '../src/engine/core';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('OBLIG-01 obligations', () => {
  it('a gift costs money, improves relations and makes the receiver owe an obligation (capped)', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
    const gbr = st.countries.GBR, por = st.countries.POR;
    const cost = giftCost(st, 'GBR'); const t0 = gbr.treasury = Math.max(gbr.treasury, cost * 10); const p0 = por.treasury; const r0 = getRel(st, 'GBR', 'POR');
    expect(execute(st, { type: 'gift_money', target: 'POR' }).ok).toBe(true);
    expect(gbr.treasury).toBeCloseTo(t0 - cost, 3);
    expect(por.treasury).toBeCloseTo(p0 + cost, 3);
    expect(getRel(st, 'GBR', 'POR')).toBeGreaterThan(r0);
    expect(owes(st, 'POR', 'GBR')).toBe(1);
    for (let i = 0; i < 5; i++) execute(st, { type: 'gift_money', target: 'POR' });
    expect(owes(st, 'POR', 'GBR')).toBe(OBLIG.max);
    gbr.treasury = 0;
    expect(execute(st, { type: 'gift_money', target: 'SPA' }).ok).toBe(false);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('an obligation is called in only when it turns a refusal into an alliance', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    const [a, b] = ['SWE', 'SAR'];
    for (const t of st.treaties) if (t.members.includes(a) && t.members.includes(b)) t.members = [];
    // INFLUENCE-01: both need room for one more alliance (their other bilateral alliances are dissolved for this test)
    for (const t of st.treaties) if (t.type === 'alliance' && t.members.length === 2 && (t.members.includes(a) || t.members.includes(b))) t.members = [];
    expect(influenceBlocker(st, a, 'alliance')).toBeNull();
    expect(influenceBlocker(st, b, 'alliance')).toBeNull();
    setRel(st, a, b, 0);
    const base = allianceAcceptance(st, a, b);
    // find a relation level where the alliance is refused without the obligation but accepted with it
    let rel = 0; while (allianceAcceptance(st, a, b) >= 0 && rel > -100) { rel -= 5; setRel(st, a, b, rel); }
    while (allianceAcceptance(st, a, b) + OBLIG.ally < 0 && rel < 100) { rel += 1; setRel(st, a, b, rel); }
    expect(allianceAcceptance(st, a, b)).toBeLessThan(0);
    void base;
    grantObligation(st, b, a);
    expect(allianceAcceptance(st, a, b)).toBeGreaterThanOrEqual(0);
    expect(formAlliance(st, a, b)).toBe(true);
    expect(allied(st, a, b)).toBe(true);
    expect(owes(st, b, a)).toBe(0); // spent
  });

  it('allies who come to the defence earn an obligation from the defender', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    st.treaties.push({ id: 'test-ally', type: 'alliance', members: ['POR', 'GBR'], start: 0 });
    setRel(st, 'GBR', 'POR', 100);
    const w = declareWar(st, 'SPA', 'POR', [{ by: 'SPA', type: 'humiliate', target: 'POR' }])!;
    expect(w).toBeTruthy();
    expect(w.defenders.members.filter((m) => m !== 'POR').length).toBeGreaterThan(0);
    for (const m of w.defenders.members) if (m !== 'POR') expect(owes(st, 'POR', m)).toBeGreaterThan(0);
    expect(() => validateNestedState(st)).not.toThrow();
  });
});

describe('OBLIG-01 in crises', () => {
  it('an owed obligation is called in to sway a reluctant country; a sway won freely leaves the leader owing', async () => {
    const { startPlay, stance, sway, swayOffer, PLAY, diplomaticPlaysMonth } = await import('../src/engine/systems/diplomaticPlays');
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    const target = st.regions.filter((r) => r.owner === 'BAV' && st.countries.BAV.capital !== r.id).sort((a, b) => b.pop - a.pop)[0].id;
    const p = startPlay(st, 'PRU', 'BAV', [{ by: 'PRU', type: 'conquer', target: 'BAV', regions: [target] }]);
    if (typeof p === 'string') throw new Error(p);
    st.tick++; diplomaticPlaysMonth(st);
    expect(p.phase).toBe('maneuvering');
    const score = (who: string) => stance(st, p, 'a', who) + swayOffer(st, p, 'a', who).value;
    const cands = Object.values(st.countries).filter((c) => c.alive && !c.decentralized && !p.attackers.includes(c.id) && !p.defenders.includes(c.id) && c.id !== 'PRU' && c.id !== 'BAV');
    // reluctant: below the threshold, but within reach of an obligation
    const reluctant = cands.find((c) => score(c.id) < PLAY.swayThreshold && score(c.id) + OBLIG.sway >= PLAY.swayThreshold);
    if (reluctant) {
      grantObligation(st, reluctant.id, 'PRU');
      expect(sway(st, p.id, 'PRU', reluctant.id)).toBeNull();
      expect(owes(st, reluctant.id, 'PRU')).toBe(0);
    }
    const willing = cands.find((c) => c.id !== reluctant?.id && score(c.id) >= PLAY.swayThreshold);
    if (willing) {
      expect(sway(st, p.id, 'PRU', willing.id)).toBeNull();
      expect(owes(st, 'PRU', willing.id)).toBe(1);
    }
    expect(!!reluctant || !!willing).toBe(true);
  });

  it('OBLIG-02: an AI leader counts owed obligations and buys a missing one with a gift', async () => {
    const { startPlay, stance, swayOffer, PLAY, diplomaticPlaysMonth, aiSwayChoice } = await import('../src/engine/systems/diplomaticPlays');
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    const target = st.regions.filter((r) => r.owner === 'BAV' && st.countries.BAV.capital !== r.id).sort((a, b) => b.pop - a.pop)[0].id;
    const p = startPlay(st, 'PRU', 'BAV', [{ by: 'PRU', type: 'conquer', target: 'BAV', regions: [target] }]);
    if (typeof p === 'string') throw new Error(p);
    st.tick++; diplomaticPlaysMonth(st);
    const score = (who: string) => stance(st, p, 'a', who) + swayOffer(st, p, 'a', who).value;
    const reluctant = Object.values(st.countries).find((c) => c.alive && !c.decentralized && !p.attackers.includes(c.id) && !p.defenders.includes(c.id) && c.id !== 'PRU' && c.id !== 'BAV' && score(c.id) < PLAY.swayThreshold && score(c.id) + OBLIG.sway >= PLAY.swayThreshold)!;
    expect(reluctant).toBeDefined();
    const pru = st.countries.PRU;
    pru.treasury = (OBLIG.aiGiftReserve + 1) * giftCost(st, 'PRU');
    expect(aiSwayChoice(st, p, 'a', 'PRU', [reluctant.id])).toEqual({ who: reluctant.id, gift: true });
    pru.treasury = 0; // no money to spare: no gift
    expect(aiSwayChoice(st, p, 'a', 'PRU', [reluctant.id])).toBeNull();
    grantObligation(st, reluctant.id, 'PRU'); // an obligation already owed is enough
    expect(aiSwayChoice(st, p, 'a', 'PRU', [reluctant.id])).toEqual({ who: reluctant.id, gift: false });
  });
});
