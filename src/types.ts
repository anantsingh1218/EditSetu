// Types shared by the browser and the server.

export type Role = 'creator' | 'editor';
export type Pacing = 'slow' | 'medium' | 'fast';
export type BriefStatus = 'sent' | 'accepted' | 'declined';

export interface Editor {
  id: string;
  name: string;
  city: string;
  languages: string[];
  software: string[];
  startingRate: number; // Indian rupees
  turnaroundDays: number;
  available: boolean;
}

// Only the fields the "Acting as" picker needs.
export type EditorOption = Pick<Editor, 'id' | 'name'>;

export interface ReelAnalysis {
  niche: string;
  styles: string[];
  pacing: Pacing;
  captionStyle: string;
  mood: string;
  summary: string;
}

export interface Reel {
  id: string;
  editorId: string;
  videoUrl: string;
  title: string;
  analysis: ReelAnalysis | null; // null until a real analysis exists
}

export interface Job {
  id: string;
  transcript: string;
  niche: string;
  styles: string[];
  pacing: Pacing;
  length: string; // for example "30 seconds"
  platform: string;
  deadline: string; // ISO date, for example "2027-01-31"
  languages: string[];
}

// A brief is the request a creator sends to an editor.
export interface Brief {
  id: string;
  jobId: string;
  editorId: string;
  content: string;
  offerPrice: number; // Indian rupees
  revisions: number;
  status: BriefStatus;
}
