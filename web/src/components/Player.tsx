import { Flame, Zap } from 'lucide-react';
import { useStore } from '../store';
import { Bar, Ring, fmt, useAreaStyle } from './ui';
import { AreaIcon } from '../lib/icons';
import { addDays, shortDate, todayISO, weekdayOf, WEEKDAY_SHORT } from '../lib/dates';
import { levelInfo } from '../../../shared/xp.js';

export function weekDays(today = todayISO()) {
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function PlayerCard() {
  const { stats } = useStore().data;
  const weekXp = weekDays().reduce((sum, day) => sum + (stats.daily[day] ?? 0), 0);
  return (
    <section className="player" aria-label="Seu nível">
      <div className="player-top">
        <Ring value={stats.progress} size={72} stroke={6}>
          <span className="n" style={{ fontSize: 26 }}>
            {stats.level}
          </span>
        </Ring>
        <div>
          <div className="lvl-label">Nível {stats.level}</div>
          <div className="lvl-title">{stats.title}</div>
          <div className="lvl-xp">
            <b>{fmt(stats.into)}</b> / {fmt(stats.span)} XP
          </div>
        </div>
      </div>
      <div className="next">
        <span>{fmt(stats.xp)} XP no total</span>
        <span>
          faltam <b>{fmt(stats.toNext)}</b> para o {stats.level + 1}
        </span>
      </div>
      <div className="player-stats">
        <div className="player-stat">
          <div className="v">
            <Flame size={17} className={stats.streak ? 'flame' : 'flame cold'} />
            {stats.streak}
          </div>
          <div className="k">{stats.streak === 1 ? 'dia seguido' : 'dias seguidos'}</div>
        </div>
        <div className="player-stat">
          <div className="v">
            <Zap size={16} style={{ color: 'var(--lime)' }} />
            {fmt(weekXp)}
          </div>
          <div className="k">XP nesta semana</div>
        </div>
      </div>
    </section>
  );
}

export function WeekPanel() {
  const { stats } = useStore().data;
  const today = todayISO();
  const days = weekDays(today);
  const values = days.map((d) => stats.daily[d] ?? 0);
  const max = Math.max(50, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Esta semana</h3>
      </div>
      <div className="week-total">
        <b>{fmt(total)}</b>
        <span>XP ganhos</span>
      </div>
      <div className="week" role="img" aria-label={`XP por dia nesta semana: ${days.map((d, i) => `${WEEKDAY_SHORT[weekdayOf(d)]} ${values[i]}`).join(', ')}`}>
        {days.map((day, i) => (
          <div key={day} className={`week-col has-tip${day === today ? ' today' : ''}`} tabIndex={0}>
            <span className="tip">
              {shortDate(day)} · <b>{values[i]} XP</b>
            </span>
            <div className="track">
              <div className={`fill${values[i] ? ' has' : ''}`} style={{ height: `${(values[i] / max) * 100}%` }} />
            </div>
            <div className="d">{WEEKDAY_SHORT[weekdayOf(day)]}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AreasPanel() {
  const { data, go } = useStore();
  const areaStyle = useAreaStyle();
  if (!data.areas.length) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Áreas</h3>
        <a href="#/areas">Ver todas</a>
      </div>
      {data.areas.map((area) => {
        const info = levelInfo(data.stats.areaXp[area.id] ?? 0);
        return (
          <button
            key={area.id}
            type="button"
            className="area-line"
            style={{ ...areaStyle(area), width: '100%', textAlign: 'left' }}
            onClick={() => go({ name: 'area', id: area.id })}
          >
            <span className="icon-tile" style={{ width: 30, height: 30, borderRadius: 8 }}>
              <AreaIcon name={area.icon} size={15} />
            </span>
            <span>
              <span className="row">
                <b>{area.name}</b>
                <span>nv {info.level}</span>
              </span>
              <Bar value={info.progress} />
            </span>
          </button>
        );
      })}
    </section>
  );
}
