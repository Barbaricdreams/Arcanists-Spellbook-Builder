export type AppScreen =
  | 'spell-selection'
  | 'lobby'
  | 'match-setup'
  | 'match'
  | 'character-creation'
  | 'replay';

export type MapStyleId =
  // Canonical 17 Maps
  | 'grassy-hills'
  | 'giants-mountains'
  | 'elven-isles'
  | 'goblin-caves'
  | 'murky-swamp'
  | 'graveyard'
  | 'sky-castles'
  | 'mos-le-harmless'
  | 'arcane-crystals'
  | 'snowy-hills'
  | 'ocean-floor'
  | 'dark-fortress'
  | 'wasteland'
  | 'space-nexus'
  | 'kharazi-jungle'
  | 'alien-world'
  | 'ghostly-halls'
  // Legacy Aliases (backwards compatibility)
  | 'volcano'
  | 'snowy-peaks'
  | 'desert-sands'
  | 'cosmos-void';

export type ArmageddonType =
  | 'none'
  | 'rising-water'
  | 'meteor-rain'
  | 'volcano-eruption'
  | 'acid-storm'
  | 'blizzard'
  | 'comet-shower'
  | 'fissure-quake'
  | 'storm'
  | 'rain-of-chaos'
  | 'sky-ray'
  | 'summon-monkeys'
  | 'arcane-arrows'
  | 'presents'
  | 'rain-of-clams'
  | 'rain-of-fire'
  | 'arcane-meteor'
  | 'summon-wolf'
  | 'shooting-stars'
  | 'duplication';

export type WizardHatId =
  | 'pointed'
  | 'hood'
  | 'crown'
  | 'horns'
  | 'pirate'
  | 'santa'
  | 'lich-skull'
  | 'halo';
export type WizardHeadId = 'classic' | 'bearded' | 'visor' | 'masked' | 'skull' | 'elven';
export type WizardRobeId = 'classic' | 'battlemage' | 'cloak' | 'scholar' | 'archlich' | 'plate';
export type WizardLeftHandId = 'none' | 'orb' | 'grimoire' | 'shield' | 'lantern';
export type WizardRightHandId = 'staff' | 'wand' | 'scepter' | 'scythe' | 'runeblade';

export interface WizardOutfit {
  hat: WizardHatId;
  head: WizardHeadId;
  robe: WizardRobeId;
  leftHand: WizardLeftHandId;
  rightHand: WizardRightHandId;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export type EngineSoundEvent =
  | { type: 'launch'; element: DamageElement }
  | { type: 'explosion'; element: DamageElement; radius: number }
  | { type: 'splash' }
  | { type: 'lightning' }
  | { type: 'teleport' }
  | { type: 'victory' };

export type GameMode = 'ffa' | 'teams' | 'sandbox' | 'multi-controlled' | 'tournament';
export type WhoCanJoin = 'invite-only' | 'clan' | 'friends' | 'similar-rating' | 'open';
export type ElementalsLevel = 0 | 1 | 2 | 3 | 4 | 5;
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
  | 'storm'
  | 'blood';

export type ArenaSeason = 'spring' | 'summer' | 'autumn' | 'winter' | null;

export interface PortalEntity {
  id: string;
  ownerId: string;
  kind: 'arcane-portal' | 'wormhole';
  x: number;
  y: number;
  linkedPortalId: string | null;
  radius: number;
  turnsRemaining: number;
  color: string;
  alive: boolean;
}

export interface TrapEntity {
  id: string;
  ownerId: string;
  team: number;
  kind:
    | 'arcane-glyph'
    | 'arcane-sigil'
    | 'sand-trap'
    | 'conductor-rod'
    | 'present'
    | 'thorn-mine'
    | 'butterfly-jar';
  x: number;
  y: number;
  radius: number;
  damage: number;
  invisibleToEnemies: boolean;
  turnsRemaining: number;
  color: string;
  alive: boolean;
}

export interface MatchSettings {
  maxPlayers: number;
  startingHealth: number;
  turnSeconds: number;
  countdownSeconds: number;
  turnDelaySeconds: number;
  windEnabled: boolean;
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
  elementalsLevel: ElementalsLevel;
  mirror: boolean;
  arcaneMonster: boolean;
  ntps: boolean;
  watchtower: boolean;
  originalSpellsOnly: boolean;
  dynamicSpellbooks: boolean;
  chooseBooks: boolean;
  bannedBookIds: string[];
  bannedSpellIds: string[];
  autoIncludeSpellIds: string[];
  whoCanJoin: WhoCanJoin;
  spectatorsEnabled: boolean;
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
  outfit?: WizardOutfit;
  sessionToken?: string;
  disconnected?: boolean;
}

export interface SpectatorInfo {
  peerId: string;
  name: string;
}

export type ChatChannel =
  | 'lobby'
  | 'game'
  | 'team'
  | 'private'
  | 'clan'
  | 'invites'
  | 'spectator';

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
  channel?: ChatChannel;
}

