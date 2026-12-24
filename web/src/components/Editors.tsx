import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { BellRing, BellOff, Minus, Plus, Trash2, Trophy } from 'lucide-react';
import { useStore } from '../store';
import { Modal, Seg, useAreaStyle, useTint } from './ui';
import { AREA_COLORS, nextColor } from '../lib/colors';
import { AREA_ICONS, AreaIcon } from '../lib/icons';
import { addDays, isOverdue, minusMinutes, relativeDays, todayISO, weekdayOf, WEEKDAY_INITIALS } from '../lib/dates';
import { EFFORT, goalBonus } from '../../../shared/xp.js';
import type { Area, Effort, Goal, Repeat, Task, TaskDraft } from '../types';

function submitOnCtrlEnter(submit: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submit();
    }
  };
}

function DeleteButton({ onConfirm, label = 'Excluir' }: { onConfirm: () => void; label?: string }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-danger"
      onClick={() => (armed ? onConfirm() : (setArmed(true), setTimeout(() => setArmed(false), 3500)))}
    >
      <Trash2 size={15} />
      {armed ? 'Confirmar' : label}
    </button>
  );
}

function AreaChips({ value, onChange }: { value: number | null; onChange: (id: number | null) => void }) {
  const { data } = useStore();
  const areaStyle = useAreaStyle();
  return (
    <div className="chips">
      <button type="button" className="chip" aria-pressed={value === null} onClick={() => onChange(null)}>
        Sem área
      </button>
      {data.areas.map((area) => (
        <button
          key={area.id}
          type="button"
          className="chip"
          style={areaStyle(area)}
          aria-pressed={value === area.id}
          onClick={() => onChange(area.id)}
        >
          <i className="dot" />
          {area.name}
        </button>
      ))}
    </div>
  );
}

function countOccurrences(start: string | null, repeat: Repeat) {
  if (!start || repeat.kind === 'none') return 1;
  const days = repeat.kind === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : repeat.kind === 'weekdays' ? [1, 2, 3, 4, 5] : repeat.days;
  let n = 0;
  for (let d = start; d <= repeat.until && n <= 200; d = addDays(d, 1)) if (days.includes(weekdayOf(d))) n++;
  return n;
}

/* ---------------- task ---------------- */

