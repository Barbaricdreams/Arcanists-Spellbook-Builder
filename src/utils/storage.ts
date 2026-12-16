import rawPresetsData from '../data/presetsData.json';
import type { PresetBuild, PresetPlaystyle, SavedBuild } from '../types/spells';

const STORAGE_KEY = 'arcanists_spellbook_builds_v1';
const DRAFT_KEY = 'arcanists_spellbook_draft_v1';

export const PRESET_PLAYSTYLES: PresetPlaystyle[] = [
  'Meta / Competitive',
  'Burst & Nuke',
  'Control & Ring-Out',
  'Minions & Swarm',
  'Tank & Sustain',
  'Mobility & Trickster',
  'Creative & Hybrid',
];

export const CURATED_PRESETS: PresetBuild[] = rawPresetsData as PresetBuild[];

export const STARTER_PRESETS: PresetBuild[] = CURATED_PRESETS;

export function loadSavedBuilds(): SavedBuild[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is SavedBuild =>
        typeof b === 'object' &&
        b !== null &&
        typeof b.id === 'string' &&
        typeof b.name === 'string' &&
        Array.isArray(b.spellIds)
    );
  } catch {
    return [];
  }
}

export function saveBuildToStorage(name: string, spellIds: string[]): SavedBuild[] {
  const existing = loadSavedBuilds();
  const trimmed = name.trim() || `Arcanist Build ${existing.length + 1}`;
  const now = new Date().toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const existingIndex = existing.findIndex(
    (b) => b.name.toLowerCase() === trimmed.toLowerCase()
  );

  const entry: SavedBuild = {
    id: existingIndex >= 0 ? existing[existingIndex].id : `build-${Date.now()}`,
    name: trimmed,
    spellIds: [...spellIds],
    updatedAt: now,
  };

  const next =
    existingIndex >= 0
      ? existing.map((b, idx) => (idx === existingIndex ? entry : b))
      : [entry, ...existing];

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors cleanly
  }
  return next;
}

export function deleteSavedBuild(id: string): SavedBuild[] {
  const next = loadSavedBuilds().filter((b) => b.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function loadDraftLoadout(): string[] {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveDraftLoadout(spellIds: string[]): void {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(spellIds));
  } catch {
    // Ignore storage errors
  }
}

export function loadBuildFromUrl(): string[] | null {
  try {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    let rawBuild: string | null = null;

    if (hash.includes('build=')) {
      const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
      rawBuild = hashParams.get('build');
    } else if (search.includes('build=')) {
      const searchParams = new URLSearchParams(search);
      rawBuild = searchParams.get('build');
    }

    if (!rawBuild) return null;
    const ids = rawBuild
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return ids.length > 0 ? ids : null;
  } catch {
    return null;
  }
}

export function createShareableBuildUrl(spellIds: string[]): string {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  if (spellIds.length === 0) return baseUrl;
  return `${baseUrl}#build=${spellIds.join(',')}`;
}

