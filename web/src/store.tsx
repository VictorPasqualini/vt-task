import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError } from './api';
import type { AppState, Area, DoneEvent, Goal, Task, TaskDraft } from './types';
import { taskXp } from '../../shared/xp.js';
import { todayISO } from './lib/dates';

export type RouteName = 'today' | 'agenda' | 'areas' | 'area' | 'goals' | 'progress' | 'settings';
export interface Route {
  name: RouteName;
  id?: number;
}

const SLUGS: Record<string, RouteName> = {
  hoje: 'today', agenda: 'agenda', areas: 'areas', metas: 'goals', progresso: 'progress', ajustes: 'settings',
};

export function routeHref(route: Route) {
  if (route.name === 'area') return `#/areas/${route.id}`;
  const slug = Object.entries(SLUGS).find(([, name]) => name === route.name)?.[0] ?? 'hoje';
  return `#/${slug}`;
}

function readRoute(): Route {
  const [, slug, id] = location.hash.replace(/^#/, '').split('/');
  if (slug === 'areas' && id) return { name: 'area', id: Number(id) };
  return { name: SLUGS[slug] ?? 'today' };
}

export type Editor =
  | { kind: 'task'; task?: Task; draft?: Partial<TaskDraft> }
  | { kind: 'area'; area?: Area }
  | { kind: 'goal'; goal?: Goal; areaId?: number | null };

export interface Toast {
  id: number;
  text: string;
  tone?: 'xp' | 'error';
  action?: { label: string; run: () => void };
}

export type Celebration = { kind: 'level'; from: number; to: number } | { kind: 'goal'; goal: Goal };

export type ThemePref = 'system' | 'light' | 'dark';

type Payload = AppState & { event?: DoneEvent; created?: number };

interface Store {
  data: AppState;
  areaById: Map<number, Area>;
  goalById: Map<number, Goal>;
  dark: boolean;
  themePref: ThemePref;
  setThemePref: (pref: ThemePref) => void;
  route: Route;
  go: (route: Route) => void;
  editor: Editor | null;
  openEditor: (editor: Editor) => void;
  closeEditor: () => void;
  toasts: Toast[];
  toast: (text: string, options?: Omit<Toast, 'id' | 'text'>) => void;
  dismissToast: (id: number) => void;
  celebration: Celebration | null;
  dismissCelebration: () => void;
  /** Sends a change and swaps in the state the server answers with. */
  mutate: (method: string, path: string, body?: unknown) => Promise<Payload | null>;
  complete: (task: Task) => Promise<void>;
  reopen: (task: Task) => Promise<void>;
  /** Closes a task as "não fiz": no XP, off the late list, undoable from the toast. */
  miss: (task: Task) => Promise<void>;
  /** Saves a new order for the sidebar areas (ids in the order wanted). */
  reorderAreas: (ids: number[]) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const store = useContext(Ctx);
  if (!store) throw new Error('useStore fora do StoreProvider');
  return store;
}

function useTheme() {
  const [pref, setPref] = useState<ThemePref>(() => {
    try {
      return (localStorage.getItem('vt-theme') as ThemePref) || 'system';
    } catch {
      return 'system';
    }
  });
  const query = useMemo(() => matchMedia('(prefers-color-scheme: dark)'), []);
  const [systemDark, setSystemDark] = useState(query.matches);
  useEffect(() => {
    const listen = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    query.addEventListener('change', listen);
    return () => query.removeEventListener('change', listen);
  }, [query]);
  const dark = pref === 'dark' || (pref === 'system' && systemDark);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem('vt-theme', pref);
    } catch {
      /* private window: the choice just won't stick */
    }
  }, [dark, pref]);
  return { dark, pref, setPref };
}

