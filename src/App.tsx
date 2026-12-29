import { useEffect, useState } from 'react';
import { AuthScreen, type SessionUser } from './components/AuthScreen.tsx';
import { CreatorView } from './components/CreatorView.tsx';
import { EditorView } from './components/EditorView.tsx';
import { Message } from './components/Message.tsx';
import { getCreatorId, readSaved, save } from './identity.ts';
import { sendApi } from './sendApi.ts';
import type { Role } from './types.ts';

type AuthState =
  | { status: 'loading' }
  | { status: 'demo' }
  | { status: 'session'; user: SessionUser | null };

export function App() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });
  const [role, setRole] = useState<Role>(() => (readSaved('role') === 'editor' ? 'editor' : 'creator'));
  const [creatorId] = useState(getCreatorId);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : { mode: 'demo', user: null }))
      .then((data: { mode?: string; user?: SessionUser | null }) => {
        if (!active) return;
        if (data.mode === 'session') setAuth({ status: 'session', user: data.user ?? null });
        else setAuth({ status: 'demo' });
      })
      .catch(() => {
        if (active) setAuth({ status: 'demo' });
      });
    return () => {
      active = false;
    };
  }, []);

  function changeRole(next: Role) {
    if (next !== role) history.replaceState({}, '', '/');
    setRole(next);
    save('role', next);
  }

  async function signOut() {
    await sendApi('/api/auth/logout', undefined, {}).catch(() => {});
    history.replaceState({}, '', '/');
    setAuth({ status: 'session', user: null });
  }

  if (auth.status === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <Message title="Loading EditSetu…" />
      </div>
    );
  }

  if (auth.status === 'session') {
    if (!auth.user) {
      return (
        <AuthScreen
          onSignedIn={(user) => {
            history.replaceState({}, '', '/');
            setAuth({ status: 'session', user });
          }}
        />
      );
    }
    return auth.user.role === 'creator' ? (
      <CreatorView
        creatorId=""
        userName={auth.user.name}
        userEmail={auth.user.email}
        onUserUpdated={(user) => setAuth({ status: 'session', user })}
        onSignOut={() => void signOut()}
      />
    ) : (
      <EditorView
        userName={auth.user.name}
        userEmail={auth.user.email}
        onUserUpdated={(user) => setAuth({ status: 'session', user })}
        onSignOut={() => void signOut()}
      />
    );
  }

  return role === 'creator' ? (
    <CreatorView creatorId={creatorId} onRoleChange={changeRole} />
  ) : (
    <EditorView onRoleChange={changeRole} />
  );
}
