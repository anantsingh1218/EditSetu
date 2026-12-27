import type { Brief, Editor, EditorOption, Job, Reel } from '../src/types.ts';

// All data access goes through this interface. The functions are async so that
// memory can be replaced by Firestore without changing the routes.
export interface Store {
  listEditorOptions(): Promise<EditorOption[]>;
  getEditor(id: string): Promise<Editor | null>;
  listReels(): Promise<Reel[]>;
  listReelsByEditor(editorId: string): Promise<Reel[]>;
  listJobsByCreator(creatorId: string): Promise<Job[]>;
  listBriefsByCreator(creatorId: string): Promise<Brief[]>;
  listBriefsByEditor(editorId: string): Promise<Brief[]>;
}

export interface StoreData {
  editors: Editor[];
  reels: Reel[];
  // The owner is kept beside the job, so the private ID is never sent out.
  jobs: { creatorId: string; job: Job }[];
  briefs: Brief[];
}

// Keeps data in memory. It is lost when the server restarts.
export function createMemoryStore(initial: Partial<StoreData> = {}): Store {
  const data: StoreData = { editors: [], reels: [], jobs: [], briefs: [], ...initial };

  return {
    async listEditorOptions() {
      return data.editors.map(({ id, name }) => ({ id, name }));
    },
    async getEditor(id) {
      return data.editors.find((editor) => editor.id === id) ?? null;
    },
    async listReels() {
      return [...data.reels];
    },
    async listReelsByEditor(editorId) {
      return data.reels.filter((reel) => reel.editorId === editorId);
    },
    async listJobsByCreator(creatorId) {
      return data.jobs.filter((entry) => entry.creatorId === creatorId).map((entry) => entry.job);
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
