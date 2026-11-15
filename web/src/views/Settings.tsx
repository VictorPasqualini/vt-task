import { useState, type FormEvent } from 'react';
import { LogOut, Monitor, Moon, Send, Sun } from 'lucide-react';
import { api } from '../api';
import { useStore, type ThemePref } from '../store';
import { Seg, Switch } from '../components/ui';
import { formatPhone, PasswordInput } from './Auth';

export function WhatsAppHowTo() {
  return (
    <details className="howto">
      <summary>Como conseguir a chave do CallMeBot</summary>
      <ol>
        <li>
          Abra a{' '}
          <a href="https://www.callmebot.com/blog/free-api-whatsapp-messages/" target="_blank" rel="noreferrer">
            página do CallMeBot para WhatsApp
          </a>{' '}
          e salve o número do bot que aparece lá nos seus contatos.
        </li>
        <li>
          Mande para ele a mensagem <code>I allow callmebot to send me messages</code>.
        </li>
        <li>
          Em instantes ele responde com sua <code>apikey</code>. Cole aqui e clique em Enviar teste.
        </li>
      </ol>
    </details>
  );
}

function prettyPhone(phone: string) {
  const d = phone.replace(/\D/g, '');
  return d.startsWith('55') ? `+55 ${formatPhone(d.slice(2))}` : `+${d}`;
}

function Profile() {
  const { data, mutate, toast } = useStore();
  const [name, setName] = useState(data.user.name);
  const dirty = name.trim() !== data.user.name && name.trim().length >= 2;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (dirty && (await mutate('PATCH', '/api/me', { name: name.trim() }))) toast('Nome atualizado');
  };

  return (
    <section className="settings-section">
      <div>
        <h2>Perfil</h2>
        <p>Como você aparece no app.</p>
      </div>
      <form className="settings-body" onSubmit={save}>
        <label className="field">
          <span className="label">Nome</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </label>
        <label className="field">
          <span className="label">E-mail</span>
          <input className="input" value={data.user.email} disabled style={{ color: 'var(--muted)' }} />
        </label>
        {dirty && (
          <div>
            <button type="submit" className="btn btn-primary">
              Salvar
            </button>
          </div>
        )}
      </form>
    </section>
  );
}

function WhatsApp() {
  const { data, mutate, toast } = useStore();
  const user = data.user;
  const [phone, setPhone] = useState(formatPhone(user.phone ?? ''));
  const [key, setKey] = useState(user.callmebot_key ?? '');
  const [allday, setAllday] = useState(user.allday_time ?? '');
  const [busy, setBusy] = useState(false);
  const digits = (s: string) => s.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  const dirty =
    digits(phone) !== digits(user.phone ?? '') || key.trim() !== (user.callmebot_key ?? '') || allday !== (user.allday_time ?? '');
  const connected = !!user.phone && !!user.callmebot_key;

  const save = () => mutate('PATCH', '/api/me', { phone: phone || null, callmebot_key: key, allday_time: allday || null });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await save()) toast('WhatsApp salvo');
  };

  const test = async () => {
    setBusy(true);
    if (!dirty || (await save())) {
      try {
        await api('POST', '/api/me/whatsapp-test');
        toast('Mensagem enviada. Confira seu WhatsApp.');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Não foi possível enviar.', { tone: 'error' });
      }
    }
    setBusy(false);
  };

  return (
    <section className="settings-section">
      <div>
        <h2>Alertas no WhatsApp</h2>
        <p>Um aviso antes de cada atividade com horário. O app precisa estar rodando para enviar.</p>
      </div>
      <form className="settings-body" onSubmit={submit}>
        <div className="status-line">
          <span className={`led${connected && user.notify_enabled ? ' on' : ''}`} />
          {connected
            ? user.notify_enabled
              ? `Ativo para ${prettyPhone(user.phone!)}`
              : 'Conectado, alertas pausados'
            : 'Não conectado'}
        </div>

        <div className="grid-2">
          <label className="field">
            <span className="label">Número</span>
            <input
              className="input num"
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={(e) => setPhone(formatPhone(e.target.value))}
              placeholder="(11) 99999-9999"
            />
          </label>
          <label className="field">
            <span className="label">Chave do CallMeBot</span>
            <PasswordInput value={key} onChange={setKey} autoComplete="off" />
          </label>
        </div>

        <div className="toggle-row">
          <div>
            <b>Enviar alertas</b>
            <span>Desligue para pausar sem perder a configuração.</span>
          </div>
          <Switch
            label="Enviar alertas"
            checked={user.notify_enabled}
            onChange={(v) => mutate('PATCH', '/api/me', { notify_enabled: v }).then((ok) => ok && toast(v ? 'Alertas ligados' : 'Alertas pausados'))}
          />
        </div>

        <div className="field">
          <span className="label">Avisar com antecedência de</span>
          <Seg<number>
            value={user.notify_lead}
            onChange={(v) => mutate('PATCH', '/api/me', { notify_lead: v })}
            options={[5, 10, 15, 30, 60].map((m) => ({ value: m, label: m === 60 ? '1 h' : `${m} min` }))}
          />
        </div>

        <label className="field">
          <span className="label">
            Resumo das atividades sem horário <span className="muted">· opcional</span>
          </span>
          <input className="input" type="time" value={allday} onChange={(e) => setAllday(e.target.value)} style={{ width: 140 }} />
          <span className="hint">Uma mensagem no dia, nesse horário, com o que não tem hora marcada. Deixe vazio para não receber.</span>
        </label>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="submit" className="btn btn-primary" disabled={!dirty}>
            Salvar
          </button>
          <button type="button" className="btn btn-secondary" onClick={test} disabled={busy || !digits(phone) || !key.trim()}>
            <Send size={15} />
            {busy ? 'Enviando…' : 'Enviar teste'}
          </button>
        </div>

        <WhatsAppHowTo />
      </form>
    </section>
  );
}

export function Settings() {
  const { themePref, setThemePref, logout } = useStore();
  return (
    <div className="page-narrow">
      <header className="page-head">
        <div>
          <h1>Ajustes</h1>
        </div>
      </header>

      <Profile />
      <WhatsApp />

      <section className="settings-section">
        <div>
          <h2>Aparência</h2>
          <p>Escuro combina com treino à noite.</p>
        </div>
        <div className="settings-body">
          <Seg<ThemePref>
            value={themePref}
            onChange={setThemePref}
            options={[
              { value: 'system', label: <><Monitor size={15} />Sistema</> },
              { value: 'light', label: <><Sun size={15} />Claro</> },
              { value: 'dark', label: <><Moon size={15} />Escuro</> },
            ]}
          />
        </div>
      </section>

      <section className="settings-section">
        <div>
          <h2>Sessão</h2>
        </div>
        <div className="settings-body">
          <div>
            <button type="button" className="btn btn-secondary" onClick={logout}>
              <LogOut size={15} />
              Sair
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
