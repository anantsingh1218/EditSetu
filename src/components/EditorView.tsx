import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { readSaved, save } from '../identity.ts';
import { editorTabUrl, readEditorTab } from '../navigation.ts';
import type { Brief, ChatThreadSummary, EditorOption, Role, WalletSummary } from '../types.ts';
import { useApi } from '../useApi.ts';
import { AccountScreen, type AccountSectionId } from './AccountScreen.tsx';
import type { SessionUser } from './AuthScreen.tsx';
import { ChatInbox } from './ChatInbox.tsx';
import { rupees } from './EditorDetails.tsx';
import { EditorJobs } from './EditorJobs.tsx';
import { MyReels, Requests } from './EditorTabs.tsx';
import type { IconName } from './Icon.tsx';
import { Message } from './Message.tsx';
import { pageTitle } from './parts.tsx';
import { Shell } from './Shell.tsx';
import type { NotificationItem } from './ui/NotificationBell.tsx';

const SEEN_EDITOR_NOTIFS_KEY = 'editsetu-seen-notifs-editor';
const SEEN_EDITOR_CHATS_KEY = 'editsetu-seen-chats-editor';

function readSeenEditorNotifs(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_EDITOR_NOTIFS_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    // Ignore storage errors.
  }
  return new Set();
}

function readSeenEditorChats(): Record<string, number> {
  try {
    const raw = localStorage.getItem(SEEN_EDITOR_CHATS_KEY);
    if (raw) return JSON.parse(raw) as Record<string, number>;
  } catch {
    // Ignore storage errors.
  }
  return {};
}

const TABS: { label: string; name: string; icon: IconName; Screen: typeof MyReels; customHeader?: boolean }[] = [
  { label: 'Jobs', name: 'Jobs', icon: 'search', Screen: EditorJobs, customHeader: true },
  { label: 'Edits', name: 'Edits', icon: 'reels', Screen: MyReels, customHeader: true },
  { label: 'Requests', name: 'Requests', icon: 'requests', Screen: Requests },
  { label: 'Messages', name: 'Messages', icon: 'chat', Screen: ChatInbox, customHeader: true },
];

interface Props {
  onRoleChange?: (role: Role) => void;
  userName?: string;
  userEmail?: string;
  onUserUpdated?: (user: SessionUser) => void;
  onSignOut?: () => void;
}

