import { randomUUID } from 'node:crypto';
import { db, tx } from './db.js';
import { addDays, endOfDay, isDate, isTime, localDate, weekday } from './time.js';
import { goalBonus, levelInfo, taskXp } from '../shared/xp.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const HISTORY_DAYS = 182;
const MAX_OCCURRENCES = 120;

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    callmebot_key: user.callmebot_key,
    notify_enabled: !!user.notify_enabled,
    notify_lead: user.notify_lead,
    allday_time: user.allday_time,
    created_at: user.created_at,
  };
}

// Everything the app draws, in one answer: the data is one person's, small enough that
// sending it whole after each change is simpler than keeping two copies in step.
export function state(user) {
  const since = localDate(Date.now() - HISTORY_DAYS * 86_400_000);
  const areas = db.prepare('SELECT * FROM areas WHERE user_id = ? ORDER BY position, created_at, id').all(user.id);
  const goals = db
    .prepare(
      `SELECT g.*, (SELECT COUNT(*) FROM tasks t WHERE t.goal_id = g.id AND t.completed_at IS NOT NULL) AS done
       FROM goals g WHERE g.user_id = ? ORDER BY g.completed_at IS NOT NULL, g.created_at DESC`,
    )
    .all(user.id);
  const tasks = db
    .prepare(
      `SELECT id, area_id, goal_id, series_id, title, notes, due_date, due_time, effort, completed_at, missed_at, xp_awarded
       FROM tasks WHERE user_id = ?
         AND ((completed_at IS NULL AND missed_at IS NULL) OR due_date >= ? OR completed_at >= ? OR missed_at >= ?)
       ORDER BY due_date, due_time IS NULL, due_time, id`,
    )
    .all(user.id, since, Date.now() - HISTORY_DAYS * 86_400_000, Date.now() - HISTORY_DAYS * 86_400_000);
  return { user: publicUser(user), areas, goals, tasks, stats: stats(user.id) };
}

function totals(userId) {
  const byArea = new Map();
  const add = (areaId, xp) => byArea.set(areaId ?? 0, (byArea.get(areaId ?? 0) ?? 0) + xp);
  for (const row of db
    .prepare('SELECT area_id, SUM(xp_awarded) xp FROM tasks WHERE user_id = ? GROUP BY area_id')
    .all(userId)) add(row.area_id, row.xp);
  for (const row of db
    .prepare('SELECT area_id, SUM(bonus_xp) xp FROM goals WHERE user_id = ? AND completed_at IS NOT NULL GROUP BY area_id')
    .all(userId)) add(row.area_id, row.xp);
  let xp = 0;
  for (const value of byArea.values()) xp += value;
  return { xp, byArea };
}

export function stats(userId) {
  const { xp, byArea } = totals(userId);
  const daily = {};
  const days = new Set();
  const completions = db
    .prepare('SELECT completed_at, xp_awarded, due_date FROM tasks WHERE user_id = ? AND completed_at IS NOT NULL')
    .all(userId);
  let onTime = 0;
  for (const row of completions) {
    const day = localDate(row.completed_at);
    days.add(day);
    daily[day] = (daily[day] ?? 0) + row.xp_awarded;
    if (!row.due_date || row.completed_at < endOfDay(row.due_date)) onTime++;
  }
  for (const row of db
    .prepare('SELECT completed_at, bonus_xp FROM goals WHERE user_id = ? AND completed_at IS NOT NULL')
    .all(userId)) {
    const day = localDate(row.completed_at);
    daily[day] = (daily[day] ?? 0) + row.bonus_xp;
  }

  // The streak survives until the end of today: not having done anything yet this morning
  // does not break yesterday's run.
  const today = localDate();
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  let best = 0;
  let run = 0;
  let previous = null;
  for (const day of [...days].sort()) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }

  const areaXp = {};
  for (const [areaId, value] of byArea) if (areaId) areaXp[areaId] = value;
  const goalsDone = db.prepare('SELECT COUNT(*) n FROM goals WHERE user_id = ? AND completed_at IS NOT NULL').get(userId).n;
  return {
    ...levelInfo(xp),
    areaXp,
    streak,
    bestStreak: best,
    done: completions.length,
    onTime,
    goalsDone,
    daily,
  };
}

/* ---------- validation ---------- */

function text(value, field, max = 120, required = true) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean && required) throw new HttpError(400, `Informe ${field}.`);
  if (clean.length > max) throw new HttpError(400, `${field} pode ter até ${max} caracteres.`);
  return clean || null;
}

function ownArea(userId, areaId) {
  if (areaId == null || areaId === '') return null;
  const row = db.prepare('SELECT id FROM areas WHERE id = ? AND user_id = ?').get(Number(areaId), userId);
  if (!row) throw new HttpError(400, 'Área não encontrada.');
  return row.id;
}

function ownGoal(userId, goalId) {
  if (goalId == null || goalId === '') return null;
  const row = db.prepare('SELECT id, area_id FROM goals WHERE id = ? AND user_id = ?').get(Number(goalId), userId);
  if (!row) throw new HttpError(400, 'Meta não encontrada.');
  return row;
}

