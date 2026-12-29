import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createMemoryStore, type Store, type StoreData } from './store.ts';

export const DEFAULT_LOCAL_DB = path.join(import.meta.dirname, '../data/local-db.json');

type PersistedState = Pick<
  StoreData,
  | 'editors'
  | 'reels'
  | 'embeddings'
  | 'jobs'
  | 'briefs'
  | 'messages'
  | 'deliveries'
  | 'deliveryComments'
  | 'reviews'
  | 'pitchDrafts'
  | 'walletBalances'
  | 'walletTransactions'
  | 'reports'
  | 'pitches'
  | 'directThreads'
  | 'directMessages'
  | 'users'
>;

// Loads saved local JSON state and ensures sample editors/reels exist alongside user-created data.
async function loadState(
  filePath: string,
  seed: Partial<StoreData>,
): Promise<PersistedState> {
  let saved: Partial<PersistedState> = {};
  try {
    saved = JSON.parse(await readFile(filePath, 'utf8')) as Partial<PersistedState>;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('Could not read local DB, starting fresh:', (error as Error).message);
    }
  }

  const editors = [...(saved.editors ?? [])];
  for (const sample of seed.editors ?? []) {
    const idx = editors.findIndex((item) => item.id === sample.id);
    if (idx === -1) editors.push({ ...sample });
    else editors[idx] = { ...sample, ...editors[idx] };
  }
  const reels = [...(saved.reels ?? [])];
  for (const sample of seed.reels ?? []) {
    if (!reels.some((item) => item.id === sample.id)) reels.push({ ...sample });
  }
  const embeddings = { ...(seed.embeddings ?? {}), ...(saved.embeddings ?? {}) };
  const users = [...(saved.users ?? [])];
  for (const sampleUser of seed.users ?? []) {
    if (!users.some((item) => item.email === sampleUser.email)) users.push({ ...sampleUser });
  }

  return {
    editors,
    reels,
    embeddings,
    jobs: saved.jobs ?? [],
    briefs: saved.briefs ?? [],
    messages: saved.messages ?? [],
    deliveries: saved.deliveries ?? [],
    deliveryComments: saved.deliveryComments ?? [],
    reviews: saved.reviews ?? [],
    pitchDrafts: saved.pitchDrafts ?? [],
    walletBalances: saved.walletBalances ?? {},
    walletTransactions: saved.walletTransactions ?? [],
    reports: saved.reports ?? [],
    pitches: saved.pitches ?? [],
    directThreads: saved.directThreads ?? [],
    directMessages: saved.directMessages ?? [],
    users,
  };
}

