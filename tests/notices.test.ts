// UI-NOTICE-01: which log entries become notifications, and how the store behaves.
import { describe, expect, it } from 'vitest';
import { collectNotices, noticeKey, notices, NOTICE_LIFE } from '../src/ui/game/notices';
import type { LogEntry } from '../src/engine/types';

const e = (tick: number, type: string, actors: string[], text = `t${tick}${type}`): LogEntry => ({ tick, date: '', type, text, actors });

describe('UI-NOTICE-01 notifications', () => {
  it('keeps only entries that name the player, with a known type, from the cursor on', () => {
    const log = [e(1, 'diplomacy', ['GBR']), e(5, 'war', ['GBR', 'FRA']), e(5, 'war', ['FRA', 'PRU']), e(5, 'state', ['GBR']), e(6, 'decision', ['GBR'])];
    const got = collectNotices(log, 'GBR', 5, new Set());
    expect(got.map((n) => n.text)).toEqual(['t5war', 't6decision']);
    expect(got[0].go).toEqual(['military', 'wars']); expect(got[1].go).toEqual(['diplomacy', 'crises']);
    expect(collectNotices(log, 'GBR', 5, new Set([noticeKey(log[1])])).map((n) => n.text)).toEqual(['t6decision']);
  });
  it('shows Vietnamese text when present', () => {
    const l = { ...e(3, 'diplomacy', ['GBR']), textVi: 'Hiệp ước bị phá' };
    expect(collectNotices([l], 'GBR', 0, new Set())[0].text).toBe('Hiệp ước bị phá');
  });
  it('store: starts after the current tick, adds new entries once, dismisses, expires, resets on load', () => {
    const log = [e(10, 'diplomacy', ['GBR'], 'old')];
    notices.scan(log, 'GBR', 10); expect(notices.items).toHaveLength(0); // history is not replayed
    log.push(e(11, 'war', ['GBR'], 'war!'));
    notices.scan(log, 'GBR', 11); notices.scan(log, 'GBR', 11); expect(notices.items.map((n) => n.text)).toEqual(['war!']); // not twice
    log.push(e(12, 'diplomacy', ['GBR'], 'treaty')); notices.scan(log, 'GBR', 12);
    expect(notices.items).toHaveLength(2);
    notices.dismiss(notices.items[0].id); expect(notices.items.map((n) => n.text)).toEqual(['treaty']);
    notices.scan(log, 'GBR', 12 + NOTICE_LIFE + 1); expect(notices.items).toHaveLength(0);
    notices.scan(log, 'GBR', 3); expect(notices.items).toHaveLength(0); // time went backwards: reset
  });
  it('no player (observer): nothing is collected', () => {
    notices.scan([], null, 1); notices.scan([e(2, 'war', ['GBR'])], null, 2); expect(notices.items).toHaveLength(0);
  });
});
