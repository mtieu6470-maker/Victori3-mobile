// Diplomacy window: Relations (searchable, sortable ledger; a row opens the country's diplomatic detail window
// with the actions the engine allows), Treaties (grouped by type) and Subjects & rivals. The declare-war sheet
// previews sides with the engine's own warSides() rule and requires a press-and-hold.
import { RELACT } from '../../engine/systems/relationsActions';
import { ColonialMovements, MySubjectStatus, OverlordSubjects, ReleasableNations, SubjectTypesTable } from './SubjectsPanel';
import { useRef, useState } from 'preact/hooks';
import type { GameState } from '../../engine/types';
import { getRel } from '../../engine/core';
import { powerScore, allianceAcceptance, allied, rivals, warSides, boundSubject, greatPowers } from '../../engine/systems/diplomacy';
import { armyStrength } from '../../engine/systems/military';
import { sharesBorder } from '../../engine/systems/politics';
import { Sec, Metric, DBar, Seg, modals, details, useWidth, useSort } from '../components/ui';
import { fmt, compact, govVi, SUBJECT_VI, money } from '../i18n/vi';
import { shortName, fullName } from '../game/names';
import { viewedId, canCommand, send, CountryLink, Flag, openCountry, regionName } from './common';
import { ui } from '../game/ui';
import { UnitedNationsTab } from './UnitedNations';
import { PowerBlocsTab } from './PowerBlocs';
import { CrisesTab } from './Crises';
import { PactList, openPactDialog } from './Pacts';
import { pactsOf } from '../../engine/systems/pacts';
import { ATTITUDES, attitude } from '../../engine/systems/attitudes';
import { OBLIG, giftCost, owes } from '../../engine/systems/obligations';
import { INFLUENCE, influenceBlocker, influenceCapacity, influenceUse } from '../../engine/systems/influence';
import { INTEREST, STRATEGIC_BY_ID, STRATEGIC_IDS, hasInterest, homeRegion, interestSlots } from '../../engine/systems/interests';
import { PLAY, GOAL_NAMES } from '../../engine/systems/diplomaticPlays';
import { releasableNations } from '../../engine/systems/independence';
import { unifyBlocker } from '../../engine/systems/formation';
import { nationVi } from '../../engine/data/nationsVi';
const GOAL_OPTIONS = ['conquer', 'treaty_port', 'reparations', 'force_open_market', 'humiliate', 'subjugate', 'make_protectorate', 'make_tributary', 'regime_change', 'transfer_subject', 'liberate_subject', 'liberate_nation', 'unify_state', 'cut_down_to_size', 'ban_slavery', 'contain_threat'];

const TREATY_VI: Record<string, string> = { alliance: 'Liên minh', guarantee: 'Bảo đảm độc lập', customs_union: 'Liên minh thuế quan' };

export function DiplomacyScreen({ st, tab }: { st: GameState; tab: string }) {
  if (tab === 'crises') return <CrisesTab st={st} />;
  if (tab === 'treaties') return <Treaties st={st} />;
  if (tab === 'subjects') return <Subjects st={st} />;
  if (tab === 'un') return <UnitedNationsTab st={st} />;
  if (tab === 'blocs') return <PowerBlocsTab st={st} />;
  if (tab === 'interests') return <InterestsTab st={st} />;
  return <Relations st={st} />;
}