// Persistent local JSON Store so accounts, profiles, jobs, briefs, chats, and wallets survive restarts.
export async function createFileStore(
  filePath = DEFAULT_LOCAL_DB,
  seed: Partial<StoreData> = {},
): Promise<Store> {
  const state = await loadState(filePath, seed);
  const inner = createMemoryStore(state);

  // Serialize writes so two concurrent requests never race on the temp file.
  let writeQueue = Promise.resolve();
  function persist(): Promise<void> {
    writeQueue = writeQueue.then(async () => {
      await mkdir(path.dirname(filePath), { recursive: true });
      const tmp = `${filePath}.tmp`;
      await writeFile(tmp, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
      await rename(tmp, filePath);
    });
    return writeQueue;
  }

  async function saveAfter<T>(work: Promise<T>): Promise<T> {
    const result = await work;
    await persist();
    return result;
  }

  return {
    listEditorOptions: () => inner.listEditorOptions(),
    getEditor: (id) => inner.getEditor(id),
    updateEditor: (id, update) => saveAfter(inner.updateEditor(id, update)),
    listFeed: () => inner.listFeed(),
    getEmbeddings: () => inner.getEmbeddings(),
    listReelsByEditor: (editorId) => inner.listReelsByEditor(editorId),
    addReel: (reel) => saveAfter(inner.addReel(reel)),
    saveReelAnalysis: (reelId, analysis, embeddings) => saveAfter(inner.saveReelAnalysis(reelId, analysis, embeddings)),
    saveReelVerification: (reelId, verification) => saveAfter(inner.saveReelVerification(reelId, verification)),
    addJob: (creatorId, details) => saveAfter(inner.addJob(creatorId, details)),
    getJob: (creatorId, jobId) => inner.getJob(creatorId, jobId),
    listJobsByCreator: (creatorId) => inner.listJobsByCreator(creatorId),
    listOpenJobs: () => inner.listOpenJobs(),
    closeJob: (creatorId, jobId) => saveAfter(inner.closeJob(creatorId, jobId)),
    addPitch: (pitch) => saveAfter(inner.addPitch(pitch)),
    listPitchesByCreator: (creatorId) => inner.listPitchesByCreator(creatorId),
    listPitchesByEditor: (editorId) => inner.listPitchesByEditor(editorId),
    hireFromPitch: (creatorId, pitchId) => saveAfter(inner.hireFromPitch(creatorId, pitchId)),
    declinePitch: (creatorId, pitchId) => saveAfter(inner.declinePitch(creatorId, pitchId)),
    saveMatch: (jobId, match) => saveAfter(inner.saveMatch(jobId, match)),
    getMatch: (creatorId, jobId) => inner.getMatch(creatorId, jobId),
    addBrief: (brief) => saveAfter(inner.addBrief(brief)),
    findBrief: (jobId, editorId) => inner.findBrief(jobId, editorId),
    getBriefForCaller: (role, userId, briefId) => inner.getBriefForCaller(role, userId, briefId),
    saveTranslation: (briefId, translation) => saveAfter(inner.saveTranslation(briefId, translation)),
    answerBrief: (editorId, briefId, status) => saveAfter(inner.answerBrief(editorId, briefId, status)),
    requestDeadlineExtension: (editorId, briefId, requestedDeadline, reason) =>
      saveAfter(inner.requestDeadlineExtension(editorId, briefId, requestedDeadline, reason)),
    answerDeadlineExtension: (creatorId, briefId, decision) =>
      saveAfter(inner.answerDeadlineExtension(creatorId, briefId, decision)),
    cancelBriefWithRefund: (creatorId, briefId) => saveAfter(inner.cancelBriefWithRefund(creatorId, briefId)),
    autoApproveStaleDeliveries: async (briefId, nowMs) => {
      const changed = await inner.autoApproveStaleDeliveries(briefId, nowMs);
      if (changed) await persist();
      return changed;
    },
    listBriefsByCreator: (creatorId) => inner.listBriefsByCreator(creatorId),
    listBriefsByEditor: (editorId) => inner.listBriefsByEditor(editorId),
    listMessages: (briefId) => inner.listMessages(briefId),
    addMessage: (briefId, senderRole, text) => saveAfter(inner.addMessage(briefId, senderRole, text)),
    listDeliveries: (briefId) => inner.listDeliveries(briefId),
    addDelivery: (briefId, deliveryId, videoUrl, note) =>
      saveAfter(inner.addDelivery(briefId, deliveryId, videoUrl, note)),
    reviewDelivery: (briefId, deliveryId, decision, revisionNote, maxRevisions) =>
      saveAfter(inner.reviewDelivery(briefId, deliveryId, decision, revisionNote, maxRevisions)),
    addDeliveryComment: (briefId, deliveryId, authorRole, timestampSeconds, text) =>
      saveAfter(inner.addDeliveryComment(briefId, deliveryId, authorRole, timestampSeconds, text)),
    toggleDeliveryCommentResolved: (briefId, deliveryId, commentId, resolved) =>
      saveAfter(inner.toggleDeliveryCommentResolved(briefId, deliveryId, commentId, resolved)),
    listReviewsByEditor: (editorId) => inner.listReviewsByEditor(editorId),
    findReviewByBrief: (briefId) => inner.findReviewByBrief(briefId),
    addReview: (review) => saveAfter(inner.addReview(review)),
    listPitchDrafts: (creatorId) => inner.listPitchDrafts(creatorId),
    savePitchDraft: (creatorId, draft) => saveAfter(inner.savePitchDraft(creatorId, draft)),
    deletePitchDraft: (creatorId, jobId, editorId) => saveAfter(inner.deletePitchDraft(creatorId, jobId, editorId)),
    getWallet: (userId, role) => inner.getWallet(userId, role),
    topUpWallet: (userId, amount, note) => saveAfter(inner.topUpWallet(userId, amount, note)),
    holdEscrow: (creatorId, briefId) => saveAfter(inner.holdEscrow(creatorId, briefId)),
    releaseEscrow: (briefId) => saveAfter(inner.releaseEscrow(briefId)),
    submitUpiReference: (creatorId, briefId, reference) =>
      saveAfter(inner.submitUpiReference(creatorId, briefId, reference)),
    confirmUpiPayment: (editorId, briefId) => saveAfter(inner.confirmUpiPayment(editorId, briefId)),
    addReport: (report) => saveAfter(inner.addReport(report)),
    listReports: () => inner.listReports(),
    getOrCreateDirectThread: (creatorId, creatorName, editorId) =>
      saveAfter(inner.getOrCreateDirectThread(creatorId, creatorName, editorId)),
    listDirectThreads: (role, userId) => inner.listDirectThreads(role, userId),
    getDirectThread: (role, userId, threadId) => inner.getDirectThread(role, userId, threadId),
    listDirectMessages: (role, userId, threadId) => inner.listDirectMessages(role, userId, threadId),
    addDirectMessage: (role, userId, threadId, input) =>
      saveAfter(inner.addDirectMessage(role, userId, threadId, input)),
    findUserByEmail: (email) => inner.findUserByEmail(email),
    findUserById: (id) => inner.findUserById(id),
    addUser: (user) => saveAfter(inner.addUser(user)),
    updateUserName: (id, name) => saveAfter(inner.updateUserName(id, name)),
    updateUserPassword: (id, passwordHash) => saveAfter(inner.updateUserPassword(id, passwordHash)),
  };
}