export function TaskEditor({ task, draft = {} }: { task?: Task; draft?: Partial<TaskDraft> }) {
  const { data, mutate, closeEditor, goalById, toast, go, miss, reopen } = useStore();
  const [form, setForm] = useState<TaskDraft>(() => ({
    title: task?.title ?? draft.title ?? '',
    notes: task?.notes ?? draft.notes ?? '',
    area_id: task?.area_id ?? draft.area_id ?? null,
    goal_id: task?.goal_id ?? draft.goal_id ?? null,
    // null is a real answer here ("sem data"), so only a missing key falls back to today.
    due_date: task ? task.due_date : 'due_date' in draft ? draft.due_date ?? null : todayISO(),
    due_time: task?.due_time ?? draft.due_time ?? null,
    effort: task?.effort ?? draft.effort ?? 2,
  }));
  const [repeat, setRepeat] = useState<Repeat>(() => ({
    kind: 'none',
    days: [weekdayOf(form.due_date ?? todayISO())],
    until: addDays(form.due_date ?? todayISO(), 55),
  }));
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) => setForm((f) => ({ ...f, [key]: value }));
  const user = data.user;

  const goals = data.goals.filter(
    (g) => (!g.completed_at || g.id === form.goal_id) && (form.area_id === null || g.area_id === form.area_id || g.id === form.goal_id),
  );
  const occurrences = useMemo(() => countOccurrences(form.due_date, repeat), [form.due_date, repeat]);
  const late = !!task && isOverdue(task);

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!form.title.trim() || saving) return;
    setSaving(true);
    const body = {
      ...form,
      title: form.title.trim(),
      due_time: form.due_date ? form.due_time : null,
      ...(task || !form.due_date ? {} : { repeat }),
    };
    const payload = task ? await mutate('PATCH', `/api/tasks/${task.id}`, body) : await mutate('POST', '/api/tasks', body);
    setSaving(false);
    if (!payload) return;
    if (!task) toast(payload.created && payload.created > 1 ? `${payload.created} atividades criadas` : 'Atividade adicionada');
    closeEditor();
  };

  const remove = async (scope: 'one' | 'following') => {
    if (!task) return;
    if (await mutate('DELETE', `/api/tasks/${task.id}?scope=${scope}`)) {
      toast(scope === 'following' ? 'Atividades excluídas' : 'Atividade excluída');
      closeEditor();
    }
  };

  let alert: { on: boolean; text: string; link?: boolean } | null = null;
  if (!form.due_date) alert = { on: false, text: 'Sem data: a atividade não aparece na agenda e não gera alerta.' };
  else if (!user.phone || !user.callmebot_key) alert = { on: false, text: 'Conecte seu WhatsApp para receber alertas.', link: true };
  else if (!user.notify_enabled) alert = { on: false, text: 'Alertas no WhatsApp estão desligados.', link: true };
  else if (form.due_time) alert = { on: true, text: `Alerta no WhatsApp às ${minusMinutes(form.due_time, user.notify_lead)}, ${user.notify_lead} min antes.` };
  else if (user.allday_time) alert = { on: true, text: `Sem horário: lembrete às ${user.allday_time} do dia.` };

  return (
    <Modal
      title={task ? 'Editar atividade' : 'Nova atividade'}
      onClose={closeEditor}
      footer={
        <>
          {task &&
            (task.series_id ? (
              <>
                <DeleteButton label="Excluir" onConfirm={() => remove('one')} />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove('following')}>
                  Excluir esta e as próximas
                </button>
              </>
            ) : (
              <DeleteButton onConfirm={() => remove('one')} />
            ))}
          <span className="grow" />
          <button type="button" className="btn btn-ghost" onClick={closeEditor}>
            Cancelar
          </button>
          <button type="submit" form="task-form" className="btn btn-primary" disabled={!form.title.trim() || saving}>
            {task ? 'Salvar' : occurrences > 1 ? `Criar ${occurrences}` : 'Adicionar'}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={save} onKeyDown={submitOnCtrlEnter(save)} style={{ display: 'contents' }}>
        {task && (late || task.missed_at) && (
          <div className={`task-state${late ? ' late' : ''}`}>
            <span>{late ? `Atrasada · ${relativeDays(task.due_date!)}` : 'Não feita · sem XP'}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                (late ? miss : reopen)(task);
                closeEditor();
              }}
            >
              {late ? 'Não fiz' : 'Reabrir'}
            </button>
          </div>
        )}
        <input
          className="title-input"
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          placeholder="O que você vai fazer?"
          autoFocus={!task}
          maxLength={120}
        />

        <div className="field">
          <span className="label">Área</span>
          <AreaChips
            value={form.area_id}
            onChange={(id) => setForm((f) => ({ ...f, area_id: id, goal_id: f.goal_id && goalById.get(f.goal_id)?.area_id !== id ? null : f.goal_id }))}
          />
        </div>

        <div className="grid-2">
          <label className="field">
            <span className="label">Data</span>
            <input
              className="input"
              type="date"
              value={form.due_date ?? ''}
              onChange={(e) => set('due_date', e.target.value || null)}
            />
            {form.due_date ? (
              <button type="button" className="link-btn" onClick={() => set('due_date', null)}>
                Sem data
              </button>
            ) : (
              <button type="button" className="link-btn" onClick={() => set('due_date', todayISO())}>
                Usar hoje
              </button>
            )}
          </label>
          <label className="field">
            <span className="label">
              Horário <span className="muted">· opcional</span>
            </span>
            <input className="input" type="time" disabled={!form.due_date} value={form.due_time ?? ''} onChange={(e) => set('due_time', e.target.value || null)} />
          </label>
        </div>

        {alert && (
          <div className="notice">
            {alert.on ? <BellRing size={15} /> : <BellOff size={15} />}
            <span>
              {alert.text}{' '}
              {alert.link && (
                <button
                  type="button"
                  onClick={() => {
                    closeEditor();
                    go({ name: 'settings' });
                  }}
                >
                  Ajustes
                </button>
              )}
            </span>
          </div>
        )}

        <div className="field">
          <span className="label">Esforço</span>
          <div className="effort">
            {([1, 2, 3] as Effort[]).map((level) => (
              <button key={level} type="button" aria-pressed={form.effort === level} onClick={() => set('effort', level)}>
                <span className="bars-icon" aria-hidden>
                  {[1, 2, 3].map((b) => (
                    <i key={b} className={b <= level ? 'on' : ''} />
                  ))}
                </span>
                <b>{EFFORT[level].label}</b>
                <span>+{EFFORT[level].xp} XP</span>
              </button>
            ))}
          </div>
        </div>

        {goals.length > 0 && (
          <label className="field">
            <span className="label">
              Conta para a meta <span className="muted">· opcional</span>
            </span>
            <select
              className="select input"
              value={form.goal_id ?? ''}
              onChange={(e) => {
                const id = e.target.value ? Number(e.target.value) : null;
                setForm((f) => ({ ...f, goal_id: id, area_id: id ? goalById.get(id)?.area_id ?? f.area_id : f.area_id }));
              }}
            >
              <option value="">Nenhuma</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} ({g.done}/{g.target})
                </option>
              ))}
            </select>
          </label>
        )}

        {!task && form.due_date && (
          <div className="field">
            <span className="label">Repetir</span>
            <Seg
              value={repeat.kind}
              onChange={(kind) => setRepeat((r) => ({ ...r, kind }))}
              options={[
                { value: 'none', label: 'Não' },
                { value: 'daily', label: 'Todo dia' },
                { value: 'weekdays', label: 'Dias úteis' },
                { value: 'weekly', label: 'Semanal' },
              ]}
            />
            {repeat.kind === 'weekly' && (
              <div className="weekdays" style={{ marginTop: 6 }}>
                {WEEKDAY_INITIALS.map((letter, day) => (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={repeat.days.includes(day)}
                    aria-label={['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][day]}
                    onClick={() =>
                      setRepeat((r) => ({ ...r, days: r.days.includes(day) ? r.days.filter((d) => d !== day) : [...r.days, day] }))
                    }
                  >
                    {letter}
                  </button>
                ))}
              </div>
            )}
            {repeat.kind !== 'none' && (
              <div className="row-between" style={{ marginTop: 6, justifyContent: 'flex-start' }}>
                <span className="label" style={{ fontWeight: 450 }}>
                  até
                </span>
                <input
                  className="input"
                  type="date"
                  style={{ width: 170 }}
                  value={repeat.until}
                  min={form.due_date ?? undefined}
                  onChange={(e) => e.target.value && setRepeat((r) => ({ ...r, until: e.target.value }))}
                />
                <span className="hint">
                  {occurrences > 120 ? 'máximo de 120' : `${occurrences} ${occurrences === 1 ? 'atividade' : 'atividades'}`}
                </span>
              </div>
            )}
          </div>
        )}

        <label className="field">
          <span className="label">
            Anotações <span className="muted">· opcional</span>
          </span>
          <textarea
            className="textarea"
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
            placeholder="Séries, páginas, link da aula…"
            maxLength={1000}
          />
        </label>
      </form>
    </Modal>
  );
}