/** INTEREST-01: the strategic regions where the viewed country has a stake; the player declares and revokes interests. */
function InterestsTab({ st }: { st: GameState }) {
  const id = viewedId(st); const c = st.countries[id]; const mine = canCommand(st, id);
  const home = homeRegion(c); const slots = interestSlots(st, c); const used = c.interests?.length ?? 0;
  const u = influenceUse(st, c), cap = influenceCapacity(st, c); const noRoom = u.total + INFLUENCE.interest > cap; // INFLUENCE-01
  return (
    <div class="pad">
      <div class="metrics"><Metric label="Ảnh hưởng ngoại giao" value={<span class={u.total > cap ? 'neg' : ''}>{fmt(u.total)}/{fmt(cap)}</span>} d={<span class="dim">liên minh {fmt(u.alliance)} · hiệp ước {fmt(u.pact)} · bảo đảm {fmt(u.guarantee)} · chư hầu {fmt(u.subject)} · lợi ích {fmt(u.interest)} · quan hệ {fmt(u.relations)}</span>} /></div>
      <div class="s dim" style="margin-bottom:8px">Mỗi cam kết chiếm ảnh hưởng (liên minh {INFLUENCE.alliance}, hiệp ước {INFLUENCE.pact}, bảo đảm {INFLUENCE.guarantee}, chư hầu {INFLUENCE.subject}, lợi ích {INFLUENCE.interest}); hết chỗ thì không nhận thêm cam kết mới.</div>
      <div class="s dim" style="margin-bottom:8px">Vùng nhà ({STRATEGIC_BY_ID[home]?.vi}) luôn là lợi ích. Đã khai báo {used}/{slots} (cường quốc được {INTEREST.greatPowerSlots}). Cường quốc có lợi ích ở vùng đang tranh chấp sẽ nhập cuộc khủng hoảng như nước láng giềng; chiến tranh với nước ngoài vùng lợi ích và không giáp biên tăng tai tiếng thêm {Math.round(INTEREST.infamy * 100)}%.</div>
      <table class="dt"><thead><tr><th>Vùng chiến lược · cường quốc có lợi ích</th><th /></tr></thead><tbody>
        {STRATEGIC_IDS.map((sr) => {
          const on = hasInterest(st, id, sr); const gps = greatPowers(st).filter((g) => hasInterest(st, g, sr));
          return (
            <tr key={sr} style="cursor:default">
              <td><div class="nm">{STRATEGIC_BY_ID[sr].vi} {sr === home ? <span class="tag up">vùng nhà</span> : on ? <span class="tag up">lợi ích</span> : null}</div><div class="sub">{gps.map((g) => shortName(st, g)).join(', ') || '—'}</div></td>
              <td class="r">{mine && sr !== home && (on ? <button class="btn sm" onClick={() => send({ type: 'interest', region: sr, on: false }, `Bỏ lợi ích: ${STRATEGIC_BY_ID[sr].vi}`)}>Bỏ</button> : <button class="btn sm" disabled={used >= slots || noRoom} onClick={() => send({ type: 'interest', region: sr, on: true }, `Khai báo lợi ích: ${STRATEGIC_BY_ID[sr].vi}`)}>Chọn</button>)}</td>
            </tr>
          );
        })}
      </tbody></table>
    </div>
  );
}

