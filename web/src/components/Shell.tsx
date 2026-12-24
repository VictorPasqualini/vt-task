import { useState, type ReactNode } from 'react';
import { CalendarDays, ChartColumn, Flag, LayoutGrid, Plus, Settings, Sun, type LucideIcon } from 'lucide-react';
import { routeHref, useStore, type RouteName } from '../store';
import { Brand, firstName, initials, useAreaStyle } from './ui';
import { AreaIcon } from '../lib/icons';
import { isOpen, todayISO } from '../lib/dates';
import { levelInfo } from '../../../shared/xp.js';
import { AreaEditor, GoalEditor, TaskEditor } from './Editors';
import { Celebrate, Toasts } from './Overlays';

const NAV: { name: RouteName; label: string; icon: LucideIcon }[] = [
  { name: 'today', label: 'Hoje', icon: Sun },
  { name: 'agenda', label: 'Agenda', icon: CalendarDays },
  { name: 'areas', label: 'Áreas', icon: LayoutGrid },
  { name: 'goals', label: 'Metas', icon: Flag },
  { name: 'progress', label: 'Progresso', icon: ChartColumn },
];

function EditorHost() {
  const { editor } = useStore();
  if (!editor) return null;
  if (editor.kind === 'task') return <TaskEditor key={editor.task?.id ?? 'new'} task={editor.task} draft={editor.draft} />;
  if (editor.kind === 'area') return <AreaEditor key={editor.area?.id ?? 'new'} area={editor.area} />;
  return <GoalEditor key={editor.goal?.id ?? 'new'} goal={editor.goal} areaId={editor.areaId} />;
}

export function Shell({ children }: { children: ReactNode }) {
  const { data, route, openEditor, reorderAreas } = useStore();
  // Drag state for the sidebar areas: what is being dragged and the slot it would drop into.
  const [drag, setDrag] = useState<{ id: number; over: number | null; after: boolean } | null>(null);
  const areaStyle = useAreaStyle();
  const today = todayISO();
  const pending = data.tasks.filter(isOpen);
  const overdue = pending.filter((t) => t.due_date && t.due_date < today).length;
  const dueToday = pending.filter((t) => t.due_date === today).length;
  const current = (name: RouteName) => (route.name === name || (name === 'areas' && route.name === 'area') ? 'page' : undefined);

  const newTask = () =>
    openEditor({ kind: 'task', draft: route.name === 'area' && route.id ? { area_id: route.id } : {} });

  return (
    <div className="shell">
      <aside className="sidebar">
        <a href="#/hoje" aria-label="Início">
          <Brand />
        </a>
        <nav aria-label="Principal" style={{ display: 'grid', gap: 2 }}>
          {NAV.map(({ name, label, icon: Icon }) => (
            <a key={name} href={routeHref({ name })} className="nav-item" aria-current={current(name)}>
              <Icon size={18} strokeWidth={1.9} />
              {label}
              {name === 'today' && (overdue > 0 || dueToday > 0) && (
                <span
                  className={`count${overdue ? ' alert' : ''}`}
                  title={overdue ? `${overdue} atrasada${overdue > 1 ? 's' : ''}` : `${dueToday} para hoje`}
                >
                  {overdue || dueToday}
                </span>
              )}
            </a>
          ))}
        </nav>

        {data.areas.length > 0 && (
          <>
            <div className="nav-label">Suas áreas</div>
            <nav aria-label="Áreas" style={{ display: 'grid', gap: 1, overflowY: 'auto', minHeight: 0 }}>
              {data.areas.map((area) => (
                <a
                  key={area.id}
                  href={routeHref({ name: 'area', id: area.id })}
                  className={`nav-area${drag?.id === area.id ? ' dragging' : ''}${drag?.over === area.id ? (drag.after ? ' drop-after' : ' drop-before') : ''}`}
                  style={areaStyle(area)}
                  draggable
                  title="Arraste para reordenar"
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(area.id));
                    setDrag({ id: area.id, over: null, after: false });
                  }}
                  onDragOver={(e) => {
                    if (!drag) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    const box = e.currentTarget.getBoundingClientRect();
                    const after = e.clientY > box.top + box.height / 2;
                    if (drag.over !== area.id || drag.after !== after) setDrag({ ...drag, over: area.id, after });
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!drag || drag.over === null) return setDrag(null);
                    const ids = data.areas.map((a) => a.id).filter((id) => id !== drag.id);
                    const at = ids.indexOf(drag.over) + (drag.after ? 1 : 0);
                    ids.splice(at, 0, drag.id);
                    setDrag(null);
                    if (ids.some((id, i) => id !== data.areas[i].id)) reorderAreas(ids);
                  }}
                  onDragEnd={() => setDrag(null)}
                  aria-current={route.name === 'area' && route.id === area.id ? 'page' : undefined}
                >
                  <span className="icon-tile">
                    <AreaIcon name={area.icon} size={13} strokeWidth={2.1} />
                  </span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{area.name}</span>
                  <span className="lvl">{levelInfo(data.stats.areaXp[area.id] ?? 0).level}</span>
                </a>
              ))}
            </nav>
          </>
        )}

        <a href="#/ajustes" className="sidebar-foot" aria-current={current('settings')}>
          <span className="avatar">{initials(data.user.name)}</span>
          <span className="who">
            <b>{data.user.name}</b>
            <span>
              Nível {data.stats.level} · {data.stats.title}
            </span>
          </span>
          <Settings size={16} style={{ marginLeft: 'auto', color: 'var(--muted)', flex: 'none' }} />
        </a>
      </aside>

      <main className="main">
        <div className="mobile-top">
          <a href="#/hoje" aria-label="Início">
            <Brand />
          </a>
          <a href="#/ajustes" className="avatar" aria-label={`Ajustes de ${firstName(data.user.name)}`}>
            {initials(data.user.name)}
          </a>
        </div>
        {children}
      </main>

      <nav className="tabbar" aria-label="Principal">
        {NAV.map(({ name, label, icon: Icon }) => (
          <a key={name} href={routeHref({ name })} aria-current={current(name)}>
            <Icon size={21} strokeWidth={1.8} />
            {label}
          </a>
        ))}
      </nav>
      <button type="button" className="fab" onClick={newTask} aria-label="Nova atividade">
        <Plus size={24} />
      </button>

      <EditorHost />
      <Celebrate />
      <Toasts />
    </div>
  );
}