export function StoreProvider({
  initial,
  onSignedOut,
  children,
}: {
  initial: AppState;
  onSignedOut: () => void;
  children: ReactNode;
}) {
  const [data, setData] = useState(initial);
  const [route, setRoute] = useState(readRoute);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const theme = useTheme();
  const toastId = useRef(0);

  useEffect(() => {
    const sync = () => {
      setRoute(readRoute());
      window.scrollTo({ top: 0 });
    };
    addEventListener('hashchange', sync);
    return () => removeEventListener('hashchange', sync);
  }, []);

  // Coming back to a tab left open overnight should not show yesterday as "today".
  useEffect(() => {
    let day = todayISO();
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      api<AppState>('GET', '/api/state').then(setData).catch(() => {});
      if (todayISO() !== day) day = todayISO();
    };
    document.addEventListener('visibilitychange', refresh);
    const timer = setInterval(() => todayISO() !== day && refresh(), 60_000);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      clearInterval(timer);
    };
  }, []);

  const dismissToast = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (text: string, options: Omit<Toast, 'id' | 'text'> = {}) => {
      const id = ++toastId.current;
      setToasts((list) => [...list.slice(-2), { id, text, ...options }]);
      setTimeout(() => dismissToast(id), options.action ? 6000 : 3800);
    },
    [dismissToast],
  );

  const fail = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) return onSignedOut();
      toast(error instanceof Error ? error.message : 'Algo deu errado.', { tone: 'error' });
    },
    [onSignedOut, toast],
  );

  const mutate = useCallback(
    async (method: string, path: string, body?: unknown) => {
      try {
        const payload = await api<Payload>(method, path, body);
        setData({ user: payload.user, areas: payload.areas, goals: payload.goals, tasks: payload.tasks, stats: payload.stats });
        return payload;
      } catch (error) {
        fail(error);
        return null;
      }
    },
    [fail],
  );

  const patchTask = (id: number, change: Partial<Task>) =>
    setData((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...change } : t)) }));

  const reopen = useCallback(
    async (task: Task) => {
      patchTask(task.id, { completed_at: null, missed_at: null, xp_awarded: 0 });
      const payload = await mutate('POST', `/api/tasks/${task.id}/reopen`);
      if (!payload) return void api<AppState>('GET', '/api/state').then(setData).catch(() => {});
      if (payload.event?.gained) toast(`Atividade reaberta · ${payload.event.gained} XP`);
    },
    [mutate, toast],
  );

  const complete = useCallback(
    async (task: Task) => {
      patchTask(task.id, { completed_at: Date.now(), missed_at: null, xp_awarded: taskXp(task.effort, !!task.due_date && task.due_date < todayISO()) });
      const payload = await mutate('POST', `/api/tasks/${task.id}/complete`);
      if (!payload) return void api<AppState>('GET', '/api/state').then(setData).catch(() => {});
      const event = payload.event;
      if (!event?.gained) return;
      const areaName = event.area ? payload.areas.find((a) => a.id === event.area!.id)?.name : null;
      const areaUp = event.area && event.area.to > event.area.from ? ` · ${areaName} chegou ao nível ${event.area.to}` : '';
      toast(`+${event.gained} XP${areaUp}`, {
        tone: 'xp',
        action: { label: 'Desfazer', run: () => reopen({ ...task, completed_at: Date.now() }) },
      });
      if (event.level && event.level.to > event.level.from) setCelebration({ kind: 'level', ...event.level });
      else if (event.goal) setCelebration({ kind: 'goal', goal: event.goal });
    },
    [mutate, reopen, toast],
  );

  const miss = useCallback(
    async (task: Task) => {
      patchTask(task.id, { completed_at: null, missed_at: Date.now(), xp_awarded: 0 });
      const payload = await mutate('POST', `/api/tasks/${task.id}/miss`);
      if (!payload) return void api<AppState>('GET', '/api/state').then(setData).catch(() => {});
      toast('Marcada como não feita', { action: { label: 'Desfazer', run: () => reopen({ ...task, missed_at: Date.now() }) } });
    },
    [mutate, reopen, toast],
  );

  const reorderAreas = useCallback(
    async (ids: number[]) => {
      // Moves at once; the server's answer (or a refetch after a failure) has the last word.
      setData((d) => ({
        ...d,
        areas: [...d.areas].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)),
      }));
      const payload = await mutate('POST', '/api/areas/order', { ids });
      if (!payload) api<AppState>('GET', '/api/state').then(setData).catch(() => {});
    },
    [mutate],
  );

  const logout = useCallback(async () => {
    await api('POST', '/api/auth/logout').catch(() => {});
    onSignedOut();
  }, [onSignedOut]);

  const value = useMemo<Store>(
    () => ({
      data,
      areaById: new Map(data.areas.map((a) => [a.id, a])),
      goalById: new Map(data.goals.map((g) => [g.id, g])),
      dark: theme.dark,
      themePref: theme.pref,
      setThemePref: theme.setPref,
      route,
      go: (next) => {
        location.hash = routeHref(next);
      },
      editor,
      openEditor: setEditor,
      closeEditor: () => setEditor(null),
      toasts,
      toast,
      dismissToast,
      celebration,
      dismissCelebration: () => setCelebration(null),
      mutate,
      complete,
      reopen,
      miss,
      reorderAreas,
      logout,
    }),
    [data, theme.dark, theme.pref, theme.setPref, route, editor, toasts, toast, dismissToast, celebration, mutate, complete, reopen, miss, reorderAreas, logout],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
