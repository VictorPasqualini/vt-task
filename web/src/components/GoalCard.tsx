import { CalendarClock, Check, Pencil, Plus, Trophy } from 'lucide-react';
import { useStore } from '../store';
import { Bar, useAreaStyle } from './ui';
import { AreaIcon } from '../lib/icons';
import { diffDays, relativeDays, shortDate, todayISO, toISO } from '../lib/dates';
import type { Goal } from '../types';

function Deadline({ goal }: { goal: Goal }) {
  if (!goal.deadline || goal.completed_at) return null;
  const today = todayISO();
  const left = diffDays(today, goal.deadline);
  const tone = left < 0 ? ' past' : left <= 7 ? ' near' : '';
  const text = left < 0 ? `Prazo ${relativeDays(goal.deadline, today)}` : `até ${shortDate(goal.deadline, today)}`;
  return (
    <span className={`tag deadline${tone}`} title={`Prazo: ${shortDate(goal.deadline, today)}`}>
      <CalendarClock size={13} />
      {text}
    </span>
  );
}

export function GoalCard({ goal, showArea = true }: { goal: Goal; showArea?: boolean }) {
  const { areaById, openEditor } = useStore();
  const areaStyle = useAreaStyle();
  const area = goal.area_id ? areaById.get(goal.area_id) : null;
  const done = !!goal.completed_at;
  const progress = Math.min(1, goal.done / goal.target);

  return (
    <article className={`goal${done ? ' complete' : ''}`} style={areaStyle(area)}>
      <div className="goal-top">
        <span className="icon-tile">{area ? <AreaIcon name={area.icon} size={16} /> : <Trophy size={16} />}</span>
        <div style={{ minWidth: 0 }}>
          <h3>{goal.title}</h3>
          <div className="meta">
            {showArea && area && (
              <span className="tag">
                <i className="dot" />
                {area.name}
              </span>
            )}
            <Deadline goal={goal} />
            {done && (
              <span className="tag">
                <Check size={13} />
                concluída em {shortDate(toISO(new Date(goal.completed_at!)))}
              </span>
            )}
          </div>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-icon" aria-label="Editar meta" onClick={() => openEditor({ kind: 'goal', goal })}>
            <Pencil size={15} />
          </button>
        </div>
      </div>
      <div>
        <div className="goal-progress">
          <b>
            {Math.min(goal.done, goal.target)}
            <small>/{goal.target}</small>
          </b>
          <span>{Math.round(progress * 100)}%</span>
        </div>
        <Bar value={progress} />
      </div>
      <div className="goal-foot">
        {done ? (
          <span className="stamp">
            <Trophy size={13} />+{goal.bonus_xp} XP ganhos
          </span>
        ) : (
          <span className="xp-pill" title="Bônus ao concluir a meta">
            +{goal.bonus_xp} XP de bônus
          </span>
        )}
        {!done && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => openEditor({ kind: 'task', draft: { goal_id: goal.id, area_id: goal.area_id } })}
          >
            <Plus size={14} />
            Atividade
          </button>
        )}
      </div>
    </article>
  );
}

/** Compact list for the Today rail: the goals closest to the finish line. */
export function GoalsPanel() {
  const { data, areaById } = useStore();
  const areaStyle = useAreaStyle();
  const active = data.goals
    .filter((g) => !g.completed_at)
    .sort((a, b) => b.done / b.target - a.done / a.target)
    .slice(0, 3);
  if (!active.length) return null;
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Metas</h3>
        <a href="#/metas">Ver todas</a>
      </div>
      {active.map((goal) => {
        const area = goal.area_id ? areaById.get(goal.area_id) : null;
        return (
          <a key={goal.id} href="#/metas" className="area-line" style={areaStyle(area)}>
            <span className="icon-tile" style={{ width: 30, height: 30, borderRadius: 8 }}>
              {area ? <AreaIcon name={area.icon} size={15} /> : <Trophy size={15} />}
            </span>
            <span>
              <span className="row">
                <b>{goal.title}</b>
                <span>
                  {goal.done}/{goal.target}
                </span>
              </span>
              <Bar value={goal.done / goal.target} />
            </span>
          </a>
        );
      })}
    </section>
  );
}
