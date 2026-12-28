import { randomUUID } from 'node:crypto';
import type { Brief, BriefStatus, BriefTranslation, Editor, EditorOption, FeedReel, Job, JobDetails, Reel } from '../src/types.ts';
import type { SavedEmbeddings } from './embeddings.ts';
import type { JobMatch } from './matchJob.ts';

// All data access goes through this interface. The functions are async so that
// memory can be replaced by Firestore without changing the routes.
export interface Store {
  listEditorOptions(): Promise<EditorOption[]>;
  getEditor(id: string): Promise<Editor | null>;
  listFeed(): Promise<FeedReel[]>;
  getEmbeddings(): Promise<SavedEmbeddings>;
  listReelsByEditor(editorId: string): Promise<Reel[]>;
  addJob(creatorId: string, details: JobDetails): Promise<Job>;
  // Gives null when the job does not exist or belongs to someone else.
  getJob(creatorId: string, jobId: string): Promise<Job | null>;
  listJobsByCreator(creatorId: string): Promise<Job[]>;
  saveMatch(jobId: string, match: JobMatch): Promise<void>;
  // Gives null when the job does not exist or belongs to someone else.
  getMatch(creatorId: string, jobId: string): Promise<JobMatch | null>;
  // One job can be sent to an editor once. A second try gives back the first brief,
  // so checking and adding must stay one single step in any database.
  addBrief(brief: Omit<Brief, 'id' | 'status'>): Promise<{ brief: Brief; isNew: boolean }>;
  findBrief(jobId: string, editorId: string): Promise<Brief | null>;
  saveTranslation(briefId: string, translation: BriefTranslation | null): Promise<Brief>;
  // Also one single step: only the chosen editor can answer, and only once.
  answerBrief(
    editorId: string,
    briefId: string,
    status: Exclude<BriefStatus, 'sent'>,
  ): Promise<Brief | 'not found' | 'already answered'>;
  listBriefsByCreator(creatorId: string): Promise<Brief[]>;
  listBriefsByEditor(editorId: string): Promise<Brief[]>;
}

export interface StoreData {
  editors: Editor[];
  reels: Reel[];
  embeddings: SavedEmbeddings;
  // The owner is kept beside the job, so the private ID is never sent out.
  jobs: { creatorId: string; job: Job; match?: JobMatch }[];
  briefs: Brief[];
}

// Keeps data in memory. It is lost when the server restarts.
export function createMemoryStore(initial: Partial<StoreData> = {}): Store {
  const data: StoreData = { editors: [], reels: [], embeddings: {}, jobs: [], briefs: [], ...initial };

  return {
    async listEditorOptions() {
      return data.editors.map(({ id, name }) => ({ id, name }));
    },
    async getEditor(id) {
      return data.editors.find((editor) => editor.id === id) ?? null;
    },
    async listFeed() {
      return data.reels.flatMap((reel) => {
        const editor = data.editors.find((item) => item.id === reel.editorId);
        return editor ? [{ ...reel, editor }] : []; // skip a reel without an editor
      });
    },
    async getEmbeddings() {
      return data.embeddings;
    },
    async listReelsByEditor(editorId) {
      return data.reels.filter((reel) => reel.editorId === editorId);
    },
    async addJob(creatorId, details) {
      const job: Job = { id: randomUUID(), ...details };
      data.jobs.push({ creatorId, job });
      return job;
    },
    async getJob(creatorId, jobId) {
      return data.jobs.find((entry) => entry.job.id === jobId && entry.creatorId === creatorId)?.job ?? null;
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
  };
}
