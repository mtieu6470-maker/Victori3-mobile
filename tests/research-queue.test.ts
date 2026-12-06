// RESEARCH-Q-01: research queue with automatic prerequisites.
import { describe, expect, it } from 'vitest';
import { loadNodeData } from '../src/engine/node';
import { createGame } from '../src/engine/init';
import { execute } from '../src/engine/commands';
import { data } from '../src/engine/data/db';
import { availableTechs, prerequisiteChain, technologyMonth } from '../src/engine/systems/technology';

loadNodeData();

describe('RESEARCH-Q-01 research queue', () => {
  it('queuing a locked technology queues its missing prerequisites first, in order', () => {
    const st = createGame({ mode: 'sandbox', seed: 1, player: 'PRU' });
    const c = st.countries.PRU;
    const avail = new Set(availableTechs(c));
    const deep = data().db.technologies.find((t) => !c.techs.includes(t.id) && !avail.has(t.id) && prerequisiteChain(c, t.id).length >= 3)!;
    expect(deep).toBeDefined();
    c.research = { current: null, progress: 0 };
    expect(execute(st, { type: 'queue_research', tech: deep.id }).ok).toBe(true);
    const chain = [c.research.current!, ...(c.researchQueue ?? [])];
    expect(chain.at(-1)).toBe(deep.id);
    // every entry comes after all of its own prerequisites
    for (let i = 0; i < chain.length; i++) for (const p of data().tech.get(chain[i])!.prereqs) if (!c.techs.includes(p)) expect(chain.indexOf(p)).toBeLessThan(i);
    // finishing the current research takes the next queued entry, not the AI chooser
    c.techs.push(c.research.current!); const next = c.researchQueue![0];
    technologyMonth(st, () => null);
    expect(c.research.current).toBe(next);
    expect(execute(st, { type: 'queue_research', tech: null }).ok).toBe(true);
    expect(c.researchQueue).toBeUndefined();
  });
});