export type MinionClassification = 'arcane' | 'living' | 'undead' | 'soulless';

export interface MinionAbilityDef {
  id: string;
  name: string;
  kind:
    | 'melee'
    | 'projectile'
    | 'bolt'
    | 'self-destruct'
    | 'tunnel'
    | 'teleport-owner'
    | 'heal'
    | 'gust';
  damage: number;
  healing?: number;
  blastRadius: number;
  knockback: number;
  element: DamageElement;
  projectileCount?: number;
  minFamiliarLevel?: number;
  familiarBookId?: string;
  description: string;
}

export interface WizardEntity {
  id: string;
  name: string;
  team: number;
  color: string;
  outfit?: WizardOutfit;
  arcaneMonster?: boolean;
  controller: PlayerController;
  aiDifficulty: AIDifficulty;
  peerId?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  /** Waiting at the waterline for a recovery teleport. */
  inWater?: boolean;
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
  mountedOnId: string | null;
  dismountCooldownFrames: number;
  standingOnUnitId: string | null;
  lichForm: boolean;
  invulnTurns: number;
  energiserTurns: number;
  energiserPermanent: boolean;
  flameShieldTurns: number;
  flameShieldSuppressed?: boolean;
  windShieldTurns: number;
  staticShieldTurns: number;
  iceShieldCharges: number;
  stormShieldTurns: number;
  shiningPowerActive: boolean;
  zeroShieldTurns: number;
  frozenTurns: number;
  bleedTurns: number;
  bleedDamage: number;
  bleedOwnerId: string | null;
  chilledTurns: number;
  bearFormTurns: number;
  santaFormTurns: number;
  apparitionTurns: number;
  retributionTurns: number;
  hitFlashFrames: number;
  flightExpiresAtTurnEnd?: boolean;
  stormShieldZappedIds?: string[];
  entangled?: boolean;
  darkDefencesActive?: boolean;
  glideTurns?: number;
  infectedTurns?: number;
  infectedOwnerId?: string | null;
  healingHalvedTurns?: number;
  bloodPactPartnerId?: string | null;
  harmonyTurns?: number;
  lastAxeCastTurn?: number;
  javelinCasts?: number;
  fusionTurns?: number;
  gravityDebuffTurns?: number;
  gravityWellTurns?: number;
  sandsOfTimeTarget?: { x: number; y: number } | null;
  sandbagBonusHp?: number;
  sandMiteHostDmg?: number;
  sandMiteOwnerId?: string | null;
  damageDealt: number;
  spellsCast: number;
  kills: number;
  countdownBankSeconds: number;
  lastShot: { angleRad: number; power: number; spellId: string } | null;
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
  classification: MinionClassification;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  radius: number;
  speed: number;
  jumpHigh: number;
  jumpLong: number;
  hp: number;
  maxHp: number;
  damage: number;
  flying: boolean;
  undead: boolean;
  isImp: boolean;
  hasDecayAura: boolean;
  mountable: boolean;
  waterWalk: boolean;
  immunities: DamageElement[];
  healedBy: DamageElement[];
  abilities: MinionAbilityDef[];
  actedThisTurn: boolean;
  spawnedThisTurn: boolean;
  riderId: string | null;
  mountedOnId: string | null;
  standingOnUnitId: string | null;
  color: string;
  alive: boolean;
  turnsRemaining: number;
  entangled?: boolean;
  cursedByOwnerId?: string | null;
  curseTurns?: number;
  hydrationStacks?: number;
  waterTrollHitIds?: string[];
  trappedInJar?: boolean;
  infectedTurns?: number;
  infectedOwnerId?: string | null;
  dispelAura?: boolean;
  canPhaseTerrain?: boolean;
  regenPerTurn?: number;
  sandImmune?: boolean;
  reflectRatio?: number;
  unhostedTurns?: number;
  mindControlledReturnOwnerId?: string | null;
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
  snowHeal: boolean;
  floatingAscent: boolean;
  canRoll: boolean;
  dispelAura: boolean;
  isWatchtower: boolean;
  crumbleOnTurn: number | null;
  flatDamageReduction?: number;
  sandImmune?: boolean;
  decayPerTurn?: number;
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
  isBolt?: boolean;
  volleyId?: string;
  isWaterDroplet?: boolean;
  originMinionId?: string;
  stickyUnitId?: string | null;
  arrowStage?: 'launch' | 'turn' | 'lock' | 'exhausted';
  arrowTargetX?: number;
  arrowTargetY?: number;
  arrowTurnRadius?: number;
  arrowPassesLeft?: number;
  arrowPrevDist?: number;
  arrowSpeed?: number;
  frozenByStaticShield?: boolean;
  portalCooldownFrames?: number;
  isFreshWater?: boolean;
  whisperPhaseFrames?: number;
  allowSelfArcane?: boolean;
  bounceExplodes?: boolean;
  addsTerrainRadius?: number;
  addsTerrainColor?: string;
  clusterSpellKind?:
    | 'arcane-arrow'
    | 'magma'
    | 'napalm'
    | 'rock'
    | 'mud'
    | 'ice-shard'
    | 'ice-ball'
    | 'thorn'
    | 'gear'
    | 'firework'
    | 'star'
    | 'brine'
    | 'sand';
  lifestealRatio?: number;
  pullInward?: boolean;
  shedsGearsEvery?: number;
  distanceDamageScale?: number;
  bounceDamageBonus?: number;
  appliesBleed?: boolean;
  appliesFreeze?: boolean;
  spawnsMinionSpellId?: string;
  spawnsTreeOnImpact?: boolean;
  startX?: number;
  startY?: number;
  spawnsNapalmCount?: number;
  damageCapGroup?: string;
  damageCapMax?: number;
  noTerrainDamage?: boolean;
  detonateAtApex?: boolean;
  isSnow?: boolean;
  passesStaticShield?: boolean;
  conductorRod?: boolean;
  piercesTerrainCount?: number;
  exitingTowerId?: string;
  appliesEntangle?: boolean;
  spawnsThornMine?: boolean;
  spawnsVineRing?: boolean;
  isHydrationOrb?: boolean;
  isWaterBall?: boolean;
  spawnsStaticField?: boolean;
  stripsFlameShield?: boolean;
  isCallingBell?: boolean;
  solidifiesOnStop?: boolean;
  doubleTowerDmg?: boolean;
  spawnsBeeOnImpact?: boolean;
  appliesStun?: boolean;
  appliesFleshWound?: boolean;
  appliesInfection?: boolean;
  ignoresDeflectors?: boolean;
  appliesCollisionCourse?: boolean;
  appliesGravityTurns?: number;
  appliesGravityWell?: boolean;
  spawnsDelayedDarkMatter?: boolean;
  visualKind?: ProjectileVisualKind;
}

