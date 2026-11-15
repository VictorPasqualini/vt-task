import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from './api';
import { StoreProvider, useStore } from './store';
import { BrandMark } from './components/ui';
import { Shell } from './components/Shell';
import { Auth } from './views/Auth';
import { Onboarding } from './views/Onboarding';
import { Today } from './views/Today';
import { Agenda } from './views/Agenda';
import { AreaDetail, Areas } from './views/Areas';
import { Goals } from './views/Goals';
import { Progress } from './views/Progress';
import { Settings } from './views/Settings';
import type { AppState } from './types';

type Boot = { status: 'loading' } | { status: 'error'; message: string } | { status: 'out' } | { status: 'in'; state: AppState };

function Page() {
  const { route } = useStore();
  switch (route.name) {
    case 'agenda':
      return <Agenda />;
    case 'areas':
      return <Areas />;
    case 'area':
      return <AreaDetail id={route.id!} />;
    case 'goals':
      return <Goals />;
    case 'progress':
      return <Progress />;
    case 'settings':
      return <Settings />;
    default:
      return <Today />;
  }
}

function SignedIn({ initial, onSignedOut }: { initial: AppState; onSignedOut: () => void }) {
  // New accounts start with a short setup; it is decided once, so creating the first
  // area mid-setup does not yank the user out of it.
  const [setup, setSetup] = useState(() => initial.areas.length === 0);
  return (
    <StoreProvider initial={initial} onSignedOut={onSignedOut}>
      {setup ? (
        <Onboarding onDone={() => setSetup(false)} />
      ) : (
        <Shell>
          <Page />
        </Shell>
      )}
    </StoreProvider>
  );
}

export function App() {
  const [boot, setBoot] = useState<Boot>({ status: 'loading' });

  const load = useCallback(() => {
    api<AppState>('GET', '/api/state')
      .then((state) => setBoot({ status: 'in', state }))
      .catch((error) =>
        setBoot(error instanceof ApiError && error.status === 401 ? { status: 'out' } : { status: 'error', message: error.message }),
      );
  }, []);

  useEffect(load, [load]);

  const signedOut = useCallback(() => setBoot({ status: 'out' }), []);

  if (boot.status === 'loading') {
    return (
      <div className="boot" aria-busy="true">
        <BrandMark size={36} />
      </div>
    );
  }
  if (boot.status === 'error') {
    return (
      <div className="boot">
        <BrandMark size={36} />
        <p>{boot.message}</p>
        <button type="button" className="btn btn-secondary" onClick={load}>
          Tentar de novo
        </button>
      </div>
    );
  }
  if (boot.status === 'out') return <Auth onAuthed={(state) => setBoot({ status: 'in', state })} />;
  return <SignedIn key={boot.state.user.id} initial={boot.state} onSignedOut={signedOut} />;
}
