// LOBBY-01: foreign-policy lobbies form from friendships and rivalries; policy against them angers their members.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { setRel } from '../src/engine/core';
import { LOBBY, formLobbies, lobbiesMonth, lobbyApproval, lobbyPull } from '../src/engine/systems/lobbies';
import { allianceAcceptance, declareRivalry, declareWar } from '../src/engine/systems/diplomacy';
import { validateNestedState } from '../src/engine/stateContract';

loadNodeData();

describe('LOBBY-01 lobbies', () => {
  it('friends and rivals produce pro and anti lobbies; policy pleases or angers their members', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null });
    const fra = st.countries.FRA;
    for (const id of Object.keys(st.countries)) if (id !== 'FRA') setRel(st, 'FRA', id, 0);
    st.rivalries = st.rivalries.filter((k) => !k.split('|').includes('FRA'));
    st.treaties = st.treaties.filter((t) => !(t.type === 'alliance' && t.members.includes('FRA')));
    setRel(st, 'FRA', 'SAR', 80); setRel(st, 'FRA', 'BAV', -80);
    const ls = formLobbies(st, fra);
    const pro = ls.find((l) => l.pro)!, anti = ls.find((l) => !l.pro)!;
    expect(pro.target).toBe('SAR');
    expect(anti.target).toBe('BAV');
    expect(pro.igs).toEqual(LOBBY.proIgs);
    expect(pro.clout).toBeGreaterThan(0);
    fra.lobbies = ls;
    // alliance acceptance follows the lobbies
    expect(lobbyPull(fra, 'SAR')).toBeGreaterThan(0);
    expect(lobbyPull(fra, 'BAV')).toBeLessThan(0);
    const accBav = allianceAcceptance(st, 'BAV', 'FRA');
    const saved = fra.lobbies; fra.lobbies = [];
    expect(allianceAcceptance(st, 'BAV', 'FRA')).toBeGreaterThan(accBav);
    fra.lobbies = saved;
    // war on the friend angers the pro lobby; rivalry with the enemy pleases the anti lobby
    expect(lobbyApproval(st, fra, 'industrialists')).toBe(0);
    declareWar(st, 'FRA', 'SAR', [{ by: 'FRA', type: 'humiliate', target: 'SAR' }]);
    expect(lobbyApproval(st, fra, 'industrialists')).toBe(LOBBY.pro.war);
    declareRivalry(st, 'FRA', 'BAV');
    expect(lobbyApproval(st, fra, 'armed_forces')).toBe(LOBBY.anti.rival);
    expect(lobbyApproval(st, fra, 'rural_folk')).toBe(0);
    expect(() => validateNestedState(st)).not.toThrow();
  });

  it('lobbies are formed yearly for every country, deterministically and without RNG draws', () => {
    const run = () => {
      const st = createGame({ mode: 'sandbox', seed: 3, player: null });
      const rng0 = JSON.stringify(st.rng);
      for (let i = 0; i < 12; i++) { st.tick++; lobbiesMonth(st); }
      expect(JSON.stringify(st.rng)).toBe(rng0);
      return Object.fromEntries(Object.values(st.countries).filter((c) => c.lobbies).map((c) => [c.id, c.lobbies]));
    };
    const a = run();
    expect(Object.keys(a).length).toBeGreaterThan(10);
    expect(run()).toEqual(a);
  });
});
