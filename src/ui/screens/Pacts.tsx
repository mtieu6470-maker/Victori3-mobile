// TREATY-01 UI: treaties with articles — the list of treaties in force (with breaking) and the proposal sheet,
// which previews the other side's acceptance with the engine's own acceptance() rule.
import { useState } from 'preact/hooks';
import type { GameState } from '../../engine/types';
import { ARTICLES, PACT, acceptance, pactsOf, supportBlocker, type Article, type ArticleType } from '../../engine/systems/pacts';
import { STRATEGIC_BY_ID, homeRegion } from '../../engine/systems/interests';
import { unificationOf } from '../../engine/systems/formation';
import { Sec, modals } from '../components/ui';
import { compact, fmt } from '../i18n/vi';
import { shortName } from '../game/names';
import { CountryLink, canCommand, send, viewedId } from './common';

export function PactList({ st }: { st: GameState }) {
  const id = viewedId(st); const mine = canCommand(st, id); const ps = pactsOf(st, id);
  if (!ps.length) return null;
  return (
    <Sec title="Hiệp ước có điều khoản" x={ps.length} icon="diplomacy">
      {ps.map((p) => { const other = p.a === id ? p.b : p.a; const left = Math.max(0, p.until - st.tick); return (
        <div key={p.id} style="margin-bottom:8px">
          <div class="kv"><span class="k"><CountryLink st={st} id={other} /></span><span class="v num">còn {Math.floor(left / 12)} năm {left % 12} tháng</span></div>
          <div class="s">{p.articles.map((ar, i) => <span key={i} class="tag flat" style="margin-right:6px">{ARTICLES[ar.type].vi}{ARTICLES[ar.type].mutual ? '' : ` → ${shortName(st, ar.to)}`}{ar.amount ? ` (¤${compact(ar.amount)}/tháng)` : ''}</span>)}</div>
          {mine && <button class="btn sm danger" style="margin-top:4px" onClick={() => send({ type: 'break_pact', pact: p.id }, 'Đã phá vỡ hiệp ước')}>Phá vỡ (quan hệ −{PACT.breakRelation}, tiếng xấu +{PACT.breakInfamy})</button>}
        </div>); })}
    </Sec>
  );
}

const ORDER: ArticleType[] = ['most_favoured_nation', 'trade_privilege', 'technology_sharing', 'investment_rights', 'money_transfer', 'guarantee_independence', 'defensive_pact', 'non_aggression', 'military_access', 'unification_support'];

const SUPPORT_WHY: Record<string, (st: GameState, leader: string) => string> = {
  'Not leading a unification': (st, l) => `${shortName(st, l)} không dẫn dắt thống nhất dân tộc nào`,
  'A state of the nation': () => 'họ cũng là một nước của dân tộc này',
  'No interest in the region': (st, l) => `họ không có lợi ích ở vùng ${STRATEGIC_BY_ID[homeRegion(st.countries[l])]?.vi ?? ''}`,
  'Holds lands of the nation': () => 'họ đang giữ đất của dân tộc này',
  'Backs another leader': () => 'họ đang ủng hộ một nước khác dẫn dắt dân tộc này',
};

export function openPactDialog(st: GameState, target: string) { modals.open(`Hiệp ước với ${shortName(st, target)}`, () => <PactDialog st={st} target={target} />); }

function PactDialog({ st, target }: { st: GameState; target: string }) {
  const me = st.player!; const [sel, setSel] = useState<Record<string, boolean>>({});
  // FORM-03: unification support is offered only to the leader of a unification (by default: the player asks for it)
  const meLeads = !!unificationOf(st, st.countries[me]), themLead = !!unificationOf(st, st.countries[target]);
  const [dir, setDir] = useState<Record<string, 'me' | 'them'>>(meLeads && !themLead ? { unification_support: 'them' } : {});
  const order = ORDER.filter((t) => t !== 'unification_support' || meLeads || themLead);
  const [years, setYears] = useState(10); const [share, setShare] = useState(5);
  const arts: Article[] = order.filter((t) => sel[t]).map((t) => {
    const mutual = ARTICLES[t].mutual; const giver = mutual ? me : (dir[t] ?? 'me') === 'me' ? me : target; const to = giver === me ? target : me;
    return { type: t, from: giver, to, ...(t === 'money_transfer' ? { amount: Math.max(0, st.countries[giver].income) * share / 100 } : {}) };
  });
  const acc = arts.length ? acceptance(st, me, target, arts, years) : 0;
  return (
    <div>
      {order.map((t) => (
        <div class="row" key={t}>
          <label class="grow"><input type="checkbox" checked={!!sel[t]} onChange={() => setSel({ ...sel, [t]: !sel[t] })} /> <b>{ARTICLES[t].vi}</b><div class="s">{ARTICLES[t].desc}</div></label>
          {!ARTICLES[t].mutual && sel[t] && <select class="field" style="width:auto" value={dir[t] ?? 'me'} onChange={(e) => setDir({ ...dir, [t]: (e.target as HTMLSelectElement).value as 'me' | 'them' })}><option value="me">Ta cấp</option><option value="them">Họ cấp</option></select>}
        </div>))}
      {(() => { const a = arts.find((x) => x.type === 'unification_support'); const why = a && supportBlocker(st, a.from, a.to); return why ? <div class="s neg" style="margin:4px 0">{shortName(st, a!.from)} sẽ không ủng hộ: {SUPPORT_WHY[why](st, a!.to)}.</div> : null; })()}
      {sel.money_transfer && <div class="slider-row"><div class="lab"><span>Chuyển tiền (% thu nhập bên trả)</span><b class="num">{share}%</b></div><input type="range" min={1} max={PACT.transferShareMax * 100} value={share} onInput={(e) => setShare(Number((e.target as HTMLInputElement).value))} /></div>}
      <div class="slider-row"><div class="lab"><span>Thời hạn ràng buộc</span><b class="num">{years} năm</b></div><input type="range" min={PACT.minYears} max={PACT.maxYears} value={years} onInput={(e) => setYears(Number((e.target as HTMLInputElement).value))} /></div>
      <div class="kv"><span class="k">Đối phương đánh giá</span><span class={`v num ${acc >= 0 ? 'pos' : 'neg'}`}>{arts.length ? `${acc >= 0 ? 'sẽ chấp nhận' : 'sẽ từ chối'} (${acc >= 0 ? '+' : '−'}${fmt(Math.abs(acc), 1)})` : '—'}</span></div>
      <div class="note">Hiệp ước ràng buộc trong thời hạn; phá vỡ sớm mất quan hệ và tăng tiếng xấu. Điểm đánh giá = quan hệ + giá trị từng điều khoản đối với họ − thời hạn dài.</div>
      <button class="btn" style="width:100%;margin-top:8px" disabled={!arts.length} onClick={() => void send({ type: 'propose_pact', target, articles: arts, years }, `Đã ký hiệp ước với ${shortName(st, target)}`).then((ok) => { if (ok) modals.close(); })}>Gửi đề nghị</button>
    </div>
  );
}
