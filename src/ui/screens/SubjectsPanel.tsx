// PB-03a: Diplomacy → "Chư hầu & đối thủ": subject types table, each subject's liberty desire (with its factors),
// monthly payment and the overlord's actions; for a subject, its own liberty desire and independence. Reads engine
// state; every action is an engine command.
import { useState } from 'preact/hooks';
import type { Country, GameState } from '../../engine/types';
import { SUBJECT, SUBJECT_TYPES, libertyParts, pactOf, paymentRate, subjectActionBlocker, type SubjectAction } from '../../engine/systems/subjects';
import { Sec } from '../components/ui';
import { INDEP, eraWave, movementParts, ownerCalculus, releasableNations, type MovementAction } from '../../engine/systems/independence';
import { SUBJECT_VI, fmt, money } from '../i18n/vi';
const d2 = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')}`;
import { shortName } from '../game/names';
import { CountryLink, canCommand, regionName, send } from './common';
import { nationVi } from '../../engine/data/nationsVi';
const capVi = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

const TYPE_VI: Record<string, string> = { ...SUBJECT_VI, princely_state: 'Phiên vương', autonomous_vassal: 'Chư hầu tự trị' };
const AUTONOMY_VI = ['thấp', 'vừa', 'cao'];
const PART_VI: Record<string, string> = {
  base: 'Mặc định', relations: 'Quan hệ với tông chủ', payments: 'Mức cống nạp đã điều chỉnh', power: 'Sức mạnh so với tông chủ',
  culture: 'Văn hóa (cùng/khác tông chủ)', infamy: 'Tai tiếng của tông chủ', market: 'Chung thị trường', pacts: 'Hiệp ước (tri thức, miễn quân dịch, hỗ trợ)',
  bloc: 'Khối quyền lực của tông chủ', era: 'Thời đại phi thực dân hóa',
};
const ACTIONS: [SubjectAction, string, string][] = [
  ['raise_pay', 'Tăng cống nạp', `+10% thu nhập của chư hầu; mong muốn tự do +${SUBJECT.raisedPay * 0.1}/tháng`],
  ['reduce_pay', 'Giảm cống nạp', `−10%; mong muốn tự do −${SUBJECT.reducedPay * 0.1}/tháng`],
  ['knowledge', 'Chia sẻ tri thức', `chư hầu tiếp thu công nghệ +10%; mong muốn tự do ${SUBJECT.knowledge}/tháng`],
  ['exempt', 'Miễn nghĩa vụ quân sự', `chư hầu không theo bạn vào chiến tranh; mong muốn tự do ${SUBJECT.exempt}/tháng`],
  ['support', 'Hỗ trợ chính quyền', `bạn trả ${SUBJECT.supportCost * 100}% thu nhập của họ mỗi tháng; mong muốn tự do ${SUBJECT.support}/tháng`],
  ['more_autonomy', 'Tăng tự trị', 'lên loại tự trị hơn; mong muốn tự do −30'],
  ['less_autonomy', 'Giảm tự trị', `xuống loại ít tự trị hơn (cần mong muốn tự do < ${SUBJECT.reduceBelow}); +15`],
  ['annex', 'Sáp nhập', `cần mong muốn tự do thấp; các chư hầu khác +${SUBJECT.annexOthers}`],
  ['release', 'Trao độc lập', 'chư hầu thành nước độc lập'],
];
const libertyLabel = (l: number) => l >= SUBJECT.requestAt ? ['Cao', 'neg'] : l >= 25 ? ['Vừa', 'warn'] : ['Thấp', 'pos'];

function LibertyBar({ v }: { v: number }) {
  const [label, cls] = libertyLabel(v);
  return <div style="display:flex;align-items:center;gap:8px"><div style="flex:1;height:8px;border-radius:4px;background:var(--line,#444);overflow:hidden"><div style={`width:${v}%;height:100%;background:${v >= 75 ? '#c0504d' : v >= 25 ? '#d4a03c' : '#5a9a5a'}`} /></div><span class={cls}>{label} ({fmt(v)})</span></div>;
}
function LibertyBreakdown({ st, c }: { st: GameState; c: Country }) {
  const parts = libertyParts(st, c); const p = pactOf(st, c);
  if (!parts) return null;
  return <div style="margin:4px 0 6px 12px">
    <div class="s">Thay đổi mỗi tháng: <b class={(p.change ?? 0) > 0 ? 'neg' : 'pos'}>{d2(p.change ?? 0)}</b> (càng gần hai đầu thang càng chậm)</div>
    {Object.entries(parts).filter(([, v]) => v).map(([k, v]) => <div class="kv" key={k}><span class="k s">{PART_VI[k]}</span><span class={`v ${v > 0 ? 'neg' : 'pos'}`}>{d2(v)}</span></div>)}
  </div>;
}

