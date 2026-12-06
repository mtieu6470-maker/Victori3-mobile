// Region ("state") context window opened by selecting the map: docked at the right edge in landscape, a bottom
// sheet in portrait. Everything shown is the region's current simulated state plus its 1836 provenance mark.
import type { GameState } from '../../engine/types';
import { STRATA, BUILDINGS } from '../../engine/types';
import { data } from '../../engine/data/db';
import { canBuild, buildingReturn, buildCost } from '../../engine/systems/economy';
import { QualityMark, Sec, Metric, StackBar, WinHead } from '../components/ui';
import { STRATA_VI, BUILD_VI, fmt, pct, compact, money } from '../i18n/vi';
import { shortName } from '../game/names';
import { Flag, openCountry, canCommand, STRATA_COL, regionName, send } from './common';
import { ui } from '../game/ui';
import { mapControls } from '../map/MapView';
import { openCountryActions } from './Diplomacy';
import { colonizeBlock, colonyGrowth } from '../../engine/systems/colonization';
import { assimilationRate, conversionRate } from '../../engine/systems/assimilation';
import { DECREE, DECREES, authorityOf, authorityUsed, decreeBlock, type DecreeType } from '../../engine/systems/decrees';


const RES_VI: Record<string, string> = { grain: 'Ngũ cốc', fish: 'Cá', live: 'Gia súc', coal: 'Than', iron: 'Sắt', timb: 'Gỗ', cash: 'Cây công nghiệp', lux: 'Hàng xa xỉ', cott: 'Bông', silv: 'Bạc', gold: 'Vàng', opium: 'Thuốc phiện' };
const TERRAIN_VI: Record<string, string> = { pl: 'Đồng bằng', hi: 'Đồi', mo: 'Núi', st: 'Thảo nguyên', sa: 'Xavan', ju: 'Rừng nhiệt đới', ma: 'Đầm lầy', de: 'Sa mạc', tu: 'Lãnh nguyên', fo: 'Rừng' };
const pretty = (s: string) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export function RegionWindow({ st, id, style, portrait, onGrip }: { st: GameState; id: string; style: string; portrait: boolean; onGrip?: (e: PointerEvent) => void }) {
  const r = st.regions.find((x) => x.id === id); if (!r) return null;
  const dbr = data().region.get(id); const owner = st.countries[r.owner]; const occupied = r.controller !== r.owner;
  const close = () => ui.set({ region: null, regionDetail: false });
  const blds = BUILDINGS.filter((b) => r.buildings[b] > 0);
  const mine = canCommand(st, r.owner);
  const ops = mine && owner ? BUILDINGS.filter((b) => b !== 'university' && canBuild(st, owner, r, b)).map((b) => ({ b, ret: buildingReturn(st, owner, r, b), cost: buildCost(owner, b, st) })).filter((o) => o.ret > 0).sort((a, b) => b.ret - a.ret).slice(0, 4) : [];
  return (
    <section class="window region frame surface" style={style} aria-label={dbr?.name ?? id}>
      <WinHead title="Vùng" icon="pin" mod="country" ctx={owner?.decentralized ? 'chính thể phi tập trung' : shortName(st, r.owner)} grip={portrait} onGrip={onGrip} onClose={close} />
      <div class="win-body pad">
        <div class="banner-top" style={`--bc:${owner?.color ?? '#556677'}`}>
          <Flag c={owner} lg />
          <div class="grow">
            <h3 style="font-size:20px">{dbr?.name ?? id}</h3>
            <div class="meta">{owner?.decentralized ? 'Chính thể phi tập trung' : shortName(st, r.owner)}{r.id === owner?.capital ? ' · thủ đô' : ''}</div>
            <div class="meta dim">{TERRAIN_VI[r.terrain] ?? r.terrain}{r.coastal ? ' · ven biển' : ''} · {compact(r.area)} km²{occupied ? ` · bị ${shortName(st, r.controller)} chiếm` : ''}</div>
          </div>
        </div>
        <div class="metrics">
          <Metric label="Dân số" value={compact(r.pop)} q={dbr ? { quality: dbr.pop_quality } : null} />
          <Metric label="Mức sống" value={fmt(r.sol, 2)} />
          <Metric label="Biết chữ" value={pct(r.literacy)} />
          <Metric label="Sản lượng" value={`¤ ${compact(r.output)}`} d={<span class="dim">/ tháng</span>} />
        </div>
        <div class="btns" style="margin:10px 0 2px">
          {owner && !owner.decentralized && <button class="btn sm" onClick={() => openCountry(r.owner)}>Hồ sơ quốc gia</button>}
          {owner && !owner.decentralized && st.player && r.owner !== st.player && <button class="btn sm" onClick={() => openCountryActions(st, r.owner)}>Ngoại giao</button>}
          <button class="btn sm" onClick={() => mapControls.focusRegion(id, 0.012)}>Phóng tới vùng</button>
        </div>
        {owner?.decentralized && <ColonyPanel st={st} id={id} />}
        {owner && !owner.decentralized && <DecreePanel st={st} id={id} />}
        <Sec title="Xã hội" icon="society">
          <div class="kv"><span class="k">Văn hóa</span><span class="v">{pretty(r.culture)}{r.culture2 ? ` · ${pretty(r.culture2)} (${pct(r.c2)})` : ''}</span></div>
          {(() => { const a = assimilationRate(st, owner, r, r.culture); return a > 0 ? <div class="kv"><span class="k">Đồng hóa</span><span class="v">{`${(a * 1200).toFixed(2)}%/năm`}</span></div> : null; })()}
          <div class="kv"><span class="k">Tôn giáo</span><span class="v">{pretty(r.religion)}{r.religion2 ? ` · ${pretty(r.religion2)} (${pct(r.r2 ?? 0)})` : ''}</span></div>
          {(() => { const a = conversionRate(st, owner, r, r.religion); return a > 0 ? <div class="kv"><span class="k">Cải đạo</span><span class="v">{`${(a * 1200).toFixed(2)}%/năm`}</span></div> : null; })()}
          <div class="kv"><span class="k">Bất ổn · cực đoan · dân tộc</span><span class="v num">{pct(r.unrest)} · {pct(r.radical)} · {pct(r.nationalism)}</span></div>
          {r.devastation > 0.01 && <div class="kv"><span class="k">Tàn phá do chiến tranh</span><span class="v num neg">{pct(r.devastation)}</span></div>}
          {r.epidemic && <div class="kv"><span class="k">Dịch bệnh</span><span class="v neg">đang diễn ra · tử vong {pct(r.epidemic.rate, 1)}/tháng</span></div>}
          {r.blight && <div class="kv"><span class="k">Mất mùa</span><span class="v neg">mức {pct(r.blight.severity)}</span></div>}
          <div style="margin-top:8px"><div class="sub-t">Tầng lớp</div><StackBar parts={STRATA.map((s, i) => ({ label: STRATA_VI[s], v: r.strata[i], c: STRATA_COL[i] }))} /></div>
        </Sec>
        <Sec title="Tài nguyên & công trình" icon="factory">
          <div class="kv"><span class="k">Tài nguyên</span><span class="v" style="white-space:normal">{r.res.length ? r.res.map((x) => RES_VI[x] ?? x).join(', ') : '—'}</span></div>
          {blds.length ? blds.map((b) => <div class="kv" key={b}><span class="k">{BUILD_VI[b]}</span><span class="v num">cấp {r.buildings[b]}</span></div>) : <div class="empty sm">Chưa có công trình.</div>}
        </Sec>
        {ops.length > 0 && (
          <Sec title="Có thể xây" icon="construction" go={() => ui.go('economy', 'construction')}>
            {ops.map((o) => <div class="kv" key={o.b}><span class="k">{BUILD_VI[o.b]}</span><span class="v num">{money(o.cost)} · <span class="pos">{pct(o.ret, 1)}/năm</span></span></div>)}
          </Sec>
        )}
        <div class="note">Vùng: {regionName(id)}. Dân số khởi đầu có ký hiệu độ tin cậy; chạm ký hiệu để xem nguồn. {dbr && <QualityMark quality={dbr.pop_quality} />}</div>
      </div>
    </section>
  );
}

