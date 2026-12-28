import { useState } from 'react';
import { CreatorView } from './components/CreatorView.tsx';
import { EditorView } from './components/EditorView.tsx';
import { Header } from './components/Header.tsx';
import { getCreatorId, readSaved, save } from './identity.ts';
import type { Role } from './types.ts';

export function App() {
  const [role, setRole] = useState<Role>(() => (readSaved('role') === 'editor' ? 'editor' : 'creator'));
  const [creatorId] = useState(getCreatorId);

  function changeRole(next: Role) {
    setRole(next);
    save('role', next);
  }

  return (
    // The creator view fills exactly one screen, so that each reel is full height.
    <div className={role === 'creator' ? 'flex h-dvh flex-col' : undefined}>
      <Header role={role} onRoleChange={changeRole} />
      {role === 'creator' ? (
        <CreatorView creatorId={creatorId} />
      ) : (
        <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-12 sm:px-8 lg:pt-12">
          <EditorView />
        </main>
      )}
    </div>
  );
}
