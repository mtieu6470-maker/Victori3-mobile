// FDI-01: foreign investment where investment rights exist; foreign-owned levels remit dividends; seizure.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { constructionMonth } from '../src/engine/systems/economy';
import { stepMonth } from '../src/engine/simulation';
import { FDI, fdiMonth, foreignSummary, hasInvestmentRights, rightsMap } from '../src/engine/systems/fdi';
import { signPact } from '../src/engine/systems/pacts';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('FDI-01 foreign investment', () => {
  it('rights come from subjects and treaty articles; war and a command economy end them', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const sub = Object.values(st.countries).find((c) => c.alive && c.overlord && !c.decentralized && !st.countries[c.overlord].decentralized)!;
    expect(hasInvestmentRights(st, sub.id, sub.overlord!)).toBe(true);
    expect(hasInvestmentRights(st, 'FRA', 'GBR')).toBe(false);
    expect(rightsMap(st).get(sub.overlord!)).toContain(sub.id);
    signPact(st, 'FRA', 'GBR', [{ type: 'investment_rights', from: 'FRA', to: 'GBR' }], 10, 'test');
    expect(hasInvestmentRights(st, 'FRA', 'GBR')).toBe(true);
    expect(hasInvestmentRights(st, 'GBR', 'FRA')).toBe(false); // one-way
    st.countries.FRA.laws.economy = 'command_economy';
    expect(hasInvestmentRights(st, 'FRA', 'GBR')).toBe(false);
  });

  it('an investor builds abroad from its own savings, owns the levels and receives dividends; deterministic', () => {
    const run = () => {
      const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
      stepMonth(st); // prices and accounts exist after the first month; investors may already look abroad
      let proj = st.constructionProjects.find((p) => p.investor);
      for (let i = 0; i < 3 && !proj; i++) { st.tick++; fdiMonth(st); proj = st.constructionProjects.find((p) => p.investor); }
      expect(proj).toBeDefined();
      const inv = st.countries[proj!.investor!], host = st.countries[proj!.countryId];
      expect(rightsMap(st).get(inv.id)).toContain(host.id);
      inv.privatePool = 1e12;
      const rng0 = JSON.stringify(st.rng);
      // the investor pays, not the host
      const hostPool = host.privatePool, invPool = inv.privatePool;
      const others = st.constructionProjects.filter((p) => p !== proj);
      st.constructionProjects = [proj!];
      for (let i = 0; i < 24 && st.constructionProjects.length; i++) constructionMonth(st);
      st.constructionProjects = others;
      expect(inv.privatePool).toBeLessThan(invPool);
      expect(host.privatePool).toBe(hostPool);
      const key = `${proj!.regionId}|${proj!.building}`;
      expect(st.foreignSites?.[key]).toEqual({ investor: inv.id, host: host.id, levels: 1 });
      expect(foreignSummary(st, inv.id).ownedAbroad).toBe(1);
      // dividends: a transfer from the host's savings to the investor's
      const r = st.regions.find((x) => x.id === proj!.regionId)!;
      const total = r.buildings[proj!.building];
      st.industry[key] = { ...(st.industry[key] ?? { util: 1, reserves: 0, lossStreak: 0, gainStreak: 0, idleMonths: 0 }), revenue: 1000, cost: 600 };
      host.privatePool = 1e9;
      const before = host.privatePool + inv.privatePool;
      fdiMonth(st);
      const pay = 400 * (1 / total) * FDI.payout;
      expect(host.fdiOut).toBeCloseTo(pay, 6);
      expect(inv.fdiIn).toBeCloseTo(pay, 6);
      expect(host.privatePool + inv.privatePool).toBeCloseTo(before, 0);
      expect(JSON.stringify(st.rng)).toBe(rng0);
      expect(() => validateNestedState(st)).not.toThrow();
      const b = deserialize(serialize(st));
      expect(b.foreignSites?.[key]?.investor).toBe(inv.id);
      // a command economy seizes foreign property
      host.laws.economy = 'command_economy';
      fdiMonth(st);
      expect(st.foreignSites?.[key]).toBeUndefined();
      return { key, pay, inv: inv.id };
    };
    const a = run();
    expect(run()).toEqual(a);
  });
});
