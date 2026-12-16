import type { SavedBuild } from '../types/spells';

const STORAGE_KEY = 'arcanists_spellbook_builds_v1';
const DRAFT_KEY = 'arcanists_spellbook_draft_v1';

export const STARTER_PRESETS: SavedBuild[] = [
  {
    id: 'preset-pyromancer',
    name: 'Pyromancer Full Flame + Arcane Flex',
    isPreset: true,
    updatedAt: 'Starter Preset',
    spellIds: [
      'fire-ball',
      'lava-bomb',
      'flame-shield',
      'napalm',
      'rain-of-fire',
      'fire-arrow',
      'magma-bomb',
      'flame-wall',
      'napalm-bomb',
      'rain-of-arrows',
      'volcano',
      'summon-flame-dragon',
      'arcane-gate',
      'arcane-arrow',
      'arcane-flash',
      'arcane-tower',
    ],
  },
  {
    id: 'preset-overlight',
    name: 'Overlight Guardian + Arcane Gate',
    isPreset: true,
    updatedAt: 'Starter Preset',
    spellIds: [
      'protection-shield',
      'shining-bolt',
      'sphere-of-healing',
      'summon-pegasus',
      'forest-seed',
      'castle-of-light',
      'sky-ray',
      'rising-star',
      'summon-paladin',
      'summon-pixies',
      'invulnerability-shield',
      'shining-power',
      'arcane-gate',
      'arcane-portal',
      'arcane-flash',
      'arcane-zero-shield',
    ],
  },
  {
    id: 'preset-lich-hybrid',
    name: 'Underdark Lich + Arcane Core',
    isPreset: true,
    updatedAt: 'Starter Preset',
    spellIds: [
      'drain-bolt',
      'aura-of-decay',
      'den-of-darkness',
      'summon-swarm',
      'raise-dead',
      'rain-of-chaos',
      'death-bomb',
      'dark-defences',
      'summon-dark-knight',
      'curse-of-death',
      'swallowing-pit',
      'lichdom',
      'arcane-gate',
      'arcane-arrow',
      'arcane-energiser',
      'arcane-flash',
    ],
  },
];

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