/** COLONY-01: colonisation of a region of a people without a state. */
/** DECREE-01: decrees in force in this region; the owner (player) issues or revokes them within its authority. */
function DecreePanel({ st, id }: { st: GameState; id: string }) {
  const r = st.regions.find((x) => x.id === id)!; const c = st.countries[r.owner];
  const mine = st.player === c.id;
  const active = (c.decrees ?? []).filter((d) => d.region === id);
  if (!mine && !active.length) return null;
  const free = authorityOf(c) - authorityUsed(c);
  return (
    <Sec title="Sắc lệnh" icon="laws" x={mine ? `quyền lực ${fmt(free)}/${fmt(authorityOf(c))} còn trống` : undefined}>
      {(Object.keys(DECREES) as DecreeType[]).filter((t) => mine || active.some((d) => d.type === t)).map((t) => {
        const on = active.some((d) => d.type === t);
        const why = on ? null : decreeBlock(st, c, id, t);
        return (
          <div class="kv" key={t}><span class="k">{DECREES[t].vi}<div class="s dim">{DECREES[t].note}</div></span>
            <span class="v">{mine ? <button class="btn sm" disabled={!!why} title={why === 'Not enough authority' ? 'Không đủ quyền lực' : why ?? ''} onClick={() => send({ type: 'decree', region: id, decree: t, on: !on }, `${on ? 'Bãi bỏ' : 'Ban hành'}: ${DECREES[t].vi}`)}>{on ? 'Bãi bỏ' : `Ban hành (${DECREE.cost})`}</button> : <span class="tag up">đang hiệu lực</span>}</span></div>
        );
      })}
    </Sec>
  );
}