function find(table, userId, id) {
  const row = db.prepare(`SELECT * FROM ${table} WHERE id = ? AND user_id = ?`).get(Number(id), userId);
  if (!row) throw new HttpError(404, 'Não encontrado.');
  return row;
}

/* ---------- areas ---------- */

const COLOR = /^#[0-9a-f]{6}$/i;

export function saveArea(userId, body, id) {
  const name = text(body.name, 'o nome da área', 40);
  const color = COLOR.test(body.color ?? '') ? body.color : '#3e9b6f';
  const icon = text(body.icon, 'o ícone', 30, false) ?? 'target';
  if (id) {
    find('areas', userId, id);
    db.prepare('UPDATE areas SET name = ?, color = ?, icon = ? WHERE id = ?').run(name, color, icon, Number(id));
    return;
  }
  const next = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM areas WHERE user_id = ?').get(userId).n;
  db.prepare('INSERT INTO areas (user_id, name, color, icon, position, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    userId, name, color, icon, next, Date.now(),
  );
}

export function reorderAreas(userId, ids) {
  if (!Array.isArray(ids)) throw new HttpError(400, 'Ordem inválida.');
  const own = db.prepare('SELECT id FROM areas WHERE user_id = ? ORDER BY position, created_at, id').all(userId).map((row) => row.id);
  const wanted = ids.map(Number).filter((id) => own.includes(id));
  // Anything the request forgot keeps its place at the end, so a stale list cannot lose areas.
  const order = [...new Set([...wanted, ...own])];
  const set = db.prepare('UPDATE areas SET position = ? WHERE id = ?');
  tx(() => order.forEach((id, index) => set.run(index, id)));
}

export function deleteArea(userId, id) {
  find('areas', userId, id);
  db.prepare('DELETE FROM areas WHERE id = ?').run(Number(id));
}

/* ---------- goals ---------- */

// Re-reads a goal's progress after anything that could move it. Answers true when this
// call is the one that completed it, so the caller can celebrate exactly once.
function syncGoal(goalId) {
  if (!goalId) return false;
  const goal = db.prepare('SELECT * FROM goals WHERE id = ?').get(goalId);
  if (!goal) return false;
  const done = db.prepare('SELECT COUNT(*) n FROM tasks WHERE goal_id = ? AND completed_at IS NOT NULL').get(goalId).n;
  if (done >= goal.target && !goal.completed_at) {
    db.prepare('UPDATE goals SET completed_at = ? WHERE id = ?').run(Date.now(), goalId);
    return true;
  }
  if (done < goal.target && goal.completed_at) {
    db.prepare('UPDATE goals SET completed_at = NULL WHERE id = ?').run(goalId);
  }
  return false;
}

