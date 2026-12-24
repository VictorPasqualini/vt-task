import type { Task } from '../types';

const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const WD_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MON = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MON_LONG = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

export const WEEKDAY_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export const WEEKDAY_SHORT = WD;

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO() {
  return toISO(new Date());
}

export function parseISO(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, days: number) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function diffDays(from: string, to: string) {
  return Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / 86_400_000);
}

export function weekdayOf(iso: string) {
  return parseISO(iso).getDay();
}

export function nowHM() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "Hoje", "Amanhã", "Ontem", or "sex, 24 out" (with the year when it isn't this one). */
export function dayLabel(iso: string, today = todayISO()) {
  const diff = diffDays(today, iso);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  if (diff === -1) return 'Ontem';
  return shortDate(iso, today);
}

export function shortDate(iso: string, today = todayISO()) {
  const d = parseISO(iso);
  const year = iso.slice(0, 4) !== today.slice(0, 4) ? ` ${d.getFullYear()}` : '';
  return `${WD[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}${year}`;
}

export function compactDate(iso: string) {
  const d = parseISO(iso);
  return `${d.getDate()} ${MON[d.getMonth()]}`;
}

export function longDate(iso: string) {
  const d = parseISO(iso);
  return `${WD_LONG[d.getDay()]}, ${d.getDate()} de ${MON_LONG[d.getMonth()]}`;
}

export function monthYear(ms: number) {
  const d = new Date(ms);
  return `${MON_LONG[d.getMonth()]} de ${d.getFullYear()}`;
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Neither completed nor closed as "não fiz". */
export function isOpen(task: Task) {
  return !task.completed_at && !task.missed_at;
}

export function isOverdue(task: Task, today = todayISO()) {
  return isOpen(task) && !!task.due_date && task.due_date < today;
}

/** Today's timed task whose start has gone by: not late yet, but worth a nudge. */
export function startPassed(task: Task, today = todayISO(), now = nowHM()) {
  return isOpen(task) && task.due_date === today && !!task.due_time && task.due_time < now;
}

export function minusMinutes(time: string, minutes: number) {
  const [h, m] = time.split(':').map(Number);
  const total = (h * 60 + m - minutes + 1440) % 1440;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

export function relativeDays(iso: string, today = todayISO()) {
  const diff = diffDays(today, iso);
  if (diff === 0) return 'vence hoje';
  if (diff === 1) return 'vence amanhã';
  if (diff > 1) return `faltam ${diff} dias`;
  if (diff === -1) return 'venceu ontem';
  return `venceu há ${-diff} dias`;
}
