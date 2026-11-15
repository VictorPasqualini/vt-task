import { db } from './db.js';
import { addDays, at, endOfDay, localDate } from './time.js';
import { sendWhatsApp } from './whatsapp.js';
import { taskXp } from '../shared/xp.js';

const TICK_MS = 30_000;
// A reminder for something that started a while ago is noise; past this, skip it quietly.
const GRACE_MS = 5 * 60_000;

let running = false;

function label(task) {
  return task.area_name ? `${task.area_name} — ${task.title}` : task.title;
}

function due(now) {
  const today = localDate(now);
  const rows = db
    .prepare(
      `SELECT t.*, a.name AS area_name, u.phone, u.callmebot_key, u.notify_lead, u.allday_time
       FROM tasks t
       JOIN users u ON u.id = t.user_id
       LEFT JOIN areas a ON a.id = t.area_id
       WHERE t.completed_at IS NULL AND t.missed_at IS NULL AND t.notified_at IS NULL
         AND t.due_date BETWEEN ? AND ?
         AND u.notify_enabled = 1 AND u.phone IS NOT NULL AND u.callmebot_key IS NOT NULL`,
    )
    .all(addDays(today, -1), addDays(today, 1));

  const timed = [];
  const allDay = new Map();
  for (const task of rows) {
    if (task.due_time) {
      const start = at(task.due_date, task.due_time);
      if (now >= start - task.notify_lead * 60_000 && now < start + GRACE_MS) timed.push({ task, start });
    } else if (task.allday_time) {
      const remind = at(task.due_date, task.allday_time);
      if (now >= remind && now < endOfDay(task.due_date)) {
        if (!allDay.has(task.user_id)) allDay.set(task.user_id, []);
        allDay.get(task.user_id).push(task);
      }
    }
  }
  return { timed, allDay };
}

function timedMessage({ task, start }, now) {
  const minutes = Math.round((start - now) / 60_000);
  const when = minutes > 0 ? `começa em ${minutes} min` : 'começa agora';
  return `⏰ *${label(task)}* ${when} (${task.due_time}).\nConclua hoje para ganhar +${taskXp(task.effort, false)} XP.`;
}

function allDayMessage(tasks) {
  if (tasks.length === 1) {
    return `📌 Hoje: *${label(tasks[0])}*.\nConclua até o fim do dia para ganhar +${taskXp(tasks[0].effort, false)} XP.`;
  }
  const xp = tasks.reduce((sum, t) => sum + taskXp(t.effort, false), 0);
  return `📌 Hoje você tem ${tasks.length} atividades:\n${tasks.map((t) => `• ${label(t)}`).join('\n')}\nVale até +${xp} XP.`;
}

async function deliver(ids, user, text) {
  const mark = db.prepare('UPDATE tasks SET notified_at = ? WHERE id = ?');
  try {
    await sendWhatsApp({ phone: user.phone, apikey: user.callmebot_key }, text);
    for (const id of ids) mark.run(Date.now(), id);
    console.log(`[whatsapp] enviado para ${user.phone}: ${text.split('\n')[0]}`);
  } catch (error) {
    // Left unmarked, so the next tick tries again while the window is still open.
    console.error(`[whatsapp] falhou para ${user.phone}: ${error.message}`);
  }
}

async function tick() {
  if (running) return;
  running = true;
  try {
    const now = Date.now();
    const { timed, allDay } = due(now);
    // One at a time: CallMeBot throttles a number that receives a burst.
    for (const item of timed) await deliver([item.task.id], item.task, timedMessage(item, now));
    for (const tasks of allDay.values()) await deliver(tasks.map((t) => t.id), tasks[0], allDayMessage(tasks));
  } catch (error) {
    console.error('[whatsapp] erro no agendador:', error);
  } finally {
    running = false;
  }
}

export function startScheduler() {
  tick();
  setInterval(tick, TICK_MS).unref();
}
