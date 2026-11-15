import { useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  Clock, Flag, Flame, Footprints, LayoutGrid, ListChecks, Medal, TrendingUp, Zap, type LucideIcon,
} from 'lucide-react';
import { useStore } from '../store';
import { Bar, Ring, fmt, useAreaStyle } from '../components/ui';
import { weekDays } from '../components/Player';
import { achievements } from '../lib/achievements';
import { addDays, monthYear, parseISO, shortDate, todayISO, toISO } from '../lib/dates';

const WEEKS = 53;
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const heatLevel = (xp: number) => (xp <= 0 ? 0 : xp < 25 ? 1 : xp < 60 ? 2 : xp < 120 ? 3 : 4);

const BADGE_ICONS: Record<string, LucideIcon> = {
  first: Footprints,
  ten: ListChecks,
  streak3: Flame,
  streak7: Flame,
  streak30: Flame,
  ontime: Clock,
  goal: Flag,
  multi: LayoutGrid,
  lvl5: TrendingUp,
  lvl10: TrendingUp,
  xp1k: Zap,
  hundred: Medal,
};

function Heatmap() {
  const { data } = useStore();
  const [tip, setTip] = useState<{ x: number; y: number; date: string; xp: number } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  // On a phone the year scrolls sideways; start at the recent end, where the action is.
  useEffect(() => {
    if (wrap.current) wrap.current.scrollLeft = wrap.current.scrollWidth;
  }, []);
  const today = todayISO();
  const born = toISO(new Date(data.user.created_at));
  const start = addDays(weekDays(today)[0], -(WEEKS - 1) * 7);
  const days = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(start, i));
  const total = days.reduce((sum, d) => sum + (data.stats.daily[d] ?? 0), 0);
  const active = days.filter((d) => (data.stats.daily[d] ?? 0) > 0).length;

  const months = Array.from({ length: WEEKS }, (_, w) => {
    const month = parseISO(days[w * 7]).getMonth();
    // The first column only gets a label when its month lasts long enough not to collide with the next one.
    const prev = w ? parseISO(days[(w - 1) * 7]).getMonth() : parseISO(days[3 * 7]).getMonth() === month ? -1 : month;
    return month !== prev && w < WEEKS - 1 ? MONTHS[month] : '';
  });

  const hover = (e: MouseEvent<HTMLDivElement>) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-date]');
    if (!cell || cell.classList.contains('future')) return setTip(null);
    const rect = cell.getBoundingClientRect();
    const date = cell.dataset.date!;
    setTip({ x: rect.left + rect.width / 2, y: rect.top, date, xp: data.stats.daily[date] ?? 0 });
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Atividade no último ano</h3>
        <span className="hint">
          <span className="num">{active}</span> dias ativos · <span className="num">{fmt(total)}</span> XP
        </span>
      </div>
      <div className="heat-wrap" ref={wrap}>
        <div className="heat-months" aria-hidden>
          {months.map((m, i) => (
            <span key={i}>{m}</span>
          ))}
        </div>
        <div className="heat" onMouseOver={hover} onMouseLeave={() => setTip(null)} role="img" aria-label={`${active} dias com atividade no último ano`}>
          {days.map((d) => (
            <div
              key={d}
              data-date={d}
              className={`cell${d > today ? ' future' : d < born ? ' before' : ''}${d === today ? ' today' : ''}`}
              data-l={heatLevel(data.stats.daily[d] ?? 0)}
            />
          ))}
        </div>
      </div>
      <div className="heat-legend" aria-hidden>
        Menos
        {[0, 1, 2, 3, 4].map((l) => (
          <i key={l} style={{ background: `var(--heat-${l})` }} />
        ))}
        Mais
      </div>
      {tip && (
        <div className="float-tip" style={{ left: tip.x, top: tip.y }}>
          {shortDate(tip.date, today)} · <b>{tip.xp ? `${tip.xp} XP` : 'nada'}</b>
        </div>
      )}
    </section>
  );
}

