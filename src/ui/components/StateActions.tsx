// UI-STATEACT-01: V3-style state-action bar — the decrees of AUTH-01 as a row of buttons under the map, each with the
// number of states it can still be issued in and its authority cost; a button opens the list of eligible states
// (most populous first) with an issue button each. Rules stay in systems/decrees.ts; this only reads and sends commands.
import type { GameState } from '../../engine/types';
import { DECREES, authorityFree, eligibleRegions } from '../../engine/systems/decrees';
import { TOOL_REQ, toolOk } from '../../engine/unlocks';
import { send, regionName } from '../screens/common';
import { modals, Mdl } from './ui';
import { ui } from '../game/ui';
import { compact, pct } from '../i18n/vi';

export const DECREE_ICON: Record<string, string> = { road_maintenance: 'construction', encourage_manufacturing: 'factory', encourage_agriculture: 'grain', encourage_resources: 'tools', emergency_relief: 'people', violent_suppression: 'radical', social_mobility: 'literacy' };

export const eligible = eligibleRegions;

export function openDecree(st: GameState, id: string) {
  const def = DECREES[id];
  modals.open(def.vi, () => {
    const c = st.countries[st.player!]; const free = authorityFree(c); const regs = eligible(st, id);
    const active = (c.decrees ?? []).filter((d) => d.id === id);
    return (
      <div>
        <div class="kv"><span class="k">Tác dụng</span><span class="v" style="white-space:normal">{def.desc}</span></div>
        <div class="kv"><span class="k">Chi phí · thẩm quyền còn</span><span class={`v num ${free < def.cost ? 'neg' : ''}`}>{def.cost} · {free}</span></div>
        {active.length > 0 && <div class="kv"><span class="k">Đang áp dụng</span><span class="v" style="white-space:normal">{active.map((d) => regionName(d.region)).join(', ')}</span></div>}
        <table class="dt"><thead><tr><th>Bang</th><th class="r">Dân số</th><th class="r">Cấp tiến</th><th /></tr></thead>
          <tbody>{regs.slice(0, 60).map((r) => (
            <tr key={r.id} style="cursor:default"><td>{regionName(r.id)}</td><td class="r num">{compact(r.pop)}</td><td class="r num">{pct(r.radical)}</td>
              <td class="r"><button class="btn sm" disabled={free < def.cost} onClick={() => { void send({ type: 'issue_decree', id, region: r.id }, `${def.vi}: ${regionName(r.id)}`); modals.close(); }}>Ban</button></td></tr>))}</tbody></table>
      </div>
    );
  });
}

export function StateActionBar({ st, x, y, w }: { st: GameState; x: number; y: number; w: number }) {
  if (!st.player || !st.countries[st.player]?.alive) return null;
  const c = st.countries[st.player]; const free = authorityFree(c);
  return (
    <div class="sabar hud-fade" style={`left:${x}px;top:${y}px;width:${w}px`} role="toolbar" aria-label="Hành động bang">
      <span class="sa-auth" title="Thẩm quyền còn dùng được"><Mdl icon="crown" size="sm" /><b class="num">{free}</b></span>
      {Object.entries(DECREES).map(([id, d]) => {
        const locked = !toolOk(st, c, `decree:${id}`); const n = locked ? 0 : eligible(st, id).length;
        return (
          <button key={id} class={`sa-btn${locked ? ' locked' : ''}${ui.get().decreePick === id ? ' on' : ''}`} disabled={locked} title={locked ? TOOL_REQ[`decree:${id}`]?.vi : `${d.desc} (${d.cost} thẩm quyền)`} onClick={() => ui.set({ decreePick: ui.get().decreePick === id ? null : id, region: null, regionDetail: false })}>
            <span class="sa-n num">{locked ? '🔒' : n}</span><Mdl icon={DECREE_ICON[id] ?? 'scroll'} size="sm" /><span class="sa-t">{d.vi}</span><span class="sa-c num">{d.cost}</span>
          </button>
        );
      })}
    </div>
  );
}

/** UI-STATEPICK-01: banner while a decree is being issued from the map. Eligible states are outlined; tapping one issues it. */
export function DecreePickBanner({ st }: { st: GameState }) {
  const id = ui.get().decreePick; if (!id || !st.player) return null;
  const def = DECREES[id]; const c = st.countries[st.player]; const free = authorityFree(c); const n = eligible(st, id).length;
  return (
    <div class="pickbar hud-fade" role="status" data-testid="pickbar">
      <Mdl icon={DECREE_ICON[id] ?? 'scroll'} size="sm" />
      <span class="pt"><b>{def.vi}</b> · chạm một bang có viền xanh để ban · {n} bang · thẩm quyền {free}/{def.cost}</span>
      <button class="btn sm" onClick={() => openDecree(st, id)}>Danh sách</button>
      <button class="btn sm" onClick={() => ui.set({ decreePick: null })}>Xong</button>
    </div>
  );
}
