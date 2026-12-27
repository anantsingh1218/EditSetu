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
    <>
      <Header role={role} onRoleChange={changeRole} />
      <main className="mx-auto max-w-6xl px-4 pt-6 pb-12 sm:px-8 lg:pt-12">
        {role === 'creator' ? <CreatorView creatorId={creatorId} /> : <EditorView />}
      </main>
    </>
  );
}