function AreaBars() {
  const { data } = useStore();
  const areaStyle = useAreaStyle();
  const rows = data.areas
    .map((area) => ({ area, xp: data.stats.areaXp[area.id] ?? 0 }))
    .sort((a, b) => b.xp - a.xp);
  const max = Math.max(1, ...rows.map((r) => r.xp));
  if (!rows.length) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>XP por área</h3>
      </div>
      <div className="hbars">
        {rows.map(({ area, xp }) => (
          <a key={area.id} href={`#/areas/${area.id}`} className="hbar" style={areaStyle(area)}>
            <span className="name">
              <i className="dot" />
              {area.name}
            </span>
            <span className="track">
              <i style={{ width: `${(xp / max) * 100}%` }} />
            </span>
            <span className="val">{fmt(xp)} XP</span>
          </a>
        ))}
      </div>
    </section>
  );
}

export function Progress() {
  const state = useStore().data;
  const { stats, user, goals } = state;
  const onTimePct = stats.done ? Math.round((stats.onTime / stats.done) * 100) : 0;
  const badges = achievements(state);
  const unlocked = badges.filter((b) => b.progress >= b.goal).length;

  return (
    <div className="page">
      <section className="profile-hero">
        <Ring value={stats.progress} size={120} stroke={9}>
          <span className="n" style={{ fontSize: 44 }}>
            {stats.level}
          </span>
        </Ring>
        <div style={{ position: 'relative' }}>
          <div className="eyebrow" style={{ color: 'var(--card-muted)' }}>
            Nível {stats.level}
          </div>
          <h1>{stats.title}</h1>
          <div className="sub">
            <span className="num">{fmt(stats.xp)} XP</span> no total · desde {monthYear(user.created_at)}
          </div>
          <Bar value={stats.progress} />
          <div className="next">
            <b>{fmt(stats.into)}</b> / {fmt(stats.span)} XP neste nível · faltam <b>{fmt(stats.toNext)}</b> para o {stats.level + 1}
          </div>
        </div>
      </section>

      <div className="tiles">
        <div className="tile">
          <div className="k">Concluídas</div>
          <div className="v">{fmt(stats.done)}</div>
          <div className="s">atividades no total</div>
        </div>
        <div className="tile">
          <div className="k">No prazo</div>
          <div className="v">
            {onTimePct}
            <small>%</small>
          </div>
          <div className="s">{fmt(stats.onTime)} concluídas até a data</div>
        </div>
        <div className="tile">
          <div className="k">Sequência</div>
          <div className="v">
            {stats.streak}
            <small> {stats.streak === 1 ? 'dia' : 'dias'}</small>
          </div>
          <div className="s">recorde: {stats.bestStreak}</div>
        </div>
        <div className="tile">
          <div className="k">Metas batidas</div>
          <div className="v">{stats.goalsDone}</div>
          <div className="s">{goals.filter((g) => !g.completed_at).length} em andamento</div>
        </div>
      </div>

      <div className="stack">
        <Heatmap />
        <AreaBars />
        <section className="panel">
          <div className="panel-head">
            <h3>Conquistas</h3>
            <span className="hint num">
              {unlocked}/{badges.length}
            </span>
          </div>
          <div className="badges">
            {badges.map((badge) => {
              const Icon = BADGE_ICONS[badge.id] ?? Medal;
              const done = badge.progress >= badge.goal;
              return (
                <div key={badge.id} className={`badge${done ? '' : ' locked'}`} title={badge.hint}>
                  <span className="medal">
                    <Icon size={19} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <b>{badge.title}</b>
                    <span>{done ? badge.hint : `${fmt(Math.min(badge.progress, badge.goal))} de ${fmt(badge.goal)}`}</span>
                    {!done && <Bar value={badge.progress / badge.goal} />}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
