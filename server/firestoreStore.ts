import { randomUUID } from 'node:crypto';
import { Firestore } from '@google-cloud/firestore';
import type { Brief, BriefContent, BriefStatus, BriefTranslation, ChatThreadSummary, ContentReport, Delivery, DeliveryComment, DirectMessage, Editor, FeedReel, Job, JobPitch, PitchDraft, Reel, ReelAnalysis, ReelVerification, RequestMessage, Review, Role, WalletSummary, WalletTransaction } from '../src/types.ts';
import type { AuthUser } from './auth.ts';
import { plainBrief } from './brief.ts';
import { decryptAtRest, encryptAtRest } from './crypto.ts';
import type { EditorProfileUpdate } from './editorProfile.ts';
import type { ReelEmbeddings, SavedEmbeddings } from './embeddings.ts';
import type { JobMatch } from './matchJob.ts';
import { AUTO_APPROVE_MS, type Store, type StoreData, type StoredDirectThread } from './store.ts';

interface StoredJobDoc {
  creatorId: string;
  job: Job;
  match?: JobMatch;
  createdAt: number;
}

interface StoredBriefDoc extends Brief {
  createdAt: number;
}

const briefLockId = (jobId: string, editorId: string) => `${jobId}__${editorId}`;

// Creates a Firestore-backed Store implementing the same async interface as createMemoryStore.
// Uses Firestore transactions for one-brief-per-job-editor, answer-once, and unique email signup.
export async function createFirestoreStore(
  seed?: Pick<StoreData, 'editors' | 'reels' | 'embeddings'> & Partial<Pick<StoreData, 'users'>>,
  db = new Firestore(process.env.FIRESTORE_PROJECT_ID ? { projectId: process.env.FIRESTORE_PROJECT_ID } : undefined),
): Promise<Store> {
  const editorsCol = db.collection('editors');
  const reelsCol = db.collection('reels');
  const embeddingsCol = db.collection('embeddings');
  const jobsCol = db.collection('jobs');
  const briefsCol = db.collection('briefs');
  const briefLocksCol = db.collection('briefLocks');
  const usersCol = db.collection('users');
  const userEmailsCol = db.collection('userEmails');
  const reviewsCol = db.collection('reviews');
  const pitchDraftsCol = db.collection('pitchDrafts');
  const walletsCol = db.collection('wallets');
  const walletTxCol = db.collection('walletTransactions');
  const reportsCol = db.collection('reports');
  const pitchesCol = db.collection('pitches');
  const pitchLocksCol = db.collection('pitchLocks');
  const directThreadsCol = db.collection('directThreads');
  const DEFAULT_CREATOR_CREDITS = 10_000;

  // Seed sample editors/reels/embeddings once on a fresh database.
  if (seed) {
    const existing = await editorsCol.limit(1).get();
    if (existing.empty) {
      const batch = db.batch();
      for (const editor of seed.editors) batch.set(editorsCol.doc(editor.id), editor);
      for (const reel of seed.reels) batch.set(reelsCol.doc(reel.id), reel);
      for (const [reelId, embedding] of Object.entries(seed.embeddings)) {
        batch.set(embeddingsCol.doc(reelId), embedding);
      }
      for (const user of seed.users ?? []) {
        batch.set(usersCol.doc(user.id), user);
        batch.set(userEmailsCol.doc(encodeURIComponent(user.email)), { userId: user.id });
      }
      await batch.commit();
    }
  }

  const store: Store = {
    async listEditorOptions() {
      const snap = await editorsCol.get();
      return snap.docs.map((doc) => {
        const editor = doc.data() as Editor;
        return { id: editor.id, name: editor.name };
      });
    },

    async getEditor(id) {
      const doc = await editorsCol.doc(id).get();
      return doc.exists ? (doc.data() as Editor) : null;
    },

    async updateEditor(id, update: EditorProfileUpdate) {
      const ref = editorsCol.doc(id);
      const snap = await ref.get();
      if (!snap.exists) return null;
      await ref.update({ ...update });
      return { ...(snap.data() as Editor), ...update };
    },

    async listFeed() {
      const [reelsSnap, editorsSnap] = await Promise.all([reelsCol.get(), editorsCol.get()]);
      const editorsById = new Map(editorsSnap.docs.map((doc) => [doc.id, doc.data() as Editor]));
      return reelsSnap.docs.flatMap((doc): FeedReel[] => {
        const reel = doc.data() as Reel;
        const editor = editorsById.get(reel.editorId);
        return editor ? [{ ...reel, editor }] : [];
      });
    },

    async getEmbeddings() {
      const snap = await embeddingsCol.get();
      const result: SavedEmbeddings = {};
      for (const doc of snap.docs) result[doc.id] = doc.data() as ReelEmbeddings;
      return result;
    },

    async listReelsByEditor(editorId) {
      const snap = await reelsCol.where('editorId', '==', editorId).get();
      return snap.docs.map((doc) => doc.data() as Reel);
    },

    async addReel(reel) {
      await reelsCol.doc(reel.id).set(reel);
      return reel;
    },

    async saveReelAnalysis(reelId, analysis: ReelAnalysis, embeddings?: ReelEmbeddings) {
      const ref = reelsCol.doc(reelId);
      const snap = await ref.get();
      if (!snap.exists) return null;
      await ref.update({ analysis });
      if (embeddings) await embeddingsCol.doc(reelId).set(embeddings, { merge: true });
      return { ...(snap.data() as Reel), analysis };
    },

    async saveReelVerification(reelId, verification: ReelVerification) {
      const ref = reelsCol.doc(reelId);
      const snap = await ref.get();
      if (!snap.exists) return null;
      await ref.update({ verification });
      return { ...(snap.data() as Reel), verification };
    },

    async addJob(creatorId, details) {
      const job: Job = { id: randomUUID(), ...details, ...(details.isOpen ? { status: 'open' as const } : {}) };
      const record: StoredJobDoc = { creatorId, job, createdAt: Date.now() };
      await jobsCol.doc(job.id).set(record);
      return job;
    },

    async getJob(creatorId, jobId) {
      const doc = await jobsCol.doc(jobId).get();
      if (!doc.exists) return null;
      const record = doc.data() as StoredJobDoc;
      return record.creatorId === creatorId ? record.job : null;
    },

    async listJobsByCreator(creatorId) {
      const snap = await jobsCol.where('creatorId', '==', creatorId).get();
      return snap.docs
        .map((doc) => doc.data() as StoredJobDoc)
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((record) => record.job);
    },

    async listOpenJobs() {
      const snap = await jobsCol.get();
      return snap.docs
        .map((doc) => doc.data() as StoredJobDoc)
        .filter((record) => record.job.isOpen && record.job.status !== 'closed')
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((record) => record.job);
    },

    async closeJob(creatorId, jobId) {
      const ref = jobsCol.doc(jobId);
      const snap = await ref.get();
      if (!snap.exists) return null;
      const record = snap.data() as StoredJobDoc;
      if (record.creatorId !== creatorId) return null;
      const closed: Job = { ...record.job, status: 'closed' };
      await ref.update({ job: closed });
      return closed;
    },

    async addPitch(pitch) {
      const jobRef = jobsCol.doc(pitch.jobId);
      const lockRef = pitchLocksCol.doc(`${pitch.jobId}__${pitch.editorId}`);
      return db.runTransaction(async (tx) => {
        const [jobSnap, lockSnap] = await Promise.all([tx.get(jobRef), tx.get(lockRef)]);
        if (!jobSnap.exists) return 'job closed' as const;
        const { job } = jobSnap.data() as StoredJobDoc;
        if (!job.isOpen || job.status === 'closed') return 'job closed' as const;
        if (lockSnap.exists) return 'already pitched' as const;
        const saved: JobPitch = {
          id: randomUUID(),
          ...pitch,
          status: 'pending',
          createdAt: new Date().toISOString(),
        };
        tx.set(pitchesCol.doc(saved.id), saved);
        tx.set(lockRef, { pitchId: saved.id });
        return saved;
      });
    },

    async listPitchesByCreator(creatorId) {
      const jobsSnap = await jobsCol.where('creatorId', '==', creatorId).get();
      const jobIds = jobsSnap.docs.map((doc) => doc.id);
      if (jobIds.length === 0) return [];
      const all: JobPitch[] = [];
      for (let i = 0; i < jobIds.length; i += 30) {
        const snap = await pitchesCol.where('jobId', 'in', jobIds.slice(i, i + 30)).get();
        for (const doc of snap.docs) all.push(doc.data() as JobPitch);
      }
      return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async listPitchesByEditor(editorId) {
      const snap = await pitchesCol.where('editorId', '==', editorId).get();
      return snap.docs
        .map((doc) => doc.data() as JobPitch)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async hireFromPitch(creatorId, pitchId) {
      const pitchRef = pitchesCol.doc(pitchId);
      return db.runTransaction(async (tx) => {
        const pitchSnap = await tx.get(pitchRef);
        if (!pitchSnap.exists) return 'not found' as const;
        const pitch = pitchSnap.data() as JobPitch;
        const jobRef = jobsCol.doc(pitch.jobId);
        const jobSnap = await tx.get(jobRef);
        if (!jobSnap.exists) return 'not found' as const;
        const record = jobSnap.data() as StoredJobDoc;
        if (record.creatorId !== creatorId) return 'not found' as const;
        if (pitch.status !== 'pending') return 'already handled' as const;

        const editorSnap = await tx.get(editorsCol.doc(pitch.editorId));
        const editor = editorSnap.exists ? (editorSnap.data() as Editor) : null;
        const plain = plainBrief(record.job);
        const content = Object.fromEntries(
          Object.entries(plain).map(([key, section]) => [key, section.text]),
        ) as BriefContent;

        const brief: Brief = {
          id: randomUUID(),
          jobId: record.job.id,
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
        const storedBrief: StoredBriefDoc = { ...brief, createdAt: Date.now() };
        const updatedPitch: JobPitch = { ...pitch, status: 'hired' };
        const closedJob: Job = { ...record.job, status: 'closed' };

        tx.set(briefsCol.doc(brief.id), storedBrief);
        tx.set(briefLocksCol.doc(briefLockId(brief.jobId, brief.editorId)), { briefId: brief.id });
        tx.update(pitchRef, { status: 'hired' });
        tx.update(jobRef, { job: closedJob });
        return { brief, pitch: updatedPitch };
      });
    },

    async declinePitch(creatorId, pitchId) {
      const pitchRef = pitchesCol.doc(pitchId);
      const pitchSnap = await pitchRef.get();
      if (!pitchSnap.exists) return 'not found';
      const pitch = pitchSnap.data() as JobPitch;
      const jobSnap = await jobsCol.doc(pitch.jobId).get();
      if (!jobSnap.exists || (jobSnap.data() as StoredJobDoc).creatorId !== creatorId) return 'not found';
      if (pitch.status !== 'pending') return 'already handled';
      await pitchRef.update({ status: 'declined' });
      return { ...pitch, status: 'declined' };
    },

    async saveMatch(jobId, match) {
      await jobsCol.doc(jobId).set({ match }, { merge: true });
    },

    async getMatch(creatorId, jobId) {
      const doc = await jobsCol.doc(jobId).get();
      if (!doc.exists) return null;
      const record = doc.data() as StoredJobDoc;
      return record.creatorId === creatorId ? (record.match ?? null) : null;
    },

    async addBrief(brief) {
      const lockRef = briefLocksCol.doc(briefLockId(brief.jobId, brief.editorId));
      return db.runTransaction(async (tx) => {
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists) {
          const existingId = (lockSnap.data() as { briefId: string }).briefId;
          const existingSnap = await tx.get(briefsCol.doc(existingId));
          if (existingSnap.exists) {
            const { createdAt: _createdAt, ...existing } = existingSnap.data() as StoredBriefDoc;
            return { brief: existing, isNew: false };
          }
        }
        const added: Brief = { id: randomUUID(), ...brief, status: 'sent' };
        const stored: StoredBriefDoc = { ...added, createdAt: Date.now() };
        tx.set(briefsCol.doc(added.id), stored);
        tx.set(lockRef, { briefId: added.id });
        return { brief: added, isNew: true };
      });
    },

    async findBrief(jobId, editorId) {
      const lockSnap = await briefLocksCol.doc(briefLockId(jobId, editorId)).get();
      if (!lockSnap.exists) return null;
      const briefId = (lockSnap.data() as { briefId: string }).briefId;
      const snap = await briefsCol.doc(briefId).get();
      if (!snap.exists) return null;
      const { createdAt: _createdAt, ...brief } = snap.data() as StoredBriefDoc;
      return brief;
    },

    async getBriefForCaller(role, userId, briefId) {
      const snap = await briefsCol.doc(briefId).get();
      if (!snap.exists) return null;
      const { createdAt: _createdAt, ...brief } = snap.data() as StoredBriefDoc;
      if (role === 'editor') return brief.editorId === userId ? brief : null;
      const jobDoc = await jobsCol.doc(brief.jobId).get();
      if (!jobDoc.exists) return null;
      return (jobDoc.data() as StoredJobDoc).creatorId === userId ? brief : null;
    },

    async saveTranslation(briefId, translation: BriefTranslation | null) {
      const ref = briefsCol.doc(briefId);
      const snap = await ref.get();
      if (!snap.exists) throw new Error('The brief does not exist.');
      const translationStatus = translation ? 'ready' : 'failed';
      await ref.update({ translation, translationStatus });
      const { createdAt: _createdAt, ...brief } = snap.data() as StoredBriefDoc;
      return { ...brief, translation, translationStatus };
    },

    async answerBrief(editorId, briefId, status: Exclude<BriefStatus, 'sent'>) {
      const ref = briefsCol.doc(briefId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return 'not found' as const;
        const { createdAt: _createdAt, ...brief } = snap.data() as StoredBriefDoc;
        if (brief.editorId !== editorId) return 'not found' as const;
        if (brief.status !== 'sent') return 'already answered' as const;
        tx.update(ref, { status });
        return { ...brief, status };
      });
    },

    async requestDeadlineExtension(editorId, briefId, requestedDeadline, reason) {
      const ref = briefsCol.doc(briefId);
      const snap = await ref.get();
      if (!snap.exists) return 'not found';
      const { createdAt: _createdAt, ...brief } = snap.data() as StoredBriefDoc;
      if (brief.editorId !== editorId) return 'not found';
      if (brief.status !== 'accepted') return 'invalid state';
      const extensionRequest = {
        requestedDeadline,
        reason,
        status: 'pending' as const,
        createdAt: new Date().toISOString(),
      };
      await ref.update({ extensionRequest });
      return { ...brief, extensionRequest };
    },

    async answerDeadlineExtension(creatorId, briefId, decision) {
      const ref = briefsCol.doc(briefId);
      const snap = await ref.get();
      if (!snap.exists) return 'not found';
      const { createdAt: _createdAt, ...brief } = snap.data() as StoredBriefDoc;
      const jobSnap = await jobsCol.doc(brief.jobId).get();
      if (!jobSnap.exists || (jobSnap.data() as StoredJobDoc).creatorId !== creatorId) return 'not found';
      if (brief.status !== 'accepted' || !brief.extensionRequest || brief.extensionRequest.status !== 'pending') {
        return 'invalid state';
      }
      const extensionRequest = { ...brief.extensionRequest, status: decision };
      const updates: Record<string, unknown> = { extensionRequest };
      let content = brief.content;
      let deadlineDate = brief.deadlineDate;
      if (decision === 'approved') {
        deadlineDate = extensionRequest.requestedDeadline;
        content = { ...brief.content, deadline: extensionRequest.requestedDeadline };
        updates.deadlineDate = deadlineDate;
        updates.content = content;
      }
      await ref.update(updates);
      return { ...brief, extensionRequest, deadlineDate, content };
    },

    async cancelBriefWithRefund(creatorId, briefId) {
      const briefRef = briefsCol.doc(briefId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(briefRef);
        if (!snap.exists) return 'not found' as const;
        const { createdAt: _createdAt, ...brief } = snap.data() as StoredBriefDoc;
        const jobSnap = await tx.get(jobsCol.doc(brief.jobId));
        if (!jobSnap.exists || (jobSnap.data() as StoredJobDoc).creatorId !== creatorId) return 'not found' as const;
        if (brief.status !== 'accepted') return 'invalid state' as const;
        const deliveriesSnap = await briefRef.collection('deliveries').where('status', '==', 'approved').limit(1).get();
        if (!deliveriesSnap.empty) return 'invalid state' as const;

        if (brief.paymentStatus === 'escrow_held') {
          const walletRef = walletsCol.doc(creatorId);
          const walletSnap = await tx.get(walletRef);
          const currentBalance = walletSnap.exists
            ? (walletSnap.data() as { balance: number }).balance
            : DEFAULT_CREATOR_CREDITS;
          tx.set(walletRef, { balance: currentBalance + brief.offerPrice }, { merge: true });
          const refundTx: WalletTransaction = {
            id: randomUUID(),
            userId: creatorId,
            amount: brief.offerPrice,
            kind: 'escrow_refund',
            briefId: brief.id,
            note: `Order cancelled — automatic refund (${brief.editorName})`,
            createdAt: new Date().toISOString(),
          };
          tx.set(walletTxCol.doc(refundTx.id), refundTx);
          tx.update(briefRef, { status: 'cancelled', paymentStatus: 'refunded' });
          return { ...brief, status: 'cancelled' as const, paymentStatus: 'refunded' as const };
        }
        tx.update(briefRef, { status: 'cancelled' });
        return { ...brief, status: 'cancelled' as const };
      });
    },

    async autoApproveStaleDeliveries(briefId, nowMs = Date.now()) {
      const briefRef = briefsCol.doc(briefId);
      const snap = await briefRef.get();
      if (!snap.exists) return false;
      const { createdAt: _createdAt, ...brief } = snap.data() as StoredBriefDoc;
      if (brief.status !== 'accepted') return false;
      const delSnap = await briefRef.collection('deliveries').where('status', '==', 'submitted').get();
      if (delSnap.empty) return false;
      const sorted = delSnap.docs
        .map((doc) => doc.data() as Delivery)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const latest = sorted.at(-1);
      if (!latest) return false;
      const submittedAt = Date.parse(latest.createdAt);
      if (!Number.isFinite(submittedAt) || nowMs - submittedAt < AUTO_APPROVE_MS) return false;
      await briefRef.collection('deliveries').doc(latest.id).update({ status: 'approved' });
      await store.releaseEscrow(briefId);
      return true;
    },

    async listBriefsByCreator(creatorId) {
      const jobsSnap = await jobsCol.where('creatorId', '==', creatorId).get();
      const jobIds = jobsSnap.docs.map((doc) => doc.id);
      if (jobIds.length === 0) return [];
      const all: StoredBriefDoc[] = [];
      // Firestore "in" queries accept at most 30 values per query.
      for (let i = 0; i < jobIds.length; i += 30) {
        const snap = await briefsCol.where('jobId', 'in', jobIds.slice(i, i + 30)).get();
        for (const doc of snap.docs) all.push(doc.data() as StoredBriefDoc);
      }
      return all.sort((a, b) => a.createdAt - b.createdAt).map(({ createdAt: _createdAt, ...brief }) => brief);
    },

    async listBriefsByEditor(editorId) {
      const snap = await briefsCol.where('editorId', '==', editorId).get();
      return snap.docs
        .map((doc) => doc.data() as StoredBriefDoc)
        .sort((a, b) => a.createdAt - b.createdAt)
        .map(({ createdAt: _createdAt, ...brief }) => brief);
    },

    async listMessages(briefId) {
      const snap = await briefsCol.doc(briefId).collection('messages').orderBy('createdAt', 'asc').get();
      return snap.docs.map((doc) => doc.data() as RequestMessage);
    },

    async addMessage(briefId, senderRole: Role, text: string) {
      const message: RequestMessage = {
        id: randomUUID(),
        briefId,
        senderRole,
        text,
        createdAt: new Date().toISOString(),
      };
      await briefsCol.doc(briefId).collection('messages').doc(message.id).set(message);
      return message;
    },

    async listDeliveries(briefId) {
      const snap = await briefsCol.doc(briefId).collection('deliveries').orderBy('version', 'asc').get();
      const deliveries: Delivery[] = [];
      for (const doc of snap.docs) {
        const delivery = doc.data() as Delivery;
        const commentsSnap = await doc.ref.collection('comments').orderBy('timestampSeconds', 'asc').get();
        deliveries.push({
          ...delivery,
          comments: commentsSnap.docs.map((c) => c.data() as DeliveryComment),
        });
      }
      return deliveries;
    },

    async addDeliveryComment(briefId, deliveryId, authorRole, timestampSeconds, text) {
      const deliveryRef = briefsCol.doc(briefId).collection('deliveries').doc(deliveryId);
      const snap = await deliveryRef.get();
      if (!snap.exists) return 'not found';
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
      await deliveryRef.collection('comments').doc(saved.id).set(saved);
      return saved;
    },

    async toggleDeliveryCommentResolved(briefId, deliveryId, commentId, resolved) {
      const commentRef = briefsCol
        .doc(briefId)
        .collection('deliveries')
        .doc(deliveryId)
        .collection('comments')
        .doc(commentId);
      const snap = await commentRef.get();
      if (!snap.exists) return 'not found';
      await commentRef.update({ resolved });
      return { ...(snap.data() as DeliveryComment), resolved };
    },

    async addDelivery(briefId, deliveryId, videoUrl, note) {
      const col = briefsCol.doc(briefId).collection('deliveries');
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(col);
        const delivery: Delivery = {
          id: deliveryId,
          briefId,
          version: snap.size + 1,
          videoUrl,
          note,
          createdAt: new Date().toISOString(),
          status: 'submitted',
          revisionNote: null,
        };
        tx.set(col.doc(delivery.id), delivery);
        return delivery;
      });
    },

    async reviewDelivery(briefId, deliveryId, decision, revisionNote, maxRevisions) {
      const col = briefsCol.doc(briefId).collection('deliveries');
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(col);
        const all = snap.docs.map((doc) => doc.data() as Delivery);
        const target = all.find((item) => item.id === deliveryId);
        if (!target) return 'not found' as const;
        if (target.status !== 'submitted') return 'already reviewed' as const;
        if (decision === 'revision_requested') {
          const used = all.filter((item) => item.status === 'revision_requested').length;
          if (used >= maxRevisions) return 'no revisions left' as const;
        }
        const updated: Delivery = {
          ...target,
          status: decision,
          revisionNote: decision === 'revision_requested' ? revisionNote : null,
        };
        tx.update(col.doc(deliveryId), { status: updated.status, revisionNote: updated.revisionNote });
        return updated;
      });
    },

    async listReviewsByEditor(editorId) {
      const snap = await reviewsCol.where('editorId', '==', editorId).get();
      return snap.docs
        .map((doc) => doc.data() as Review)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },

    async findReviewByBrief(briefId) {
      const snap = await reviewsCol.doc(briefId).get();
      return snap.exists ? (snap.data() as Review) : null;
    },

    async addReview(review) {
      const ref = reviewsCol.doc(review.briefId);
      return db.runTransaction(async (tx) => {
        const existing = await tx.get(ref);
        if (existing.exists) return 'already reviewed' as const;
        const added: Review = { id: randomUUID(), ...review, createdAt: new Date().toISOString() };
        tx.set(ref, added);
        return added;
      });
    },

    async listPitchDrafts(creatorId) {
      const snap = await pitchDraftsCol.where('creatorId', '==', creatorId).get();
      return snap.docs
        .map((doc) => (doc.data() as { creatorId: string; draft: PitchDraft }).draft)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },

    async savePitchDraft(creatorId, draft) {
      const docId = `${creatorId}__${draft.jobId}__${draft.editorId}`;
      const ref = pitchDraftsCol.doc(docId);
      const snap = await ref.get();
      const updatedAt = new Date().toISOString();
      const saved: PitchDraft = snap.exists
        ? { ...(snap.data() as { draft: PitchDraft }).draft, ...draft, updatedAt }
        : { id: randomUUID(), ...draft, updatedAt };
      await ref.set({ creatorId, draft: saved });
      return saved;
    },

    async deletePitchDraft(creatorId, jobId, editorId) {
      await pitchDraftsCol.doc(`${creatorId}__${jobId}__${editorId}`).delete();
    },

    async getWallet(userId, role): Promise<WalletSummary> {
      const ref = walletsCol.doc(userId);
      const snap = await ref.get();
      const balance = snap.exists
        ? ((snap.data() as { balance: number }).balance ?? 0)
        : role === 'creator'
          ? DEFAULT_CREATOR_CREDITS
          : 0;
      if (!snap.exists && role === 'creator') await ref.set({ balance });
      const briefs = role === 'creator' ? await store.listBriefsByCreator(userId) : await store.listBriefsByEditor(userId);
      const escrowHeld = briefs
        .filter((brief) => brief.paymentStatus === 'escrow_held')
        .reduce((sum, brief) => sum + brief.offerPrice, 0);
      const txSnap = await walletTxCol.where('userId', '==', userId).get();
      const transactions = txSnap.docs
        .map((doc) => doc.data() as WalletTransaction)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 20);
      return { balance, escrowHeld, transactions };
    },

    async topUpWallet(userId, amount, note) {
      const ref = walletsCol.doc(userId);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const current = snap.exists ? ((snap.data() as { balance: number }).balance ?? 0) : DEFAULT_CREATOR_CREDITS;
        tx.set(ref, { balance: current + amount });
        const record: WalletTransaction = {
          id: randomUUID(),
          userId,
          amount,
          kind: 'topup',
          note,
          createdAt: new Date().toISOString(),
        };
        tx.set(walletTxCol.doc(record.id), record);
      });
      return store.getWallet(userId, 'creator');
    },

    async holdEscrow(creatorId, briefId) {
      const owned = await store.getBriefForCaller('creator', creatorId, briefId);
      if (!owned) return 'not found' as const;
      const briefRef = briefsCol.doc(briefId);
      const walletRef = walletsCol.doc(creatorId);
      return db.runTransaction(async (tx) => {
        const [briefSnap, walletSnap] = await Promise.all([tx.get(briefRef), tx.get(walletRef)]);
        if (!briefSnap.exists) return 'not found' as const;
        const { createdAt: _createdAt, ...brief } = briefSnap.data() as StoredBriefDoc;
        if (brief.status !== 'accepted' || (brief.paymentStatus && brief.paymentStatus !== 'unpaid')) {
          return 'invalid state' as const;
        }
        const balance = walletSnap.exists ? ((walletSnap.data() as { balance: number }).balance ?? 0) : DEFAULT_CREATOR_CREDITS;
        if (balance < brief.offerPrice) return 'insufficient balance' as const;
        tx.set(walletRef, { balance: balance - brief.offerPrice });
        tx.update(briefRef, { paymentMethod: 'wallet', paymentStatus: 'escrow_held' });
        const record: WalletTransaction = {
          id: randomUUID(),
          userId: creatorId,
          amount: -brief.offerPrice,
          kind: 'escrow_hold',
          briefId: brief.id,
          note: `Escrow held for ${brief.editorName}`,
          createdAt: new Date().toISOString(),
        };
        tx.set(walletTxCol.doc(record.id), record);
        return { ...brief, paymentMethod: 'wallet' as const, paymentStatus: 'escrow_held' as const };
      });
    },

    async releaseEscrow(briefId) {
      const briefRef = briefsCol.doc(briefId);
      return db.runTransaction(async (tx) => {
        const briefSnap = await tx.get(briefRef);
        if (!briefSnap.exists) return null;
        const { createdAt: _createdAt, ...brief } = briefSnap.data() as StoredBriefDoc;
        if (brief.paymentStatus !== 'escrow_held') return null;
        const editorWalletRef = walletsCol.doc(brief.editorId);
        const editorSnap = await tx.get(editorWalletRef);
        const editorBalance = editorSnap.exists ? ((editorSnap.data() as { balance: number }).balance ?? 0) : 0;
        tx.set(editorWalletRef, { balance: editorBalance + brief.offerPrice });
        tx.update(briefRef, { paymentStatus: 'paid' });
        const record: WalletTransaction = {
          id: randomUUID(),
          userId: brief.editorId,
          amount: brief.offerPrice,
          kind: 'escrow_release',
          briefId: brief.id,
          note: 'Escrow released on final approval',
          createdAt: new Date().toISOString(),
        };
        tx.set(walletTxCol.doc(record.id), record);
        return { ...brief, paymentStatus: 'paid' as const };
      });
    },

    async submitUpiReference(creatorId, briefId, reference) {
      const owned = await store.getBriefForCaller('creator', creatorId, briefId);
      if (!owned) return 'not found' as const;
      const briefRef = briefsCol.doc(briefId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(briefRef);
        if (!snap.exists) return 'not found' as const;
        const { createdAt: _createdAt, ...brief } = snap.data() as StoredBriefDoc;
        if (brief.status !== 'accepted' || (brief.paymentStatus && brief.paymentStatus !== 'unpaid')) {
          return 'invalid state' as const;
        }
        tx.update(briefRef, { paymentMethod: 'upi', paymentStatus: 'upi_submitted', upiReference: reference });
        return { ...brief, paymentMethod: 'upi' as const, paymentStatus: 'upi_submitted' as const, upiReference: reference };
      });
    },

    async confirmUpiPayment(editorId, briefId) {
      const briefRef = briefsCol.doc(briefId);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(briefRef);
        if (!snap.exists) return 'not found' as const;
        const { createdAt: _createdAt, ...brief } = snap.data() as StoredBriefDoc;
        if (brief.editorId !== editorId) return 'not found' as const;
        if (brief.paymentStatus !== 'upi_submitted') return 'invalid state' as const;
        tx.update(briefRef, { paymentStatus: 'paid' });
        return { ...brief, paymentStatus: 'paid' as const };
      });
    },

    async addReport(report) {
      const saved: ContentReport = { id: randomUUID(), ...report, createdAt: new Date().toISOString() };
      await reportsCol.doc(saved.id).set(saved);
      return saved;
    },

    async listReports() {
      const snap = await reportsCol.orderBy('createdAt', 'desc').limit(100).get();
      return snap.docs.map((doc) => doc.data() as ContentReport);
    },

    async getOrCreateDirectThread(creatorId, creatorName, editorId) {
      const editor = await store.getEditor(editorId);
      if (!editor) return null;
      const threadId = `${creatorId}__${editorId}`;
      const ref = directThreadsCol.doc(threadId);
      const snap = await ref.get();
      let thread: StoredDirectThread;
      if (snap.exists) {
        thread = snap.data() as StoredDirectThread;
      } else {
        thread = {
          id: threadId,
          creatorId,
          creatorName: creatorName.trim() || 'Creator',
          editorId,
          createdAt: new Date().toISOString(),
        };
        await ref.set(thread);
      }
      const msgsSnap = await ref.collection('messages').orderBy('createdAt', 'asc').get();
      const last = msgsSnap.docs.at(-1)?.data() as DirectMessage | undefined;
      return {
        id: thread.id,
        editorId: editor.id,
        editorName: editor.name,
        editorCity: editor.city,
        peerName: editor.name,
        lastMessage: last
          ? last.kind === 'pitch'
            ? 'Sent a structured pitch'
            : last.kind === 'attachment'
              ? `Attachment: ${last.attachment?.name ?? 'File'}`
              : last.text
          : 'Start the conversation…',
        lastAt: last?.createdAt ?? thread.createdAt,
        messageCount: msgsSnap.size,
      };
    },

    async listDirectThreads(role, userId) {
      const field = role === 'creator' ? 'creatorId' : 'editorId';
      const snap = await directThreadsCol.where(field, '==', userId).get();
      const summaries: ChatThreadSummary[] = [];
      for (const doc of snap.docs) {
        const thread = doc.data() as StoredDirectThread;
        const editor = await store.getEditor(thread.editorId);
        if (!editor) continue;
        const msgsSnap = await doc.ref.collection('messages').orderBy('createdAt', 'asc').get();
        const last = msgsSnap.docs.at(-1)?.data() as DirectMessage | undefined;
        summaries.push({
          id: thread.id,
          editorId: editor.id,
          editorName: editor.name,
          editorCity: editor.city,
          peerName: role === 'creator' ? editor.name : thread.creatorName,
          lastMessage: last
            ? last.kind === 'pitch'
              ? 'Sent a structured pitch'
              : last.kind === 'attachment'
                ? `Attachment: ${last.attachment?.name ?? 'File'}`
                : last.text
            : 'Start the conversation…',
          lastAt: last?.createdAt ?? thread.createdAt,
          messageCount: msgsSnap.size,
        });
      }
      return summaries.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
    },

    async getDirectThread(role, userId, threadId) {
      const doc = await directThreadsCol.doc(threadId).get();
      if (!doc.exists) return null;
      const thread = doc.data() as StoredDirectThread;
      if (role === 'creator' ? thread.creatorId !== userId : thread.editorId !== userId) return null;
      const editor = await store.getEditor(thread.editorId);
      if (!editor) return null;
      const msgsSnap = await doc.ref.collection('messages').orderBy('createdAt', 'asc').get();
      const last = msgsSnap.docs.at(-1)?.data() as DirectMessage | undefined;
      return {
        id: thread.id,
        editorId: editor.id,
        editorName: editor.name,
        editorCity: editor.city,
        peerName: role === 'creator' ? editor.name : thread.creatorName,
        lastMessage: last
          ? last.kind === 'pitch'
            ? 'Sent a structured pitch'
            : last.kind === 'attachment'
              ? `Attachment: ${last.attachment?.name ?? 'File'}`
              : last.text
          : 'Start the conversation…',
        lastAt: last?.createdAt ?? thread.createdAt,
        messageCount: msgsSnap.size,
      };
    },

    async listDirectMessages(role, userId, threadId) {
      const doc = await directThreadsCol.doc(threadId).get();
      if (!doc.exists) return null;
      const thread = doc.data() as StoredDirectThread;
      if (role === 'creator' ? thread.creatorId !== userId : thread.editorId !== userId) return null;
      const snap = await doc.ref.collection('messages').orderBy('createdAt', 'asc').get();
      const messages: DirectMessage[] = [];
      for (const msgDoc of snap.docs) {
        const raw = msgDoc.data() as DirectMessage;
        const msg = raw.kind === 'text' ? { ...raw, text: decryptAtRest(raw.text) } : raw;
        if (msg.briefId) {
          const briefSnap = await briefsCol.doc(msg.briefId).get();
          if (briefSnap.exists) {
            const { createdAt: _createdAt, ...brief } = briefSnap.data() as StoredBriefDoc;
            messages.push({ ...msg, brief });
            continue;
          }
        }
        messages.push(msg);
      }
      return messages;
    },

    async addDirectMessage(role, userId, threadId, input) {
      const doc = await directThreadsCol.doc(threadId).get();
      if (!doc.exists) return null;
      const thread = doc.data() as StoredDirectThread;
      if (role === 'creator' ? thread.creatorId !== userId : thread.editorId !== userId) return null;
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
      await doc.ref.collection('messages').doc(saved.id).set(saved);
      const out = input.kind === 'text' ? { ...saved, text: input.text } : saved;
      if (out.briefId) {
        const briefSnap = await briefsCol.doc(out.briefId).get();
        if (briefSnap.exists) {
          const { createdAt: _createdAt, ...brief } = briefSnap.data() as StoredBriefDoc;
          return { ...out, brief };
        }
      }
      return out;
    },

    async findUserByEmail(email) {
      const normalized = email.trim().toLowerCase();
      const emailSnap = await userEmailsCol.doc(encodeURIComponent(normalized)).get();
      if (!emailSnap.exists) return null;
      const userId = (emailSnap.data() as { userId: string }).userId;
      const userSnap = await usersCol.doc(userId).get();
      return userSnap.exists ? (userSnap.data() as AuthUser) : null;
    },

    async findUserById(id) {
      const snap = await usersCol.doc(id).get();
      return snap.exists ? (snap.data() as AuthUser) : null;
    },

    async addUser(user) {
      const normalized = user.email.trim().toLowerCase();
      const emailRef = userEmailsCol.doc(encodeURIComponent(normalized));
      return db.runTransaction(async (tx) => {
        const existing = await tx.get(emailRef);
        if (existing.exists) return 'exists' as const;
        const created: AuthUser = { ...user, id: randomUUID(), email: normalized };
        tx.set(usersCol.doc(created.id), created);
        tx.set(emailRef, { userId: created.id });
        if (created.role === 'editor') {
          const editor: Editor = {
            id: created.id,
            name: created.name,
            city: 'India',
            languages: ['English'],
            software: [],
            startingRate: 1000,
            turnaroundDays: 2,
            available: true,
            isSample: false,
          };
          tx.set(editorsCol.doc(editor.id), editor);
        }
        return created;
      });
    },

    async updateUserName(id, name) {
      const ref = usersCol.doc(id);
      const snap = await ref.get();
      if (!snap.exists) return null;
      const user = snap.data() as AuthUser;
      await ref.update({ name });
      if (user.role === 'editor') {
        const editorRef = editorsCol.doc(id);
        if ((await editorRef.get()).exists) await editorRef.update({ name });
      }
      return { ...user, name };
    },

    async updateUserPassword(id, passwordHash) {
      const ref = usersCol.doc(id);
      if (!(await ref.get()).exists) return false;
      await ref.update({ passwordHash });
      return true;
    },
  };
  return store;
}
