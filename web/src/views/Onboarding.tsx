import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, Plus, Send } from 'lucide-react';
import { api } from '../api';
import { useStore } from '../store';
import { Brand, firstName, useTint } from '../components/ui';
import { AREA_COLORS } from '../lib/colors';
import { AreaIcon, PRESETS } from '../lib/icons';
import { formatPhone, PasswordInput } from './Auth';
import { WhatsAppHowTo } from './Settings';

interface Pick {
  name: string;
  icon: string;
}

function AreasStep({ onNext }: { onNext: () => void }) {
  const { data, mutate } = useStore();
  const tintStyle = useTint();
  const [options, setOptions] = useState<Pick[]>(PRESETS);
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);

  // Colours follow the order of picking, so the first two areas never share a look.
  const colorOf = (name: string) => {
    const i = picked.indexOf(name);
    return i < 0 ? null : AREA_COLORS[i % AREA_COLORS.length].light;
  };

  const toggle = (name: string) => setPicked((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]));

  const addCustom = (e: FormEvent) => {
    e.preventDefault();
    const name = custom.trim();
    if (!name) return;
    if (!options.some((o) => o.name.toLowerCase() === name.toLowerCase())) setOptions((o) => [...o, { name, icon: 'star' }]);
    setPicked((p) => (p.includes(name) ? p : [...p, name]));
    setCustom('');
  };

  const next = async () => {
    setBusy(true);
    for (const name of picked) {
      const option = options.find((o) => o.name === name)!;
      if (!(await mutate('POST', '/api/areas', { name, icon: option.icon, color: colorOf(name) }))) {
        setBusy(false);
        return;
      }
    }
    onNext();
  };

  return (
    <>
      <h1>
        Em que você quer <em style={{ fontStyle: 'italic' }}>evoluir</em>, {firstName(data.user.name)}?
      </h1>
      <p>Escolha suas áreas. Cada uma ganha um nível próprio conforme você conclui atividades dela.</p>

      <div className="preset-grid">
        {options.map((option) => {
          const color = colorOf(option.name);
          return (
            <button
              key={option.name}
              type="button"
              className="preset"
              style={tintStyle(color ?? AREA_COLORS[picked.length % AREA_COLORS.length].light)}
              aria-pressed={!!color}
              onClick={() => toggle(option.name)}
            >
              <span className="icon-tile">
                <AreaIcon name={option.icon} size={16} />
              </span>
              {option.name}
              <Check size={16} strokeWidth={2.6} className="tick" />
            </button>
          );
        })}
      </div>

      <form onSubmit={addCustom} style={{ display: 'flex', gap: 8, maxWidth: 360 }}>
        <input
          className="input"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="Outra área, ex.: Violão"
          maxLength={40}
          aria-label="Nome de outra área"
        />
        <button type="submit" className="btn btn-secondary" style={{ height: 42 }} disabled={!custom.trim()}>
          <Plus size={16} />
          Adicionar
        </button>
      </form>

      <div className="onboard-foot">
        <span className="hint">
          {picked.length ? `${picked.length} ${picked.length === 1 ? 'área escolhida' : 'áreas escolhidas'}` : 'Dá para mudar depois.'}
        </span>
        <button type="button" className="btn btn-primary btn-lg" disabled={!picked.length || busy} onClick={next}>
          Continuar
          <ArrowRight size={17} />
        </button>
      </div>
    </>
  );
}

function WhatsAppStep({ onDone }: { onDone: () => void }) {
  const { data, mutate, toast } = useStore();
  const [phone, setPhone] = useState(formatPhone(data.user.phone ?? ''));
  const [key, setKey] = useState(data.user.callmebot_key ?? '');
  const [busy, setBusy] = useState<'' | 'test' | 'save'>('');
  const [tested, setTested] = useState(false);

  const save = () => mutate('PATCH', '/api/me', { phone, callmebot_key: key });

  const test = async () => {
    setBusy('test');
    if (await save()) {
      try {
        await api('POST', '/api/me/whatsapp-test');
        setTested(true);
        toast('Mensagem enviada. Confira seu WhatsApp.');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Não foi possível enviar.', { tone: 'error' });
      }
    }
    setBusy('');
  };

  const finish = async () => {
    setBusy('save');
    if (await save()) onDone();
    setBusy('');
  };

  return (
    <>
      <h1>
        Um aviso no <em style={{ fontStyle: 'italic' }}>WhatsApp</em> antes de cada atividade.
      </h1>
      <p>
        Você recebe uma mensagem {data.user.notify_lead} minutos antes do horário marcado. O envio é feito pelo CallMeBot, um
        serviço gratuito.
      </p>

      <div className="settings-body" style={{ marginTop: 28 }}>
        <label className="field">
          <span className="label">Seu WhatsApp</span>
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
          <span className="label">Chave do CallMeBot (apikey)</span>
          <PasswordInput value={key} onChange={setKey} autoComplete="off" />
        </label>
        <WhatsAppHowTo />
      </div>

      <div className="onboard-foot">
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          Fazer isso depois
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-lg" disabled={!phone || !key || !!busy} onClick={test}>
            <Send size={16} />
            {busy === 'test' ? 'Enviando…' : tested ? 'Enviar de novo' : 'Enviar teste'}
          </button>
          <button type="button" className="btn btn-primary btn-lg" disabled={!phone || !key || !!busy} onClick={finish}>
            Concluir
          </button>
        </div>
      </div>
    </>
  );
}

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { data } = useStore();
  const [step, setStep] = useState(data.areas.length ? 1 : 0);
  return (
    <div className="onboard">
      <div className="onboard-inner">
        <div style={{ marginBottom: 36 }}>
          <Brand />
        </div>
        <div className="steps" aria-label={`Passo ${step + 1} de 2`}>
          <i className="on" />
          <i className={step ? 'on' : ''} />
        </div>
        {step === 0 ? <AreasStep onNext={() => setStep(1)} /> : <WhatsAppStep onDone={onDone} />}
      </div>
    </div>
  );
}
