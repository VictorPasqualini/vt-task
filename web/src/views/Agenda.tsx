import { Fragment, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useStore } from '../store';
import { Empty, Seg, useAreaStyle } from '../components/ui';
import { TaskRow } from '../components/TaskRow';
import { weekDays } from '../components/Player';
import { addDays, dayLabel, isOpen, longDate, parseISO, shortDate, todayISO, WEEKDAY_SHORT, weekdayOf } from '../lib/dates';
import { byWhen, groupByDay } from './Today';

type Status = 'pending' | 'done' | 'all';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function weekTitle(days: string[]) {
  const title = weekRange(days);
  return title[0].toUpperCase() + title.slice(1);
}

function weekRange(days: string[]) {
  const first = parseISO(days[0]);
  const last = parseISO(days[6]);
  const month = (d: Date) => MONTHS[d.getMonth()];
  if (first.getMonth() === last.getMonth()) return `${month(first)} de ${first.getFullYear()}`;
  if (first.getFullYear() === last.getFullYear()) return `${month(first)} – ${month(last)} de ${last.getFullYear()}`;
  return `${month(first)} de ${first.getFullYear()} – ${month(last)} de ${last.getFullYear()}`;
}

export function Agenda() {
  const { data, areaById, openEditor } = useStore();
  const areaStyle = useAreaStyle();
  const today = todayISO();
  const [weekStart, setWeekStart] = useState(() => weekDays(today)[0]);
  const [day, setDay] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('pending');
  const [area, setArea] = useState<number | null>(null);
  const days = weekDays(weekStart);

  // Tasks without a date wait in Hoje and in their area; they have no place on a calendar.
  const inStatus = data.tasks.filter(
    (t) => t.due_date && (status === 'all' ? true : status === 'done' ? !!t.completed_at : isOpen(t)),
  );
  const inArea = inStatus.filter((t) => area === null || t.area_id === area);
  const shown = inArea.filter((t) => !day || t.due_date === day).sort(byWhen);
  if (status === 'done') shown.reverse();

  const dotsFor = (d: string) =>
    data.tasks
      .filter((t) => t.due_date === d && isOpen(t) && (area === null || t.area_id === area))
      .slice(0, 4)
      .map((t) => areaById.get(t.area_id ?? -1));

  const moveWeek = (weeks: number) => {
    setWeekStart((w) => addDays(w, weeks * 7));
    setDay(null);
  };

  return (
    <div className="page-narrow">
      <header className="page-head">
        <div>
          <h1>Agenda</h1>
          <p>{weekTitle(days)}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {(weekStart !== weekDays(today)[0] || day) && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setWeekStart(weekDays(today)[0]);
                setDay(null);
              }}
            >
              Hoje
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => openEditor({ kind: 'task', draft: { due_date: day ?? today, area_id: area } })}>
            <Plus size={16} />
            Nova atividade
          </button>
        </div>
      </header>

      <div className="strip">
        <button type="button" className="btn btn-icon" onClick={() => moveWeek(-1)} aria-label="Semana anterior">
          <ChevronLeft size={18} />
        </button>
        {days.map((d) => (
          <button
            key={d}
            type="button"
            className={`day${d === today ? ' today' : ''}`}
            aria-pressed={day === d}
            aria-label={longDate(d)}
            onClick={() => setDay((current) => (current === d ? null : d))}
          >
            <span className="w">{WEEKDAY_SHORT[weekdayOf(d)]}</span>
            <span className="n">{parseISO(d).getDate()}</span>
            <span className="dots">
              {dotsFor(d).map((a, i) => (
                <i key={i} style={areaStyle(a)} />
              ))}
            </span>
          </button>
        ))}
        <button type="button" className="btn btn-icon" onClick={() => moveWeek(1)} aria-label="Próxima semana">
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="filters">
        <Seg<Status>
          value={status}
          onChange={setStatus}
          options={[
            { value: 'pending', label: 'Pendentes' },
            { value: 'done', label: 'Concluídas' },
            { value: 'all', label: 'Todas' },
          ]}
        />
        {data.areas.length > 1 && (
          <div className="chips">
            <button type="button" className="chip chip-plain" aria-pressed={area === null} onClick={() => setArea(null)}>
              Todas as áreas
            </button>
            {data.areas.map((a) => (
              <button
                key={a.id}
                type="button"
                className="chip"
                style={areaStyle(a)}
                aria-pressed={area === a.id}
                onClick={() => setArea((cur) => (cur === a.id ? null : a.id))}
              >
                <i className="dot" />
                {a.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {shown.length ? (
        <div className="list">
          {groupByDay(shown).map(([d, tasks]) => (
            <Fragment key={d}>
              <div className="day-label">
                {dayLabel(d, today)}
                {['Hoje', 'Amanhã', 'Ontem'].includes(dayLabel(d, today)) && <span>{shortDate(d, today)}</span>}
                {d < today && tasks.some(isOpen) && (
                  <span style={{ color: 'var(--danger)', marginLeft: 'auto' }}>atrasada{tasks.length > 1 ? 's' : ''}</span>
                )}
              </div>
              {tasks.map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </Fragment>
          ))}
        </div>
      ) : (
        <div className="list">
          <Empty
            icon={<CalendarCheck size={22} />}
            title={day ? `Nada em ${dayLabel(day, today).toLowerCase()}` : status === 'done' ? 'Nada concluído ainda' : 'Nada pendente'}
            text={
              day
                ? 'Toque em outro dia ou adicione uma atividade para este.'
                : status === 'done'
                  ? 'As atividades que você concluir aparecem aqui.'
                  : 'Você está em dia. Que tal planejar a semana?'
            }
            action={
              status !== 'done' && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => openEditor({ kind: 'task', draft: { due_date: day ?? today, area_id: area } })}
                >
                  <Plus size={16} />
                  Adicionar
                </button>
              )
            }
          />
        </div>
      )}
    </div>
  );
}