function Relations({ st }: { st: GameState }) {
  const id = viewedId(st); const [q, setQ] = useState(''); const [ref, w] = useWidth<HTMLDivElement>(); const sel = details.use()?.key;
  const [only, setOnly] = useState<'all' | 'near' | 'special'>('all');
  const { s, th } = useSort<'name' | 'rel' | 'pow'>('pow');
  const others = Object.values(st.countries).filter((c) => c.alive && !c.decentralized && c.id !== id).map((c) => ({ c, rel: getRel(st, id, c.id), pow: powerScore(st, c), border: sharesBorder(st, id, c.id), ally: allied(st, id, c.id), riv: rivals(st, id, c.id), subj: c.overlord === id, over: st.countries[id].overlord === c.id, war: st.wars.some((x) => (x.attackers.members.includes(id) && x.defenders.members.includes(c.id)) || (x.defenders.members.includes(id) && x.attackers.members.includes(c.id))), att: attitude(st, c.id, id) }));
  let rows = others.filter((o) => !q || shortName(st, o.c.id).toLowerCase().includes(q.toLowerCase()) || o.c.name.toLowerCase().includes(q.toLowerCase()));
  if (only === 'near') rows = rows.filter((o) => o.border);
  if (only === 'special') rows = rows.filter((o) => o.ally || o.riv || o.subj || o.over || o.war);
  rows = rows.sort((a, b) => (s.k === 'name' ? shortName(st, a.c.id).localeCompare(shortName(st, b.c.id)) : s.k === 'rel' ? a.rel - b.rel : a.pow - b.pow) * s.dir).slice(0, 120);
  const tags = (o: (typeof others)[number]) => [o.war && ['Chiến tranh', 'down'], o.ally && ['Đồng minh', 'up'], o.riv && ['Đối thủ', 'down'], o.subj && ['Chư hầu', 'up'], o.over && ['Tông chủ', 'warn'], o.border && ['Giáp biên', 'flat']].filter(Boolean) as [string, string][];
  return (
    <div class="pad" ref={ref}>
      <div class="toolrow">
        <input class="field grow" placeholder="Tìm quốc gia…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Tìm quốc gia" />
        <Seg value={only} onChange={setOnly} options={[['all', 'Tất cả'], ['near', 'Láng giềng'], ['special', 'Quan hệ đặc biệt']] as const} />
      </div>
      <table class="dt">
        <thead><tr>{th('name', 'Quốc gia')}{th('rel', 'Quan hệ', 'r')}<th>Thái độ với ta</th>{w >= 450 && <th>Quan hệ đặc biệt</th>}{th('pow', 'Sức mạnh', 'r')}</tr></thead>
        <tbody>{rows.map((o) => { const tg = tags(o); return (
          <tr key={o.c.id} class={sel === `dip:${o.c.id}` ? 'on' : ''} onClick={() => openCountryActions(st, o.c.id)}>
            <td><span class="cell-ic"><Flag c={o.c} sm /><span><div class="nm">{shortName(st, o.c.id)}</div>{w < 470 && tg.length > 0 && <div class="sub">{tg.map(([t]) => t).join(' · ')}</div>}</span></span></td>
            <td class="r"><div class="bal" style="justify-content:flex-end"><span class={`num ${o.rel > 0 ? 'pos' : o.rel < 0 ? 'neg' : 'muted'}`}>{o.rel > 0 ? '+' : ''}{fmt(o.rel)}</span><DBar v={o.rel / 100} w={48} /></div></td>
            <td><span class={`tag ${ATTITUDES[o.att].ally > 0 ? 'up' : ATTITUDES[o.att].ally <= -10 ? 'down' : 'flat'}`} title={ATTITUDES[o.att].note}>{ATTITUDES[o.att].vi}</span></td>
            {w >= 450 && <td>{tg.length ? tg.map(([t, cls]) => <span key={t} class={`tag ${cls}`} style="margin-right:10px">{t}</span>) : <span class="dim">—</span>}</td>}
            <td class="r num">{fmt(o.pow)}</td>
          </tr>); })}</tbody>
      </table>
      {!rows.length && <div class="empty">Không có quốc gia nào khớp.</div>}
    </div>
  );
}

function Treaties({ st }: { st: GameState }) {
  const id = viewedId(st); const ts = st.treaties.filter((t) => t.members.includes(id));
  if (!ts.length && !pactsOf(st, id).length) return <div class="pad"><div class="empty">Chưa có hiệp ước nào. Chọn một nước › Đề xuất hiệp ước… để soạn hiệp ước có điều khoản.</div></div>;
  return (
    <div class="pad">
      <PactList st={st} />
      <table class="dt">
        <thead><tr><th>Bên tham gia</th><th class="r">Từ năm</th><th class="r">Căn cứ</th></tr></thead>
        <tbody>
          {(['alliance', 'guarantee', 'customs_union'] as const).map((type) => { const list = ts.filter((t) => t.type === type); if (!list.length) return null; return [
            <tr class="grp" key={type}><td colSpan={3}>{TREATY_VI[type]} · {list.length}</td></tr>,
            ...list.map((t) => <tr key={t.id} style="cursor:default"><td style="white-space:normal"><span class="links">{t.members.filter((m) => m !== id || t.members.length === 1).map((m) => <CountryLink key={m} st={st} id={m} />)}</span>{t.leader && <div class="sub">dẫn đầu: {shortName(st, t.leader)}</div>}</td><td class="r num">{1836 + Math.floor(t.start / 12)}</td><td class="r muted">{t.source ? 'hồ sơ lịch sử' : 'trong ván'}</td></tr>),
          ]; })}
        </tbody>
      </table>
    </div>
  );
}

function Subjects({ st }: { st: GameState }) {
  const id = viewedId(st); const me = st.countries[id];
  const subs = Object.values(st.countries).filter((c) => c.alive && c.overlord === id);
  const riv = Object.keys(st.countries).filter((o) => o !== id && st.countries[o].alive && rivals(st, id, o));
  return (
    <div class="pad">
      {me.overlord && <MySubjectStatus st={st} id={id} />}
      <OverlordSubjects st={st} id={id} />
      <ColonialMovements st={st} id={id} />
      <ReleasableNations st={st} id={id} />
      <div class="cols c2">
        <Sec title="Các loại chư hầu" x={subs.length ? '' : ''}><SubjectTypesTable /></Sec>
        <Sec title="Đối thủ" x={riv.length}>
          {riv.length ? <table class="dt"><thead><tr><th>Quốc gia</th><th class="r">Quan hệ</th><th class="r">Sức mạnh</th></tr></thead><tbody>{riv.map((o) => <tr key={o} onClick={() => openCountryActions(st, o)}><td><span class="cell-ic"><Flag c={st.countries[o]} sm /><span class="nm">{shortName(st, o)}</span></span></td><td class="r num neg">{fmt(getRel(st, id, o))}</td><td class="r num">{fmt(powerScore(st, st.countries[o]))}</td></tr>)}</tbody></table> : <div class="empty sm">Không có đối thủ.</div>}
        </Sec>
      </div>
    </div>
  );
}

