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
  isSample: boolean; // true for made-up demo profiles
}

// Only the fields the "Acting as" picker needs.
export type EditorOption = Pick<Editor, 'id' | 'name'>;

export interface ReelAnalysis {
  niche: string;
  styles: string[];
  pacing: Pacing | 'unclear'; // the model says "unclear" when it is not sure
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

// One item in the creator's feed: a reel together with its editor.
export interface FeedReel extends Reel {
  editor: Editor;
  match?: ReelMatch; // only when the feed is ordered for a job
}

// How a reel fits the creator's job.
export interface ReelMatch {
  label: 'Best match' | 'Closest match' | null; // only on the first reel
  reason: string | null; // only on the top reels
  isBasic: boolean; // true when the simple ranking was used
}

// What a creator needs. null means "not said"; it is never filled with a guess.
export interface JobDetails {
  transcript: string; // in the language and script that was spoken or typed
  language: string | null; // the language of the transcript
  niche: string | null;
  styles: string[] | null;
  pacing: Pacing | null;
  length: string | null; // for example "30 seconds"
  platform: string | null;
  deadline: string | null; // ISO date, for example "2027-01-31"
  languages: string[] | null; // languages the editor should know
}

export interface Job extends JobDetails {
  id: string;
}

// Follow-up questions and button labels, in the creator's own language.
export interface JobTexts {
  askLength: string;
  askPlatform: string;
  askDeadline: string;
  seconds15: string;
  seconds30: string;
  seconds60: string;
  tomorrow: string;
  inThreeDays: string;
  inOneWeek: string;
  orType: string;
  orPickDate: string;
  next: string;
  skip: string;
}

// The server's answer after it has listened to a job description.
export interface JobDescription {
  details: JobDetails;
  texts: JobTexts;
}

export type SectionKey =
  | 'goal' | 'platformAndLength' | 'opening' | 'paceAndCuts' | 'captions'
  | 'musicAndMood' | 'mustHave' | 'mustAvoid' | 'deadline';
export type BriefContent = Record<SectionKey, string>;

// A draft the creator still has to check. "Suggested" means the creator did not say it.
export interface BriefSection {
  text: string;
  isSuggested: boolean;
}
export interface BriefDraft {
  sections: Record<SectionKey, BriefSection>;
  isPlain: boolean; // true when it was built without Gemini
}

export interface BriefTranslation {
  language: string;
  headings: BriefContent;
  content: BriefContent;
}

// A brief is the request a creator sends to an editor.
export interface Brief {
  id: string;
  jobId: string;
  editorId: string;
  editorName: string;
  content: BriefContent; // the English text the creator approved
  translation: BriefTranslation | null;
  translationStatus: 'not needed' | 'pending' | 'ready' | 'failed';
  offerPrice: number; // Indian rupees
  revisions: number;
  status: BriefStatus;
}
