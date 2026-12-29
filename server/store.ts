import { randomUUID } from 'node:crypto';
import type { Brief, BriefContent, BriefStatus, BriefTranslation, ChatAttachment, ChatThreadSummary, ContentReport, Delivery, DeliveryComment, DirectMessage, Editor, EditorOption, FeedReel, Job, JobDetails, JobPitch, PaymentStatus, PitchDraft, Reel, ReelAnalysis, ReelVerification, RequestMessage, Review, Role, WalletSummary, WalletTransaction } from '../src/types.ts';
import type { AuthUser } from './auth.ts';
import { plainBrief } from './brief.ts';
import { decryptAtRest, encryptAtRest } from './crypto.ts';
import type { EditorProfileUpdate } from './editorProfile.ts';
import type { ReelEmbeddings, SavedEmbeddings } from './embeddings.ts';
import type { JobMatch } from './matchJob.ts';

// All data access goes through this interface. The functions are async so that
// memory can be replaced by Firestore without changing the routes.
export interface Store {
  listEditorOptions(): Promise<EditorOption[]>;
  getEditor(id: string): Promise<Editor | null>;
  updateEditor(id: string, update: EditorProfileUpdate): Promise<Editor | null>;
  listFeed(): Promise<FeedReel[]>;
  getEmbeddings(): Promise<SavedEmbeddings>;
  listReelsByEditor(editorId: string): Promise<Reel[]>;
  addReel(reel: Reel): Promise<Reel>;
  saveReelAnalysis(reelId: string, analysis: ReelAnalysis, embeddings?: ReelEmbeddings): Promise<Reel | null>;
  saveReelVerification(reelId: string, verification: ReelVerification): Promise<Reel | null>;
  addJob(creatorId: string, details: JobDetails): Promise<Job>;
  // Gives null when the job does not exist or belongs to someone else.
  getJob(creatorId: string, jobId: string): Promise<Job | null>;
  listJobsByCreator(creatorId: string): Promise<Job[]>;
  // Open requirements board for editors (never exposes creatorId).
  listOpenJobs(): Promise<Job[]>;
  closeJob(creatorId: string, jobId: string): Promise<Job | null>;
  addPitch(pitch: Omit<JobPitch, 'id' | 'status' | 'createdAt'>): Promise<JobPitch | 'already pitched' | 'job closed'>;
  listPitchesByCreator(creatorId: string): Promise<JobPitch[]>;
  listPitchesByEditor(editorId: string): Promise<JobPitch[]>;
  hireFromPitch(creatorId: string, pitchId: string): Promise<{ brief: Brief; pitch: JobPitch } | 'not found' | 'already handled'>;
  declinePitch(creatorId: string, pitchId: string): Promise<JobPitch | 'not found' | 'already handled'>;
  saveMatch(jobId: string, match: JobMatch): Promise<void>;
  // Gives null when the job does not exist or belongs to someone else.
  getMatch(creatorId: string, jobId: string): Promise<JobMatch | null>;
  // One job can be sent to an editor once. A second try gives back the first brief,
  // so checking and adding must stay one single step in any database.
  addBrief(brief: Omit<Brief, 'id' | 'status'>): Promise<{ brief: Brief; isNew: boolean }>;
  findBrief(jobId: string, editorId: string): Promise<Brief | null>;
  // Gives null when the brief does not exist or does not belong to this caller.
  getBriefForCaller(role: Role, userId: string, briefId: string): Promise<Brief | null>;
  saveTranslation(briefId: string, translation: BriefTranslation | null): Promise<Brief>;
  // Also one single step: only the chosen editor can answer, and only once.
  answerBrief(
    editorId: string,
    briefId: string,
    status: Exclude<BriefStatus, 'sent' | 'cancelled'>,
  ): Promise<Brief | 'not found' | 'already answered'>;
  // Order lifecycle: deadline extensions, creator cancel+refund, and 72h auto-approval.
  requestDeadlineExtension(
    editorId: string,
    briefId: string,
    requestedDeadline: string,
    reason: string,
  ): Promise<Brief | 'not found' | 'invalid state'>;
  answerDeadlineExtension(
    creatorId: string,
    briefId: string,
    decision: 'approved' | 'declined',
  ): Promise<Brief | 'not found' | 'invalid state'>;
  cancelBriefWithRefund(creatorId: string, briefId: string): Promise<Brief | 'not found' | 'invalid state'>;
  autoApproveStaleDeliveries(briefId: string, nowMs?: number): Promise<boolean>;
  listBriefsByCreator(creatorId: string): Promise<Brief[]>;
  listBriefsByEditor(editorId: string): Promise<Brief[]>;
  // Chat messages on an accepted request.
  listMessages(briefId: string): Promise<RequestMessage[]>;
  addMessage(briefId: string, senderRole: Role, text: string): Promise<RequestMessage>;
  // Draft video deliveries and creator reviews on an accepted request.
  listDeliveries(briefId: string): Promise<Delivery[]>;
  addDelivery(briefId: string, deliveryId: string, videoUrl: string, note: string): Promise<Delivery>;
  reviewDelivery(
    briefId: string,
    deliveryId: string,
    decision: 'approved' | 'revision_requested',
    revisionNote: string | null,
    maxRevisions: number,
  ): Promise<Delivery | 'not found' | 'already reviewed' | 'no revisions left'>;
  // Frame-accurate timestamped review comments on a draft delivery.
  addDeliveryComment(
    briefId: string,
    deliveryId: string,
    authorRole: Role,
    timestampSeconds: number,
    text: string,
  ): Promise<DeliveryComment | 'not found'>;
  toggleDeliveryCommentResolved(
    briefId: string,
    deliveryId: string,
    commentId: string,
    resolved: boolean,
  ): Promise<DeliveryComment | 'not found'>;
  // Verified post-completion reviews (one per completed brief).
  listReviewsByEditor(editorId: string): Promise<Review[]>;
  findReviewByBrief(briefId: string): Promise<Review | null>;
  addReview(review: Omit<Review, 'id' | 'createdAt'>): Promise<Review | 'already reviewed'>;
  // Saved pitch drafts (one per creator + job + editor).
  listPitchDrafts(creatorId: string): Promise<PitchDraft[]>;
  savePitchDraft(creatorId: string, draft: Omit<PitchDraft, 'id' | 'updatedAt'>): Promise<PitchDraft>;
  deletePitchDraft(creatorId: string, jobId: string, editorId: string): Promise<void>;
  // In-app wallet escrow & direct UPI payment state.
  getWallet(userId: string, role: Role): Promise<WalletSummary>;
  topUpWallet(userId: string, amount: number, note: string): Promise<WalletSummary>;
  holdEscrow(creatorId: string, briefId: string): Promise<Brief | 'not found' | 'invalid state' | 'insufficient balance'>;
  releaseEscrow(briefId: string): Promise<Brief | null>;
  submitUpiReference(creatorId: string, briefId: string, reference: string): Promise<Brief | 'not found' | 'invalid state'>;
  confirmUpiPayment(editorId: string, briefId: string): Promise<Brief | 'not found' | 'invalid state'>;
  // Abuse and stolen-work reports for moderation.
  addReport(report: Omit<ContentReport, 'id' | 'createdAt'>): Promise<ContentReport>;
  listReports(): Promise<ContentReport[]>;
  // Direct creator ↔ editor chat threads (chat-first pitching & attachments).
  getOrCreateDirectThread(creatorId: string, creatorName: string, editorId: string): Promise<ChatThreadSummary | null>;
  listDirectThreads(role: Role, userId: string): Promise<ChatThreadSummary[]>;
  getDirectThread(role: Role, userId: string, threadId: string): Promise<ChatThreadSummary | null>;
  listDirectMessages(role: Role, userId: string, threadId: string): Promise<DirectMessage[] | null>;
  addDirectMessage(
    role: Role,
    userId: string,
    threadId: string,
    input: {
      senderName: string;
      kind: 'text' | 'attachment' | 'pitch';
      text: string;
      attachment?: ChatAttachment | null;
      briefId?: string | null;
    },
  ): Promise<DirectMessage | null>;
  // Auth users (used when AUTH_SECRET is enabled).
  findUserByEmail(email: string): Promise<AuthUser | null>;
  findUserById(id: string): Promise<AuthUser | null>;
  addUser(user: Omit<AuthUser, 'id'>): Promise<AuthUser | 'exists'>;
  updateUserName(id: string, name: string): Promise<AuthUser | null>;
  updateUserPassword(id: string, passwordHash: string): Promise<boolean>;
}

