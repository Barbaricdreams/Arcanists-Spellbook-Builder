import type {
  ArmageddonType,
  LobbyPlayerSlot,
  MapStyleId,
  MatchScheme,
  MatchSettings,
} from '../types/match';

const PLAYER_NAME_KEY = 'arcanists_player_name_v1';
const SCHEMES_KEY = 'arcanists_match_schemes_v1';

export const PLAYER_COLORS = [
  '#38bdf8',
  '#f97316',
  '#22c55e',
  '#c084fc',
  '#eab308',
  '#fb7185',
  '#2dd4bf',
  '#f87171',
];

export interface MapStyleMeta {
  id: MapStyleId;
  name: string;
  accent: string;
  liquid: 'water' | 'lava' | 'acid' | 'void';
  description: string;
}

export const MAP_STYLE_CATALOG: MapStyleMeta[] = [
  {
    id: 'grassy-hills',
    name: 'Grassy Hills',
    accent: '#5ca338',
    liquid: 'water',
    description: 'Classic rolling green cliffs over deep ocean water.',
  },
  {
    id: 'arcane-crystals',
    name: 'Arcane Crystals',
    accent: '#a855f7',
    liquid: 'void',
    description: 'Twin obsidian crystal spires hovering above mana void.',
  },
  {
    id: 'graveyard',
    name: 'Graveyard',
    accent: '#64748b',
    liquid: 'acid',
    description: 'Haunted crypt hills and stone arches over cursed mire.',
  },
  {
    id: 'sky-castles',
    name: 'Sky Castles',
    accent: '#7dd3fc',
    liquid: 'water',
    description: 'Floating citadel islands high above the sea.',
  },
  {
    id: 'volcano',
    name: 'Volcano',
    accent: '#ef4444',
    liquid: 'lava',
    description: 'Steep basalt caldera peaks suspended over molten lava.',
  },
  {
    id: 'mos-le-harmless',
    name: "Mos Le'Harmless",
    accent: '#14b8a6',
    liquid: 'water',
    description: 'Tropical pirate coves and sandy jungle ridges.',
  },
  {
    id: 'snowy-peaks',
    name: 'Snowy Peaks',
    accent: '#bae6fd',
    liquid: 'water',
    description: 'Jagged alpine glaciers over freezing arctic surf.',
  },
  {
    id: 'goblin-caves',
    name: 'Goblin Caves',
    accent: '#d97706',
    liquid: 'acid',
    description: 'Craggy cavern terraces and subterranean rock bridges.',
  },
  {
    id: 'desert-sands',
    name: 'Desert Sands',
    accent: '#f59e0b',
    liquid: 'water',
    description: 'Sun-baked sandstone mesas and dune ridges.',
  },
  {
    id: 'murky-swamp',
    name: 'Murky Swamp',
    accent: '#84cc16',
    liquid: 'acid',
    description: 'Low mossy bog islands surrounded by toxic mire.',
  },
  {
    id: 'elven-isles',
    name: 'Elven Isles',
    accent: '#22c55e',
    liquid: 'water',
    description: 'Lush tiered emerald archipelagos.',
  },
  {
    id: 'cosmos-void',
    name: 'Cosmos Void',
    accent: '#6366f1',
    liquid: 'void',
    description: 'Shattered astral asteroids floating in cosmic space.',
  },
];

export interface ArmageddonMeta {
  id: ArmageddonType;
  name: string;
  accent: string;
  description: string;
}

export const ARMAGEDDON_CATALOG: ArmageddonMeta[] = [
  {
    id: 'none',
    name: 'None',
    accent: '#64748b',
    description: 'No sudden-death Armageddon hazards trigger.',
  },
  {
    id: 'rising-water',
    name: 'Rising Water',
    accent: '#38bdf8',
    description: 'Liquid level rises every turn starting at Turn 10.',
  },
  {
    id: 'meteor-rain',
    name: 'Meteor Rain',
    accent: '#f97316',
    description: 'Fiery meteors rain from the sky each turn.',
  },
  {
    id: 'volcano-eruption',
    name: 'Volcano Eruption',
    accent: '#ef4444',
    description: 'Molten bombs erupt upward from the center.',
  },
  {
    id: 'acid-storm',
    name: 'Acid Storm',
    accent: '#84cc16',
    description: 'Corrosive droplets carve terrain and burn wizards.',
  },
  {
    id: 'blizzard',
    name: 'Blizzard',
    accent: '#bae6fd',
    description: 'Freezing shards chill exposed targets across the map.',
  },
  {
    id: 'comet-shower',
    name: 'Comet Shower',
    accent: '#818cf8',
    description: 'Arcane comets carve deep craters at random positions.',
  },
  {
    id: 'fissure-quake',
    name: 'Fissure Quake',
    accent: '#d97706',
    description: 'Tectonic rifts slice vertically through the terrain.',
  },
];

export const DEFAULT_MATCH_SETTINGS: MatchSettings = {
  maxPlayers: 2,
  startingHealth: 250,
  turnSeconds: 45,
  countdownSeconds: 0,
  mapWidthPct: 100,
  mapHeightPct: 100,
  seed: 421907,
  mapStyle: 'arcane-crystals',
  armageddon: 'rising-water',
  armageddonTurn: 10,
  gameMode: 'ffa',
  shufflePlayers: true,
  ftt: false,
  zeroShield: false,
  sandbox: false,
  noMovement: false,
  noFamiliar: false,
  randomSpellbooks: false,
  elementals5: false,
};

