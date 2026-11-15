import { useEffect, useMemo, type CSSProperties } from 'react';
import { Trophy } from 'lucide-react';
import { useStore } from '../store';
import { Ring, fmt } from './ui';
import { levelTitle } from '../../../shared/xp.js';
import { AreaIcon } from '../lib/icons';

function Sparks() {
  const sparks = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const angle = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
        const dist = 110 + Math.random() * 90;
        return {
          left: '50%',
          top: 92,
          '--x': `${Math.cos(angle) * dist}px`,
          '--y': `${Math.sin(angle) * dist}px`,
          animationDelay: `${Math.random() * 0.12}s`,
          width: i % 3 ? 6 : 4,
          height: i % 3 ? 6 : 10,
          background: i % 4 === 0 ? '#f4f3ef' : undefined,
        } as CSSProperties;
      }),
    [],
  );
  return (
    <>
      {sparks.map((style, i) => (
        <i key={i} className="spark" style={style} aria-hidden />
      ))}
    </>
  );
}

export function Celebrate() {
  const { celebration, dismissCelebration, areaById, data } = useStore();

  useEffect(() => {
    if (!celebration) return;
    const onKey = (e: KeyboardEvent) => (e.key === 'Escape' || e.key === 'Enter') && dismissCelebration();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [celebration, dismissCelebration]);

  if (!celebration) return null;

  let body;
  if (celebration.kind === 'level') {
    body = (
      <>
        <Ring value={1} size={112} stroke={8} track="#2a2a2e">
          <span className="n" style={{ fontSize: 40, color: 'var(--card-ink)' }}>
            {celebration.to}
          </span>
        </Ring>
        <div className="eyebrow">Subiu de nível</div>
        <h2>{levelTitle(celebration.to)}</h2>
        <p>
          Nível {celebration.to} com {fmt(data.stats.xp)} XP no total. O próximo pede {fmt(data.stats.span)} XP.
        </p>
      </>
    );
  } else {
    const { goal } = celebration;
    const area = goal.area_id ? areaById.get(goal.area_id) : null;
    body = (
      <>
        <Ring value={1} size={112} stroke={8} track="#2a2a2e">
          <span style={{ position: 'relative', color: 'var(--lime)' }}>
            {area ? <AreaIcon name={area.icon} size={38} /> : <Trophy size={38} />}
          </span>
        </Ring>
        <div className="eyebrow">Meta concluída</div>
        <h2>{goal.title}</h2>
        <p>
          {goal.target} de {goal.target} feitas{area ? ` em ${area.name}` : ''}. Bônus de{' '}
          <b className="num" style={{ color: 'var(--lime)' }}>
            +{goal.bonus_xp} XP
          </b>
          .
        </p>
      </>
    );
  }

  return (
    <div className="celebrate" onMouseDown={(e) => e.target === e.currentTarget && dismissCelebration()}>
      <div className="celebrate-card" role="dialog" aria-modal="true" aria-label="Conquista">
        <Sparks />
        {body}
        <button type="button" className="btn btn-lg btn-block" onClick={dismissCelebration} autoFocus>
          Continuar
        </button>
      </div>
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useStore();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast${t.tone ? ` ${t.tone}` : ''}`}>
          <span className="msg">{t.text}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action!.run();
                dismissToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
