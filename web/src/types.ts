export type Effort = 1 | 2 | 3;

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  callmebot_key: string | null;
  notify_enabled: boolean;
  notify_lead: number;
  allday_time: string | null;
  created_at: number;
}

export interface Area {
  id: number;
  name: string;
  color: string;
  icon: string;
  created_at: number;
}

export interface Goal {
  id: number;
  area_id: number | null;
  title: string;
  target: number;
  deadline: string | null;
  bonus_xp: number;
  completed_at: number | null;
  created_at: number;
  done: number;
}

export interface Task {
  id: number;
  area_id: number | null;
  goal_id: number | null;
  series_id: string | null;
  title: string;
  notes: string | null;
  /** null: no date yet. It stays out of the agenda, never turns late and sends no alert. */
  due_date: string | null;
  due_time: string | null;
  effort: Effort;
  completed_at: number | null;
  /** Set when closed as "não fiz": no XP, out of the pending lists. */
  missed_at: number | null;
  xp_awarded: number;
}

export interface Stats {
  level: number;
  xp: number;
  into: number;
  span: number;
  toNext: number;
  progress: number;
  title: string;
  areaXp: Record<string, number>;
  streak: number;
  bestStreak: number;
  done: number;
  onTime: number;
  goalsDone: number;
  daily: Record<string, number>;
}

export interface AppState {
  user: User;
  areas: Area[];
  goals: Goal[];
  tasks: Task[];
  stats: Stats;
}

export interface DoneEvent {
  gained: number;
  level?: { from: number; to: number };
  area?: { id: number; from: number; to: number } | null;
  goal?: Goal | null;
}

export interface Repeat {
  kind: 'none' | 'daily' | 'weekdays' | 'weekly';
  days: number[];
  until: string;
}

export interface TaskDraft {
  title: string;
  notes: string;
  area_id: number | null;
  goal_id: number | null;
  due_date: string | null;
  due_time: string | null;
  effort: Effort;
  repeat?: Repeat;
}
