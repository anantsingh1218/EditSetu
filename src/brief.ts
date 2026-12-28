import type { SectionKey } from './types.ts';

// The parts of a brief, in the order they are shown.
export const SECTIONS: [key: SectionKey, title: string][] = [
  ['goal', 'Goal'],
  ['platformAndLength', 'Platform and length'],
  ['opening', 'Opening'],
  ['paceAndCuts', 'Pace and cuts'],
  ['captions', 'Captions'],
  ['musicAndMood', 'Music and mood'],
  ['mustHave', 'Must have'],
  ['mustAvoid', 'Must avoid'],
  ['deadline', 'Deadline'],
];

export const MAX_SECTION = 1000;
export const MAX_OFFER = 10_000_000; // Indian rupees
export const MAX_REVISIONS = 20;