export type ProjectileVisualKind =
  | 'fireball'
  | 'arrow'
  | 'bomb'
  | 'boulder'
  | 'mud'
  | 'snow'
  | 'ice'
  | 'lightning'
  | 'water'
  | 'thorn'
  | 'skull'
  | 'gear'
  | 'star'
  | 'blood'
  | 'axe'
  | 'rocket'
  | 'light'
  | 'sand'
  | 'clam'
  | 'vine'
  | 'orb';

export interface HazardEntity {
  id: string;
  ownerId: string;
  kind:
    | 'aura'
    | 'napalm'
    | 'flame-wall'
    | 'rising-star'
    | 'volcano'
    | 'black-hole'
    | 'mist'
    | 'vortex'
    | 'sanctuary'
    | 'storm-cloud'
    | 'blizzard-cloud'
    | 'static-orb'
    | 'natures-wrath'
    | 'rain-cloud'
    | 'maelstrom'
    | 'static-field'
    | 'morning-sun'
    | 'autumn-leaves'
    | 'magical-barrier'
    | 'blood-mist'
    | 'prickly-barrier'
    | 'grove-renewal'
    | 'shooting-stars'
    | 'supernova'
    | 'dark-matter-echo'
    | 'pyramid'
    | 'collision-course'
    | 'sandstorm-wave';
  x: number;
  y: number;
  radius: number;
  damage: number;
  element: DamageElement;
  turnsRemaining: number;
  maxTurns: number;
  color: string;
  suppressedUntilOwnerTurn?: boolean;
  eruptionLevel?: number;
  napalmConsumed?: boolean;
  vortexDirection?: 1 | -1;
  barrierHitsLeft?: number;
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
  kind?: 'spark' | 'smoke' | 'shard' | 'star' | 'droplet' | 'snowflake' | 'wisp' | 'leaf';
  rotation?: number;
  spin?: number;
  gravity?: number;
  additive?: boolean;
}

