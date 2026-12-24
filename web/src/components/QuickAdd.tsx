import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Clock, CornerDownLeft, Plus, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../store';
import { useAreaStyle } from './ui';
import { parseQuick } from '../lib/parse';
import { dayLabel } from '../lib/dates';
import type { TaskDraft } from '../types';

function typingIn(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

export function QuickAdd({ defaults = {} }: { defaults?: Partial<TaskDraft> }) {
  const { data, mutate, openEditor, toast, areaById, editor } = useStore();
  const areaStyle = useAreaStyle();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  // The worked example does not fit a phone-width field; there the + says enough.
  const [narrow] = useState(() => window.matchMedia('(max-width: 600px)').matches);
  const input = useRef<HTMLInputElement>(null);
  const parsed = useMemo(() => parseQuick(text, data.areas), [text, data.areas]);
  const areaId = parsed.area_id ?? defaults.area_id ?? null;
  const area = areaId ? areaById.get(areaId) : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editor || e.metaKey || e.ctrlKey || e.altKey || typingIn(e.target)) return;
      if (e.key === 'n' || e.key === '/') {
        e.preventDefault();
        input.current?.focus();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [editor]);

  const example = data.areas[0]?.name ?? 'Inglês';
  const draft = (): Partial<TaskDraft> => ({
    ...defaults,
    title: parsed.title,
    due_date: parsed.no_date ? null : parsed.found.date ? parsed.due_date : defaults.due_date ?? parsed.due_date,
    due_time: parsed.no_date ? null : parsed.due_time,
    area_id: areaId,
  });

  const submit = async () => {
    if (!parsed.title || busy) return;
    setBusy(true);
    const body = { effort: 2, ...draft() };
    const payload = await mutate('POST', '/api/tasks', body);
    setBusy(false);
    if (!payload) return;
    setText('');
    toast(
      body.due_date
        ? `Adicionada para ${dayLabel(body.due_date).toLowerCase()}${body.due_time ? ` às ${body.due_time}` : ''}`
        : 'Adicionada sem data',
    );
  };

  const details = () => {
    openEditor({ kind: 'task', draft: draft() });
    setText('');
  };

  return (
    <div className="quick">
      <div className="quick-row">
        <Plus size={20} />
        <input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.shiftKey || e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              details();
            } else if (e.key === 'Enter') {
              e.preventDefault();
              submit();
            } else if (e.key === 'Escape') {
              setText('');
              input.current?.blur();
            }
          }}
          placeholder={narrow ? 'Adicionar atividade…' : `Adicionar atividade — ex.: amanhã 19:30 ${example} - ...`}
          aria-label="Adicionar atividade"
          enterKeyHint="done"
        />
        {!text && <kbd title="Atalho para focar aqui">N</kbd>}
      </div>
      {text.trim() && (
        <div className="quick-preview">
          <span className={`pv${parsed.found.date ? ' found' : ''}`}>
            <CalendarDays size={13} />
            {draft().due_date ? dayLabel(draft().due_date!) : 'Sem data'}
          </span>
          <span className={`pv${parsed.found.time ? ' found' : ''}`}>
            <Clock size={13} />
            {parsed.due_time ?? 'Sem horário'}
          </span>
          <span className={`pv${area ? ' found' : ''}`} style={areaStyle(area)}>
            <i className="dot" />
            {area?.name ?? 'Sem área'}
          </span>
          <span className="spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={details}>
            <SlidersHorizontal size={14} />
            Detalhes
          </button>
          <span className="enter">
            <kbd>
              <CornerDownLeft size={11} />
            </kbd>
            para adicionar
          </span>
        </div>
      )}
    </div>
  );
}