export function EditorView({ onRoleChange, userName, userEmail, onUserUpdated, onSignOut }: Props) {
  const isSessionMode = onSignOut !== undefined;
  const options = useApi<EditorOption[]>(isSessionMode ? null : '/api/acting-editors');
  const [chosenId, setChosenId] = useState(() => readSaved('actingEditorId') ?? '');
  const [tab, setTab] = useState(() => readEditorTab(window.location.search));
  const [showAccount, setShowAccount] = useState(
    () => new URLSearchParams(window.location.search).get('tab') === 'profile',
  );
  const [accountSection, setAccountSection] = useState<AccountSectionId | undefined>(undefined);

  useEffect(() => {
    const onPopState = () => {
      const isProfileUrl = new URLSearchParams(window.location.search).get('tab') === 'profile';
      setShowAccount(isProfileUrl);
      setTab(readEditorTab(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function openTab(index: number) {
    setShowAccount(false);
    if (index === tab) return;
    history.pushState({}, '', editorTabUrl(index));
    setTab(index);
  }

  const editors = options.status === 'ready' ? options.data : [];
  // Ignore a saved choice if that editor no longer exists.
  const editorId = editors.some((editor) => editor.id === chosenId) ? chosenId : '';
  const { name, Screen, customHeader } = TABS[tab];
  const showsCustomHeader = Boolean(customHeader) && (isSessionMode || Boolean(editorId));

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

  const [seenNotifs, setSeenNotifs] = useState<Set<string>>(() => readSeenEditorNotifs());
  const [seenChats, setSeenChats] = useState<Record<string, number>>(() => readSeenEditorChats());
  const [notifRefreshKey, setNotifRefreshKey] = useState(0);

  const activeEditorName = isSessionMode
    ? userName
    : editors.find((editor) => editor.id === editorId)?.name ?? 'Editor';
  const activeIdentity = { role: 'editor' as const, id: isSessionMode ? '' : editorId };
  const hasActiveEditor = isSessionMode || Boolean(editorId);

  const editorRequests = useApi<Brief[]>(
    hasActiveEditor ? '/api/my/requests' : null,
    activeIdentity,
    notifRefreshKey,
  );
  const editorChats = useApi<ChatThreadSummary[]>(
    hasActiveEditor ? '/api/my/chats' : null,
    activeIdentity,
    notifRefreshKey,
  );
  const editorWallet = useApi<WalletSummary>(
    hasActiveEditor ? '/api/my/wallet' : null,
    activeIdentity,
    notifRefreshKey,
  );

  function markChatSeen(threadId: string, messageCount: number) {
    setSeenChats((prev) => {
      if ((prev[threadId] ?? 0) >= messageCount) return prev;
      const next = { ...prev, [threadId]: messageCount };
      try {
        localStorage.setItem(SEEN_EDITOR_CHATS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }

  const pendingRequests =
    editorRequests.status === 'ready' ? editorRequests.data.filter((brief) => brief.status === 'sent') : [];
  const chatList = editorChats.status === 'ready' ? editorChats.data : [];
  const walletTxs = editorWallet.status === 'ready' ? editorWallet.data.transactions : [];

  function markOneNotifRead(id: string) {
    if (seenNotifs.has(id)) return;
    const next = new Set(seenNotifs);
    next.add(id);
    setSeenNotifs(next);
    try {
      localStorage.setItem(SEEN_EDITOR_NOTIFS_KEY, JSON.stringify([...next]));
    } catch {
      // Ignore storage errors.
    }
  }

  // Notifications panel shows ONLY requests received and wallet payments (added/deducted).
  const notificationItems: NotificationItem[] = [
    ...pendingRequests.map((brief) => ({
      id: `req:${brief.id}`,
      kind: 'request' as const,
      title: 'New work request',
      subtitle: brief.content.goal || `Offer ${rupees.format(brief.offerPrice)}`,
      unread: !seenNotifs.has(`req:${brief.id}`),
      onOpen: () => {
        markOneNotifRead(`req:${brief.id}`);
        openTab(2);
      },
    })),
    ...[...walletTxs]
      .reverse()
      .slice(0, 10)
      .map((tx) => ({
        id: `tx:${tx.id}`,
        kind: 'payment' as const,
        title: `${tx.amount >= 0 ? '+' : '-'}${rupees.format(Math.abs(tx.amount))} ${tx.amount >= 0 ? 'added' : 'deducted'}`,
        subtitle: tx.note,
        unread: !seenNotifs.has(`tx:${tx.id}`),
        onOpen: () => {
          markOneNotifRead(`tx:${tx.id}`);
          setAccountSection('wallet');
          setShowAccount(true);
        },
      })),
  ];

  // Unread messages badge clears automatically once a chat is opened.
  const unreadMessageCount = chatList.filter(
    (thread) => thread.messageCount > 0 && thread.messageCount > (seenChats[thread.id] ?? 0),
  ).length;

  function markNotificationsRead() {
    const next = new Set(seenNotifs);
    for (const item of notificationItems) next.add(item.id);
    setSeenNotifs(next);
    try {
      localStorage.setItem(SEEN_EDITOR_NOTIFS_KEY, JSON.stringify([...next]));
    } catch {
      // Ignore storage errors.
    }
  }

  return (
    <Shell
      role="editor"
      onRoleChange={onRoleChange}
      userName={activeEditorName}
      onOpenAccount={hasActiveEditor ? () => setShowAccount(true) : undefined}
      notifications={hasActiveEditor ? notificationItems : undefined}
      onMarkNotificationsRead={markNotificationsRead}
      screenKey={showAccount ? 'account' : name}
      nav={TABS.map((item, index) => ({
        label: item.label,
        icon: item.icon,
        isCurrent: !showAccount && index === tab,
        badge:
          item.label === 'Requests'
            ? pendingRequests.length
            : item.label === 'Messages'
              ? unreadMessageCount
              : undefined,
        onOpen: () => {
          setNotifRefreshKey((n) => n + 1);
          openTab(index);
        },
      }))}
    >
      {showAccount ? (
        <AccountScreen
          key={accountSection ?? 'default'}
          role="editor"
          userName={activeEditorName ?? ''}
          userEmail={userEmail}
          identity={activeIdentity}
          initialSection={accountSection}
          onBack={() => {
            setAccountSection(undefined);
            setShowAccount(false);
          }}
          onUserUpdated={onUserUpdated}
          onSignOut={onSignOut}
        />
      ) : name === 'Messages' && (isSessionMode || Boolean(editorId)) ? (
        <ChatInbox
          identity={activeIdentity}
          onThreadOpened={(thread) => markChatSeen(thread.id, thread.messageCount)}
          onOpenRequest={() => openTab(2)}
        />
      ) : (
        <div
          className={`mx-auto px-4 pt-6 pb-12 sm:px-8 lg:pt-10 ${
            name === 'Jobs' ? 'max-w-4xl' : 'max-w-3xl'
          }`}
        >
        {!isSessionMode && (
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="acting-as" className="shrink-0 font-semibold">
              Acting as
            </label>
            <div className="relative flex w-full items-center sm:max-w-xs">
              <select
                id="acting-as"
                name="actingEditorId"
                value={editorId}
                disabled={editors.length === 0}
                onChange={(event) => chooseEditor(event.target.value)}
                className="h-11 w-full cursor-pointer appearance-none rounded-xl border border-indigo-night/35 bg-white px-3.5 pr-9 text-base font-semibold text-indigo-night transition-colors hover:border-indigo-night/60 focus:border-indigo-night focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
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
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-3 size-4 text-indigo-night/70"
              />
            </div>
          </div>
        )}

        {!showsCustomHeader && (
          <h1 className={`${isSessionMode ? '' : 'mt-7 '}mb-5 ${pageTitle}`}>{name}</h1>
        )}
        <div className={showsCustomHeader && !isSessionMode ? 'mt-7' : ''}>
          {isSessionMode ? (
            <Screen identity={{ role: 'editor', id: '' }} />
          ) : editorId ? (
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
        </div>
        </div>
      )}
    </Shell>
  );
}