export function SubjectTypesTable() {
  return <table class="dt"><thead><tr><th>Loại</th><th>Tự trị</th><th>Ngoại giao riêng</th><th class="r">Nộp</th><th>Sáp nhập được</th></tr></thead><tbody>
    {Object.entries(SUBJECT_TYPES).map(([k, t]) => <tr key={k}><td>{TYPE_VI[k] ?? k}</td><td class="muted">{AUTONOMY_VI[t.autonomy]}</td><td>{t.diplomacy ? 'có' : 'không'}</td><td class="r num">{Math.round(t.pay * 100)}%</td><td>{t.annexable ? 'có' : 'không'}</td></tr>)}
  </tbody></table>;
}

/** Overlord view: one row per subject with liberty, payment and actions. */
export function OverlordSubjects({ st, id }: { st: GameState; id: string }) {
  const mine = canCommand(st, id);
  const subs = Object.values(st.countries).filter((c) => c.alive && c.overlord === id);
  const [open, setOpen] = useState<string | null>(null);
  const total = subs.reduce((s, c) => s + (c.subjectPact?.paid ?? 0), 0);
  return <Sec title="Chư hầu" x={`${subs.length} · nhận ${money(total)}/tháng`}>
    {!subs.length && <div class="empty sm">Không có.</div>}
    {subs.map((c) => {
      const p = pactOf(st, c); const t = SUBJECT_TYPES[c.subjectType ?? ''];
      return <div class="option" key={c.id}>
        <div class="oh" style="cursor:pointer" onClick={() => setOpen(open === c.id ? null : c.id)}><span class="ot"><CountryLink st={st} id={c.id} /> · {TYPE_VI[c.subjectType ?? ''] ?? c.subjectType}</span><span class="tag flat">nộp {Math.round(paymentRate(st, c) * 100)}% · {money(p.paid ?? 0)}/tháng</span></div>
        <LibertyBar v={p.liberty} />
        <div class="s">{[p.payAdj > 0 ? 'đang tăng cống nạp' : p.payAdj < 0 ? 'đang giảm cống nạp' : '', p.knowledge ? 'chia sẻ tri thức' : '', p.exempt ? 'miễn quân dịch' : '', p.support ? 'hỗ trợ chính quyền' : ''].filter(Boolean).join(' · ') || 'chưa có hiệp ước'}{t ? ` · tự trị ${AUTONOMY_VI[t.autonomy]}` : ''}</div>
        {open === c.id && <>
          <LibertyBreakdown st={st} c={c} />
          {mine && <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;margin-top:6px">
            {ACTIONS.map(([a, label, sub]) => {
              const why = subjectActionBlocker(st, id, c.id, a);
              const on = (a === 'knowledge' && p.knowledge) || (a === 'exempt' && p.exempt) || (a === 'support' && p.support);
              return <button key={a} class={`btn sm${a === 'annex' || a === 'release' ? ' danger' : ''}`} disabled={!!why} title={why ?? sub} style="text-align:left;white-space:normal" onClick={() => send({ type: 'subject_pact', target: c.id, action: a }, `${label}: ${shortName(st, c.id)}`)}>
                <b>{on ? `Bỏ ${label.toLowerCase()}` : label}</b><br /><span class="s">{why ?? sub}</span>
              </button>;
            })}
          </div>}
        </>}
      </div>;
    })}
  </Sec>;
}

/** Subject view: my liberty desire toward my overlord, and independence. */
export function MySubjectStatus({ st, id }: { st: GameState; id: string }) {
  const c = st.countries[id]; if (!c.overlord) return null;
  const p = pactOf(st, c); const mine = canCommand(st, id);
  return <Sec title="Quan hệ lệ thuộc">
    <div class="kv"><span class="k">{TYPE_VI[c.subjectType ?? ''] ?? 'Chư hầu'} của</span><span class="v"><CountryLink st={st} id={c.overlord} /></span></div>
    <div class="kv"><span class="k">Nộp cho tông chủ</span><span class="v">{Math.round(paymentRate(st, c) * 100)}% thu nhập · {money(p.paid ?? 0)}/tháng</span></div>
    <div class="s" style="margin-top:4px">Mong muốn tự do:</div>
    <LibertyBar v={p.liberty} />
    <LibertyBreakdown st={st} c={c} />
    {mine && <button class="btn sm danger" disabled={p.liberty < SUBJECT.requestAt} title={p.liberty < SUBJECT.requestAt ? `Cần mong muốn tự do ≥ ${SUBJECT.requestAt}` : ''} onClick={() => send({ type: 'subject_independence' }, `Giành độc lập khỏi ${shortName(st, c.overlord!)}`)}>Tuyên chiến giành độc lập</button>}
  </Sec>;
}

