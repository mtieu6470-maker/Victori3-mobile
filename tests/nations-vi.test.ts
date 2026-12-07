// I18N-NATION-01: every nation in the culture data has a Vietnamese name; new nation-states use it.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { data } from '../src/engine/data/db';
import { NATION_VI, nationVi } from '../src/engine/data/nationsVi';
import { createGame } from '../src/engine/init';
import { releasableNations, releaseNation } from '../src/engine/systems/independence';

loadNodeData();

describe('I18N-NATION-01 nation names', () => {
  it('covers every nation of the culture data, each as "người …" or "các dân tộc …"', () => {
    const nations = new Set(data().db.cultures.map((c) => c.nation));
    for (const n of nations) { expect(NATION_VI[n], n).toBeTruthy(); expect(/^(người|các dân tộc) /.test(NATION_VI[n])).toBe(true); }
    expect(Object.keys(NATION_VI).every((k) => nations.has(k))).toBe(true);
    expect(nationVi('no_such_nation')).toBe('người no such nation');
  });
  it('a released nation without a registry name is named from the table', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: null as unknown as string });
    const owner = Object.values(st.countries).filter((c) => c.alive && !c.decentralized).map((c) => c.id).sort().find((id) => releasableNations(st, id).some((g) => !['german', 'italian', 'romanian', 'polish', 'hungarian', 'bulgarian', 'canadian', 'luxembourg'].includes(g.nation)));
    expect(owner).toBeDefined();
    st.wars = st.wars.filter((w) => !w.attackers.members.includes(owner!) && !w.defenders.members.includes(owner!));
    const g = releasableNations(st, owner!).find((x) => !['german', 'italian', 'romanian', 'polish', 'hungarian', 'bulgarian', 'canadian', 'luxembourg'].includes(x.nation))!;
    expect(releaseNation(st, owner!, g.nation, false)).toBeNull();
    const nc = st.countries[st.regions.find((r) => r.id === g.regions[0])!.owner];
    expect(nc.nameVi).toBe(`Nhà nước của ${NATION_VI[g.nation]}`);
  });
});
