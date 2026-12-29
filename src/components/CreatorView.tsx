import { useEffect, useMemo, useRef, useState } from 'react';
import { getStyles } from '../browse.ts';
import { readSaved, save } from '../identity.ts';
import { creatorScreenUrl, readCreatorScreen, type JobStartMode, type OpenScreen } from '../navigation.ts';
import { sendApi } from '../sendApi.ts';
import type { Brief, ChatThreadSummary, FeedReel, Job, JobPitch, PitchDraft, Role, WalletSummary } from '../types.ts';
import { useApi } from '../useApi.ts';
import { AccountScreen, type AccountSectionId } from './AccountScreen.tsx';
import type { SessionUser } from './AuthScreen.tsx';
import { ChatInbox } from './ChatInbox.tsx';
import { CreatorHome } from './CreatorHome.tsx';
import { rupees } from './EditorDetails.tsx';
import { EditorProfile } from './EditorProfile.tsx';
import { HireFlow } from './hire/HireFlow.tsx';
import { MyRequests } from './hire/MyRequests.tsx';
import { JobFlow } from './job/JobFlow.tsx';
import { JobBar } from './JobBar.tsx';
import { Message } from './Message.tsx';
import { ReelFeed } from './ReelFeed.tsx';
import { Shell } from './Shell.tsx';
import type { NotificationItem } from './ui/NotificationBell.tsx';

const SEEN_NOTIFS_KEY = 'editsetu-seen-notifs-creator';
const SEEN_CHATS_KEY = 'editsetu-seen-chats-creator';

function readSeenNotifs(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_NOTIFS_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    // Ignore storage errors.
  }
  return new Set();
}

function readSeenChats(): Record<string, number> {
  try {
    const raw = localStorage.getItem(SEEN_CHATS_KEY);
    if (raw) return JSON.parse(raw) as Record<string, number>;
  } catch {
    // Ignore storage errors.
  }
  return {};
}

const currentScreen = () => readCreatorScreen(window.location.search, history.state);

interface Props {
  creatorId: string;
  onRoleChange?: (role: Role) => void;
  userName?: string;
  userEmail?: string;
  onUserUpdated?: (user: SessionUser) => void;
  onSignOut?: () => void;
}

