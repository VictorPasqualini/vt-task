import type { Area } from '../types';
import { addDays, diffDays, toISO, todayISO, weekdayOf } from './dates';

export interface Parsed {
  title: string;
  due_date: string;
  due_time: string | null;
  area_id: number | null;
  /** Which parts were read from the text, so the preview only shows what was understood. */
  found: { date: boolean; time: boolean; area: boolean };
  /** "sem data" typed: keep the task out of the agenda. */
  no_date: boolean;
}

// Letters include accents here: "\b" would split "amanhã" before the "ã".
const L = '[\\p{L}\\d]';
const word = (body: string) => new RegExp(`(?<!${L})(?:${body})(?!${L})`, 'iu');

const WEEKDAYS: [RegExp, number][] = [
  [word('domingo'), 0],
  [word('segunda(?:-feira)?'), 1],
  [word('ter[çc]a(?:-feira)?'), 2],
  [word('quarta(?:-feira)?'), 3],
  [word('quinta(?:-feira)?'), 4],
  [word('sexta(?:-feira)?'), 5],
  [word('s[áa]bado'), 6],
];

export function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function takeDate(text: string, today: string): [string, string] | null {
  const numeric = text.match(word('(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2}|\\d{4}))?'));
  if (numeric) {
    const [match, d, m, y] = numeric;
    let year = y ? Number(y.length === 2 ? `20${y}` : y) : Number(today.slice(0, 4));
    const candidate = new Date(year, Number(m) - 1, Number(d));
    if (candidate.getMonth() !== Number(m) - 1) return null;
    // "05/01" typed in October means next January, but "10/10" still means last week.
    if (!y && diffDays(today, toISO(candidate)) < -60) candidate.setFullYear(++year);
    return [toISO(candidate), match];
  }
  const relative: [RegExp, number][] = [
    [word('depois de amanh[ãa]'), 2],
    [word('amanh[ãa]'), 1],
    [word('hoje'), 0],
    [word('ontem'), -1],
  ];
  for (const [regex, offset] of relative) {
    const hit = text.match(regex);
    if (hit) return [addDays(today, offset), hit[0]];
  }
  for (const [regex, day] of WEEKDAYS) {
    const hit = text.match(regex);
    if (hit) return [addDays(today, (day - weekdayOf(today) + 7) % 7), hit[0]];
  }
  return null;
}

function takeTime(text: string): [string, string] | null {
  const hit = text.match(word('(?:[àa]s\\s+)?([01]?\\d|2[0-3])(?::([0-5]\\d)|h([0-5]\\d)?)'));
  if (!hit) return null;
  const minutes = hit[2] ?? hit[3] ?? '00';
  return [`${hit[1].padStart(2, '0')}:${minutes}`, hit[0]];
}

function takeArea(text: string, areas: Area[]): [Area, string] | null {
  const sorted = [...areas].sort((a, b) => b.name.length - a.name.length);
  const tag = text.match(/#([\p{L}\d-]+)/u);
  if (tag) {
    const wanted = normalize(tag[1]);
    const area = sorted.find((a) => normalize(a.name).replace(/\s+/g, '-').startsWith(wanted));
    if (area) return [area, text.replace(tag[0], ' ')];
  }
  const head = normalize(text);
  for (const area of sorted) {
    const name = normalize(area.name);
    if (head === name) return [area, area.name];
    if (head.startsWith(`${name} `) || head.startsWith(`${name}-`) || head.startsWith(`${name}:`)) {
      return [area, text.trim().slice(area.name.length)];
    }
  }
  return null;
}

const tidy = (text: string) => text.replace(/\s{2,}/g, ' ').replace(/^[\s\-–—:,·|]+|[\s\-–—:,·|]+$/g, '').trim();

/**
 * Reads the quick-add line: "18/10/2026 - Inglês - Speed", "amanhã 7h Academia treino A",
 * "sexta 19:30 #ingles conversação". Whatever it cannot place stays in the title.
 */
export function parseQuick(input: string, areas: Area[], today = todayISO()): Parsed {
  let rest = input;
  const noDate = word('sem data').exec(rest);
  if (noDate) rest = rest.replace(noDate[0], ' ');
  const date = noDate ? null : takeDate(rest, today);
  if (date) rest = rest.replace(date[1], ' ');
  const time = noDate ? null : takeTime(rest);
  if (time) rest = rest.replace(time[1], ' ');
  rest = tidy(rest);
  const area = takeArea(rest, areas);
  if (area) rest = tidy(area[1]) || area[0].name;
  return {
    title: rest,
    due_date: date?.[0] ?? today,
    due_time: time?.[0] ?? null,
    area_id: area?.[0].id ?? null,
    found: { date: !!date || !!noDate, time: !!time, area: !!area },
    no_date: !!noDate,
  };
}
