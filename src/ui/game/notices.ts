// UI-NOTICE-01: V3-style notification list (bottom right). Built from the game log entries that involve the player;
// nothing here touches the simulation. Pure helpers (`collectNotices`) are separate from the small store so they can
// be tested without a DOM.
import type { LogEntry } from '../../engine/types';
import type { ScreenId } from './ui';

export interface Notice { id: string; tick: number; text: string; icon: string; go: [ScreenId, string?] }

/** Log types worth an alert, and where a tap takes the player. */
const WHERE: Record<string, { icon: string; go: [ScreenId, string?] }> = {
  war: { icon: 'army', go: ['military', 'wars'] },
  diplomacy: { icon: 'diplomacy', go: ['diplomacy', 'treaties'] },
  decision: { icon: 'scroll', go: ['diplomacy', 'crises'] },
  politics: { icon: 'politics', go: ['politics', 'gov'] },
  revolution: { icon: 'radical', go: ['politics', 'gov'] },
  succession: { icon: 'crown', go: ['politics', 'gov'] },
  disaster: { icon: 'radical', go: ['society'] },
  law: { icon: 'laws', go: ['politics', 'laws'] },
};
export const NOTICE_MAX = 5;
export const NOTICE_LIFE = 12; // months a notice stays when not dismissed

export const noticeKey = (e: LogEntry) => `${e.tick}|${e.type}|${e.text}`;

/** Entries from `sinceTick` on that name the player and have a known type, oldest first, not in `seen`. */
export function collectNotices(log: LogEntry[], player: string, sinceTick: number, seen: ReadonlySet<string>): Notice[] {
  const out: Notice[] = [];
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]; if (e.tick < sinceTick) break;
    const w = WHERE[e.type]; if (!w || !e.actors.includes(player)) continue;
    const id = noticeKey(e); if (seen.has(id)) continue;
    out.push({ id, tick: e.tick, text: e.textVi ?? e.text, icon: w.icon, go: w.go });
  }
  return out.reverse();
}

type Listener = () => void;
class NoticeStore {
  items: Notice[] = []; private seen = new Set<string>(); private cursor: number | null = null; private subs = new Set<Listener>();
  subscribe(f: Listener) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private emit() { for (const f of this.subs) f(); }
  /** Call on every game change. Entries present on the first call count as history, resets when time goes backwards (load / new game). */
  scan(log: LogEntry[], player: string | null, tick: number) {
    if (this.cursor === null || tick < this.cursor) {
      this.items = []; this.seen.clear(); this.cursor = tick;
      for (let i = log.length - 1; i >= 0 && log[i].tick >= tick; i--) this.seen.add(noticeKey(log[i])); // what is already there is history
      this.emit(); return;
    }
    let changed = false;
    const keep = this.items.filter((n) => tick - n.tick <= NOTICE_LIFE); if (keep.length !== this.items.length) { this.items = keep; changed = true; }
    if (player) {
      const fresh = collectNotices(log, player, this.cursor, this.seen);
      if (fresh.length) { for (const n of fresh) this.seen.add(n.id); this.items = [...this.items, ...fresh].slice(-20); changed = true; }
    }
    this.cursor = Math.max(this.cursor, tick);
    if (this.seen.size > 400) this.seen = new Set(this.items.map((n) => n.id));
    if (changed) this.emit();
  }
  dismiss(id: string) { this.items = this.items.filter((n) => n.id !== id); this.emit(); }
  clear() { this.items = []; this.emit(); }
}
export const notices = new NoticeStore();
