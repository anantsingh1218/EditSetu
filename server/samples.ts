import type { Editor, Reel } from '../src/types.ts';
import { loadAnalyses, type SavedAnalyses } from './analysis.ts';
import { loadEmbeddings, type SavedEmbeddings } from './embeddings.ts';
import type { StoreData } from './store.ts';

// Made-up editors for the demo. They are not real people.
export const SAMPLE_EDITORS: Editor[] = [
  {
    id: 'sample-food', name: 'Sravani Reddy', city: 'Hyderabad', languages: ['Telugu', 'Hindi', 'English'],
    software: ['CapCut', 'Premiere Pro'], startingRate: 1200, turnaroundDays: 1, available: true, isSample: true,
  },
  {
    id: 'sample-travel', name: 'Kabir Rathore', city: 'Jaipur', languages: ['Hindi', 'English'],
    software: ['DaVinci Resolve'], startingRate: 3500, turnaroundDays: 5, available: true, isSample: true,
  },
  {
    id: 'sample-gym', name: 'Rohan Kulkarni', city: 'Pune', languages: ['Marathi', 'Hindi'],
    software: ['Premiere Pro', 'After Effects'], startingRate: 1800, turnaroundDays: 2, available: true, isSample: true,
  },
  {
    id: 'sample-tech', name: 'Meera Iyer', city: 'Bengaluru', languages: ['English', 'Tamil', 'Telugu'],
    software: ['Final Cut Pro', 'Motion'], startingRate: 2500, turnaroundDays: 3, available: true, isSample: true,
  },
];

export const SAMPLE_REELS: Omit<Reel, 'analysis'>[] = [
  { id: 'reel-food', editorId: 'sample-food', videoUrl: '/reels/food.mp4', title: 'Street food' },
  { id: 'reel-travel', editorId: 'sample-travel', videoUrl: '/reels/travel.mp4', title: 'Slow days in India' },
  { id: 'reel-gym', editorId: 'sample-gym', videoUrl: '/reels/gym.mp4', title: 'Gym session' },
  { id: 'reel-tech', editorId: 'sample-tech', videoUrl: '/reels/tech.mp4', title: 'Laptop life' },
];

// Joins the sample reels with their saved results for the store.
export async function loadSampleData(): Promise<Pick<StoreData, 'editors' | 'reels' | 'embeddings'>> {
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
  };
}
