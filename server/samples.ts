import type { Editor, Reel } from '../src/types.ts';
import { loadAnalyses, type SavedAnalyses } from './analysis.ts';
import { hashPassword, type AuthUser } from './auth.ts';
import { loadEmbeddings, type SavedEmbeddings } from './embeddings.ts';
import type { StoreData } from './store.ts';

// Made-up editors for the demo. They are not real people.
export const SAMPLE_EDITORS: Editor[] = [
  {
    id: 'sample-food',
    name: 'Sravani Reddy',
    city: 'Hyderabad',
    bio: 'Fast-paced street food and cafe reels with crisp sound design and bold Telugu/Hindi captions.',
    languages: ['Telugu', 'Hindi', 'English'],
    software: ['CapCut', 'Premiere Pro'],
    startingRate: 1200,
    rateCard: { shortForm: 1200, mediumVideo: 2800, longForm: 5500 },
    addons: [
      { label: 'Express 12h delivery', price: 400 },
      { label: 'Telugu + Hindi bilingual captions', price: 300 },
      { label: 'Custom reel cover thumbnail', price: 250 },
    ],
    bundles: [
      { title: 'Creator Starter', videosPerMonth: 4, price: 4200, description: '4 Reels/month with captions & sound design.' },
      { title: 'Daily Food Channel', videosPerMonth: 12, price: 11500, description: '12 Reels/month with priority turnaround.' },
    ],
    turnaroundDays: 1,
    available: true,
    isSample: true,
    upiId: 'sravani.demo@upi',
    rating: 4.9,
    reviewCount: 28,
    completedOrders: 42,
    responseTime: '~1 hr',
  },
  {
    id: 'sample-travel',
    name: 'Kabir Rathore',
    city: 'Jaipur',
    bio: 'Cinematic travel films and slow-paced vlogs graded in DaVinci Resolve.',
    languages: ['Hindi', 'English'],
    software: ['DaVinci Resolve'],
    startingRate: 3500,
    rateCard: { shortForm: 3500, mediumVideo: 6500, longForm: 12000 },
    addons: [
      { label: '4K ProRes master export', price: 800 },
      { label: 'Custom LUT color grade', price: 600 },
    ],
    bundles: [
      { title: 'Monthly Vlog Pack', videosPerMonth: 4, price: 22000, description: '4 cinematic YouTube vlogs + Shorts cutdowns.' },
    ],
    turnaroundDays: 5,
    available: true,
    isSample: true,
    upiId: 'kabir.demo@upi',
    rating: 4.8,
    reviewCount: 19,
    completedOrders: 27,
    responseTime: '~2 hrs',
  },
  {
    id: 'sample-gym',
    name: 'Rohan Kulkarni',
    city: 'Pune',
    bio: 'High-energy fitness edits, beat-synced transitions, and punchy motion typography.',
    languages: ['Marathi', 'Hindi'],
    software: ['Premiere Pro', 'After Effects'],
    startingRate: 1800,
    rateCard: { shortForm: 1800, mediumVideo: 3800, longForm: 7500 },
    addons: [
      { label: 'Express 24h delivery', price: 500 },
      { label: 'Custom motion graphics intro', price: 600 },
    ],
    bundles: [
      { title: 'Fitness Growth Pack', videosPerMonth: 8, price: 12500, description: '8 high-energy workout reels/month.' },
    ],
    turnaroundDays: 2,
    available: true,
    isSample: true,
    upiId: 'rohan.demo@upi',
    rating: 4.9,
    reviewCount: 22,
    completedOrders: 35,
    responseTime: '~1 hr',
  },
  {
    id: 'sample-tech',
    name: 'Meera Iyer',
    city: 'Bengaluru',
    bio: 'Clean tech reviews, desk setups, and SaaS product explainers with subtle motion graphics.',
    languages: ['English', 'Tamil', 'Telugu'],
    software: ['Final Cut Pro', 'Motion'],
    startingRate: 2500,
    rateCard: { shortForm: 2500, mediumVideo: 5000, longForm: 9500 },
    addons: [
      { label: 'YouTube thumbnail design', price: 400 },
      { label: 'Source project files', price: 900 },
    ],
    bundles: [
      { title: 'Weekly Tech Channel', videosPerMonth: 4, price: 18000, description: '4 YouTube reviews/month + 4 Shorts.' },
    ],
    turnaroundDays: 3,
    available: true,
    isSample: true,
    upiId: 'meera.demo@upi',
    rating: 5.0,
    reviewCount: 16,
    completedOrders: 24,
    responseTime: '~2 hrs',
  },
];

export const SAMPLE_REELS: Omit<Reel, 'analysis'>[] = [
  { id: 'reel-food', editorId: 'sample-food', videoUrl: '/reels/food.mp4', title: 'Street food' },
  { id: 'reel-travel', editorId: 'sample-travel', videoUrl: '/reels/travel.mp4', title: 'Slow days in India' },
  { id: 'reel-gym', editorId: 'sample-gym', videoUrl: '/reels/gym.mp4', title: 'Gym session' },
  { id: 'reel-tech', editorId: 'sample-tech', videoUrl: '/reels/tech.mp4', title: 'Laptop life' },
];

// Pre-seeded public demo accounts for hackathon judges (used when AUTH_SECRET is enabled).
const DEMO_PASSWORD_HASH = hashPassword('EditSetu2026!');

export const SAMPLE_USERS: AuthUser[] = [
  {
    id: 'demo-creator-1',
    email: 'arjun@editsetu.demo',
    name: 'Arjun Mehta',
    role: 'creator',
    passwordHash: DEMO_PASSWORD_HASH,
  },
  {
    id: 'demo-creator-2',
    email: 'priya@editsetu.demo',
    name: 'Priya Sharma',
    role: 'creator',
    passwordHash: DEMO_PASSWORD_HASH,
  },
  {
    id: 'sample-food',
    email: 'sravani@editsetu.demo',
    name: 'Sravani Reddy',
    role: 'editor',
    passwordHash: DEMO_PASSWORD_HASH,
  },
  {
    id: 'sample-travel',
    email: 'kabir@editsetu.demo',
    name: 'Kabir Rathore',
    role: 'editor',
    passwordHash: DEMO_PASSWORD_HASH,
  },
];

// Joins the sample reels with their saved results for the store.
export async function loadSampleData(): Promise<Pick<StoreData, 'editors' | 'reels' | 'embeddings' | 'users'>> {
  let saved: SavedAnalyses = {};
  try {
    saved = await loadAnalyses();
  } catch (error) {
    // The app still works; reels show "Not analysed yet".
    console.error('Could not read the saved reel analysis:', (error as Error).message);
  }
  let embeddings: SavedEmbeddings = {};
  try {
    embeddings = await loadEmbeddings();
  } catch (error) {
    // The app still works, with basic matching.
    console.error('Could not read the saved embeddings:', (error as Error).message);
  }
  return {
    embeddings,
    editors: SAMPLE_EDITORS,
    reels: SAMPLE_REELS.map((reel) => ({ ...reel, analysis: saved[reel.id]?.analysis ?? null })),
    users: SAMPLE_USERS,
  };
}