export function CreatorView({ creatorId, onRoleChange, userName, userEmail, onUserUpdated, onSignOut }: Props) {
  const identity = { role: 'creator', id: creatorId } as const;
  const savedJobs = useApi<Job[]>('/api/my/jobs', identity);
  const [newJob, setNewJob] = useState<Job | null>(null);
  const [clearedId, setClearedId] = useState(() => readSaved('clearedJobId'));
  const [undoJobId, setUndoJobId] = useState<string | null>(null);

  // The newest job orders the feed, unless the creator cleared it.
  const newest = newJob ?? (savedJobs.status === 'ready' ? savedJobs.data.at(-1) : undefined);
  const job = newest?.id === clearedId ? undefined : newest;
  const canUndoClear = Boolean(!job && undoJobId && newest?.id === undoJobId);
  const isJobKnown = newJob !== null || savedJobs.status !== 'loading';
  const feed = useApi<FeedReel[]>(!isJobKnown ? null : job ? `/api/feed?job=${job.id}` : '/api/feed', identity);

  const [requestsKey, setRequestsKey] = useState(0);
  const [accountSection, setAccountSection] = useState<AccountSectionId | undefined>(undefined);
  const [postingsSection, setPostingsSection] = useState<'postings' | 'requests'>('postings');
  const [seenNotifs, setSeenNotifs] = useState<Set<string>>(() => readSeenNotifs());
  const [seenChats, setSeenChats] = useState<Record<string, number>>(() => readSeenChats());
  const requests = useApi<Brief[]>('/api/my/requests', identity, requestsKey);
  const draftsState = useApi<PitchDraft[]>('/api/my/drafts', identity, requestsKey);
  const pitchesState = useApi<JobPitch[]>('/api/my/pitches', identity, requestsKey);
  const chatsState = useApi<ChatThreadSummary[]>('/api/my/chats', identity, requestsKey);
  const walletState = useApi<WalletSummary>('/api/my/wallet', identity, requestsKey);

  function markChatSeen(threadId: string, messageCount: number) {
    setSeenChats((prev) => {
      if ((prev[threadId] ?? 0) >= messageCount) return prev;
      const next = { ...prev, [threadId]: messageCount };
      try {
        localStorage.setItem(SEEN_CHATS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }
  const savedDrafts = draftsState.status === 'ready' ? draftsState.data : [];
  const incomingPitches = pitchesState.status === 'ready' ? pitchesState.data : [];
  // The reel on screen. Its place can change with a new job or style. Null means the first one.
  const [activeId, setActiveId] = useState<string | null>(null);
  const [screen, setScreen] = useState(currentScreen);
  const [returning, setReturning] = useState(false);
  const [openedThread, setOpenedThread] = useState<ChatThreadSummary | undefined>(undefined);
  const [chatStartError, setChatStartError] = useState<string | null>(null);
  const [pendingChatEditorId, setPendingChatEditorId] = useState<string | null>(null);
  const startingChatRef = useRef(false);

  useEffect(() => {
    const onPopState = () => setScreen(currentScreen());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function open(next: OpenScreen) {
    history.pushState(next, '', creatorScreenUrl(next));
    setReturning(next.editorId !== undefined || next.hire !== undefined);
    setScreen(next);
  }

  // Swaps the open screen, so that "back" skips the finished one.
  function replace(next: OpenScreen) {
    history.replaceState(next, '', creatorScreenUrl(next));
    setScreen(next);
  }

  // Clearing changes only the order of the feed. The job itself stays saved, so Undo is instant.
  function clearJob(id: string) {
    save('clearedJobId', id);
    setClearedId(id);
    setUndoJobId(id);
    setActiveId(null);
  }

  function undoClearJob() {
    save('clearedJobId', '');
    setClearedId('');
    setUndoJobId(null);
    setActiveId(null);
  }

  const reels = useMemo(() => (feed.status === 'ready' ? feed.data : []), [feed]);
  const sentRequests = requests.status === 'ready' ? requests.data : [];
  const feedReels = useMemo(
    () => (screen.style ? reels.filter((reel) => getStyles(reel).includes(screen.style!)) : reels),
    [reels, screen.style],
  );
  const describeJob = (text?: string, mode?: JobStartMode) => open({ job: true, text, mode });

  function openSwipe(reelId?: string, style?: string) {
    setActiveId(reelId ?? null);
    open({ view: 'swipe', ...(style ? { style } : {}) });
  }

  function openRequests() {
    setRequestsKey(requestsKey + 1); // the editor may have answered
    open({ requests: true });
  }

  function startChatWithEditor(editorId: string) {
    if (startingChatRef.current) return;
    startingChatRef.current = true;
    setChatStartError(null);
    setPendingChatEditorId(editorId);
    void sendApi<ChatThreadSummary>('/api/my/chats', identity, { editorId })
      .then((thread) => {
        setOpenedThread(thread);
        setPendingChatEditorId(null);
        markChatSeen(thread.id, thread.messageCount);
        open({ messages: true, chatId: thread.id });
      })
      .catch((error: Error) => {
        setChatStartError(error.message || 'Could not start this conversation. Please try again.');
        open({ messages: true });
      })
      .finally(() => {
        startingChatRef.current = false;
      });
  }

  function jobSaved(saved: Job) {
    setNewJob(saved);
    setUndoJobId(null);
    if (screen.hireAfter) {
      setReturning(true);
      replace({ hire: screen.hireAfter });
    } else {
      setActiveId(null); // show the newly ranked matches on Explore
      replace({});
    }
  }

  function renderFeed() {
    const activeIndex = Math.max(
      0,
      feedReels.findIndex((reel) => reel.id === activeId),
    );
    return (
      <div className="mx-auto flex h-full w-full max-w-6xl flex-col lg:grid lg:grid-cols-[1fr_24.5rem_1fr] lg:gap-10 lg:px-8 lg:py-5">
        <JobBar
          job={job}
          canUndoClear={canUndoClear}
          isBasic={reels[0]?.match?.isBasic === true}
          style={screen.style}
          onDescribe={describeJob}
          onClear={() => job && clearJob(job.id)}
          onUndoClear={undoClearJob}
          onClearStyle={() => {
            setReturning(false);
            replace({ view: 'swipe' });
          }}
          onBackToGrid={() => open(screen.style ? { style: screen.style } : {})}
        />
        <section
          aria-label="Edits feed"
          className="reel-area min-h-0 w-full flex-1 self-center overflow-hidden sm:max-w-[24.5rem] sm:rounded-2xl lg:h-full lg:self-auto"
        >
          {feedReels.length > 0 ? (
            <ReelFeed
              reels={feedReels}
              activeIndex={activeIndex}
              onActiveChange={setActiveId}
              onOpenProfile={({ id, editorId }) => {
                setActiveId(id);
                open({ editorId });
              }}
              onHire={({ id, editorId }) => {
                setActiveId(id);
                startChatWithEditor(editorId);
              }}
              returning={returning}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              {feed.status === 'loading' && <Message title="Loading edits…" />}
              {feed.status === 'error' && <Message title="Edits did not load" text={feed.message} />}
              {feed.status === 'ready' && (
                <Message
                  title={screen.style ? 'No edits with this style' : 'No edits yet'}
                  text={
                    screen.style
                      ? 'Clear the style to see all edits.'
                      : "Editors' work will appear here once it is added."
                  }
                />
              )}
            </div>
          )}
        </section>
      </div>
    );
  }

  function renderScreen() {
    if (screen.account) {
      return (
        <AccountScreen
          key={accountSection ?? 'default'}
          role="creator"
          userName={userName || 'Creator'}
          userEmail={userEmail}
          identity={identity}
          initialSection={accountSection}
          onBack={() => {
            setAccountSection(undefined);
            history.back();
          }}
          onUserUpdated={onUserUpdated}
          onSignOut={onSignOut}
        />
      );
    }

    if (screen.job) {
      return (
        <JobFlow
          identity={identity}
          startText={screen.text}
          startMode={screen.mode}
          onSaved={jobSaved}
          onBack={() => history.back()}
        />
      );
    }

    if (screen.messages) {
      return (
        <ChatInbox
          identity={identity}
          initialThreadId={screen.chatId}
          initialThread={openedThread?.id === screen.chatId ? openedThread : undefined}
          startError={chatStartError}
          onRetryStart={pendingChatEditorId ? () => startChatWithEditor(pendingChatEditorId) : undefined}
          onThreadOpened={(thread) => markChatSeen(thread.id, thread.messageCount)}
          onSelectThread={(chatId) => {
            setChatStartError(null);
            if (!chatId) {
              setOpenedThread(undefined);
              setRequestsKey((count) => count + 1);
            } else {
              const found = chatList.find((item) => item.id === chatId);
              if (found) markChatSeen(found.id, found.messageCount);
            }
            open(chatId ? { messages: true, chatId } : { messages: true });
          }}
          onOpenRequest={(briefId) => {
            // Refresh requests so a newly accepted AI pitch from chat appears right away.
            setRequestsKey((k) => k + 1);
            open({ requests: true, requestId: briefId });
          }}
        />
      );
    }

    if (screen.requests) {
      return (
        <MyRequests
          identity={identity}
          requests={requests}
          drafts={savedDrafts}
          pitches={incomingPitches}
          selectedId={screen.requestId}
          initialSection={postingsSection}
          onSelectRequest={(requestId) => open({ requests: true, requestId })}
          onBackToList={() => open({ requests: true })}
          onResumeDraft={(draft) => open({ hire: draft.editorId })}
          onDiscardDraft={(draft) => {
            const headers: Record<string, string> = identity.id
              ? { 'X-Role': identity.role, 'X-User-Id': identity.id }
              : {};
            void fetch(
              `/api/my/drafts/${encodeURIComponent(draft.jobId)}/${encodeURIComponent(draft.editorId)}`,
              { method: 'DELETE', headers, credentials: 'same-origin' },
            ).then(() => setRequestsKey((k) => k + 1));
          }}
          onHirePitch={(pitch) => {
            void sendApi<{ brief: Brief; pitch: JobPitch }>(
              `/api/my/pitches/${encodeURIComponent(pitch.id)}/hire`,
              identity,
              {},
            ).then(({ brief }) => {
              setRequestsKey((k) => k + 1);
              open({ requests: true, requestId: brief.id });
            });
          }}
          onDeclinePitch={(pitch) => {
            void sendApi(`/api/my/pitches/${encodeURIComponent(pitch.id)}/decline`, identity, {}).then(() =>
              setRequestsKey((k) => k + 1),
            );
          }}
          onRefresh={() => setRequestsKey((k) => k + 1)}
        />
      );
    }

    const profileReels = reels.filter((reel) => reel.editorId === screen.editorId);
    if (profileReels.length > 0) {
      return (
        <EditorProfile
          editor={profileReels[0].editor}
          reels={profileReels}
          identity={identity}
          onHire={() => startChatWithEditor(profileReels[0].editorId)}
          onBack={() => history.back()}
        />
      );
    }

    // On the first load, wait to know what was already sent. Later refreshes must not close the brief.
    const isFirstLoad = requestsKey === 0 && requests.status === 'loading';
    const hireReel = isFirstLoad ? undefined : reels.find((reel) => reel.editorId === screen.hire);
    if (hireReel && job) {
      const existingDraft = savedDrafts.find((item) => item.jobId === job.id && item.editorId === hireReel.editorId);
      return (
        <HireFlow
          key={`${job.id} ${hireReel.editorId}`}
          identity={identity}
          job={job}
          editor={hireReel.editor}
          alreadySent={sentRequests.some((item) => item.jobId === job.id && item.editorId === hireReel.editorId)}
          savedDraft={existingDraft}
          onDraftSaved={() => setRequestsKey((k) => k + 1)}
          onSent={() => setRequestsKey((k) => k + 1)}
          onSeeRequests={() => replace({ requests: true })}
          onBack={() => history.back()}
        />
      );
    }

    if (screen.view === 'swipe') return renderFeed();
    return (
      <CreatorHome
        style={screen.style}
        feed={feed}
        onSelectStyle={(nextStyle) => replace(nextStyle ? { style: nextStyle } : {})}
        onOpenSwipe={(reelId) => openSwipe(reelId, screen.style)}
        onOpenProfile={({ id, editorId }) => {
          setActiveId(id);
          open({ editorId });
        }}
        onHire={({ id, editorId }) => {
          setActiveId(id);
          startChatWithEditor(editorId);
        }}
      />
    );
  }

  // Creator navigation: Explore, Messages (direct chat + AI pitch), and Postings.
  const current = screen.messages ? 'messages' : screen.requests ? 'requests' : 'explore';
  const chatList = chatsState.status === 'ready' ? chatsState.data : [];
  const walletTxs = walletState.status === 'ready' ? walletState.data.transactions : [];
  const pendingPitchList = incomingPitches.filter((pitch) => pitch.status === 'pending');

  function markOneNotifRead(id: string) {
    if (seenNotifs.has(id)) return;
    const next = new Set(seenNotifs);
    next.add(id);
    setSeenNotifs(next);
    try {
      localStorage.setItem(SEEN_NOTIFS_KEY, JSON.stringify([...next]));
    } catch {
      // Ignore storage errors.
    }
  }

  // Notifications panel shows ONLY requests received/answered and wallet payments (added/deducted).
  const notificationItems: NotificationItem[] = [
    ...pendingPitchList.map((pitch) => ({
      id: `pitch:${pitch.id}`,
      kind: 'request' as const,
      title: `${pitch.editorName} sent a request`,
      subtitle: pitch.note,
      unread: !seenNotifs.has(`pitch:${pitch.id}`),
      onOpen: () => {
        markOneNotifRead(`pitch:${pitch.id}`);
        setPostingsSection('requests');
        openRequests();
      },
    })),
    ...sentRequests
      .filter((brief) => brief.status !== 'sent')
      .map((brief) => ({
        id: `brief:${brief.id}:${brief.status}`,
        kind: 'request' as const,
        title: `${brief.editorName} ${brief.status} your pitch`,
        subtitle: brief.content.goal,
        unread: !seenNotifs.has(`brief:${brief.id}:${brief.status}`),
        onOpen: () => {
          markOneNotifRead(`brief:${brief.id}:${brief.status}`);
          open({ requests: true, requestId: brief.id });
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
          open({ account: true });
        },
      })),
  ];

  // Unread messages badge clears automatically once a chat is opened.
  const unreadMessageCount = chatList.filter(
    (thread) =>
      thread.messageCount > 0 &&
      thread.id !== screen.chatId &&
      thread.messageCount > (seenChats[thread.id] ?? 0),
  ).length;

  function markNotificationsRead() {
    const next = new Set(seenNotifs);
    for (const item of notificationItems) next.add(item.id);
    setSeenNotifs(next);
    try {
      localStorage.setItem(SEEN_NOTIFS_KEY, JSON.stringify([...next]));
    } catch {
      // Ignore storage errors.
    }
  }

  return (
    <Shell
      role="creator"
      onRoleChange={onRoleChange}
      userName={userName || 'Creator'}
      onOpenAccount={() => open({ account: true })}
      notifications={notificationItems}
      onMarkNotificationsRead={markNotificationsRead}
      screenKey={JSON.stringify(screen)}
      nav={[
        { label: 'Explore', icon: 'home', isCurrent: current === 'explore', onOpen: () => open({}) },
        {
          label: 'Messages',
          icon: 'chat',
          isCurrent: current === 'messages',
          badge: unreadMessageCount,
          onOpen: () => {
            setChatStartError(null);
            setRequestsKey((count) => count + 1);
            open({ messages: true });
          },
        },
        {
          label: 'Postings',
          icon: 'requests',
          isCurrent: current === 'requests',
          badge: pendingPitchList.length,
          onOpen: openRequests,
        },
      ]}
    >
      {renderScreen()}
    </Shell>
  );
}
