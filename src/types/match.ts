export type AppScreen = 'spell-selection' | 'lobby' | 'match-setup' | 'match';

export type MapStyleId =
  | 'grassy-hills'
  | 'arcane-crystals'
  | 'graveyard'
  | 'sky-castles'
  | 'volcano'
  | 'mos-le-harmless'
  | 'snowy-peaks'
  | 'goblin-caves'
  | 'desert-sands'
  | 'murky-swamp'
  | 'elven-isles'
  | 'cosmos-void';

export type ArmageddonType =
  | 'none'
  | 'rising-water'
  | 'meteor-rain'
  | 'volcano-eruption'
  | 'acid-storm'
  | 'blizzard'
  | 'comet-shower'
  | 'fissure-quake';

export type GameMode = 'ffa' | 'teams' | 'sandbox';
export type AIDifficulty = 'easy' | 'normal' | 'archmage';
export type PlayerController = 'human' | 'ai' | 'remote';
export type DamageElement =
  | 'normal'
  | 'light'
  | 'death'
  | 'flame'
  | 'arcane'
  | 'water'
  | 'frost'
  | 'stone'
  | 'nature'
  | 'storm';

export interface MatchSettings {
  maxPlayers: number;
  startingHealth: number;
  turnSeconds: number;
  countdownSeconds: number;
  mapWidthPct: number;
  mapHeightPct: number;
  seed: number;
  mapStyle: MapStyleId;
  armageddon: ArmageddonType;
  armageddonTurn: number;
  gameMode: GameMode;
  shufflePlayers: boolean;
  ftt: boolean;
  zeroShield: boolean;
  sandbox: boolean;
  noMovement: boolean;
  noFamiliar: boolean;
  randomSpellbooks: boolean;
  elementals5: boolean;
}

export interface LobbyPlayerSlot {
  id: string;
  name: string;
  controller: PlayerController;
  aiDifficulty: AIDifficulty;
  team: number;
  spellIds: string[];
  presetId: string;
  ready: boolean;
  color: string;
  peerId?: string;
}

export interface MatchScheme {
  id: string;
  name: string;
  settings: MatchSettings;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  timestamp: string;
  system?: boolean;
}

export interface WizardEntity {
  id: string;
  name: string;
  team: number;
  color: string;
  controller: PlayerController;
  aiDifficulty: AIDifficulty;
  peerId?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  spellIds: string[];
  chargesUsed: Record<string, number>;
  cooldowns: Record<string, number>;
  bookCastCounts: Record<string, number>;
  familiarBookId: string | null;
  familiarLevel: number;
  familiarSpells: string[];
  soulJarX: number | null;
  soulJarY: number | null;
  soulJarUsed: boolean;
  flying: boolean;
  mountedName: string | null;
  lichForm: boolean;
  invulnTurns: number;
  energiserTurns: number;
  energiserPermanent: boolean;
  flameShieldTurns: number;
  windShieldTurns: number;
  zeroShieldTurns: number;
  frozenTurns: number;
  damageDealt: number;
  spellsCast: number;
  kills: number;
  lastTurnSnapshot: {
    x: number;
    y: number;
    hp: number;
    shield: number;
  } | null;
}

export interface MinionEntity {
  id: string;
  ownerId: string;
  team: number;
  spellId: string;
  name: string;
  icon: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  damage: number;
  flying: boolean;
  undead: boolean;
  isImp: boolean;
  hasDecayAura: boolean;
  mountable: boolean;
  color: string;
  alive: boolean;
  turnsRemaining: number;
}

export interface TowerEntity {
  id: string;
  ownerId: string;
  team: number;
  spellId: string;
  name: string;
  icon: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  healPerTurn: number;
  hasDecayAura: boolean;
  quakeImmune: boolean;
  arcaneAbsorb: boolean;
  color: string;
  alive: boolean;
}

export interface ProjectileEntity {
  id: string;
  ownerId: string;
  spellId: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  gravityScale: number;
  windScale: number;
  damage: number;
  healing: number;
  blastRadius: number;
  knockback: number;
  element: DamageElement;
  bouncesLeft: number;
  fuseFrames: number;
  homingStrength: number;
  clusterCount: number;
  clusterChildRadius: number;
  clusterChildDamage: number;
  pierceShield: boolean;
  isMud: boolean;
  raisesUndead: boolean;
  spawnsAura: boolean;
  spawnsNapalm: boolean;
  color: string;
  ageFrames: number;
  trail: Array<{ x: number; y: number }>;
}

export interface HazardEntity {
  id: string;
  ownerId: string;
  kind: 'aura' | 'napalm' | 'flame-wall' | 'rising-star' | 'volcano' | 'black-hole' | 'mist';
  x: number;
  y: number;
  radius: number;
  damage: number;
  element: DamageElement;
  turnsRemaining: number;
  maxTurns: number;
  color: string;
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface ParticleEffect {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface MatchLogEntry {
  id: string;
  turn: number;
  text: string;
  tone: 'info' | 'damage' | 'heal' | 'warn' | 'victory';
}

export interface MatchUiSnapshot {
  turnNumber: number;
  activeWizardId: string;
  phase: 'aiming' | 'resolving' | 'turn-transition' | 'finished';
  timeLeftSeconds: number;
  wind: number;
  waterY: number;
  worldWidth: number;
  worldHeight: number;
  armageddonActive: boolean;
  armageddonTurn: number;
  wizards: WizardEntity[];
  minions: MinionEntity[];
  towers: TowerEntity[];
  logs: MatchLogEntry[];
  winnerLabel: string | null;
  selectedSpellId: string;
}

export type TurnActionPacket =
  | { type: 'MOVE_POS'; wizardId: string; x: number; y: number; vx: number; vy: number; facing: 1 | -1; grounded: boolean }
  | { type: 'CAST_SPELL'; wizardId: string; spellId: string; angleRad: number; power: number; targetX: number; targetY: number }
  | { type: 'UPGRADE_FAMILIAR'; wizardId: string }
  | { type: 'END_TURN'; wizardId: string }
  | { type: 'SURRENDER'; wizardId: string };