export interface StoredDirectThread {
  id: string;
  creatorId: string;
  creatorName: string;
  editorId: string;
  createdAt: string;
}

export interface StoreData {
  editors: Editor[];
  reels: Reel[];
  embeddings: SavedEmbeddings;
  // The owner is kept beside the job, so the private ID is never sent out.
  jobs: { creatorId: string; job: Job; match?: JobMatch }[];
  briefs: Brief[];
  messages: RequestMessage[];
  deliveries: Delivery[];
  deliveryComments: DeliveryComment[];
  reviews: Review[];
  pitchDrafts: { creatorId: string; draft: PitchDraft }[];
  walletBalances: Record<string, number>;
  walletTransactions: WalletTransaction[];
  reports: ContentReport[];
  pitches: JobPitch[];
  directThreads: StoredDirectThread[];
  directMessages: DirectMessage[];
  users: AuthUser[];
}

const DEFAULT_CREATOR_CREDITS = 10_000; // starter demo credits in rupees
export const AUTO_APPROVE_MS = 72 * 60 * 60 * 1000; // 72 hours

// Keeps data in memory. It is lost when the server restarts.
export function createMemoryStore(initial: Partial<StoreData> = {}): Store {
  const data: StoreData = {
    editors: [], reels: [], embeddings: {}, jobs: [], briefs: [], messages: [], deliveries: [], deliveryComments: [], reviews: [],
    pitchDrafts: [], walletBalances: {}, walletTransactions: [], reports: [], pitches: [], directThreads: [],
    directMessages: [], users: [],
    ...initial,
  };

  function summariseThread(thread: StoredDirectThread, viewerRole: Role): ChatThreadSummary | null {
    const editor = data.editors.find((item) => item.id === thread.editorId);
    if (!editor) return null;
    const msgs = data.directMessages.filter((item) => item.threadId === thread.id);
    const last = msgs.at(-1);
    const lastMessage = last
      ? last.kind === 'pitch'
        ? 'Sent a structured pitch'
        : last.kind === 'attachment'
          ? `Attachment: ${last.attachment?.name ?? 'File'}`
          : decryptAtRest(last.text)
      : 'Start the conversation…';
    return {
      id: thread.id,
      editorId: editor.id,
      editorName: editor.name,
      editorCity: editor.city,
      peerName: viewerRole === 'creator' ? editor.name : thread.creatorName,
      lastMessage,
      lastAt: last?.createdAt ?? thread.createdAt,
      messageCount: msgs.length,
    };
  }

  function findOwnedThread(role: Role, userId: string, threadId: string): StoredDirectThread | undefined {
    return data.directThreads.find(
      (thread) =>
        thread.id === threadId && (role === 'creator' ? thread.creatorId === userId : thread.editorId === userId),
    );
  }

  function ensureBalance(userId: string, role: Role): number {
    if (data.walletBalances[userId] === undefined) {
      data.walletBalances[userId] = role === 'creator' ? DEFAULT_CREATOR_CREDITS : 0;
    }
    return data.walletBalances[userId];
  }

  return {
    async listEditorOptions() {
      return data.editors.map(({ id, name }) => ({ id, name }));
    },
    async getEditor(id) {
      return data.editors.find((editor) => editor.id === id) ?? null;
    },
    async updateEditor(id, update) {
      const editor = data.editors.find((item) => item.id === id);
      if (!editor) return null;
      Object.assign(editor, update);
      return editor;
    },
    async listFeed() {
      return data.reels.flatMap((reel) => {
        const base = data.editors.find((item) => item.id === reel.editorId);
        if (!base) return []; // skip a reel without an editor
        const liveReviews = data.reviews.filter((r) => r.editorId === base.id);
        const liveCompleted = data.deliveries.filter((d) => {
          if (d.status !== 'approved') return false;
          const brief = data.briefs.find((b) => b.id === d.briefId);
          return brief?.editorId === base.id;
        }).length;
        const editor: Editor =
          liveReviews.length > 0 || liveCompleted > 0
            ? {
                ...base,
                rating:
                  liveReviews.length > 0
                    ? Math.round((liveReviews.reduce((s, r) => s + r.rating, 0) / liveReviews.length) * 10) / 10
                    : base.rating,
                reviewCount: liveReviews.length > 0 ? liveReviews.length : base.reviewCount,
                completedOrders: (base.completedOrders ?? 0) + liveCompleted,
              }
            : base;
        return [{ ...reel, editor }];
      });
    },
    async getEmbeddings() {
      return data.embeddings;
    },
    async listReelsByEditor(editorId) {
      return data.reels.filter((reel) => reel.editorId === editorId);
    },
    async addReel(reel) {
      data.reels.push(reel);
      return reel;
    },
    async saveReelAnalysis(reelId, analysis, embeddings) {
      const reel = data.reels.find((item) => item.id === reelId);
      if (!reel) return null;
      reel.analysis = analysis;
      if (embeddings) data.embeddings[reelId] = { ...data.embeddings[reelId], ...embeddings };
      return reel;
    },
    async saveReelVerification(reelId, verification) {
      const reel = data.reels.find((item) => item.id === reelId);
      if (!reel) return null;
      reel.verification = verification;
      return reel;
    },
    async addJob(creatorId, details) {
      const job: Job = { id: randomUUID(), ...details, ...(details.isOpen ? { status: 'open' as const } : {}) };
      data.jobs.push({ creatorId, job });
      return job;
    },
    async getJob(creatorId, jobId) {
      return data.jobs.find((entry) => entry.job.id === jobId && entry.creatorId === creatorId)?.job ?? null;
    },
    async listOpenJobs() {
      return data.jobs
        .filter((entry) => entry.job.isOpen && entry.job.status !== 'closed')
        .map((entry) => entry.job)
        .reverse();
    },
    async closeJob(creatorId, jobId) {
      const entry = data.jobs.find((item) => item.job.id === jobId && item.creatorId === creatorId);
      if (!entry) return null;
      entry.job.status = 'closed';
      return entry.job;
    },
    async addPitch(pitch) {
      const entry = data.jobs.find((item) => item.job.id === pitch.jobId);
      if (!entry || !entry.job.isOpen || entry.job.status === 'closed') return 'job closed';
      if (data.pitches.some((item) => item.jobId === pitch.jobId && item.editorId === pitch.editorId)) {
        return 'already pitched';
      }
      const saved: JobPitch = {
        id: randomUUID(),
        ...pitch,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      data.pitches.push(saved);
      return saved;
    },
    async listPitchesByCreator(creatorId) {
      const jobIds = new Set(data.jobs.filter((entry) => entry.creatorId === creatorId).map((entry) => entry.job.id));
      return data.pitches.filter((pitch) => jobIds.has(pitch.jobId)).reverse();
    },
    async listPitchesByEditor(editorId) {
      return data.pitches.filter((pitch) => pitch.editorId === editorId).reverse();
    },
    async hireFromPitch(creatorId, pitchId) {
      const pitch = data.pitches.find((item) => item.id === pitchId);
      if (!pitch) return 'not found';
      const entry = data.jobs.find((item) => item.job.id === pitch.jobId && item.creatorId === creatorId);
      if (!entry) return 'not found';
      if (pitch.status !== 'pending') return 'already handled';

      const editor = data.editors.find((item) => item.id === pitch.editorId);
      const plain = plainBrief(entry.job);
      const content = Object.fromEntries(
        Object.entries(plain).map(([key, section]) => [key, section.text]),
      ) as BriefContent;

      const existingBrief = data.briefs.find((b) => b.jobId === entry.job.id && b.editorId === pitch.editorId);
      const brief: Brief = existingBrief ?? {
        id: randomUUID(),
        jobId: entry.job.id,
        editorId: pitch.editorId,
        editorName: pitch.editorName,
        content,
        translation: null,
        translationStatus: 'not needed',
        offerPrice: pitch.proposedPrice,
        revisions: 2,
        status: 'accepted',
        paymentMethod: 'wallet',
        paymentStatus: 'unpaid',
        upiReference: null,
        editorUpiId: editor?.upiId ?? null,
      };
      if (!existingBrief) data.briefs.push(brief);
      else brief.status = 'accepted';

      pitch.status = 'hired';
      entry.job.status = 'closed';
      return { brief, pitch };
    },
    async declinePitch(creatorId, pitchId) {
      const pitch = data.pitches.find((item) => item.id === pitchId);
      if (!pitch) return 'not found';
      const ownsJob = data.jobs.some((item) => item.job.id === pitch.jobId && item.creatorId === creatorId);
      if (!ownsJob) return 'not found';
      if (pitch.status !== 'pending') return 'already handled';
      pitch.status = 'declined';
      return pitch;
    },
    async addBrief(brief) {
      const existing = data.briefs.find((item) => item.jobId === brief.jobId && item.editorId === brief.editorId);
      if (existing) return { brief: existing, isNew: false };
      const added: Brief = { id: randomUUID(), ...brief, status: 'sent' };
      data.briefs.push(added);
      return { brief: added, isNew: true };
    },
    async findBrief(jobId, editorId) {
      return data.briefs.find((brief) => brief.jobId === jobId && brief.editorId === editorId) ?? null;
    },
    async getBriefForCaller(role, userId, briefId) {
      const brief = data.briefs.find((item) => item.id === briefId);
      if (!brief) return null;
      if (role === 'editor') return brief.editorId === userId ? brief : null;
      const ownsJob = data.jobs.some((entry) => entry.job.id === brief.jobId && entry.creatorId === userId);
      return ownsJob ? brief : null;
    },
    async saveTranslation(briefId, translation) {
      const brief = data.briefs.find((item) => item.id === briefId);
      if (!brief) throw new Error('The brief does not exist.');
      brief.translation = translation;
      brief.translationStatus = translation ? 'ready' : 'failed';
      return brief;
    },
    async answerBrief(editorId, briefId, status) {
      const brief = data.briefs.find((item) => item.id === briefId && item.editorId === editorId);
      if (!brief) return 'not found';
      if (brief.status !== 'sent') return 'already answered';
      brief.status = status;
      return brief;
    },
    async listJobsByCreator(creatorId) {
      return data.jobs.filter((entry) => entry.creatorId === creatorId).map((entry) => entry.job);
    },
    async saveMatch(jobId, match) {
      const entry = data.jobs.find((item) => item.job.id === jobId);
      if (entry) entry.match = match;
    },
    async getMatch(creatorId, jobId) {
      const entry = data.jobs.find((item) => item.job.id === jobId && item.creatorId === creatorId);
      return entry?.match ?? null;
    },
    async listBriefsByCreator(creatorId) {
      // A brief belongs to the creator who owns its job.
      const jobIds = new Set(
        data.jobs.filter((entry) => entry.creatorId === creatorId).map((entry) => entry.job.id),
      );
      return data.briefs.filter((brief) => jobIds.has(brief.jobId));
    },
    async listBriefsByEditor(editorId) {
      return data.briefs.filter((brief) => brief.editorId === editorId);
    },
    async listMessages(briefId) {
      return data.messages
        .filter((message) => message.briefId === briefId)
        .map((message) => ({ ...message, text: decryptAtRest(message.text) }));
    },
    async addMessage(briefId, senderRole, text) {
      const stored: RequestMessage = {
        id: randomUUID(),
        briefId,
        senderRole,
        text: encryptAtRest(text),
        createdAt: new Date().toISOString(),
      };
      data.messages.push(stored);
      return { ...stored, text };
    },
    async requestDeadlineExtension(editorId, briefId, requestedDeadline, reason) {
      const brief = data.briefs.find((item) => item.id === briefId && item.editorId === editorId);
      if (!brief) return 'not found';
      if (brief.status !== 'accepted') return 'invalid state';
      brief.extensionRequest = {
        requestedDeadline,
        reason,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      return brief;
    },
    async answerDeadlineExtension(creatorId, briefId, decision) {
      const ownsJob = (jobId: string) =>
        data.jobs.some((entry) => entry.job.id === jobId && entry.creatorId === creatorId);
      const brief = data.briefs.find((item) => item.id === briefId && ownsJob(item.jobId));
      if (!brief) return 'not found';
      if (brief.status !== 'accepted' || !brief.extensionRequest || brief.extensionRequest.status !== 'pending') {
        return 'invalid state';
      }
      brief.extensionRequest = { ...brief.extensionRequest, status: decision };
      if (decision === 'approved') {
        brief.deadlineDate = brief.extensionRequest.requestedDeadline;
        brief.content = { ...brief.content, deadline: brief.extensionRequest.requestedDeadline };
      }
      return brief;
    },
    async cancelBriefWithRefund(creatorId, briefId) {
      const ownsJob = (jobId: string) =>
        data.jobs.some((entry) => entry.job.id === jobId && entry.creatorId === creatorId);
      const brief = data.briefs.find((item) => item.id === briefId && ownsJob(item.jobId));
      if (!brief) return 'not found';
      if (brief.status !== 'accepted') return 'invalid state';
      const hasApproved = data.deliveries.some((d) => d.briefId === briefId && d.status === 'approved');
      if (hasApproved) return 'invalid state';
      brief.status = 'cancelled';
      if (brief.paymentStatus === 'escrow_held') {
        ensureBalance(creatorId, 'creator');
        data.walletBalances[creatorId] += brief.offerPrice;
        data.walletTransactions.push({
          id: randomUUID(),
          userId: creatorId,
          amount: brief.offerPrice,
          kind: 'escrow_refund',
          briefId: brief.id,
          note: `Order cancelled — automatic refund (${brief.editorName})`,
          createdAt: new Date().toISOString(),
        });
        brief.paymentStatus = 'refunded';
      }
      return brief;
    },
    async autoApproveStaleDeliveries(briefId, nowMs = Date.now()) {
      const brief = data.briefs.find((item) => item.id === briefId);
      if (!brief || brief.status !== 'accepted') return false;
      const latest = data.deliveries
        .filter((item) => item.briefId === briefId && item.status === 'submitted')
        .at(-1);
      if (!latest) return false;
      const submittedAt = Date.parse(latest.createdAt);
      if (!Number.isFinite(submittedAt) || nowMs - submittedAt < AUTO_APPROVE_MS) return false;
      latest.status = 'approved';
      if (brief.paymentStatus === 'escrow_held') {
        ensureBalance(brief.editorId, 'editor');
        data.walletBalances[brief.editorId] += brief.offerPrice;
        data.walletTransactions.push({
          id: randomUUID(),
          userId: brief.editorId,
          amount: brief.offerPrice,
          kind: 'escrow_release',
          briefId: brief.id,
          note: `Auto-approved after 72h (${brief.editorName})`,
          createdAt: new Date().toISOString(),
        });
        brief.paymentStatus = 'paid';
      }
      return true;
    },
    async listDeliveries(briefId) {
      return data.deliveries
        .filter((item) => item.briefId === briefId)
        .map((item) => ({
          ...item,
          comments: data.deliveryComments
            .filter((c) => c.briefId === briefId && c.deliveryId === item.id)
            .sort((a, b) => a.timestampSeconds - b.timestampSeconds || a.createdAt.localeCompare(b.createdAt)),
        }));
    },
    async addDeliveryComment(briefId, deliveryId, authorRole, timestampSeconds, text) {
      const exists = data.deliveries.some((item) => item.briefId === briefId && item.id === deliveryId);
      if (!exists) return 'not found';
      const saved: DeliveryComment = {
        id: randomUUID(),
        deliveryId,
        briefId,
        authorRole,
        timestampSeconds: Math.max(0, Math.round(timestampSeconds * 10) / 10),
        text,
        resolved: false,
        createdAt: new Date().toISOString(),
      };
      data.deliveryComments.push(saved);
      return saved;
    },
    async toggleDeliveryCommentResolved(briefId, deliveryId, commentId, resolved) {
      const comment = data.deliveryComments.find(
        (item) => item.briefId === briefId && item.deliveryId === deliveryId && item.id === commentId,
      );
      if (!comment) return 'not found';
      comment.resolved = resolved;
      return { ...comment };
    },
    async addDelivery(briefId, deliveryId, videoUrl, note) {
      const existing = data.deliveries.filter((item) => item.briefId === briefId);
      const delivery: Delivery = {
        id: deliveryId,
        briefId,
        version: existing.length + 1,
        videoUrl,
        note,
        createdAt: new Date().toISOString(),
        status: 'submitted',
        revisionNote: null,
      };
      data.deliveries.push(delivery);
      return delivery;
    },
    async reviewDelivery(briefId, deliveryId, decision, revisionNote, maxRevisions) {
      const all = data.deliveries.filter((item) => item.briefId === briefId);
      const target = all.find((item) => item.id === deliveryId);
      if (!target) return 'not found';
      if (target.status !== 'submitted') return 'already reviewed';
      if (decision === 'revision_requested') {
        const used = all.filter((item) => item.status === 'revision_requested').length;
        if (used >= maxRevisions) return 'no revisions left';
      }
      target.status = decision;
      target.revisionNote = decision === 'revision_requested' ? revisionNote : null;
      return target;
    },
    async listReviewsByEditor(editorId) {
      return data.reviews.filter((item) => item.editorId === editorId);
    },
    async findReviewByBrief(briefId) {
      return data.reviews.find((item) => item.briefId === briefId) ?? null;
    },
    async addReview(review) {
      if (data.reviews.some((item) => item.briefId === review.briefId)) return 'already reviewed';
      const added: Review = { id: randomUUID(), ...review, createdAt: new Date().toISOString() };
      data.reviews.push(added);
      return added;
    },
    async listPitchDrafts(creatorId) {
      return data.pitchDrafts
        .filter((entry) => entry.creatorId === creatorId)
        .map((entry) => entry.draft);
    },
    async savePitchDraft(creatorId, draft) {
      const existing = data.pitchDrafts.find(
        (entry) =>
          entry.creatorId === creatorId &&
          entry.draft.jobId === draft.jobId &&
          entry.draft.editorId === draft.editorId,
      );
      const updatedAt = new Date().toISOString();
      if (existing) {
        existing.draft = { ...existing.draft, ...draft, updatedAt };
        return existing.draft;
      }
      const saved: PitchDraft = { id: randomUUID(), ...draft, updatedAt };
      data.pitchDrafts.push({ creatorId, draft: saved });
      return saved;
    },
    async deletePitchDraft(creatorId, jobId, editorId) {
      const index = data.pitchDrafts.findIndex(
        (entry) =>
          entry.creatorId === creatorId && entry.draft.jobId === jobId && entry.draft.editorId === editorId,
      );
      if (index >= 0) data.pitchDrafts.splice(index, 1);
    },
    async getWallet(userId, role) {
      const balance = ensureBalance(userId, role);
      const creatorJobIds = new Set(
        data.jobs.filter((entry) => entry.creatorId === userId).map((entry) => entry.job.id),
      );
      const escrowHeld = data.briefs
        .filter((brief) => {
          const isMine = role === 'creator' ? creatorJobIds.has(brief.jobId) : brief.editorId === userId;
          return isMine && brief.paymentStatus === 'escrow_held';
        })
        .reduce((sum, brief) => sum + brief.offerPrice, 0);
      const transactions = data.walletTransactions.filter((tx) => tx.userId === userId).slice(-20).reverse();
      return { balance, escrowHeld, transactions };
    },
    async topUpWallet(userId, amount, note) {
      const current = ensureBalance(userId, 'creator');
      data.walletBalances[userId] = current + amount;
      data.walletTransactions.push({
        id: randomUUID(),
        userId,
        amount,
        kind: 'topup',
        note,
        createdAt: new Date().toISOString(),
      });
      return this.getWallet(userId, 'creator');
    },
    async holdEscrow(creatorId, briefId) {
      const brief = await this.getBriefForCaller('creator', creatorId, briefId);
      if (!brief) return 'not found';
      if (brief.status !== 'accepted' || (brief.paymentStatus && brief.paymentStatus !== 'unpaid')) {
        return 'invalid state';
      }
      const balance = ensureBalance(creatorId, 'creator');
      if (balance < brief.offerPrice) return 'insufficient balance';
      data.walletBalances[creatorId] = balance - brief.offerPrice;
      brief.paymentMethod = 'wallet';
      brief.paymentStatus = 'escrow_held';
      data.walletTransactions.push({
        id: randomUUID(),
        userId: creatorId,
        amount: -brief.offerPrice,
        kind: 'escrow_hold',
        briefId: brief.id,
        note: `Escrow held for ${brief.editorName}`,
        createdAt: new Date().toISOString(),
      });
      return brief;
    },
    async releaseEscrow(briefId) {
      const brief = data.briefs.find((item) => item.id === briefId);
      if (!brief || brief.paymentStatus !== 'escrow_held') return null;
      const editorBalance = ensureBalance(brief.editorId, 'editor');
      data.walletBalances[brief.editorId] = editorBalance + brief.offerPrice;
      brief.paymentStatus = 'paid';
      data.walletTransactions.push({
        id: randomUUID(),
        userId: brief.editorId,
        amount: brief.offerPrice,
        kind: 'escrow_release',
        briefId: brief.id,
        note: 'Escrow released on final approval',
        createdAt: new Date().toISOString(),
      });
      return brief;
    },
    async submitUpiReference(creatorId, briefId, reference) {
      const brief = await this.getBriefForCaller('creator', creatorId, briefId);
      if (!brief) return 'not found';
      if (brief.status !== 'accepted' || (brief.paymentStatus && brief.paymentStatus !== 'unpaid')) {
        return 'invalid state';
      }
      brief.paymentMethod = 'upi';
      brief.paymentStatus = 'upi_submitted' satisfies PaymentStatus;
      brief.upiReference = reference;
      return brief;
    },
    async confirmUpiPayment(editorId, briefId) {
      const brief = data.briefs.find((item) => item.id === briefId && item.editorId === editorId);
      if (!brief) return 'not found';
      if (brief.paymentStatus !== 'upi_submitted') return 'invalid state';
      brief.paymentStatus = 'paid';
      return brief;
    },
    async addReport(report) {
      const saved: ContentReport = { id: randomUUID(), ...report, createdAt: new Date().toISOString() };
      data.reports.push(saved);
      return saved;
    },
    async listReports() {
      return [...data.reports];
    },
    async getOrCreateDirectThread(creatorId, creatorName, editorId) {
      const editor = data.editors.find((item) => item.id === editorId);
      if (!editor) return null;
      let thread = data.directThreads.find((item) => item.creatorId === creatorId && item.editorId === editorId);
      if (!thread) {
        thread = {
          id: randomUUID(),
          creatorId,
          creatorName: creatorName.trim() || 'Creator',
          editorId,
          createdAt: new Date().toISOString(),
        };
        data.directThreads.push(thread);
      }
      return summariseThread(thread, 'creator');
    },
    async listDirectThreads(role, userId) {
      return data.directThreads
        .filter((thread) => (role === 'creator' ? thread.creatorId === userId : thread.editorId === userId))
        .map((thread) => summariseThread(thread, role))
        .filter((item): item is ChatThreadSummary => item !== null)
        .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
    },
    async getDirectThread(role, userId, threadId) {
      const thread = findOwnedThread(role, userId, threadId);
      return thread ? summariseThread(thread, role) : null;
    },
    async listDirectMessages(role, userId, threadId) {
      const thread = findOwnedThread(role, userId, threadId);
      if (!thread) return null;
      return data.directMessages
        .filter((item) => item.threadId === thread.id)
        .map((item) => {
          const decrypted = item.kind === 'text' ? { ...item, text: decryptAtRest(item.text) } : item;
          return decrypted.briefId
            ? { ...decrypted, brief: data.briefs.find((brief) => brief.id === decrypted.briefId) ?? null }
            : decrypted;
        });
    },
    async addDirectMessage(role, userId, threadId, input) {
      const thread = findOwnedThread(role, userId, threadId);
      if (!thread) return null;
      const saved: DirectMessage = {
        id: randomUUID(),
        threadId: thread.id,
        senderRole: role,
        senderName: input.senderName,
        kind: input.kind,
        text: input.kind === 'text' ? encryptAtRest(input.text) : input.text,
        attachment: input.attachment ?? null,
        briefId: input.briefId ?? null,
        createdAt: new Date().toISOString(),
      };
      data.directMessages.push(saved);
      const out = input.kind === 'text' ? { ...saved, text: input.text } : saved;
      return out.briefId
        ? { ...out, brief: data.briefs.find((brief) => brief.id === out.briefId) ?? null }
        : out;
    },
    async findUserByEmail(email) {
      const normalized = email.trim().toLowerCase();
      return data.users.find((user) => user.email === normalized) ?? null;
    },
    async findUserById(id) {
      return data.users.find((user) => user.id === id) ?? null;
    },
    async addUser(user) {
      const normalized = user.email.trim().toLowerCase();
      if (data.users.some((item) => item.email === normalized)) return 'exists';
      const created: AuthUser = { ...user, id: randomUUID(), email: normalized };
      data.users.push(created);
      if (created.role === 'editor') {
        data.editors.push({
          id: created.id,
          name: created.name,
          city: 'India',
          languages: ['English'],
          software: [],
          startingRate: 1000,
          turnaroundDays: 2,
          available: true,
          isSample: false,
        });
      }
      return created;
    },
    async updateUserName(id, name) {
      const user = data.users.find((item) => item.id === id);
      if (!user) return null;
      user.name = name;
      if (user.role === 'editor') {
        const editor = data.editors.find((item) => item.id === id);
        if (editor) editor.name = name;
      }
      return user;
    },
    async updateUserPassword(id, passwordHash) {
      const user = data.users.find((item) => item.id === id);
      if (!user) return false;
      user.passwordHash = passwordHash;
      return true;
    },
  };
}
