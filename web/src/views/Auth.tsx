import { useState, type CSSProperties, type FormEvent } from 'react';
import { AlertCircle, Check, Clock, Eye, EyeOff, Flame, Zap } from 'lucide-react';
import { api } from '../api';
import { Bar, Brand, Ring } from '../components/ui';
import { tint } from '../lib/colors';
import type { AppState } from '../types';

export function formatPhone(raw: string) {
  const d = raw.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '').slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function PasswordInput({
  value,
  onChange,
  autoComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="input-wrap">
      <input
        className="input"
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
        minLength={autoComplete === 'new-password' ? 8 : undefined}
      />
      <button type="button" className="btn btn-icon" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}

/* A still life of the app, so the sign-up page shows what you get instead of describing it. */
function Demo() {
  const [done, setDone] = useState<number[]>([1]);
  const rows = [
    { id: 0, title: 'Speaking com a Ana', area: 'Inglês', color: '#2a78d6', time: '19:30', xp: 25 },
    { id: 1, title: 'Treino A — peito e tríceps', area: 'Academia', color: '#eb6834', time: '07:00', xp: 50 },
    { id: 2, title: 'Ler 20 páginas', area: 'Leitura', color: '#1baf7a', time: null, xp: 10 },
    { id: 3, title: 'Revisar phrasal verbs', area: 'Inglês', color: '#2a78d6', time: null, xp: 25, late: true },
  ];
  return (
    <div className="demo" aria-hidden>
      <div className="player">
        <div className="player-top">
          <Ring value={0.62} size={72} stroke={6} track="#2a2a2e">
            <span className="n" style={{ fontSize: 26 }}>
              7
            </span>
          </Ring>
          <div>
            <div className="lvl-label">Nível 7</div>
            <div className="lvl-title">Praticante</div>
            <div className="lvl-xp">
              <b>248</b> / 400 XP
            </div>
          </div>
        </div>
        <Bar value={0.62} />
        <div className="player-stats">
          <div className="player-stat">
            <div className="v">
              <Flame size={17} className="flame" />
              12
            </div>
            <div className="k">dias seguidos</div>
          </div>
          <div className="player-stat">
            <div className="v">
              <Zap size={16} style={{ color: 'var(--lime)' }} />
              310
            </div>
            <div className="k">XP nesta semana</div>
          </div>
        </div>
      </div>
      <div className="demo-list">
        {rows.map((row) => {
          const isDone = done.includes(row.id);
          return (
            <div key={row.id} className={`task${isDone ? ' done' : ''}`} style={{ '--c': tint(row.color, false) } as CSSProperties}>
              <button
                type="button"
                tabIndex={-1}
                className="check"
                onClick={() => setDone((d) => (d.includes(row.id) ? d.filter((x) => x !== row.id) : [...d, row.id]))}
              >
                <Check size={14} strokeWidth={3} />
              </button>
              <div className="task-body">
                <div className="task-title">{row.title}</div>
                <div className="task-meta">
                  <span className="tag">
                    <i className="dot" />
                    {row.area}
                  </span>
                  {row.late && <span className="t late">Atrasada · venceu ontem</span>}
                  {row.time && (
                    <span className="t">
                      <Clock size={12} />
                      {row.time}
                    </span>
                  )}
                </div>
              </div>
              <div className="task-side">
                {isDone ? (
                  <span className="xp-pill earned">+{row.xp} XP</span>
                ) : row.late ? (
                  <span className="xp-pill late">
                    <s>+{row.xp}</s> +{Math.round(row.xp / 2)} XP
                  </span>
                ) : (
                  <span className="xp-pill">+{row.xp} XP</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Auth({ onAuthed }: { onAuthed: (state: AppState) => void }) {
  const [mode, setMode] = useState<'register' | 'login'>(() => {
    try {
      return localStorage.getItem('vt-has-account') ? 'login' : 'register';
    } catch {
      return 'register';
    }
  });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const register = mode === 'register';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const state = register
        ? await api<AppState>('POST', '/api/auth/register', { name, email, password, phone: phone || undefined })
        : await api<AppState>('POST', '/api/auth/login', { email, password });
      try {
        localStorage.setItem('vt-has-account', '1');
      } catch {
        /* not essential */
      }
      onAuthed(state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo deu errado.');
      setBusy(false);
    }
  };

  const swap = () => {
    setMode(register ? 'login' : 'register');
    setError('');
  };

  return (
    <div className="auth">
      <div className="auth-form">
        <Brand />
        <div className="auth-inner">
          {register ? (
            <>
              <h1>
                Cada treino, cada aula, cada página <em>conta</em>.
              </h1>
              <p>Organize o que você quer fazer em cada área da vida, conclua no prazo e veja seu nível subir.</p>
            </>
          ) : (
            <>
              <h1>
                Bom te ver de <em>volta</em>.
              </h1>
              <p>Entre para continuar sua sequência.</p>
            </>
          )}

          <form className="auth-fields" onSubmit={submit}>
            {register && (
              <label className="field">
                <span className="label">Como podemos te chamar?</span>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required minLength={2} autoFocus />
              </label>
            )}
            <label className="field">
              <span className="label">E-mail</span>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                autoFocus={!register}
              />
            </label>
            <label className="field">
              <span className="label">Senha</span>
              <PasswordInput value={password} onChange={setPassword} autoComplete={register ? 'new-password' : 'current-password'} />
              {register && <span className="hint">Pelo menos 8 caracteres.</span>}
            </label>
            {register && (
              <label className="field">
                <span className="label">
                  WhatsApp <span className="muted">· opcional</span>
                </span>
                <input
                  className="input num"
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(formatPhone(e.target.value))}
                  placeholder="(11) 99999-9999"
                  autoComplete="tel-national"
                />
                <span className="hint">Para receber um aviso antes de cada atividade.</span>
              </label>
            )}

            {error && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} style={{ flex: 'none', marginTop: 1 }} />
                {error}
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy} style={{ marginTop: 6 }}>
              {busy ? 'Um instante…' : register ? 'Criar conta' : 'Entrar'}
            </button>
          </form>

          <p className="auth-switch">
            {register ? 'Já tem conta? ' : 'Primeira vez aqui? '}
            <button type="button" onClick={swap}>
              {register ? 'Entrar' : 'Criar conta'}
            </button>
          </p>
        </div>
        <p className="auth-legal">Seus dados ficam no seu servidor.</p>
      </div>

      <div className="auth-art">
        <Demo />
        <div className="demo-caption">
          <span>Conclua no prazo: XP cheio.</span>
          <span>Atrasou: metade.</span>
        </div>
      </div>
    </div>
  );
}
