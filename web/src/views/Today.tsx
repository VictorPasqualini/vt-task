import { Fragment, useState } from 'react';
import { ChevronDown, PartyPopper, Sun } from 'lucide-react';
import { useStore } from '../store';
import { Bar, Empty, firstName } from '../components/ui';
import { TaskRow } from '../components/TaskRow';
import { QuickAdd } from '../components/QuickAdd';
import { AreasPanel, PlayerCard, WeekPanel } from '../components/Player';
import { GoalsPanel } from '../components/GoalCard';
import { addDays, compactDate, dayLabel, greeting, isOpen, longDate, todayISO, toISO } from '../lib/dates';
import { taskXp } from '../../../shared/xp.js';
import type { Task } from '../types';

export const byWhen = (a: Task, b: Task) =>
  (a.due_date ?? '9').localeCompare(b.due_date ?? '9') || (a.due_time ?? '99').localeCompare(b.due_time ?? '99') || a.id - b.id;

export function groupByDay(tasks: Task[]) {
  const groups = new Map<string, Task[]>();
  for (const task of tasks) {
    const day = task.due_date ?? '';
    groups.set(day, [...(groups.get(day) ?? []), task]);
  }
  return [...groups.entries()];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function Today() {
  const { data } = useStore();
  const [showDone, setShowDone] = useState(false);
  const today = todayISO();
  const weekEnd = addDays(today, 7);

  const pending = data.tasks.filter(isOpen).sort(byWhen);
  const overdue = pending.filter((t) => t.due_date && t.due_date < today);
  const undated = pending.filter((t) => !t.due_date);
  const todayPending = pending.filter((t) => t.due_date === today);
  const upcoming = pending.filter((t) => t.due_date && t.due_date > today && t.due_date <= weekEnd);
  const doneToday = data.tasks
    .filter((t) => t.completed_at && (t.due_date === today || toISO(new Date(t.completed_at)) === today))
    .sort((a, b) => (b.completed_at ?? 0) - (a.completed_at ?? 0));
  const totalToday = todayPending.length + doneToday.filter((t) => t.due_date === today).length;
  const doneTodayCount = totalToday - todayPending.length;
  const xpOnTable = todayPending.reduce((sum, t) => sum + taskXp(t.effort, false), 0);
  const xpToday = data.stats.daily[today] ?? 0;

  let summary;
  if (todayPending.length) {
    summary = (
      <>
        {plural(todayPending.length, 'atividade', 'atividades')} para hoje, valendo <b className="num">+{xpOnTable} XP</b>.
      </>
    );
  } else if (doneTodayCount) {
    summary = (
      <>
        Tudo feito por hoje. Você ganhou <b className="num">{xpToday} XP</b>.
      </>
    );
  } else {
    summary = <>Nada marcado para hoje.</>;
  }

  return (
    <div className="page page-today">
      <div>
        <header className="hello">
          <div className="eyebrow">{longDate(today)}</div>
          <h1>
            {greeting()}, <em>{firstName(data.user.name)}</em>.
          </h1>
          <p>
            {summary}
            {overdue.length > 0 && (
              <>
                {' '}
                <span className="late">{plural(overdue.length, 'atrasada', 'atrasadas')}</span> esperando você.
              </>
            )}
          </p>
        </header>

        <QuickAdd />

        {overdue.length > 0 && (
          <section className="section">
            <div className="section-head late">
              <h2>Atrasadas</h2>
              <span className="n">{overdue.length}</span>
              <span className="progress-mini">valem metade do XP</span>
            </div>
            <div className="list list-scroll">
              {overdue.map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </div>
          </section>
        )}

        <section className="section">
          <div className="section-head">
            <h2>Hoje</h2>
            <span className="n">{totalToday || ''}</span>
            {totalToday > 0 && (
              <span className="progress-mini">
                <span className="num">
                  {doneTodayCount}/{totalToday}
                </span>
                <Bar value={doneTodayCount / totalToday} style={{ width: 80 }} />
              </span>
            )}
          </div>
          <div className="list list-scroll">
            {todayPending.map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}
            {!todayPending.length &&
              (doneToday.length ? (
                <Empty icon={<PartyPopper size={22} />} title="Dia concluído" text="Você fechou tudo o que tinha para hoje. Amanhã tem mais." />
              ) : (
                <Empty
                  icon={<Sun size={22} />}
                  title="Dia livre"
                  text={'Escreva acima, por exemplo "19h Academia - treino A", e aperte Enter.'}
                />
              ))}
            {doneToday.length > 0 && (
              <>
                <button type="button" className="done-toggle" aria-expanded={showDone} onClick={() => setShowDone((s) => !s)}>
                  <ChevronDown size={15} />
                  {plural(doneToday.length, 'concluída', 'concluídas')} hoje
                  <span className="xp-pill earned" style={{ marginLeft: 'auto' }}>
                    +{xpToday} XP
                  </span>
                </button>
                {showDone && doneToday.map((task) => <TaskRow key={task.id} task={task} />)}
              </>
            )}
          </div>
        </section>

        {undated.length > 0 && (
          <section className="section">
            <div className="section-head">
              <h2>Sem data</h2>
              <span className="n">{undated.length}</span>
              <span className="progress-mini">fora da agenda até ganhar uma data</span>
            </div>
            <div className="list list-scroll">
              {undated.map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </div>
          </section>
        )}

        {upcoming.length > 0 && (
          <section className="section">
            <div className="section-head">
              <h2>Próximos 7 dias</h2>
              <span className="n">{upcoming.length}</span>
              <a href="#/agenda" className="progress-mini">
                Ver agenda
              </a>
            </div>
            <div className="list list-scroll">
              {groupByDay(upcoming).map(([day, tasks]) => (
                <Fragment key={day}>
                  <div className="day-label">
                    {dayLabel(day, today)}
                    {dayLabel(day, today) === 'Amanhã' && <span>{compactDate(day)}</span>}
                  </div>
                  {tasks.map((task) => (
                    <TaskRow key={task.id} task={task} />
                  ))}
                </Fragment>
              ))}
            </div>
          </section>
        )}
      </div>

      <aside className="rail">
        <PlayerCard />
        <WeekPanel />
        <AreasPanel />
        <GoalsPanel />
      </aside>
    </div>
  );
}
