// ALERTS-01: alerts are read from the game state and point to the screen where each is handled.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { ALERT, alertsFor } from '../src/ui/guide/alerts';

loadNodeData();

describe('ALERTS-01 attention list', () => {
  it('flags deficits, borrowing, angry groups, revolution risk and idle construction; never what the outliner already shows', () => {
    const st = createGame({ mode: 'historical', seed: 1, player: 'FRA' });
    const c = st.countries.FRA;
    const ids = () => alertsFor(st, c).map((a) => a.id);
    c.income = 10; c.expense = 20; c.finance = { ...(c.finance ?? { tax: 0, tariff: 0, army: 0, navy: 0, admin: 0, education: 0, health: 0, construction: 0, interest: 0 }), construction: 0 };
    c.treasury = 50; expect(ids()).toContain('deficit');
    c.treasury = 0; expect(ids()).toContain('borrowing'); expect(ids()).not.toContain('deficit');
    c.expense = 5; expect(ids()).not.toContain('borrowing');
    c.igs.clergy = { clout: 0.2, approval: ALERT.angryApproval - 1 };
    expect(alertsFor(st, c).find((a) => a.id === 'angry_ig')?.title).toMatch(/Giáo sĩ/);
    c.radicalism = ALERT.revolutionRadicalism + 0.01; c.legitimacy = ALERT.revolutionLegitimacy - 5;
    expect(alertsFor(st, c)[0].id).toBe('revolution'); // dangers come first
    c.budget.construction = Math.max(0.05, c.budget.construction); st.constructionProjects = st.constructionProjects.filter((p) => p.countryId !== 'FRA');
    expect(ids()).toContain('construction');
    // the outliner already shows idle research, crises and pending decisions: no duplicates here
    c.research = { current: null, progress: 0 }; delete c.researchQueue;
    expect(ids()).not.toContain('research');
    for (const a of alertsFor(st, c)) expect(a.go[0]).toMatch(/^(tech|economy|politics|diplomacy|military|society|chronicle)$/);
    expect(alertsFor(st, undefined)).toEqual([]);
  });
});