/** Opens the diplomatic detail window; from the map (no window open) it opens the Diplomacy window first. */
export function openCountryActions(st: GameState, target: string) {
  const u = ui.get(); const inWindow = !['map', 'more'].includes(u.screen);
  if (!inWindow) ui.go('diplomacy', 'relations');
  const g = ui.get(); const scope = `${g.screen}:${g.tabs[g.screen] ?? ''}:${g.country ?? ''}`;
  details.open({ key: `dip:${target}`, title: shortName(st, target), ctx: 'Ngoại giao', scope, body: () => <CountryActions st={st} target={target} /> });
}
function CountryActions({ st, target }: { st: GameState; target: string }) {
  const me = st.player; const t = st.countries[target]; const mine = !!me && canCommand(st, me);
  const viewer = viewedId(st); const rel = getRel(st, viewer, target); const isAlly = allied(st, viewer, target); const isRiv = rivals(st, viewer, target);
  const acc = me ? allianceAcceptance(st, me, target) : 0; const subj = boundSubject(t) || (me ? boundSubject(st.countries[me]) : false);
  const atWarWith = !!me && st.wars.some((w) => (w.attackers.members.includes(me) && w.defenders.members.includes(target)) || (w.defenders.members.includes(me) && w.attackers.members.includes(target)));
  const action = (label: string, sub: string | null, btn: string, onClick: () => void, opts: { danger?: boolean; disabled?: boolean } = {}) => (
    <div class="row"><div class="grow"><div class="t sm">{label}</div>{sub && <div class="s">{sub}</div>}</div><button class={`btn sm${opts.danger ? ' danger' : ''}`} disabled={opts.disabled} onClick={onClick}>{btn}</button></div>
  );
  return (
    <div>
      <div class="banner-top" style={`--bc:${t.color}`}>
        <Flag c={t} lg />
        <div style="min-width:0"><h3 style="font-size:20px">{fullName(st, target)}</h3><div class="meta">{govVi(t.govLabel)}{t.overlord ? ` · ${SUBJECT_VI[t.subjectType ?? ''] ?? 'chư hầu'} của ${shortName(st, t.overlord)}` : ''}</div></div>
      </div>
      <div class="metrics">
        <Metric label="Quan hệ với ta" value={<span class={rel > 0 ? 'pos' : rel < 0 ? 'neg' : ''}>{rel > 0 ? '+' : ''}{fmt(rel)}</span>} d={<DBar v={rel / 100} />} />
        <Metric label="Sức mạnh" value={fmt(powerScore(st, t))} d={<span class="dim">lục quân {compact(t.army.manpower)}</span>} />
      </div>
      <div class="kv"><span class="k">Thủ đô</span><span class="v">{regionName(t.capital)}</span></div>
      {(() => { const theyOwe = owes(st, target, viewer), weOwe = owes(st, viewer, target); const cost = me ? giftCost(st, me) : 0; return (
        <div class="kv"><span class="k">Ân tình</span><span class="v" style="white-space:normal">{theyOwe ? `Họ nợ ta ${theyOwe}` : 'Họ không nợ ta'} · {weOwe ? `ta nợ họ ${weOwe}` : 'ta không nợ họ'}
          {mine && me !== target && <button class="btn sm" style="margin-left:6px" disabled={!st.countries[me!] || st.countries[me!].treasury < cost || theyOwe >= OBLIG.max} title="Tặng tiền để họ nợ ta một ân tình: ta có thể dùng nó khi đề nghị liên minh, hiệp ước, hoặc khi cần họ giúp phòng thủ." onClick={() => send({ type: 'gift_money', target }, `Đã tặng tiền cho ${shortName(st, target)}`)}>Tặng {money(cost)}</button>}</span></div>
      ); })()}
      {(() => { const a = ATTITUDES[attitude(st, target, viewer)]; return <div class="kv"><span class="k">Thái độ với ta</span><span class="v" style="white-space:normal"><b class={a.ally > 0 ? 'pos' : a.ally <= -10 ? 'neg' : ''}>{a.vi}</b> · {a.note} · chấp nhận liên minh {a.ally > 0 ? '+' : ''}{fmt(a.ally)}</span></div>; })()}
      <div class="kv"><span class="k">Quan hệ đặc biệt</span><span class="v">{[isAlly && 'Đồng minh', isRiv && 'Đối thủ', atWarWith && 'Đang chiến tranh', sharesBorder(st, viewer, target) && 'Giáp biên'].filter(Boolean).join(' · ') || '—'}</span></div>
      <div class="btns" style="margin:10px 0 4px"><button class="btn sm" onClick={() => openCountry(target)}>Hồ sơ quốc gia</button></div>
      {mine && me !== target && (
        <Sec title="Hành động ngoại giao" icon="diplomacy">
          {(() => { const relAct = (a: 'improve' | 'damage') => { const on = st.countries[me!]?.relActions?.[target] === a; const other = !!st.countries[me!]?.relActions?.[target]; const block = on || other ? null : influenceBlocker(st, me!, 'relations');
            return action(a === 'improve' ? 'Cải thiện quan hệ' : 'Làm xấu quan hệ', on ? `Đang thực hiện: ${a === 'improve' ? `+${RELACT.step}/tháng tới +${RELACT.cap}` : `−${RELACT.step}/tháng tới ${RELACT.floor}`}; giữ ${INFLUENCE.relations} ảnh hưởng` : block ? 'Không thể: thiếu ảnh hưởng ngoại giao' : `${a === 'improve' ? `+${RELACT.step}` : `−${RELACT.step}`} mỗi tháng (tới ${a === 'improve' ? `+${RELACT.cap}` : RELACT.floor}); giữ ${INFLUENCE.relations} ảnh hưởng`, on ? 'Dừng' : 'Bắt đầu', () => send({ type: a === 'improve' ? 'improve_relations' : 'damage_relations', target }, `${on ? 'Dừng' : 'Bắt đầu'} ${a === 'improve' ? 'cải thiện' : 'làm xấu'} quan hệ với ${shortName(st, target)}`), { danger: a === 'damage' && !on, disabled: !!block }); };
            return <>{relAct('improve')}{relAct('damage')}</>; })()}
          {isAlly ? action('Hủy liên minh', 'Giảm quan hệ và uy tín', 'Hủy', () => send({ type: 'break_alliance', target }, `Đã hủy liên minh với ${shortName(st, target)}`), { danger: true })
            : action('Đề nghị liên minh', subj ? 'Không thể: có quan hệ chư hầu' : (influenceBlocker(st, me!, 'alliance') ?? influenceBlocker(st, target, 'alliance')) ? `Không thể: ${influenceBlocker(st, me!, 'alliance') ? 'ta' : 'đối phương'} không đủ ảnh hưởng ngoại giao (cần ${INFLUENCE.alliance})` : `Đối phương ${acc >= 0 ? 'sẽ chấp nhận' : 'sẽ từ chối'} (${acc >= 0 ? '+' : '−'}${fmt(Math.abs(acc), 1)})`, 'Đề nghị', () => send({ type: 'propose_alliance', target }, `Liên minh với ${shortName(st, target)} được thiết lập`), { disabled: subj })}
          {!isRiv && action('Tuyên bố đối thủ', 'Quan hệ giảm dần theo thời gian', 'Tuyên bố', () => send({ type: 'declare_rival', target }, `${shortName(st, target)} là đối thủ của ta`))}
          {me && me !== target && ((st.embargoes ?? []).some((e) => e.by === me && e.target === target)
            ? action('Dỡ bỏ cấm vận', 'Thương mại của họ phục hồi', 'Dỡ bỏ', () => send({ type: 'embargo', target, on: false }, `Dỡ cấm vận ${shortName(st, target)}`))
            : action('Cấm vận', 'Cắt thương mại của họ (cường quốc −8%, nước khác −3%); quan hệ −30', 'Cấm vận', () => send({ type: 'embargo', target, on: true }, `Cấm vận ${shortName(st, target)}`), { danger: true }))}
          {action('Bảo đảm độc lập', 'Ta sẽ tham chiến nếu nước này bị tấn công', 'Bảo đảm', () => send({ type: 'guarantee', target }, `Đã bảo đảm độc lập cho ${shortName(st, target)}`))}
          {action('Đề xuất hiệp ước…', 'Thương mại, công nghệ, đầu tư, chuyển tiền, phòng thủ, không xâm lược, đi qua lãnh thổ, ủng hộ thống nhất', 'Soạn', () => openPactDialog(st, target))}
          {!atWarWith && action('Tuyên chiến…', 'Xem trước phe tham chiến và mục tiêu', 'Xem xét', () => modals.open(`Tuyên chiến với ${shortName(st, target)}`, () => <WarDialog st={st} target={target} />), { danger: true })}
          {atWarWith && <div class="note">Đang có chiến tranh với nước này — xem Quân sự › Chiến tranh.</div>}
        </Sec>
      )}
      {!mine && <div class="note">{st.player ? (me === target ? 'Đây là quốc gia của bạn.' : 'Chỉ xem.') : 'Chế độ quan sát: không có hành động ngoại giao.'}</div>}
    </div>
  );
}

