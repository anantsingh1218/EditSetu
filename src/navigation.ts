// Keeps the open screen and editor tab in the URL query string,
// so reloading or sharing a link returns to the same place.

export type JobStartMode = 'voice' | 'type' | 'upload';

export interface OpenScreen {
  view?: 'swipe'; // full-screen vertical swipe player on Explore
  style?: string; // filter Explore/Swipe by style
  editorId?: string; // an editor's profile
  job?: boolean; // describe a job
  text?: string; // typed prompt to start the job from (kept in history.state)
  mode?: JobStartMode; // how the creator chose to start describing (voice, type, upload)
  hireAfter?: string; // the editor to hire once the job is saved
  hire?: string; // the brief for this editor
  requests?: boolean; // my requests list
  requestId?: string; // one opened request detail page
  messages?: boolean; // direct creator ↔ editor chat inbox
  chatId?: string; // one opened direct chat thread
  account?: boolean; // user account & settings hub
}

export function creatorScreenUrl(screen: OpenScreen): string {
  const params = new URLSearchParams();
  if (screen.account) {
    params.set('screen', 'account');
  } else if (screen.chatId) {
    params.set('screen', 'messages');
    params.set('chat', screen.chatId);
  } else if (screen.messages) {
    params.set('screen', 'messages');
  } else if (screen.requestId) {
    params.set('screen', 'requests');
    params.set('id', screen.requestId);
  } else if (screen.requests) {
    params.set('screen', 'requests');
  } else if (screen.editorId) {
    params.set('screen', 'editor');
    params.set('editor', screen.editorId);
  } else if (screen.hire) {
    params.set('screen', 'hire');
    params.set('editor', screen.hire);
  } else if (screen.job) {
    params.set('screen', 'job');
    if (screen.hireAfter) params.set('hireAfter', screen.hireAfter);
  } else {
    if (screen.view === 'swipe') params.set('view', 'swipe');
    if (screen.style) params.set('style', screen.style);
  }
  const query = params.toString();
  return query ? `/?${query}` : '/';
}

export function readCreatorScreen(search: string, state: unknown): OpenScreen {
  const params = new URLSearchParams(search);
  const screen = params.get('screen');
  const saved = (state && typeof state === 'object' ? state : {}) as OpenScreen;

  if (screen === 'account') return { account: true };
  if (screen === 'messages') {
    const chatId = params.get('chat')?.trim();
    return chatId ? { messages: true, chatId } : { messages: true };
  }
  if (screen === 'requests') {
    const requestId = params.get('id')?.trim();
    return requestId ? { requests: true, requestId } : { requests: true };
  }
  if (screen === 'editor') {
    const editorId = params.get('editor')?.trim();
    return editorId ? { editorId } : {};
  }
  if (screen === 'hire') {
    const hire = params.get('editor')?.trim();
    return hire ? { hire } : {};
  }
  if (screen === 'job') {
    const hireAfter = params.get('hireAfter')?.trim();
    return {
      job: true,
      ...(hireAfter ? { hireAfter } : {}),
      ...(typeof saved.text === 'string' && saved.text ? { text: saved.text } : {}),
      ...(saved.mode ? { mode: saved.mode } : {}),
    };
  }

  const style = params.get('style')?.trim();
  const isSwipe = params.get('view') === 'swipe' || screen === 'edits' || screen === 'reels';
  return {
    ...(isSwipe ? { view: 'swipe' as const } : {}),
    ...(style ? { style } : {}),
  };
}

const EDITOR_TABS = ['jobs', 'edits', 'requests', 'messages'] as const;

export function readEditorTab(search: string): number {
  const tab = new URLSearchParams(search).get('tab');
  if (tab === 'reels') return 1; // keep older links working
  const index = EDITOR_TABS.indexOf(tab as (typeof EDITOR_TABS)[number]);
  return index >= 0 ? index : 0;
}

export function editorTabUrl(index: number): string {
  const tab = EDITOR_TABS[index];
  return tab && index > 0 ? `/?tab=${tab}` : '/';
}