export interface QuickMatchTemplate {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  settings: Partial<MatchSettings>;
  aiCount: number;
  aiDifficulty: 'easy' | 'normal' | 'archmage';
}

export const QUICK_TEMPLATES: QuickMatchTemplate[] = [
  {
    id: 'classic-1v1',
    title: '1v1 Classic Ranked Rules',
    subtitle: '250 HP · 45s turns · Arcane Crystals · Rising Water T10',
    badge: 'Competitive',
    settings: {
      maxPlayers: 2,
      startingHealth: 250,
      turnSeconds: 45,
      mapStyle: 'arcane-crystals',
      armageddon: 'rising-water',
      gameMode: 'ffa',
      sandbox: false,
    },
    aiCount: 1,
    aiDifficulty: 'normal',
  },
  {
    id: '4p-ffa-chaos',
    title: '4-Player Free-For-All Chaos',
    subtitle: '250 HP · 30s fast turns · Volcano · Meteor Rain T10',
    badge: '4P Brawl',
    settings: {
      maxPlayers: 4,
      startingHealth: 250,
      turnSeconds: 30,
      mapStyle: 'volcano',
      armageddon: 'meteor-rain',
      gameMode: 'ffa',
      sandbox: false,
    },
    aiCount: 3,
    aiDifficulty: 'normal',
  },
  {
    id: '2v2-team-battle',
    title: '2v2 Team Battle',
    subtitle: 'You + AI Ally vs 2 AI Rivals · Sky Castles · 300 HP',
    badge: 'Teams',
    settings: {
      maxPlayers: 4,
      startingHealth: 300,
      turnSeconds: 45,
      mapStyle: 'sky-castles',
      armageddon: 'rising-water',
      gameMode: 'teams',
      sandbox: false,
    },
    aiCount: 3,
    aiDifficulty: 'normal',
  },
  {
    id: 'ringout-water',
    title: 'Ring-Out Water Arena',
    subtitle: '200 HP · Grassy Hills · Rising Water T6 · High Knockback',
    badge: 'Ring-Out',
    settings: {
      maxPlayers: 2,
      startingHealth: 200,
      turnSeconds: 30,
      mapStyle: 'grassy-hills',
      armageddon: 'rising-water',
      armageddonTurn: 6,
      gameMode: 'ffa',
      sandbox: false,
    },
    aiCount: 1,
    aiDifficulty: 'archmage',
  },
  {
    id: 'sandbox-lab',
    title: 'Sandbox Spell Lab',
    subtitle: '500 HP · 90s turns · Unlimited Lv3 testing · No Armageddon',
    badge: 'Sandbox',
    settings: {
      maxPlayers: 2,
      startingHealth: 500,
      turnSeconds: 90,
      mapStyle: 'elven-isles',
      armageddon: 'none',
      gameMode: 'sandbox',
      sandbox: true,
    },
    aiCount: 1,
    aiDifficulty: 'easy',
  },
];

export function loadPlayerName(): string {
  try {
    const saved = window.localStorage.getItem(PLAYER_NAME_KEY);
    return saved && saved.trim() ? saved.trim() : 'Archmage';
  } catch {
    return 'Archmage';
  }
}

export function savePlayerName(name: string): string {
  const clean = name.trim().slice(0, 22) || 'Archmage';
  try {
    window.localStorage.setItem(PLAYER_NAME_KEY, clean);
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function loadMatchSchemes(): MatchScheme[] {
  try {
    const raw = window.localStorage.getItem(SCHEMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMatchScheme(name: string, settings: MatchSettings): MatchScheme[] {
  const existing = loadMatchSchemes();
  const trimmed = name.trim() || `Custom Scheme ${existing.length + 1}`;
  const now = new Date().toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const entry: MatchScheme = {
    id: `scheme-${Date.now()}`,
    name: trimmed,
    settings: { ...settings },
    updatedAt: now,
  };
  const next = [entry, ...existing.filter((s) => s.name.toLowerCase() !== trimmed.toLowerCase())];
  try {
    window.localStorage.setItem(SCHEMES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function deleteMatchScheme(id: string): MatchScheme[] {
  const next = loadMatchSchemes().filter((s) => s.id !== id);
  try {
    window.localStorage.setItem(SCHEMES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function loadRoomCodeFromUrl(): string | null {
  try {
    const hash = window.location.hash || '';
    if (!hash.includes('room=')) return null;
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const code = params.get('room')?.trim().toUpperCase();
    return code || null;
  } catch {
    return null;
  }
}

export function createRoomInviteUrl(roomCode: string): string {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  return `${baseUrl}#room=${roomCode}`;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `ARC-${suffix}`;
}

export function buildDefaultSlot(
  index: number,
  controller: LobbyPlayerSlot['controller'],
  spellIds: string[],
  presetId: string,
  name?: string,
  aiDifficulty: LobbyPlayerSlot['aiDifficulty'] = 'normal'
): LobbyPlayerSlot {
  const botTitles = ['Ignis', 'Zephyrus', 'Malakor', 'Seraphina', 'Bouldor', 'Chronos', 'Nyx'];
  return {
    id: `slot-${index + 1}`,
    name:
      name ??
      (controller === 'ai'
        ? `Bot ${botTitles[index % botTitles.length]}`
        : `Player ${index + 1}`),
    controller,
    aiDifficulty,
    team: index % 2 === 0 ? 1 : 2,
    spellIds: [...spellIds],
    presetId,
    ready: controller === 'ai' || index === 0,
    color: PLAYER_COLORS[index % PLAYER_COLORS.length],
  };
}
