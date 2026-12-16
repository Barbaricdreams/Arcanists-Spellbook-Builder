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
  defaultArmageddon: ArmageddonType;
  specialNote?: string;
  description: string;
}

export const MAP_STYLE_CATALOG: MapStyleMeta[] = [
  {
    id: 'grassy-hills',
    name: 'Grassy Hills',
    accent: '#5ca338',
    liquid: 'water',
    defaultArmageddon: 'none',
    description: 'Standard rolling green hills over deep sea water.',
  },
  {
    id: 'giants-mountains',
    name: "Giants' Mountains",
    accent: '#ef4444',
    liquid: 'lava',
    defaultArmageddon: 'volcano-eruption',
    specialNote: 'Volcano scales with Familiar',
    description: 'Steep jagged volcanic peaks with Volcano erupting from below.',
  },
  {
    id: 'elven-isles',
    name: 'Elven Isles',
    accent: '#22c55e',
    liquid: 'water',
    defaultArmageddon: 'comet-shower',
    description: 'Layered floating leafy islands linked by narrow timber bridges.',
  },
  {
    id: 'goblin-caves',
    name: 'Goblin Caves',
    accent: '#d97706',
    liquid: 'acid',
    defaultArmageddon: 'fissure-quake',
    specialNote: 'Cave roof blocks sky strikes',
    description: 'Enclosed subterranean rock roof & cavern pillars over green mire.',
  },
  {
    id: 'murky-swamp',
    name: 'Murky Swamp',
    accent: '#84cc16',
    liquid: 'acid',
    defaultArmageddon: 'storm',
    description: 'Boggy hollows, twisted roots, and storm-charged swamp basins.',
  },
  {
    id: 'graveyard',
    name: 'Graveyard',
    accent: '#64748b',
    liquid: 'acid',
    defaultArmageddon: 'rain-of-chaos',
    description: 'Rolling tombstones, crypt mounds, and eerie cursed mist.',
  },
  {
    id: 'sky-castles',
    name: 'Sky Castles',
    accent: '#7dd3fc',
    liquid: 'water',
    defaultArmageddon: 'sky-ray',
    description: 'Cloud platforms & marble sky ruins struck by vertical Sky Rays.',
  },
  {
    id: 'mos-le-harmless',
    name: "Mos Le'Harmless",
    accent: '#14b8a6',
    liquid: 'water',
    defaultArmageddon: 'summon-monkeys',
    description: 'Tropical pirate archipelago with controllable Monkey reinforcements.',
  },
  {
    id: 'arcane-crystals',
    name: 'Arcane Crystals',
    accent: '#a855f7',
    liquid: 'void',
    defaultArmageddon: 'arcane-arrows',
    specialNote: '2× Wide, 0.5× Tall · Arrows rise from void',
    description: '2× Width flat crystalline ridges with Arcane Arrows rising from below.',
  },
  {
    id: 'snowy-hills',
    name: 'Snowy Hills',
    accent: '#bae6fd',
    liquid: 'water',
    defaultArmageddon: 'presents',
    description: 'Winter frost variant of Grassy Hills with falling Gift Crates.',
  },
  {
    id: 'ocean-floor',
    name: 'Ocean Floor',
    accent: '#06b6d4',
    liquid: 'water',
    defaultArmageddon: 'rain-of-clams',
    description: 'Coral spires, deep trenches, and high-knockback Clams & Brine.',
  },
  {
    id: 'dark-fortress',
    name: 'Dark Fortress',
    accent: '#f97316',
    liquid: 'lava',
    defaultArmageddon: 'rain-of-fire',
    specialNote: 'Tallest/Narrowest · Auto Turn-0 FTT',
    description: 'Tallest & narrowest vertical gothic citadel; forces Turn-0 FTT Gate.',
  },
  {
    id: 'wasteland',
    name: 'Wasteland',
    accent: '#84cc16',
    liquid: 'acid',
    defaultArmageddon: 'acid-storm',
    description: 'Scorched industrial ruins & acid pools dissolved by Acid Rain.',
  },
  {
    id: 'space-nexus',
    name: 'Space Nexus',
    accent: '#6366f1',
    liquid: 'void',
    defaultArmageddon: 'arcane-meteor',
    description: 'Sci-fi orbital deck plates & glowing energy conduits.',
  },
  {
    id: 'kharazi-jungle',
    name: 'Kharazi Jungle',
    accent: '#16a34a',
    liquid: 'water',
    defaultArmageddon: 'summon-wolf',
    description: 'Dense multi-tier canopy platforms & vines prowled by Wolves.',
  },
  {
    id: 'alien-world',
    name: 'Alien World',
    accent: '#e879f9',
    liquid: 'void',
    defaultArmageddon: 'shooting-stars',
    description: 'Surreal bioluminescent floating pods beneath angled star barrages.',
  },
  {
    id: 'ghostly-halls',
    name: 'Ghostly Halls',
    accent: '#94a3b8',
    liquid: 'void',
    defaultArmageddon: 'duplication',
    description: 'Haunted gothic arches & phantom Duplication halls.',
  },
  {
    id: 'desert-sands',
    name: 'Desert Sands (Bonus)',
    accent: '#f59e0b',
    liquid: 'water',
    defaultArmageddon: 'rising-water',
    description: 'Sun-baked sandstone mesas and desert dune ridges.',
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
    description: 'Liquid level rises every turn starting at Armageddon Turn.',
  },
  {
    id: 'volcano-eruption',
    name: 'Volcano',
    accent: '#ef4444',
    description: 'Converging molten blasts whose power scales with active Familiar.',
  },
  {
    id: 'comet-shower',
    name: 'Comet',
    accent: '#818cf8',
    description: 'Converging arcane comets carve deep craters inward.',
  },
  {
    id: 'fissure-quake',
    name: 'Fissure',
    accent: '#d97706',
    description: 'Tectonic rifts slice vertically inward from the edges.',
  },
  {
    id: 'storm',
    name: 'Storm',
    accent: '#38bdf8',
    description: 'Converging high-voltage lightning bolts strike from above.',
  },
  {
    id: 'rain-of-chaos',
    name: 'Rain of Chaos',
    accent: '#a855f7',
    description: 'Chaotic violet bolt clusters converge toward the center.',
  },
  {
    id: 'sky-ray',
    name: 'Sky Ray',
    accent: '#fde047',
    description: 'Shield-piercing vertical Light beams descend inward.',
  },
  {
    id: 'summon-monkeys',
    name: 'Summon Monkeys',
    accent: '#14b8a6',
    description: 'Spawns controllable Monkeys (low jump, thorn ball toss).',
  },
  {
    id: 'arcane-arrows',
    name: 'Arcane Arrows',
    accent: '#c084fc',
    description: 'Swarms rise from below waterline (harmless to active caster).',
  },
  {
    id: 'presents',
    name: 'Presents!',
    accent: '#f43f5e',
    description: 'Drops Gift Crates that heal or surprise-blast units nearby.',
  },
  {
    id: 'rain-of-clams',
    name: 'Rain of Clams & Brine',
    accent: '#06b6d4',
    description: 'Heavy Brine splashes & Clam shells deal high knockback.',
  },
  {
    id: 'rain-of-fire',
    name: 'Rain of Fire',
    accent: '#f97316',
    description: 'Fiery converging fireballs rain across the citadel.',
  },
  {
    id: 'acid-storm',
    name: 'Acid Rain',
    accent: '#84cc16',
    description: 'Corrosive green rain dissolves upper terrain crust.',
  },
  {
    id: 'arcane-meteor',
    name: 'Arcane Meteor',
    accent: '#6366f1',
    description: 'Heavy high-knockback Arcane meteors crash inward.',
  },
  {
    id: 'summon-wolf',
    name: 'Summon Wolf',
    accent: '#22c55e',
    description: 'Spawns hostile prowling Wolves onto the battlefield.',
  },
  {
    id: 'shooting-stars',
    name: 'Shooting Stars',
    accent: '#e879f9',
    description: 'Angled cosmic star barrages sweep across the arena.',
  },
  {
    id: 'duplication',
    name: 'Duplication',
    accent: '#94a3b8',
    description: 'Spawns fragile phantom minion clones onto the map.',
  },
  {
    id: 'meteor-rain',
    name: 'Meteor Rain',
    accent: '#f97316',
    description: 'Fiery meteors converge inward each turn.',
  },
  {
    id: 'blizzard',
    name: 'Blizzard',
    accent: '#bae6fd',
    description: 'Freezing shards chill exposed targets across the map.',
  },
];

