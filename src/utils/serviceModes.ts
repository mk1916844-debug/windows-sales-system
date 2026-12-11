import { ServiceMode } from '../types';

export function isServiceMode(value: unknown): value is ServiceMode {
  return value === 'lounge' || value === 'outdoor' || value === 'takeaway';
}

/** Infer the legacy serving area from a drink name; unmatched names default to outdoor. */
export function inferServiceModeFromName(name: string): ServiceMode {
  const normalized = name
    .toLocaleLowerCase('ar')
    .normalize('NFKC')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
  if (/take[\s_-]*away|تيك\s*ا?\s*واي|تيك\s*ا?\s*وي/.test(normalized)) return 'takeaway';
  if (normalized.includes('صاله') || normalized.includes('lounge')) return 'lounge';
  return 'outdoor';
}
