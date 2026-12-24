import { useState } from 'react';
import { ArrowLeft, Flag, LayoutGrid, Pencil, Plus } from 'lucide-react';
import { useStore } from '../store';
import { Bar, Empty, Ring, Seg, fmt, useAreaStyle } from '../components/ui';
import { TaskRow } from '../components/TaskRow';
import { QuickAdd } from '../components/QuickAdd';
import { GoalCard } from '../components/GoalCard';
import { weekDays } from '../components/Player';
import { AreaIcon } from '../lib/icons';
import { addDays, compactDate, isOpen, todayISO, toISO } from '../lib/dates';
import { levelInfo } from '../../../shared/xp.js';
import { byWhen } from './Today';
import type { Area } from '../types';

export function Areas() {
  const { data, openEditor } = useStore();
  const areaStyle = useAreaStyle();
  const today = todayISO();
  const monday = weekDays(today)[0];

  if (!data.areas.length) {
    return (
      <div className="page">
        <header className="page-head">
          <div>
            <h1>Áreas</h1>
          </div>
        </header>
        <div className="list">
          <Empty
            icon={<LayoutGrid size={22} />}
            title="Nenhuma área ainda"
            text="Crie áreas como Academia, Inglês ou Leitura. Cada uma sobe de nível com as atividades que você conclui nela."
            action={
              <button type="button" className="btn btn-primary" onClick={() => openEditor({ kind: 'area' })}>
                <Plus size={16} />
                Criar área
              </button>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Áreas</h1>
          <p>Cada área tem seu próprio nível. Clique em uma para ver metas e histórico.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => openEditor({ kind: 'area' })}>
          <Plus size={16} />
          Nova área
        </button>
      </header>

      <div className="grid-cards">
        {data.areas.map((area) => {
          const info = levelInfo(data.stats.areaXp[area.id] ?? 0);
          const tasks = data.tasks.filter((t) => t.area_id === area.id);
          const pending = tasks.filter(isOpen).length;
          const week = tasks.filter((t) => t.completed_at && toISO(new Date(t.completed_at)) >= monday).length;
          const goals = data.goals.filter((g) => g.area_id === area.id && !g.completed_at).length;
          return (
            <a key={area.id} href={`#/areas/${area.id}`} className="area-card" style={areaStyle(area)}>
              <div className="top">
                <span className="icon-tile">
                  <AreaIcon name={area.icon} size={20} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <h3>{area.name}</h3>
                  <div className="sub">{info.title}</div>
                </div>
                <span className="lvl">nv {info.level}</span>
              </div>
              <div>
                <div className="xprow">
                  <span>
                    <b>{fmt(info.into)}</b> / {fmt(info.span)} XP
                  </span>
                  <span>{fmt(info.xp)} no total</span>
                </div>
                <Bar value={info.progress} />
              </div>
              <div className="foot">
                <span>
                  <b>{pending}</b> pendente{pending === 1 ? '' : 's'}
                </span>
                <span>
                  <b>{week}</b> na semana
                </span>
                {goals > 0 && (
                  <span>
                    <b>{goals}</b> meta{goals === 1 ? '' : 's'}
                  </span>
                )}
              </div>
            </a>
          );
        })}
        <button type="button" className="new-card" onClick={() => openEditor({ kind: 'area' })}>
          <span>
            <Plus size={22} />
            Nova área
          </span>
        </button>
      </div>
    </div>
  );
}

function History({ area }: { area: Area }) {
  const { data } = useStore();
  const today = todayISO();
  const thisMonday = weekDays(today)[0];
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(thisMonday, (i - 11) * 7));
  const values = weeks.map((start) => {
    const end = addDays(start, 7);
    return data.tasks
      .filter((t) => t.area_id === area.id && t.completed_at)
      .filter((t) => {
        const d = toISO(new Date(t.completed_at!));
        return d >= start && d < end;
      })
      .reduce((sum, t) => sum + t.xp_awarded, 0);
  });
  const max = Math.max(50, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Últimas 12 semanas</h3>
        <span className="hint num">{fmt(total)} XP</span>
      </div>
      <div className="history" role="img" aria-label={`XP por semana em ${area.name}`}>
        {weeks.map((start, i) => (
          <div key={start} className={`week-col has-tip${i === 11 ? ' today' : ''}`} style={{ flex: 1 }} tabIndex={0}>
            <span className="tip">
              {i === 11 ? 'Esta semana' : `Semana de ${compactDate(start)}`} · <b>{values[i]} XP</b>
            </span>
            <div className="track">
              <div className={`fill${values[i] ? ' has' : ''}`} style={{ height: `${(values[i] / max) * 100}%` }} />
            </div>
            <div className="d">{i === 11 ? 'agora' : i % 4 === 0 ? compactDate(start) : ''}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AreaDetail({ id }: { id: number }) {
  const { data, areaById, openEditor } = useStore();
  const areaStyle = useAreaStyle();
  const [view, setView] = useState<'pending' | 'all'>('pending');
  const area = areaById.get(id);

  if (!area) {
    return (
      <div className="page">
        <a href="#/areas" className="back">
          <ArrowLeft size={15} />
          Áreas
        </a>
        <div className="list">
          <Empty icon={<LayoutGrid size={22} />} title="Área não encontrada" text="Ela pode ter sido excluída." />
        </div>
      </div>
    );
  }

  const info = levelInfo(data.stats.areaXp[area.id] ?? 0);
  const tasks = data.tasks.filter((t) => t.area_id === area.id);
  const pending = tasks.filter(isOpen).sort(byWhen);
  const everything = [...tasks].sort(byWhen);
  const done = tasks
    .filter((t) => t.completed_at)
    .sort((a, b) => b.completed_at! - a.completed_at!)
    .slice(0, 8);
  const goals = data.goals.filter((g) => g.area_id === area.id);
  const activeGoals = goals.filter((g) => !g.completed_at);

  return (
    <div className="page" style={areaStyle(area)}>
      <a href="#/areas" className="back">
        <ArrowLeft size={15} />
        Áreas
      </a>

      <section className="area-hero" style={areaStyle(area)}>
        <Ring value={info.progress} size={84} stroke={7} color="var(--c)" track="color-mix(in srgb, var(--c) 16%, transparent)">
          <span className="icon-tile" style={{ background: 'none', width: 'auto', height: 'auto' }}>
            <AreaIcon name={area.icon} size={28} />
          </span>
        </Ring>
        <div>
          <div className="eyebrow">
            Nível {info.level} · {info.title}
          </div>
          <h1>{area.name}</h1>
          <div className="sub">
            <span className="num">{fmt(info.xp)} XP</span> no total · faltam <span className="num">{fmt(info.toNext)}</span> para o nível{' '}
            {info.level + 1}
          </div>
          <Bar value={info.progress} />
        </div>
        <div className="actions" style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-secondary" onClick={() => openEditor({ kind: 'area', area })}>
            <Pencil size={15} />
            Editar
          </button>
          <button type="button" className="btn btn-primary" onClick={() => openEditor({ kind: 'goal', areaId: area.id })}>
            <Flag size={15} />
            Nova meta
          </button>
        </div>
      </section>

      <QuickAdd defaults={{ area_id: area.id }} />

      <div className="two-col">
        <div>
          <section className="section">
            <div className="section-head">
              <h2>{view === 'all' ? 'Todas' : 'Pendentes'}</h2>
              <span className="n">{view === 'all' ? everything.length : pending.length}</span>
              <span className="progress-mini">
                <Seg<'pending' | 'all'>
                  value={view}
                  onChange={setView}
                  options={[
                    { value: 'pending', label: 'Pendentes' },
                    { value: 'all', label: 'Todas' },
                  ]}
                />
              </span>
            </div>
            <div className="list list-scroll">
              {(view === 'all' ? everything : pending).map((task) => (
                <TaskRow key={task.id} task={task} showDate />
              ))}
              {view === 'pending' && !pending.length && <Empty icon={<AreaIcon name={area.icon} size={22} />} title="Nada pendente" text={`Adicione a próxima atividade de ${area.name} acima.`} />}
            </div>
          </section>
          {view === 'pending' && done.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>Concluídas recentes</h2>
              </div>
              <div className="list list-scroll">
                {done.map((task) => (
                  <TaskRow key={task.id} task={task} showDate />
                ))}
              </div>
            </section>
          )}
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          <History area={area} />
          <section>
            <div className="section-head">
              <h2>Metas</h2>
              <span className="n">{activeGoals.length || ''}</span>
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
              {goals.map((goal) => (
                <GoalCard key={goal.id} goal={goal} showArea={false} />
              ))}
              {!goals.length && (
                <button type="button" className="new-card" style={{ minHeight: 120 }} onClick={() => openEditor({ kind: 'goal', areaId: area.id })}>
                  <span>
                    <Flag size={20} />
                    Criar uma meta para {area.name}
                  </span>
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
