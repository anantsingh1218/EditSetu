import { MAX_OFFER } from '../src/brief.ts';
import type { MonthlyBundle, RateCard, ServiceAddon } from '../src/types.ts';

export const MAX_TURNAROUND_DAYS = 60;

export interface EditorProfileUpdate {
  city: string;
  bio?: string | null;
  languages: string[];
  software: string[];
  startingRate: number;
  rateCard?: RateCard | null;
  addons?: ServiceAddon[];
  bundles?: MonthlyBundle[];
  turnaroundDays: number;
  available: boolean;
  upiId?: string | null;
}

const UPI_PATTERN = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/;

function readStringList(value: unknown, field: string, minItems: number): string[] {
  if (!Array.isArray(value) || value.length < minItems || value.length > 10) {
    throw new Error(`Please check ${field}.`);
  }
  const seen = new Set<string>();
  const items: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string') throw new Error(`Please check ${field}.`);
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.length > 40) throw new Error(`Please check ${field}.`);
    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      items.push(trimmed);
    }
  }
  if (items.length < minItems) throw new Error(`Please enter at least one item for ${field}.`);
  return items;
}

function readAddons(value: unknown): ServiceAddon[] {
  if (!Array.isArray(value) || value.length > 6) throw new Error('You can list up to 6 add-ons.');
  return value.map((item) => {
    if (typeof item !== 'object' || item === null) throw new Error('Please check your add-ons.');
    const { label, price } = item as Record<string, unknown>;
    if (typeof label !== 'string' || label.trim() === '' || label.trim().length > 60) {
      throw new Error('Each add-on needs a short label (up to 60 characters).');
    }
    if (!Number.isInteger(price) || (price as number) < 1 || (price as number) > MAX_OFFER) {
      throw new Error('Enter each add-on price in whole rupees.');
    }
    return { label: label.trim(), price: price as number };
  });
}

function readBundles(value: unknown): MonthlyBundle[] {
  if (!Array.isArray(value) || value.length > 4) throw new Error('You can list up to 4 monthly bundles.');
  return value.map((item) => {
    if (typeof item !== 'object' || item === null) throw new Error('Please check your monthly bundles.');
    const { title, videosPerMonth, price, description } = item as Record<string, unknown>;
    if (typeof title !== 'string' || title.trim() === '' || title.trim().length > 60) {
      throw new Error('Each bundle needs a title (up to 60 characters).');
    }
    if (!Number.isInteger(videosPerMonth) || (videosPerMonth as number) < 1 || (videosPerMonth as number) > 60) {
      throw new Error('Bundle videos per month must be between 1 and 60.');
    }
    if (!Number.isInteger(price) || (price as number) < 1 || (price as number) > MAX_OFFER) {
      throw new Error('Enter each bundle price in whole rupees.');
    }
    const cleanDesc = typeof description === 'string' && description.trim() ? description.trim().slice(0, 140) : undefined;
    return {
      title: title.trim(),
      videosPerMonth: videosPerMonth as number,
      price: price as number,
      ...(cleanDesc ? { description: cleanDesc } : {}),
    };
  });
}

function readOptionalTier(value: unknown, label: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > MAX_OFFER) {
    throw new Error(`Enter a valid ${label} rate in whole rupees.`);
  }
  return value as number;
}

// Validates an editor's profile update before saving it to the store.
export function checkEditorProfile(value: unknown): EditorProfileUpdate {
  if (typeof value !== 'object' || value === null) throw new Error('Profile details are missing.');
  const data = value as Record<string, unknown>;

  if (typeof data.city !== 'string' || data.city.trim() === '' || data.city.trim().length > 80) {
    throw new Error('Please enter your city.');
  }
  const languages = readStringList(data.languages, 'languages', 1);
  const software = readStringList(data.software, 'software', 0);

  let rateCard: RateCard | null | undefined;
  if (data.rateCard !== undefined) {
    if (data.rateCard === null) {
      rateCard = null;
    } else if (typeof data.rateCard === 'object') {
      const raw = data.rateCard as Record<string, unknown>;
      const shortForm = readOptionalTier(raw.shortForm, 'short-form');
      const mediumVideo = readOptionalTier(raw.mediumVideo, 'medium video');
      const longForm = readOptionalTier(raw.longForm, 'long-form');
      rateCard =
        shortForm !== null || mediumVideo !== null || longForm !== null
          ? { shortForm, mediumVideo, longForm }
          : null;
    } else {
      throw new Error('Please check your pricing tiers.');
    }
  }

  const tierPrices = rateCard
    ? [rateCard.shortForm, rateCard.mediumVideo, rateCard.longForm].filter(
        (amount): amount is number => typeof amount === 'number',
      )
    : [];

  const { startingRate: rawStartingRate, turnaroundDays, available } = data;
  const startingRate =
    rawStartingRate === undefined && tierPrices.length > 0 ? Math.min(...tierPrices) : rawStartingRate;

  if (!Number.isInteger(startingRate) || (startingRate as number) < 1 || (startingRate as number) > MAX_OFFER) {
    throw new Error('Enter your starting rate in whole rupees.');
  }
  if (
    !Number.isInteger(turnaroundDays) ||
    (turnaroundDays as number) < 1 ||
    (turnaroundDays as number) > MAX_TURNAROUND_DAYS
  ) {
    throw new Error(`Enter a turnaround time from 1 to ${MAX_TURNAROUND_DAYS} days.`);
  }
  if (typeof available !== 'boolean') {
    throw new Error('Please choose whether you are available for new work.');
  }
  let upiId: string | null = null;
  if (data.upiId !== undefined && data.upiId !== null && data.upiId !== '') {
    if (typeof data.upiId !== 'string' || !UPI_PATTERN.test(data.upiId.trim())) {
      throw new Error('Enter a valid UPI ID (for example: name@upi).');
    }
    upiId = data.upiId.trim();
  }

  let bio: string | null | undefined;
  if (data.bio !== undefined) {
    if (data.bio === null || data.bio === '') {
      bio = null;
    } else if (typeof data.bio === 'string' && data.bio.trim().length <= 300) {
      bio = data.bio.trim() || null;
    } else {
      throw new Error('Bio must be 300 characters or fewer.');
    }
  }

  const addons = data.addons !== undefined ? readAddons(data.addons) : undefined;
  const bundles = data.bundles !== undefined ? readBundles(data.bundles) : undefined;

  const result: EditorProfileUpdate = {
    city: data.city.trim(),
    languages,
    software,
    startingRate: startingRate as number,
    turnaroundDays: turnaroundDays as number,
    available,
    upiId,
  };
  if (bio !== undefined) result.bio = bio;
  if (rateCard !== undefined) result.rateCard = rateCard;
  if (addons !== undefined) result.addons = addons;
  if (bundles !== undefined) result.bundles = bundles;
  return result;
}