/* ---------------- area ---------------- */

export function AreaEditor({ area }: { area?: Area }) {
  const { data, mutate, closeEditor, toast, go, route } = useStore();
  const tintStyle = useTint();
  const [name, setName] = useState(area?.name ?? '');
  const [color, setColor] = useState(area?.color ?? nextColor(data.areas.map((a) => a.color)));
  const [icon, setIcon] = useState(area?.icon ?? 'target');

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return;
    const body = { name: name.trim(), color, icon };
    if (await mutate(area ? 'PATCH' : 'POST', area ? `/api/areas/${area.id}` : '/api/areas', body)) {
      if (!area) toast(`Área ${body.name} criada`);
      closeEditor();
    }
  };

  const remove = async () => {
    if (!area) return;
    if (await mutate('DELETE', `/api/areas/${area.id}`)) {
      toast('Área excluída');
      closeEditor();
      if (route.name === 'area') go({ name: 'areas' });
    }
  };

  return (
    <Modal
      title={area ? 'Editar área' : 'Nova área'}
      onClose={closeEditor}
      footer={
        <>
          {area && <DeleteButton onConfirm={remove} />}
          <span className="grow" />
          <button type="button" className="btn btn-ghost" onClick={closeEditor}>
            Cancelar
          </button>
          <button type="submit" form="area-form" className="btn btn-primary" disabled={!name.trim()}>
            {area ? 'Salvar' : 'Criar área'}
          </button>
        </>
      }
    >
      <form id="area-form" onSubmit={save} onKeyDown={submitOnCtrlEnter(save)} style={{ display: 'contents' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span className="icon-tile" style={{ ...tintStyle(color), width: 48, height: 48, borderRadius: 14 }}>
            <AreaIcon name={icon} size={22} />
          </span>
          <input
            className="title-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome da área"
            autoFocus
            maxLength={40}
          />
        </div>
        <div className="field">
          <span className="label">Cor</span>
          <div className="swatches">
            {AREA_COLORS.map((c) => (
              <button
                key={c.light}
                type="button"
                style={tintStyle(c.light)}
                aria-pressed={color === c.light}
                aria-label={c.name}
                onClick={() => setColor(c.light)}
              />
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">Ícone</span>
          <div className="icon-grid">
            {Object.keys(AREA_ICONS).map((key) => (
              <button key={key} type="button" style={tintStyle(color)} aria-pressed={icon === key} aria-label={key} onClick={() => setIcon(key)}>
                <AreaIcon name={key} size={18} />
              </button>
            ))}
          </div>
        </div>
        {area && <p className="hint">Ao excluir, as atividades ficam sem área e o XP continua no seu total. As metas desta área são excluídas.</p>}
      </form>
    </Modal>
  );
}

/* ---------------- goal ---------------- */

export function GoalEditor({ goal, areaId }: { goal?: Goal; areaId?: number | null }) {
  const { mutate, closeEditor, toast } = useStore();
  const [title, setTitle] = useState(goal?.title ?? '');
  const [area, setArea] = useState<number | null>(goal?.area_id ?? areaId ?? null);
  const [target, setTarget] = useState(goal?.target ?? 20);
  const [deadline, setDeadline] = useState(goal?.deadline ?? '');
  const clamp = (n: number) => Math.max(1, Math.min(1000, Math.round(n) || 1));

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!title.trim()) return;
    const body = { title: title.trim(), area_id: area, target, deadline: deadline || null };
    if (await mutate(goal ? 'PATCH' : 'POST', goal ? `/api/goals/${goal.id}` : '/api/goals', body)) {
      if (!goal) toast('Meta criada');
      closeEditor();
    }
  };

  const remove = async () => {
    if (goal && (await mutate('DELETE', `/api/goals/${goal.id}`))) {
      toast('Meta excluída');
      closeEditor();
    }
  };

  return (
    <Modal
      title={goal ? 'Editar meta' : 'Nova meta'}
      onClose={closeEditor}
      footer={
        <>
          {goal && <DeleteButton onConfirm={remove} />}
          <span className="grow" />
          <button type="button" className="btn btn-ghost" onClick={closeEditor}>
            Cancelar
          </button>
          <button type="submit" form="goal-form" className="btn btn-primary" disabled={!title.trim()}>
            {goal ? 'Salvar' : 'Criar meta'}
          </button>
        </>
      }
    >
      <form id="goal-form" onSubmit={save} onKeyDown={submitOnCtrlEnter(save)} style={{ display: 'contents' }}>
        <input
          className="title-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: 30 aulas de conversação"
          autoFocus
          maxLength={80}
        />
        <div className="field">
          <span className="label">Área</span>
          <AreaChips value={area} onChange={setArea} />
        </div>
        <div className="grid-2">
          <div className="field">
            <span className="label">Atividades para concluir</span>
            <div className="stepper">
              <button type="button" onClick={() => setTarget((t) => clamp(t - 1))} aria-label="Menos">
                <Minus size={16} />
              </button>
              <input
                type="number"
                value={target}
                min={1}
                max={1000}
                onChange={(e) => setTarget(clamp(Number(e.target.value)))}
                aria-label="Quantidade"
              />
              <button type="button" onClick={() => setTarget((t) => clamp(t + 1))} aria-label="Mais">
                <Plus size={16} />
              </button>
            </div>
          </div>
          <label className="field">
            <span className="label">
              Prazo <span className="muted">· opcional</span>
            </span>
            <input className="input" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </label>
        </div>
        <div className="notice">
          <Trophy size={15} />
          <span>
            Ao concluir {target} {target === 1 ? 'atividade vinculada' : 'atividades vinculadas'}, você ganha{' '}
            <b className="num" style={{ color: 'var(--lime-ink)' }}>
              +{goalBonus(target)} XP
            </b>{' '}
            de bônus.
          </span>
        </div>
      </form>
    </Modal>
  );
}
