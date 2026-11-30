// TREATY-01 UI: treaties with articles — the list of treaties in force (with breaking) and the proposal sheet,
// which previews the other side's acceptance with the engine's own acceptance() rule.
import { useState } from 'preact/hooks';
import type { GameState } from '../../engine/types';
import { ARTICLES, PACT, PACT_LEAVE_AT, acceptance, homePressure, pactStanding, pactsOf, type Article, type ArticleType } from '../../engine/systems/pacts';
import { Sec, modals } from '../components/ui';
import { compact, fmt } from '../i18n/vi';
import { shortName } from '../game/names';
import { CountryLink, Flag, canCommand, send, viewedId, leaderName } from './common';
import { AssetImg } from '../components/identity';
import { TREATY_TRADE } from '../../engine/systems/economy';
import { useContent, characterByName } from '../game/content';
import { Monogram } from './Country';
import { titleVi } from '../i18n/vi';
import { leaderTitle } from '../../engine/systems/politics';

export function PactList({ st }: { st: GameState }) {
  const id = viewedId(st); const mine = canCommand(st, id); const ps = pactsOf(st, id);
  if (!ps.length) return null;
  return (
    <Sec title="Hiệp ước có điều khoản" x={ps.length} icon="diplomacy">
      {ps.map((p) => { const other = p.a === id ? p.b : p.a; const left = Math.max(0, p.until - st.tick); return (
        <div key={p.id} style="margin-bottom:8px">
          <div class="kv"><span class="k"><CountryLink st={st} id={other} /></span><span class="v num">còn {Math.floor(left / 12)} năm {left % 12} tháng</span></div>
          <div class="s">{p.articles.map((ar, i) => <span key={i} class="tag flat" style="margin-right:6px">{ARTICLES[ar.type].vi}{ARTICLES[ar.type].mutual ? '' : ` → ${shortName(st, ar.to)}`}{ar.amount ? ` (¤${compact(ar.amount)}/tháng)` : ''}</span>)}</div>
          {(() => { const sh = Math.max(0, ...p.articles.map((ar) => TREATY_TRADE[ar.type as keyof typeof TREATY_TRADE] ?? 0)); return sh > 0 ? <div class="kv"><span class="k">Thông thương theo hiệp ước</span><span class="v">{Math.round(sh * 100)}% hàng dư còn ế bán sang nước kia</span></div> : null; })()}
          {(() => { const v = pactStanding(st, p, other); const k = v < PACT_LEAVE_AT ? ['sẵn sàng rút lui', 'neg'] : v < 0 ? ['bất mãn', 'warn'] : ['còn muốn giữ', 'pos']; const hp = homePressure(st, other); const why = [hp.fiscal > 0.5 && 'ngân sách thâm hụt', hp.unrest > 1 && 'bất ổn trong nước', hp.war > 0 && 'đang có chiến tranh'].filter(Boolean).join(', '); return <><div class="kv"><span class="k">{shortName(st, other)} đối với hiệp ước</span><span class={`v ${k[1]}`}>{k[0]} <span class="dim num">({v >= 0 ? '+' : '−'}{fmt(Math.abs(v), 1)})</span></span></div>{why && <div class="s dim">Áp lực trong nước: {why}</div>}</>; })()}
          {mine && <button class="btn sm danger" style="margin-top:4px" onClick={() => send({ type: 'break_pact', pact: p.id }, 'Đã phá vỡ hiệp ước')}>Phá vỡ (quan hệ −{PACT.breakRelation}, tiếng xấu +{PACT.breakInfamy})</button>}
        </div>); })}
    </Sec>
  );
}

const ORDER: ArticleType[] = ['most_favoured_nation', 'trade_privilege', 'technology_sharing', 'investment_rights', 'money_transfer', 'guarantee_independence', 'defensive_pact', 'non_aggression'];

export function openPactDialog(st: GameState, target: string) { modals.open(`Hiệp ước với ${shortName(st, target)}`, () => <PactDialog st={st} target={target} />); }

