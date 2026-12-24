import { useEffect, useState, type MouseEvent } from 'react';
import { Check, Clock, Flag, NotebookText, Pencil, Repeat, X } from 'lucide-react';
import { useStore } from '../store';
import { useAreaStyle } from './ui';
import { dayLabel, isOverdue, relativeDays, startPassed, todayISO } from '../lib/dates';
import { taskXp } from '../../../shared/xp.js';
import type { Task } from '../types';

export function XpPill({ task, late }: { task: Task; late: boolean }) {
  if (task.completed_at) return <span className="xp-pill earned">+{task.xp_awarded} XP</span>;
  if (task.missed_at) return <span className="xp-pill earned">0 XP</span>;
  const full = taskXp(task.effort, false);
  if (late) {
    return (
      <span className="xp-pill late" title="Atrasada: vale metade do XP">
        <s>+{full}</s> +{taskXp(task.effort, true)} XP
      </span>
    );
  }
  return <span className="xp-pill">+{full} XP</span>;
}

export function TaskRow({ task, showDate = false }: { task: Task; showDate?: boolean }) {
  const { areaById, goalById, complete, reopen, miss, openEditor } = useStore();
  const areaStyle = useAreaStyle();
  const [checking, setChecking] = useState(false);
  const today = todayISO();
  const area = task.area_id ? areaById.get(task.area_id) : null;
  const goal = task.goal_id ? goalById.get(task.goal_id) : null;
  const done = !!task.completed_at;
  const missed = !!task.missed_at;
  const late = isOverdue(task, today);

  useEffect(() => {
    if (!task.completed_at) setChecking(false);
  }, [task.completed_at]);

  const toggle = (e: MouseEvent) => {
    e.stopPropagation();
    if (done || missed) return void reopen(task);
    if (checking) return;
    setChecking(true);
    // Lets the check and the "+XP" play before the row moves to the done group.
    setTimeout(() => complete(task), 560);
  };

  return (
    <div
      className={`task${done ? ' done' : ''}${missed ? ' missed' : ''}${checking && !done ? ' leaving' : ''}`}
      style={areaStyle(area)}
      onClick={() => openEditor({ kind: 'task', task })}
    >
      <button
        type="button"
        className={`check${checking ? ' on' : ''}`}
        onClick={toggle}
        aria-label={done || missed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
        aria-pressed={done}
      >
        {missed ? <X size={14} strokeWidth={3} /> : <Check size={14} strokeWidth={3} />}
      </button>
      {checking && !done && <span className="float-xp">+{taskXp(task.effort, late)} XP</span>}

      <div className="task-body">
        <div className="task-title">{task.title}</div>
        <div className="task-meta">
          {area && (
            <span className="tag" style={areaStyle(area)}>
              <i className="dot" />
              {area.name}
            </span>
          )}
          {missed ? (
            <span className="t">Não feita</span>
          ) : late ? (
            <span className="t late">Atrasada · {relativeDays(task.due_date!, today)}</span>
          ) : (
            (task.due_date ? showDate && <span className="t">{dayLabel(task.due_date, today)}</span> : <span className="t">Sem data</span>)
          )}
          {task.due_time && (
            <span className={`t${startPassed(task, today) ? ' passed' : ''}`}>
              <Clock size={12} />
              {task.due_time}
            </span>
          )}
          {task.series_id && <Repeat size={12} aria-label="Repete" />}
          {task.notes && <NotebookText size={12} aria-label="Tem anotações" />}
          {goal && (
            <span className="t goal-ref" title={goal.title}>
              <Flag size={12} />
              <span className="ell">{goal.title}</span>
              <span className="num">
                {goal.done}/{goal.target}
              </span>
            </span>
          )}
        </div>
      </div>

      <div className="task-side">
        <XpPill task={task} late={late} />
        {late && (
          <button
            type="button"
            className="btn btn-ghost btn-sm skip"
            onClick={(e) => {
              e.stopPropagation();
              miss(task);
            }}
          >
            Não fiz
          </button>
        )}
        <button
          type="button"
          className="btn btn-icon edit"
          aria-label="Editar"
          onClick={(e) => {
            e.stopPropagation();
            openEditor({ kind: 'task', task });
          }}
        >
          <Pencil size={15} />
        </button>
      </div>
    </div>
  );
}