export function saveGoal(userId, body, id) {
  const title = text(body.title, 'o título da meta', 80);
  const target = Math.round(Number(body.target));
  if (!Number.isFinite(target) || target < 1 || target > 1000) throw new HttpError(400, 'A meta precisa de 1 a 1000 atividades.');
  const deadline = body.deadline ? body.deadline : null;
  if (deadline && !isDate(deadline)) throw new HttpError(400, 'Prazo inválido.');
  const areaId = ownArea(userId, body.area_id);
  tx(() => {
    if (id) {
      find('goals', userId, id);
      db.prepare('UPDATE goals SET title = ?, target = ?, deadline = ?, area_id = ?, bonus_xp = ? WHERE id = ?').run(
        title, target, deadline, areaId, goalBonus(target), Number(id),
      );
      syncGoal(Number(id));
      return;
    }
    db.prepare(
      'INSERT INTO goals (user_id, area_id, title, target, deadline, bonus_xp, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(userId, areaId, title, target, deadline, goalBonus(target), Date.now());
  });
}

export function deleteGoal(userId, id) {
  find('goals', userId, id);
  db.prepare('DELETE FROM goals WHERE id = ?').run(Number(id));
}

/* ---------- tasks ---------- */

function taskFields(userId, body) {
  const title = text(body.title, 'o nome da atividade', 120);
  const notes = text(body.notes, 'as anotações', 1000, false);
  // No date is allowed: the task then waits outside the agenda, with no alert and no late penalty.
  const dueDate = body.due_date ? body.due_date : null;
  if (dueDate && !isDate(dueDate)) throw new HttpError(400, 'Data inválida.');
  const dueTime = dueDate && body.due_time ? body.due_time : null;
  if (dueTime && !isTime(dueTime)) throw new HttpError(400, 'Horário inválido.');
  const effort = [1, 2, 3].includes(Number(body.effort)) ? Number(body.effort) : 2;
  const goal = ownGoal(userId, body.goal_id);
  // A task counted toward a goal belongs to the goal's area, whatever the form said.
  const areaId = goal?.area_id ?? ownArea(userId, body.area_id);
  return { title, notes, due_date: dueDate, due_time: dueTime, effort, goal_id: goal?.id ?? null, area_id: areaId };
}

function occurrences(start, repeat) {
  if (!start || !repeat || !repeat.kind || repeat.kind === 'none') return [start];
  if (!isDate(repeat.until) || repeat.until < start) throw new HttpError(400, 'Informe até quando repetir.');
  const days =
    repeat.kind === 'daily' ? [0, 1, 2, 3, 4, 5, 6]
    : repeat.kind === 'weekdays' ? [1, 2, 3, 4, 5]
    : (repeat.days ?? []).map(Number).filter((d) => d >= 0 && d <= 6);
  if (!days.length) throw new HttpError(400, 'Escolha ao menos um dia da semana.');
  const dates = [];
  for (let day = start; day <= repeat.until; day = addDays(day, 1)) {
    if (days.includes(weekday(day))) dates.push(day);
    if (dates.length > MAX_OCCURRENCES) throw new HttpError(400, `Uma repetição pode gerar até ${MAX_OCCURRENCES} atividades.`);
  }
  if (!dates.length) throw new HttpError(400, 'Nenhum dia do período bate com a repetição escolhida.');
  return dates;
}

export function createTask(userId, body) {
  const fields = taskFields(userId, body);
  const dates = occurrences(fields.due_date, body.repeat);
  const series = dates.length > 1 ? randomUUID() : null;
  const insert = db.prepare(
    `INSERT INTO tasks (user_id, area_id, goal_id, series_id, title, notes, due_date, due_time, effort, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  tx(() => {
    for (const date of dates) {
      insert.run(userId, fields.area_id, fields.goal_id, series, fields.title, fields.notes, date, fields.due_time, fields.effort, Date.now());
    }
  });
  return dates.length;
}

export function updateTask(userId, id, body) {
  const task = find('tasks', userId, id);
  const fields = taskFields(userId, { ...task, ...body });
  const moved = fields.due_date !== task.due_date || fields.due_time !== task.due_time;
  const xp = task.completed_at ? taskXp(fields.effort, !!fields.due_date && task.completed_at >= endOfDay(fields.due_date)) : 0;
  tx(() => {
    db.prepare(
      `UPDATE tasks SET title = ?, notes = ?, due_date = ?, due_time = ?, effort = ?, goal_id = ?, area_id = ?,
       xp_awarded = ?, notified_at = CASE WHEN ? THEN NULL ELSE notified_at END WHERE id = ?`,
    ).run(fields.title, fields.notes, fields.due_date, fields.due_time, fields.effort, fields.goal_id, fields.area_id, xp, moved ? 1 : 0, task.id);
    syncGoal(task.goal_id);
    syncGoal(fields.goal_id);
  });
}

export function deleteTask(userId, id, scope) {
  const task = find('tasks', userId, id);
  tx(() => {
    if (scope === 'following' && task.series_id) {
      db.prepare(
        'DELETE FROM tasks WHERE series_id = ? AND user_id = ? AND due_date >= ? AND completed_at IS NULL AND missed_at IS NULL',
      ).run(
        task.series_id, userId, task.due_date,
      );
    }
    db.prepare('DELETE FROM tasks WHERE id = ?').run(task.id);
    syncGoal(task.goal_id);
  });
}

// Completing answers what changed, so the page can say "+25 XP", "nível 4" or "meta batida"
// from the server's numbers instead of guessing them.
export function setDone(userId, id, done) {
  const task = find('tasks', userId, id);
  // Reopening also undoes "não fiz", so only an already open task has nothing to reopen.
  if (done ? task.completed_at : !task.completed_at && !task.missed_at) return { gained: 0 };
  const before = totals(userId);
  let goalCompleted = null;
  tx(() => {
    if (done) {
      const now = Date.now();
      const xp = taskXp(task.effort, !!task.due_date && now >= endOfDay(task.due_date));
      db.prepare('UPDATE tasks SET completed_at = ?, missed_at = NULL, xp_awarded = ? WHERE id = ?').run(now, xp, task.id);
    } else {
      db.prepare('UPDATE tasks SET completed_at = NULL, missed_at = NULL, xp_awarded = 0 WHERE id = ?').run(task.id);
    }
    if (syncGoal(task.goal_id)) goalCompleted = db.prepare('SELECT * FROM goals WHERE id = ?').get(task.goal_id);
  });
  const after = totals(userId);
  const areaKey = task.area_id ?? 0;
  return {
    gained: after.xp - before.xp,
    level: { from: levelInfo(before.xp).level, to: levelInfo(after.xp).level },
    area: task.area_id
      ? {
          id: task.area_id,
          from: levelInfo(before.byArea.get(areaKey) ?? 0).level,
          to: levelInfo(after.byArea.get(areaKey) ?? 0).level,
        }
      : null,
    goal: goalCompleted,
  };
}

// "Não fiz": closes the task without XP. It leaves the late list and stops alerting, but stays
// on record, and reopening or completing it later clears the mark.
export function setMissed(userId, id) {
  const task = find('tasks', userId, id);
  if (task.missed_at) return;
  tx(() => {
    db.prepare('UPDATE tasks SET missed_at = ?, completed_at = NULL, xp_awarded = 0 WHERE id = ?').run(Date.now(), task.id);
    syncGoal(task.goal_id);
  });
}
