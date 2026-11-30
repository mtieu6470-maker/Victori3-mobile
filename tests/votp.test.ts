// VOTP-01: Voice of the People — Bonapartist ideology and movement (France only), French political figures.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { stepMonth } from '../src/engine/simulation';
import { data } from '../src/engine/data/db';
import { IDEOLOGIES } from '../src/engine/systems/igLeaders';
import { MOVEMENTS, movementSupport } from '../src/engine/systems/politicalMovements';

loadNodeData();

describe('VOTP-01 Voice of the People', () => {
  it('the Bonapartist ideology and movement exist for France only', () => {
    expect(IDEOLOGIES.bonapartist.countries).toEqual(['FRA']);
    expect(IDEOLOGIES.bonapartist.stance.autocracy).toBe(2); expect(IDEOLOGIES.bonapartist.stance.universal_male_suffrage).toBe(1);
    const st = createGame({ mode: 'sandbox', seed: 1, player: null });
    expect(MOVEMENTS.bonapartist.countries).toEqual(['FRA']);
    expect(movementSupport(st, st.countries.GBR, 'bonapartist')).toBe(0);
  });

  it('French figures are sourced and valid; Louis-Napoléon agitates for the Bonapartist movement before 1853', () => {
    const fr = (data().db.political?.figures ?? []).filter((f) => f.country === 'FRA');
    for (const n of ['Louis-Napoléon Bonaparte', 'Adolphe Thiers', 'François Guizot', 'Alphonse de Lamartine', 'Alexandre Ledru-Rollin']) {
      const f = fr.find((x) => x.name === n)!; expect(f).toBeTruthy(); expect(IDEOLOGIES[f.ideology]).toBeTruthy(); expect((f as { source?: string }).source).toMatch(/^https:/);
    }
    const st = createGame({ mode: 'sandbox', seed: 1, player: null }); let seen = false;
    while (st.date.y < 1853 && !seen) { stepMonth(st); seen = st.countries.FRA.polMovements?.bonapartist?.agitator === 'Louis-Napoléon Bonaparte'; }
    expect(seen).toBe(true);
  }, 600_000);
});
