// Types shared by the browser and the server.

export type Role = 'creator' | 'editor';
export type Pacing = 'slow' | 'medium' | 'fast';
export type BriefStatus = 'sent' | 'accepted' | 'declined' | 'cancelled';

export interface DeadlineExtensionRequest {
  requestedDeadline: string; // ISO date e.g. "2027-02-05"
  reason: string;
  status: 'pending' | 'approved' | 'declined';
  createdAt: string;
}

export interface RateCard {
  shortForm?: number | null; // Up to 60s (Reels / Shorts)
  mediumVideo?: number | null; // 1–5 min (YouTube / Promos)
  longForm?: number | null; // 5–15 min+ (Full YouTube / Podcasts)
}

export interface ServiceAddon {
  label: string;
  price: number; // Indian rupees
}

export interface MonthlyBundle {
  title: string;
  videosPerMonth: number;
  price: number; // Indian rupees per month
  description?: string;
}

export interface Editor {
  id: string;
  name: string;
  city: string;
  bio?: string | null; // short editor intro shown on profile
  languages: string[];
  software: string[];
  startingRate: number; // Indian rupees (lowest tier or flat rate)
  rateCard?: RateCard | null; // pricing breakdown by video length
  addons?: ServiceAddon[]; // optional Fiverr-style extras
  bundles?: MonthlyBundle[]; // optional monthly retainer packages
  turnaroundDays: number;
  available: boolean;
  isSample: boolean; // true for made-up demo profiles
  upiId?: string | null; // optional UPI ID for direct payments (e.g. name@upi)
  rating?: number | null; // average verified rating (e.g. 4.9)
  reviewCount?: number; // number of verified reviews
  completedOrders?: number; // completed editing projects
  responseTime?: string; // typical reply speed (e.g. "~1 hr")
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

export interface ReelVerification {
  status: 'verified' | 'unverified';
  proofType: 'raw_clip' | 'timeline';
  note: string; // short plain-English explanation
  checkedAt: string; // ISO timestamp
}

export interface Reel {
  id: string;
  editorId: string;
  videoUrl: string;
  title: string;
  analysis: ReelAnalysis | null; // null until a real analysis exists
  verification?: ReelVerification | null; // optional raw-clip/timeline authenticity check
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
  isOpen?: boolean; // true when posted to the Editor Job Board
  budget?: number | null; // optional budget in Indian rupees
}

export interface Job extends JobDetails {
  id: string;
  status?: 'open' | 'closed';
}

// One editor's pitch / application on an open creator requirement.
export interface JobPitch {
  id: string;
  jobId: string;
  editorId: string;
  editorName: string;
  sampleReelId: string | null;
  sampleVideoUrl: string | null;
  sampleTitle: string | null;
  proposedPrice: number; // Indian rupees
  turnaroundDays: number;
  note: string;
  status: 'pending' | 'hired' | 'declined';
  createdAt: string;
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

export type PaymentMethod = 'wallet' | 'upi';
export type PaymentStatus = 'unpaid' | 'escrow_held' | 'upi_submitted' | 'paid' | 'refunded';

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
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  upiReference?: string | null;
  editorUpiId?: string | null;
  deadlineDate?: string | null; // ISO date agreed for delivery
  extensionRequest?: DeadlineExtensionRequest | null;
}

// An unfinished pitch saved by a creator to continue later.
export interface PitchDraft {
  id: string;
  jobId: string;
  editorId: string;
  editorName: string;
  content: BriefContent;
  offerPrice: string;
  revisions: string;
  paymentMethod: PaymentMethod;
  updatedAt: string;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  amount: number; // positive credit, negative debit
  kind: 'topup' | 'escrow_hold' | 'escrow_release' | 'escrow_refund';
  briefId?: string;
  note: string;
  createdAt: string;
}

export interface WalletSummary {
  balance: number;
  escrowHeld: number;
  transactions: WalletTransaction[];
}

export interface ContentReport {
  id: string;
  targetType: 'reel' | 'editor';
  targetId: string;
  reporterRole: Role;
  reason: string;
  createdAt: string;
}

// One chat message inside an accepted request.
export interface RequestMessage {
  id: string;
  briefId: string;
  senderRole: Role;
  text: string;
  createdAt: string;
}

export type DeliveryStatus = 'submitted' | 'revision_requested' | 'approved';

// One frame-accurate timestamped review note pinned to a draft video.
export interface DeliveryComment {
  id: string;
  deliveryId: string;
  briefId: string;
  authorRole: Role;
  timestampSeconds: number; // playback position in seconds
  text: string;
  resolved: boolean;
  createdAt: string;
}

// One draft video delivered by the editor for an accepted request.
export interface Delivery {
  id: string;
  briefId: string;
  version: number;
  videoUrl: string;
  note: string;
  createdAt: string;
  status: DeliveryStatus;
  revisionNote: string | null;
  comments?: DeliveryComment[];
}

// One verified review left by a creator after approving a final delivery.
export interface Review {
  id: string;
  briefId: string;
  editorId: string;
  rating: number; // 1..5
  comment: string;
  createdAt: string;
}

export interface EditorReviews {
  reviews: Review[];
  averageRating: number | null;
  count: number;
}

export interface ChatAttachment {
  name: string;
  url: string;
  mimeType: string;
  size: number;
}

// One message inside a direct creator ↔ editor chat thread (text, file attachment, or structured AI pitch).
export interface DirectMessage {
  id: string;
  threadId: string;
  senderRole: Role;
  senderName: string;
  kind: 'text' | 'attachment' | 'pitch';
  text: string;
  attachment?: ChatAttachment | null;
  briefId?: string | null;
  brief?: Brief | null;
  createdAt: string;
}

export interface ChatThreadSummary {
  id: string;
  editorId: string;
  editorName: string;
  editorCity: string;
  peerName: string;
  lastMessage: string;
  lastAt: string;
  messageCount: number;
}