const BLOCK_VI: Record<string, string> = {
  'Needs a colonial-affairs law': 'Cần luật thuộc địa (bóc lột hoặc di dân thuộc địa)', 'Out of reach (needs a border or a navy for a coastal region)': 'Ngoài tầm (cần giáp biên, hoặc có hải quân nếu vùng ven biển)',
  'No free colony slot': 'Hết suất thuộc địa (đầu tư thêm thể chế Sự vụ thuộc địa)', 'Already being colonised': 'Đang có nước khác thuộc địa hóa', 'At war with its people': 'Đang chiến tranh với dân bản địa', Contested: 'Đang bị tranh chấp',
};
function ColonyPanel({ st, id }: { st: GameState; id: string }) {
  const me = st.player ? st.countries[st.player] : undefined;
  const holder = Object.values(st.countries).find((c) => c.colonies?.some((k) => k.region === id));
  const k = holder?.colonies?.find((x) => x.region === id);
  const why = me ? colonizeBlock(st, me, id) : 'none';
  return (
    <Sec title="Thuộc địa hóa" icon="anchor">
      {k && holder ? <>
        <div class="kv"><span class="k">Đang thuộc địa hóa</span><span class="v">{shortName(st, holder.id)} · {pct(k.progress)} · ~{fmt(Math.ceil((1 - k.progress) / Math.max(1e-6, colonyGrowth(st, holder, id))))} tháng nữa</span></div>
        {k.uprising && <div class="kv"><span class="k">Nổi dậy</span><span class="v down">Người bản địa đang cầm vũ khí: thuộc địa ngừng tiến triển cho đến khi chiến tranh kết thúc</span></div>}
        {me && holder.id === me.id && canCommand(st, me.id) && <div class="btns"><button class="btn sm danger" onClick={() => send({ type: 'colonize', region: id, on: false }, 'Đã bỏ thuộc địa')}>Bỏ thuộc địa</button></div>}
      </> : me && canCommand(st, me.id) ? (why ? <div class="dim" style="font-size:13px">Không thể thuộc địa hóa: {BLOCK_VI[why] ?? why}</div> : <div class="btns"><button class="btn sm primary" onClick={() => send({ type: 'colonize', region: id, on: true }, `Bắt đầu thuộc địa hóa ${regionName(id)}`)}>Thiết lập thuộc địa (~{fmt(Math.ceil(1 / colonyGrowth(st, me, id)))} tháng)</button></div>) : null}
      <div class="note">Thuộc địa phát triển dần rồi được sáp nhập. Nhanh hơn nhờ đầu tư thể chế Sự vụ thuộc địa, công nghệ (lợi thế thuộc địa) và luật di dân; vùng nhiệt đới chậm hơn nếu chưa có thuốc ký ninh. Quá nửa chặng, dân bản địa kháng cự làm chậm tiến độ.</div>
    </Sec>
  );
}
