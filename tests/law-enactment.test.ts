// LAW-02: enactment checkpoints — odds follow support; outcomes are hash-based, reproducible and move the progress.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { ENACT, checkpointOdds, isCheckpoint, lawCheckpoint, nextCheckpoint } from '../src/engine/systems/lawEnactment';
import { validateNestedState } from '../src/engine/stateContract';
import { serialize, deserialize } from '../src/engine/save';

loadNodeData();

describe('LAW-02 law enactment checkpoints', () => {
  it('odds rise with support and stay within bounds', () => {
    const n = checkpointOdds(0), p = checkpointOdds(1), q = checkpointOdds(-1);
    expect(n.advance).toBeCloseTo(n.stall, 12);
    expect(p.advance).toBeGreaterThan(n.advance); expect(p.stall).toBeLessThan(n.stall);
    expect(q.stall).toBeGreaterThan(q.advance);
    for (const o of [n, p, q, checkpointOdds(50), checkpointOdds(-50), checkpointOdds(NaN)]) {
      expect(o.advance).toBeGreaterThanOrEqual(ENACT.min); expect(o.stall).toBeLessThanOrEqual(ENACT.max);
      expect(o.debate).toBeGreaterThanOrEqual(0); expect(o.advance + o.stall + o.debate).toBeCloseTo(1, 12);
    }
  });

  it('a checkpoint every ENACT.period months moves the progress by the outcome; deterministic; saved', () => {
    const run = (support: number) => {
      const st = createGame({ mode: 'historical', seed: 1, player: 'GBR' });
      const c = st.countries.GBR;
      c.reform = { group: 'trade', value: 'free_trade', progress: 0.3, startedTick: st.tick };
      const rng0 = JSON.stringify(st.rng);
      const outs: string[] = [];
      expect(lawCheckpoint(st, c, support)).toBeNull(); // not on the start month
      expect(nextCheckpoint(st, c)).toBe(st.tick + ENACT.period);
      const start = st.tick;
      for (let m = 1; m <= 120; m++) {
        st.tick = start + m;
        const before = c.reform!.progress;
        const out = lawCheckpoint(st, c, support);
        expect(out !== null).toBe(m % ENACT.period === 0);
        expect(isCheckpoint(st, c)).toBe(m % ENACT.period === 0);
        if (out) { outs.push(out); expect(c.reform!.progress - before).toBeCloseTo(out === 'advance' ? ENACT.step : out === 'stall' ? -ENACT.step : 0, 12); expect(c.reform!.lastCheck).toBe(out); }
        else expect(c.reform!.progress).toBe(before);
      }
      expect(JSON.stringify(st.rng)).toBe(rng0);
      expect(() => validateNestedState(st)).not.toThrow();
      st.tick = start; // the clock was moved by hand above
      expect(deserialize(serialize(st)).countries.GBR.reform?.lastCheck).toBe(c.reform!.lastCheck);
      (c.reform as { lastCheck?: string }).lastCheck = 'bogus';
      expect(() => validateNestedState(st)).toThrow();
      return outs;
    };
    const a = run(1);
    expect(run(1)).toEqual(a);
    expect(a).toHaveLength(20);
    const adv = (o: string[]) => o.filter((x) => x === 'advance').length - o.filter((x) => x === 'stall').length;
    expect(adv(a)).toBeGreaterThan(adv(run(-1))); // support pays off over 20 checkpoints
  });
});