/** Declare-war sheet: sides come from the engine's own warSides() rule; confirmation requires a press-and-hold. */
function WarDialog({ st, target }: { st: GameState; target: string }) {
  const me = st.player!; const t = st.countries[target]; const regs = st.regions.filter((r) => r.owner === target).sort((a, b) => b.pop - a.pop);
  // WARGOAL-02: primary demand plus an optional secondary one (only the primary is enforced if the target backs down)
  const subs = Object.values(st.countries).filter((x) => x.alive && x.overlord === target).map((x) => x.id);
  const ports = regs.filter((r) => r.coastal && st.countries[target].capital !== r.id);
  const libs = releasableNations(st, target).map((x) => x.nation);
  const avail = t.decentralized ? ['conquer'] : GOAL_OPTIONS.filter((k) => (k !== 'treaty_port' || ports.length) && ((k !== 'transfer_subject' && k !== 'liberate_subject') || subs.length) && (k !== 'liberate_nation' || libs.length) && (k !== 'unify_state' || !unifyBlocker(st, me, target)) && (k !== 'ban_slavery' || t.laws.labor === 'slavery') && (k !== 'conquer' || regs.length > 1 || !t.decentralized));
  const [goal, setGoal] = useState<string>(avail[0] ?? 'conquer');
  const [goal2, setGoal2] = useState<string>('');
  const [region, setRegion] = useState(regs[0]?.id ?? '');
  const [port, setPort] = useState(ports[0]?.id ?? '');
  const [subj, setSubj] = useState(subs[0] ?? '');
  const [nat, setNat] = useState(libs[0] ?? '');
  const mk = (k: string) => k === 'conquer' ? { by: me, type: k, target, regions: [region] } : k === 'treaty_port' ? { by: me, type: k, target, regions: [port] } : k === 'transfer_subject' || k === 'liberate_subject' ? { by: me, type: k, target, subject: subj } : k === 'liberate_nation' ? { by: me, type: k, target, nation: nat } : { by: me, type: k, target };
  const goals = [mk(goal), ...(goal2 && goal2 !== goal ? [mk(goal2)] : [])];
  const ws = warSides(st, me, target, goals);
  const str = (ids: string[]) => ids.reduce((s, x) => s + armyStrength(st, st.countries[x]), 0);
  const A = str(ws.attackers), D = str(ws.defenders);
  const REASON: Record<string, string> = { alliance: 'liên minh', guarantee: 'bảo đảm', great_power: 'cường quốc can thiệp', subject: 'chư hầu' };
  const hold = useRef<number | null>(null); const [prog, setProg] = useState(0);
  const start = () => { const t0 = performance.now(); const tick = () => { const p = Math.min(1, (performance.now() - t0) / 700); setProg(p); if (p >= 1) { hold.current = null; void send({ type: 'declare_war', target, goals }, `Đã tuyên chiến với ${shortName(st, target)}`).then((ok) => { if (ok) { modals.close(); details.close(); } }); return; } hold.current = requestAnimationFrame(tick); }; hold.current = requestAnimationFrame(tick); };
  const stop = () => { if (hold.current) cancelAnimationFrame(hold.current); hold.current = null; setProg(0); };
  return (
    <div>
      <div class="sub">Yêu cầu chính</div>
      <select class="field" value={goal} onChange={(e) => setGoal((e.target as HTMLSelectElement).value)}>{avail.map((k) => <option value={k} key={k}>{GOAL_NAMES[k]?.[0] ?? k}</option>)}</select>
      {(goal === 'conquer' || goal2 === 'conquer') && <select class="field" style="margin-top:6px" value={region} onChange={(e) => setRegion((e.target as HTMLSelectElement).value)}>{regs.map((r) => <option value={r.id} key={r.id}>{regionName(r.id)}</option>)}</select>}
      {(goal === 'treaty_port' || goal2 === 'treaty_port') && <select class="field" style="margin-top:6px" value={port} onChange={(e) => setPort((e.target as HTMLSelectElement).value)}>{ports.map((r) => <option value={r.id} key={r.id}>{regionName(r.id)} (cảng)</option>)}</select>}
      {['transfer_subject', 'liberate_subject'].some((k) => k === goal || k === goal2) && <select class="field" style="margin-top:6px" value={subj} onChange={(e) => setSubj((e.target as HTMLSelectElement).value)}>{subs.map((x) => <option value={x} key={x}>{shortName(st, x)}</option>)}</select>}
      {(goal === 'liberate_nation' || goal2 === 'liberate_nation') && <select class="field" style="margin-top:6px" value={nat} onChange={(e) => setNat((e.target as HTMLSelectElement).value)}>{libs.map((x) => <option value={x} key={x}>{nationVi(x)}</option>)}</select>}
      {!t.decentralized && <><div class="sub" style="margin-top:8px">Yêu cầu phụ (chỉ khi thắng chiến tranh)</div>
      <select class="field" value={goal2} onChange={(e) => setGoal2((e.target as HTMLSelectElement).value)}><option value="">— Không —</option>{avail.filter((k) => k !== goal).map((k) => <option value={k} key={k}>{GOAL_NAMES[k]?.[0] ?? k}</option>)}</select></>}
      <Sec title="Phe dự kiến" x="theo hiệp ước hiện tại">
        <div class="kv"><span class="k">Phe ta</span><span class="v links">{ws.attackers.map((x) => <CountryLink st={st} id={x} key={x} />)}</span></div>
        <div class="kv"><span class="k">Đối phương</span><span class="v links">{ws.defenders.map((x) => <CountryLink st={st} id={x} key={x} />)}</span></div>
        {ws.joined.length > 0 && <div class="note">Tham gia: {ws.joined.map((j) => `${shortName(st, j.id)} (${REASON[j.reason]})`).join(', ')}</div>}
      </Sec>
      <Sec title="Lục quân hiệu dụng">
        <div class="hbar" style="height:10px"><i style={`width:${(A / (A + D || 1)) * 100}%;background:var(--info)`} /><i style="flex:1;background:var(--neg)" /></div>
        <div class="kv"><span class="k">Phe ta {compact(A)}</span><span class="v">Đối phương {compact(D)}</span></div>
      </Sec>
      <div class="note warnbox">Tiếng xấu +{fmt(ws.infamy)}. {t.decentralized ? 'Chiến tranh thuộc địa bắt đầu ngay.' : `Mở một khủng hoảng ngoại giao (${PLAY.openingMonths + PLAY.maneuveringMonths + PLAY.countdownMonths} tháng): các nước chọn phe, ta có thể lôi kéo; nếu ${shortName(st, target)} lùi bước thì ta đạt yêu cầu chính mà không cần đánh, nếu không thì chiến tranh nổ ra.`}</div>
      <button class="btn danger hold" style="width:100%;margin-top:10px" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}>
        <span class="fill" style={`width:${prog * 100}%`} />{t.decentralized ? 'Giữ để tuyên chiến' : 'Giữ để mở khủng hoảng'}
      </button>
    </div>
  );
}
export const DIPLOMACY_TABS: [string, string][] = [['relations', 'Quan hệ'], ['crises', 'Khủng hoảng'], ['treaties', 'Hiệp ước'], ['subjects', 'Chư hầu & đối thủ'], ['blocs', 'Khối quyền lực'], ['interests', 'Lợi ích chiến lược'], ['un', 'Liên Hợp Quốc']];