// DECOL-03: independence movements in colonies (the owner's calculus, actions) and abroad (support).
const MPART_VI: Record<string, string> = { nationalism: 'Chủ nghĩa dân tộc', radicalism: 'Tinh thần cấp tiến', wave: 'Làn sóng độc lập của thời đại', supporters: 'Nước ngoài hỗ trợ', weakness: 'Chính quốc suy yếu (thua trận, kiệt quệ)', repression: 'Đang bị đàn áp' };
const CPART_VI: Record<string, string> = { movement: 'Sức mạnh phong trào', embargoes: 'Cấm vận của các cường quốc', supporters: 'Nước ngoài hỗ trợ phong trào', allies: 'Đồng minh gây sức ép', exhaustion: 'Kiệt quệ vì chiến tranh', lostWar: 'Vừa thua trận' };
export const MOVEMENT_ACTIONS: [MovementAction, string, string][] = [
  ['repress', 'Đàn áp', `tốn ${INDEP.repressCost * 100}% thu nhập một tháng, kiệt quệ +${INDEP.repressExhaustion}; phong trào −${INDEP.repression} trong ${INDEP.repressMonths / 12} năm nhưng cấp tiến tăng`],
  ['grant_ties', 'Trao độc lập kèm ràng buộc', `nước mới vào thị trường, liên minh và khối của bạn; quan hệ +${INDEP.tiesRelation}`],
  ['grant_dominion', 'Trao quyền tự trị (lãnh thổ tự trị)', `nước mới thành chư hầu tự trị, vẫn nộp 20% thu nhập; quan hệ +${INDEP.dominionRelation}`],
  ['grant', 'Trao độc lập hoàn toàn', `quan hệ +${INDEP.fullRelation}`],
  ['refuse', 'Bác bỏ', 'cấp tiến ở các vùng đó tăng; phong trào có thể nổi dậy'],
];

export function MovementDetail({ st, k }: { st: GameState; k: string }) {
  const m = st.movements?.[k]; if (!m) return null;
  const parts = movementParts(st, m); const calc = ownerCalculus(st, m);
  return <>
    <div class="s">Sức mạnh: <b>{fmt(m.strength)}</b>/100 · đòi lập quốc từ {INDEP.demand}, nổi dậy khi giữ ở {INDEP.rising} trong {INDEP.risingMonths} tháng · {m.regions.length} vùng, {fmt(m.pop / 1e6, 1)} tr dân</div>
    {Object.entries(parts).filter(([, v]) => v).map(([kk, v]) => <div class="kv" key={kk}><span class="k s">{MPART_VI[kk]}</span><span class={`v ${v > 0 ? 'neg' : 'pos'}`}>{v > 0 ? '+' : ''}{fmt(v)}</span></div>)}
    {m.supporters.length > 0 && <div class="s">Được hỗ trợ bởi: {m.supporters.map((s) => shortName(st, s)).join(', ')}</div>}
    <div class="s" style="margin-top:6px"><b>Tính toán của chính quốc:</b> giá trị giữ thuộc địa {fmt(calc.value)} · chi phí giữ {fmt(calc.cost)}{calc.strong ? ' (cường quốc hàng đầu: chịu được sức ép hơn, ×0,7)' : ''}</div>
    {Object.entries(calc.parts).filter(([, v]) => v).map(([kk, v]) => <div class="kv" key={kk}><span class="k s">{CPART_VI[kk]}</span><span class="v neg">+{fmt(v)}</span></div>)}
  </>;
}