/** Two-column treaty window (V3 style): our side gives on the left, theirs on the right, mutual articles in the middle. */
export function PartyCard({ st, id }: { st: GameState; id: string }) {
  useContent();
  const c = st.countries[id]; const ch = characterByName(id, c.leader.name);
  return (
    <div class="party" style={`--bc:${c.color}`}>
      <Flag c={c} />
      <AssetImg id={ch?.portrait} cls="portrait" fallback={<Monogram name={c.leader.name} />} />
      <div class="pt"><b>{shortName(st, id)}</b><span class="s">{c.leader.titleVi ?? titleVi(leaderTitle(c))} {leaderName(c.leader.name)}</span></div>
    </div>
  );
}

function PactDialog({ st, target }: { st: GameState; target: string }) {
  const me = st.player!;
  /** Per article: who gives it ('me' | 'them'), or 'both' for mutual ones; absent = not in the offer. */
  const [sel, setSel] = useState<Partial<Record<ArticleType, 'me' | 'them' | 'both'>>>({});
  const [years, setYears] = useState(10); const [share, setShare] = useState(5);
  const set = (t: ArticleType, v: 'me' | 'them' | 'both') => setSel((x) => { const n = { ...x }; if (n[t] === v) delete n[t]; else n[t] = v; return n; });
  const arts: Article[] = ORDER.filter((t) => sel[t]).map((t) => {
    const giver = ARTICLES[t].mutual || sel[t] === 'me' ? me : target; const to = giver === me ? target : me;
    return { type: t, from: giver, to, ...(t === 'money_transfer' ? { amount: Math.max(0, st.countries[giver].income) * share / 100 } : {}) };
  });
  const acc = arts.length ? acceptance(st, me, target, arts, years) : 0;
  const side = (who: 'me' | 'them') => ORDER.filter((t) => !ARTICLES[t].mutual).map((t) => (
    <label class={`art ${sel[t] === who ? 'on' : ''}`} key={t}><input type="checkbox" checked={sel[t] === who} onChange={() => set(t, who)} /><span><b>{ARTICLES[t].vi}</b><span class="s">{ARTICLES[t].desc}</span></span></label>));
  return (
    <div class="pact2" data-testid="pact-dialog">
      <div class="parties"><PartyCard st={st} id={me} /><span class="vs">⇄</span><PartyCard st={st} id={target} /></div>
      <div class="cols c2">
        <div><div class="sub">{shortName(st, me)} cấp</div>{side('me')}</div>
        <div><div class="sub">{shortName(st, target)} cấp</div>{side('them')}</div>
      </div>
      <div class="sub">Điều khoản chung</div>
      <div class="cols c2">{ORDER.filter((t) => ARTICLES[t].mutual).map((t) => (
        <label class={`art ${sel[t] ? 'on' : ''}`} key={t}><input type="checkbox" checked={!!sel[t]} onChange={() => set(t, 'both')} /><span><b>{ARTICLES[t].vi}</b><span class="s">{ARTICLES[t].desc}</span></span></label>))}</div>
      {sel.money_transfer && <div class="slider-row"><div class="lab"><span>Chuyển tiền (% thu nhập bên trả)</span><b class="num">{share}%</b></div><input type="range" min={1} max={PACT.transferShareMax * 100} value={share} onInput={(e) => setShare(Number((e.target as HTMLInputElement).value))} /></div>}
      <div class="slider-row"><div class="lab"><span>Thời hạn ràng buộc</span><b class="num">{years} năm</b></div><input type="range" min={PACT.minYears} max={PACT.maxYears} value={years} onInput={(e) => setYears(Number((e.target as HTMLInputElement).value))} /></div>
      <div class="kv"><span class="k">Đối phương đánh giá</span><span class={`v num ${acc >= 0 ? 'pos' : 'neg'}`}>{arts.length ? `${acc >= 0 ? 'sẽ chấp nhận' : 'sẽ từ chối'} (${acc >= 0 ? '+' : '−'}${fmt(Math.abs(acc), 1)})` : '—'}</span></div>
      <div class="note">Hiệp ước ràng buộc trong thời hạn; phá vỡ sớm mất quan hệ và tăng tiếng xấu. Điểm đánh giá = quan hệ + giá trị từng điều khoản đối với họ − thời hạn dài.</div>
      <button class="btn" style="width:100%;margin-top:8px" disabled={!arts.length} onClick={() => void send({ type: 'propose_pact', target, articles: arts, years }, `Đã ký hiệp ước với ${shortName(st, target)}`).then((ok) => { if (ok) modals.close(); })}>Gửi đề nghị</button>
    </div>
  );
}
