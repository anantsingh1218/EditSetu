import { useState } from 'react';
import { readSaved, save } from '../identity.ts';
import type { EditorOption } from '../types.ts';
import { useApi } from '../useApi.ts';
import { MyProfile, MyReels, Requests } from './EditorTabs.tsx';
import { Message } from './Message.tsx';

const TABS = [
  { name: 'My profile', Screen: MyProfile },
  { name: 'My reels', Screen: MyReels },
  { name: 'Requests', Screen: Requests },
];

export function EditorView() {
  const options = useApi<EditorOption[]>('/api/acting-editors');
  const [chosenId, setChosenId] = useState(() => readSaved('actingEditorId') ?? '');
  const [tab, setTab] = useState(0);

  const editors = options.status === 'ready' ? options.data : [];
  // Ignore a saved choice if that editor no longer exists.
  const editorId = editors.some((editor) => editor.id === chosenId) ? chosenId : '';
  const { name, Screen } = TABS[tab];

  const placeholder =
    options.status === 'loading'
      ? 'Loading editors…'
      : options.status === 'error'
        ? 'Editors did not load'
        : editors.length === 0
          ? 'No sample editors yet'
          : 'Choose an editor';

  function chooseEditor(id: string) {
    setChosenId(id);
    save('actingEditorId', id);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <label htmlFor="acting-as" className="font-semibold">
        Acting as
      </label>
      <select
        id="acting-as"
        value={editorId}
        disabled={editors.length === 0}
        onChange={(event) => chooseEditor(event.target.value)}
        className="mt-1 block min-h-13 w-full rounded-xl border-2 border-cream/50 bg-indigo-night px-4 sm:max-w-sm"
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {editors.map((editor) => (
          <option key={editor.id} value={editor.id}>
            {editor.name}
          </option>
        ))}
      </select>

      <nav aria-label="Editor screens" className="mt-8 grid grid-cols-3 border-b border-cream/20">
        {TABS.map((item, index) => (
          <button
            key={item.name}
            type="button"
            aria-current={index === tab ? 'page' : undefined}
            onClick={() => setTab(index)}
            className="min-h-14 border-b-4 border-transparent font-semibold text-cream/80 aria-[current=page]:border-marigold aria-[current=page]:text-cream"
          >
            {item.name}
          </button>
        ))}
      </nav>

      <section aria-labelledby="tab-title" className="pt-8">
        <h1 id="tab-title" className="mb-5 text-3xl lg:text-4xl">
          {name}
        </h1>
        {editorId ? (
          <Screen identity={{ role: 'editor', id: editorId }} />
        ) : options.status === 'error' ? (
          <Message title="Editors did not load" text={options.message} />
        ) : options.status === 'loading' ? (
          <Message title="Loading…" />
        ) : editors.length === 0 ? (
          <Message title="Nothing to show yet" text="This opens once sample editors are added." />
        ) : (
          <Message title="Choose an editor" text="Pick a name in “Acting as” to see this screen." />
        )}
      </section>
    </div>
  );
}