export const DEFAULT_MATCH_SETTINGS: MatchSettings = {
  maxPlayers: 2,
  startingHealth: 250,
  turnSeconds: 45,
  countdownSeconds: 0,
  turnDelaySeconds: 0,
  windEnabled: true,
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
  elementalsLevel: 0,
  mirror: false,
  arcaneMonster: false,
  ntps: false,
  watchtower: false,
  originalSpellsOnly: false,
  dynamicSpellbooks: false,
  chooseBooks: false,
  bannedBookIds: [],
  bannedSpellIds: [],
  autoIncludeSpellIds: [],
  whoCanJoin: 'invite-only',
  spectatorsEnabled: true,
};

/** Upgrades legacy saved settings (e.g. boolean `elementals5`) to the current schema. */
export function migrateMatchSettings(raw: Partial<MatchSettings> & { elementals5?: boolean }): MatchSettings {
  const { elementals5, ...rest } = raw;
  const merged: MatchSettings = { ...DEFAULT_MATCH_SETTINGS, ...rest };
  if (elementals5 && !rest.elementalsLevel) merged.elementalsLevel = 5;
  return merged;
}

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
      mapStyle: 'giants-mountains',
      armageddon: 'volcano-eruption',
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
  {
    id: 'preset-7g',
    title: '7g Quick Preset',
    subtitle: '2P · 250 HP · 30s turns · Zero Shield · Elementals Lv3',
    badge: 'Community',
    settings: {
      maxPlayers: 2,
      startingHealth: 250,
      turnSeconds: 30,
      mapStyle: 'grassy-hills',
      armageddon: 'rising-water',
      armageddonTurn: 7,
      gameMode: 'ffa',
      zeroShield: true,
      elementalsLevel: 3,
      sandbox: false,
    },
    aiCount: 1,
    aiDifficulty: 'normal',
  },
  {
    id: 'preset-10g',
    title: '10g Quick Preset',
    subtitle: '2P · 300 HP · 45s turns · Armageddon T10 · Elementals Lv3',
    badge: 'Community',
    settings: {
      maxPlayers: 2,
      startingHealth: 300,
      turnSeconds: 45,
      mapStyle: 'elven-isles',
      armageddon: 'rising-water',
      armageddonTurn: 10,
      gameMode: 'ffa',
      elementalsLevel: 3,
      sandbox: false,
    },
    aiCount: 1,
    aiDifficulty: 'archmage',
  },
  {
    id: 'preset-sino',
    title: 'Sino (Casino)',
    subtitle: '4P · Random teams, spells & map · Turn 1 Volcano',
    badge: 'Chaos',
    settings: {
      maxPlayers: 4,
      startingHealth: 250,
      turnSeconds: 30,
      mapStyle: 'volcano',
      armageddon: 'volcano-eruption',
      armageddonTurn: 1,
      gameMode: 'teams',
      randomSpellbooks: true,
      shufflePlayers: true,
      sandbox: false,
    },
    aiCount: 3,
    aiDifficulty: 'normal',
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
    if (!Array.isArray(parsed)) return [];
    return parsed.map((s) => ({
      ...s,
      settings: migrateMatchSettings(s?.settings ?? {}),
    }));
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
  return loadRoomJoinIntentFromUrl()?.roomCode ?? null;
}

export function loadRoomJoinIntentFromUrl(): {
  roomCode: string;
  role: 'player' | 'spectator';
} | null {
  try {
    const hash = window.location.hash || '';
    if (!hash.includes('room=')) return null;
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const code = params.get('room')?.trim().toUpperCase();
    if (!code) return null;
    const role = params.get('role') === 'spectator' ? 'spectator' : 'player';
    return { roomCode: code, role };
  } catch {
    return null;
  }
}

export function createRoomInviteUrl(roomCode: string): string {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  return `${baseUrl}#room=${roomCode}`;
}

export function createSpectateInviteUrl(roomCode: string): string {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  return `${baseUrl}#room=${roomCode}&role=spectator`;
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