export interface VisualEffect {
  kind: 'shockwave' | 'beam' | 'lightning' | 'portal-flash' | 'nova' | 'release';
  element?: DamageElement;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  radius: number;
  color: string;
  secondaryColor?: string;
  life: number;
  maxLife: number;
  seed: number;
}

export interface MatchLogEntry {
  id: string;
  turn: number;
  text: string;
  tone: 'info' | 'damage' | 'heal' | 'warn' | 'victory';
}

export interface MatchUiSnapshot {
  turnNumber: number;
  maxTurns: number;
  activeWizardId: string;
  phase: 'aiming' | 'resolving' | 'turn-transition' | 'finished';
  timeLeftSeconds: number;
  countdownBankSeconds: number;
  usingCountdownBank: boolean;
  turnDelayRemainingSeconds: number;
  wind: number;
  windEnabled: boolean;
  zeroShieldActive: boolean;
  noMovementLocked: boolean;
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
  selectedUnitId: string;
  selectedMinionAbilityId: string | null;
  activeMinionCount: number;
  maxMinionCap: number;
  arenaSeason: ArenaSeason;
  portals: PortalEntity[];
  traps: TrapEntity[];
}

export type TurnActionPacket =
  | { type: 'MOVE_POS'; wizardId: string; x: number; y: number; vx: number; vy: number; facing: 1 | -1; grounded: boolean }
  | { type: 'MOVE_INPUT'; wizardId: string; dx: -1 | 0 | 1; jump: 'none' | 'high' | 'long' }
  | {
      type: 'CAST_SPELL';
      wizardId: string;
      spellId: string;
      angleRad: number;
      power: number;
      targetX: number;
      targetY: number;
      altExtend?: boolean;
      fuseSeconds?: number;
    }
  | { type: 'SELECT_UNIT'; wizardId: string; unitId: string }
  | {
      type: 'MOVE_MINION';
      wizardId: string;
      minionId: string;
      x: number;
      y: number;
      vx: number;
      vy: number;
      facing: 1 | -1;
      grounded: boolean;
    }
  | {
      type: 'MINION_ABILITY';
      wizardId: string;
      minionId: string;
      abilityId: string;
      angleRad: number;
      power: number;
      targetX: number;
      targetY: number;
    }
  | { type: 'UPGRADE_FAMILIAR'; wizardId: string }
  | { type: 'FLIP_FACING'; wizardId: string }
  | { type: 'END_TURN'; wizardId: string }
  | { type: 'SURRENDER'; wizardId: string };

export interface LockstepFramePacket {
  seq: number;
  originId?: string;
  turnNumber: number;
  frameTick: number;
  packet: TurnActionPacket;
}

export interface TurnChecksumInfo {
  turnNumber: number;
  activeWizardIndex: number;
  frameTick: number;
  hash: number;
}

export interface SyncStateSnapshot {
  version: 1;
  rngState: number;
  vfxRngState: number;
  idSeq: number;
  frameCounter: number;
  turnNumber: number;
  activeWizardIndex: number;
  phase: MatchUiSnapshot['phase'];
  turnTimerSeconds: number;
  turnDelayRemaining: number;
  usingCountdownBank: boolean;
  transitionFrames: number;
  wind: number;
  waterY: number;
  winnerLabel: string | null;
  arenaSeason: ArenaSeason;
  selectedSpellId: string;
  selectedUnitId: string;
  selectedMinionAbilityId: string | null;
  solidMaskLength: number;
  solidMaskRle: number[];
  wizards: WizardEntity[];
  minions: MinionEntity[];
  towers: TowerEntity[];
  hazards: HazardEntity[];
  portals: PortalEntity[];
  traps: TrapEntity[];
  replayLog: ReplayEntry[];
  stateHash: number;
}

export type ReplayEntry = { f: number } & (
  | { type: 'packet'; packet: TurnActionPacket }
  | { type: 'move'; dx: number; jump: 'none' | 'short' | 'high' | 'long' }
  | { type: 'undo' }
);