export function ColonialMovements({ st, id }: { st: GameState; id: string }) {
  const mine = canCommand(st, id);
  const [open, setOpen] = useState<string | null>(null);
  const all = Object.entries(st.movements ?? {}).filter(([, m]) => m.strength >= 20).sort((a, b) => b[1].strength - a[1].strength);
  const own = all.filter(([, m]) => m.owner === id);
  const abroad = all.filter(([, m]) => m.owner !== id).slice(0, 12);
  const embargoes = (st.embargoes ?? []).filter((e) => e.target === id || e.by === id);
  return <>
    <Sec title="Phong trào độc lập ở thuộc địa của bạn" x={`${own.length}`}>
      <div class="note" style="margin-top:0">Làn sóng độc lập của thời đại hiện ở mức {fmt(eraWave(st.date.y) * 100)}%. Giữ thuộc địa càng tốn kém khi phong trào mạnh, khi bị cấm vận, khi nước ngoài hỗ trợ phong trào và khi đồng minh gây sức ép.</div>
      {!own.length && <div class="empty sm">Không có phong trào đáng kể.</div>}
      {own.map(([k, m]) => <div class="option" key={k}>
        <div class="oh" style="cursor:pointer" onClick={() => setOpen(open === k ? null : k)}><span class="ot">{capVi(nationVi(m.nation))}</span><span class={`tag ${m.strength >= INDEP.demand ? 'down' : 'flat'}`}>sức mạnh {fmt(m.strength)}</span></div>
        {open === k && <><MovementDetail st={st} k={k} />
          {mine && <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:6px;margin-top:6px">{MOVEMENT_ACTIONS.filter(([a]) => a !== 'refuse').map(([a, label, sub]) => <button key={a} class={`btn sm${a === 'repress' ? ' danger' : ''}`} style="text-align:left;white-space:normal" onClick={() => send({ type: 'movement', key: k, action: a }, `${label}: ${nationVi(m.nation)}`)}><b>{label}</b><br /><span class="s">{sub}</span></button>)}</div>}
        </>}
      </div>)}
    </Sec>
    <Sec title="Phong trào độc lập ở nơi khác" x={`${abroad.length}`}>
      <div class="note" style="margin-top:0">Hỗ trợ một phong trào làm nó mạnh hơn và kéo nước mới về phía bạn (quan hệ +{INDEP.supporterRelation} khi độc lập), nhưng chính quốc sẽ thù bạn.</div>
      {abroad.map(([k, m]) => { const on = m.supporters.includes(id); return <div class="kv" key={k}><span class="k">{capVi(nationVi(m.nation))} · <CountryLink st={st} id={m.owner} /></span><span class="v">sức mạnh {fmt(m.strength)}{mine && <button class="btn sm" style="margin-left:8px" onClick={() => send({ type: 'support_movement', key: k, on: !on }, on ? `Ngừng hỗ trợ người ${m.nation}` : `Hỗ trợ người ${m.nation}`)}>{on ? 'Ngừng hỗ trợ' : 'Hỗ trợ'}</button>}</span></div>; })}
    </Sec>
    {embargoes.length > 0 && <Sec title="Cấm vận" x={`${embargoes.length}`}>
      {embargoes.map((e, i) => <div class="kv" key={i}><span class="k"><CountryLink st={st} id={e.by} /> → <CountryLink st={st} id={e.target} /></span><span class="v">{e.target === id ? `thương mại của bạn −${Math.round((st.countries[id].embargoed ?? 0) * 100)}%` : 'do bạn áp đặt'}{mine && e.by === id && <button class="btn sm" style="margin-left:8px" onClick={() => send({ type: 'embargo', target: e.target, on: false }, `Dỡ cấm vận ${shortName(st, e.target)}`)}>Dỡ bỏ</button>}</span></div>)}
    </Sec>}
  </>;
}

/** RELEASE-01: nations living in the country's territory that it may release (as a subject or outright). */
export function ReleasableNations({ st, id }: { st: GameState; id: string }) {
  const mine = canCommand(st, id); const list = releasableNations(st, id);
  if (!list.length) return null;
  return (
    <Sec title="Dân tộc có thể trả độc lập" x={`${list.length}`}>
      <div class="note" style="margin-top:0">Trả độc lập làm mất các vùng của dân tộc đó; nước mới thân thiện với ta. Trả dưới dạng chư hầu thì nước mới thành lãnh thổ tự trị của ta. Không thể làm khi đang có chiến tranh.</div>
      {list.slice(0, 12).map((g) => (
        <div class="option" key={g.nation}>
          <div class="oh"><span class="ot">{capVi(nationVi(g.nation))}</span><span class="tag flat">{g.regions.length} vùng · {fmt(g.pop / 1e6, 1)} triệu dân</span></div>
          <div class="s dim">{g.regions.slice(0, 6).map(regionName).join(', ')}{g.regions.length > 6 ? '…' : ''}</div>
          {mine && <div class="btns" style="margin-top:6px">
            <button class="btn sm" onClick={() => send({ type: 'release_nation', nation: g.nation, subject: true }, `Đã trả độc lập cho ${nationVi(g.nation)} (chư hầu)`)}>Trả làm chư hầu</button>
            <button class="btn sm danger" onClick={() => send({ type: 'release_nation', nation: g.nation, subject: false }, `Đã trả độc lập hoàn toàn cho ${nationVi(g.nation)}`)}>Trả độc lập hoàn toàn</button>
          </div>}
        </div>
      ))}
    </Sec>
  );
}
