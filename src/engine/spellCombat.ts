import type { Spell } from '../types/spells';
import type { DamageElement, ProjectileEntity, ProjectileVisualKind } from '../types/match';

export type SpellArchetype =
  | 'projectile-ball'
  | 'projectile-bomb'
  | 'projectile-arrow'
  | 'projectile-bolt'
  | 'targeted-strike'
  | 'targeted-teleport'
  | 'targeted-terrain'
  | 'targeted-hazard'
  | 'targeted-swap'
  | 'personal-shield'
  | 'personal-flash'
  | 'personal-melee'
  | 'personal-buff'
  | 'personal-transform'
  | 'tower'
  | 'minion'
  | 'arena';

export interface SpellCombatConfig {
  spell: Spell;
  archetype: SpellArchetype;
  damage: number;
  healing: number;
  shieldAmount: number;
  blastRadius: number;
  knockback: number;
  projectileCount: number;
  bounces: number;
  fuseFrames: number;
  homingStrength: number;
  gravityScale: number;
  windScale: number;
  maxCharges: number; // -1 = unlimited
  initialCooldown: number; // initial turns before spell unlocks (X in X/Y)
  cooldownTurns: number; // full owner turns skipped after casting
  element: DamageElement;
  clusterCount: number;
  clusterSpellKind?: ProjectileEntity['clusterSpellKind'];
  pierceShield: boolean;
  isMud: boolean;
  raisesUndead: boolean;
  spawnsAura: boolean;
  spawnsNapalm: boolean;
  freeAction: boolean;
  isOffensive: boolean;
  isMelee: boolean;
  isFreshWater: boolean;
  hpCost: number;
  boltIntervalFrames: number;
  arrowTurnRadius: number;
  maxRange: number;
  visualKind: ProjectileVisualKind;
  bounceExplodes: boolean;
  addsTerrainRadius: number;
  addsTerrainColor?: string;
  lifestealRatio: number;
  pullInward: boolean;
  shedsGearsEvery: number;
  distanceDamageScale: number;
  bounceDamageBonus: number;
  appliesBleed: boolean;
  appliesFreeze: boolean;
  spawnsMinionSpellId?: string;
  spawnsTreeOnImpact: boolean;
  noTerrainDamage: boolean;
  detonateAtApex: boolean;
  isSnow: boolean;
  passesStaticShield: boolean;
  conductorRod: boolean;
  piercesTerrainCount: number;
  appliesEntangle: boolean;
  spawnsThornMine: boolean;
  spawnsVineRing: boolean;
  isHydrationOrb: boolean;
  isWaterBall: boolean;
  spawnsStaticField: boolean;
  stripsFlameShield: boolean;
  isCallingBell: boolean;
  solidifiesOnStop: boolean;
  doubleTowerDmg: boolean;
  spawnsBeeOnImpact: boolean;
  appliesStun: boolean;
  appliesFleshWound: boolean;
  appliesInfection: boolean;
  ignoresDeflectors: boolean;
  appliesCollisionCourse: boolean;
  appliesGravityTurns: number;
  appliesGravityWell: boolean;
  spawnsDelayedDarkMatter: boolean;
  special: string | null;
}

const BOOK_ELEMENTS: Record<string, DamageElement> = {
  arcane: 'arcane',
  flame: 'flame',
  stone: 'stone',
  storm: 'storm',
  frost: 'frost',
  underdark: 'death',
  overlight: 'light',
  nature: 'nature',
  seas: 'water',
  cogs: 'normal',
  seasons: 'nature',
  illusion: 'arcane',
  blood: 'blood',
  wilds: 'nature',
  cosmos: 'arcane',
  sands: 'stone',
  holiday: 'normal',
};

function parseMaxCharges(chargesText: string): number {
  const lower = chargesText.toLowerCase();
  if (lower.includes('unlimited')) return -1;
  const match = chargesText.match(/\d+/);
  return match ? Math.max(1, parseInt(match[0], 10)) : 2;
}

function parseCooldownTurns(cooldownText: string): number {
  const lower = cooldownText.toLowerCase();
  if (lower.includes('once')) return 99;
  const match = cooldownText.match(/\d+/);
  return match ? parseInt(match[0], 10) : 1;
}

function parseNumericDamage(dmgText: string | null, tier: Spell['tier']): number {
  if (!dmgText) return 0;
  // Handle "20 × 5" or "12–15 × 4"
  const multMatch = dmgText.match(/(\d+)(?:[–-](\d+))?\s*[×x]\s*(\d+)/i);
  if (multMatch) {
    const base = multMatch[2] ? parseInt(multMatch[2], 10) : parseInt(multMatch[1], 10);
    return Math.min(48, base);
  }
  const nums = dmgText.match(/\d+/g);
  if (nums && nums.length > 0) {
    const n = parseInt(nums[0], 10);
    if (n > 0) return Math.min(95, n);
  }
  return tier === 3 ? 65 : tier === 2 ? 38 : 28;
}

function parseNumericHealing(healText: string | null): number {
  if (!healText) return 0;
  const nums = healText.match(/\d+/g);
  if (!nums || nums.length === 0) return 0;
  const val = parseInt(nums[0], 10);
  return Math.min(75, Math.max(10, val));
}

// Book tables on the Arcanists 2 wiki list recharge as the interval between
// casts. An interval of 1 means the spell is available on the next owner turn.
// The builder stores a different convention (turns skipped), kept as fallback.
const matchLimits: Partial<Record<string, [uses: number, interval: number]>> = {
  'arcane-arrow': [-1, 1],
  'arcane-bomb': [-1, 1],
  'arcane-tower': [-1, 5],
  'arcane-gate': [-1, 5],
  'ice-ball': [-1, 1],
  'ice-bomb': [2, 1],
  'frost-shards': [4, 1],
  'pebble-shot': [-1, 1],
  'scatter-rock': [4, 1],
  'quake': [-1, 5],
  'protection-shield': [-1, 5],
  'sky-ray': [-1, 5],
  'sands-of-time': [4, 5],
  'water-ball': [-1, 1],
  'deluge': [-1, 5],
  'maelstrom': [-1, 5],
  'english-summer': [1, 1],
  'summon-water-trolls': [-1, 5],
  'hydration': [4, 1],
  'brine-bolt': [-1, 1],
  'brine-bomb': [4, 1],
  'summon-brine-goblin': [-1, 1],
  'rain-of-clams': [1, 1],
  'oceans-fury': [1, 1],
};

export function resolveSpellCombat(spell: Spell): SpellCombatConfig {
  const id = spell.id;
  let element = BOOK_ELEMENTS[spell.bookId] ?? 'normal';
  const limits = matchLimits[id];
  const maxCharges = limits ? limits[0] : parseMaxCharges(spell.charges);
  const cooldownTurns = limits ? limits[1] - 1 : parseCooldownTurns(spell.cooldown);
  let damage = parseNumericDamage(spell.damage, spell.tier);
  let healing = parseNumericHealing(spell.healing);
  let shieldAmount = 0;

  let archetype: SpellArchetype = 'projectile-ball';
  let blastRadius = spell.tier === 3 ? 52 : spell.tier === 2 ? 38 : 32;
  let knockback = element === 'water' ? 9.5 : 5.6;
  let projectileCount = 1;
  let bounces = 0;
  let fuseFrames = 0;
  let homingStrength = 0;
  let gravityScale = element === 'light' || id === 'shining-bolt' ? 0.55 : 1.0;
  let windScale = 0.45;
  let clusterCount = 0;
  let pierceShield = spell.tags.includes('pierce_shield');
  const isMud = id === 'mud-ball' || id === 'disruption' || id === 'pocket-sand';
  const raisesUndead = id === 'raise-dead' || id === 'death-bomb' || id === 'curse-of-death';
  const spawnsAura = id === 'aura-of-decay' || id === 'death-bomb' || id === 'arcane-mist';
  const spawnsNapalm = id === 'napalm' || id === 'napalm-bomb';
  const isFreshWater = ['water-ball', 'deluge', 'english-summer', 'hydration'].includes(id);
  let hpCost = 0;
  const freeAction = [
    'stepping-stone',
    'little-devil',
    'vine-bridge',
    'blast-from-the-past',
    'faerie-jump',
    'abduction',
    'blink',
    'healing-spores',
    'flight',
    'whistling-winds',
    'ice-shield',
    'frost-leap',
    'glide',
    'time-dilation',
    'harmony',
    'sandbag',
    'gift-of-giving',
  ].includes(id);
  const isMelee = id === 'blood-lust' || id === 'ferocious-strike';
  let boltIntervalFrames = 3;
  let arrowTurnRadius = id === 'arcane-arrow' ? 32 : 185;
  let initialCooldown = spell.tier === 3 ? 5 : 0;
  let clusterSpellKind: ProjectileEntity['clusterSpellKind'];
  let bounceExplodes = false;
  let addsTerrainRadius = 0;
  let addsTerrainColor: string | undefined;
  let lifestealRatio = 0;
  let pullInward = false;
  let shedsGearsEvery = 0;
  let distanceDamageScale = 0;
  let bounceDamageBonus = 0;
  let appliesBleed = false;
  let appliesFreeze = false;
  let spawnsMinionSpellId: string | undefined;
  let spawnsTreeOnImpact = false;
  let noTerrainDamage = false;
  let detonateAtApex = false;
  const isSnow = id === 'snow-ball' || id === 'blizzard';
  let passesStaticShield = false;
  let conductorRod = false;
  let piercesTerrainCount = 0;
  let appliesEntangle = false;
  let spawnsThornMine = false;
  let spawnsVineRing = false;
  let isHydrationOrb = false;
  let isWaterBall = false;
  let spawnsStaticField = false;
  let stripsFlameShield = false;
  let isCallingBell = false;
  let solidifiesOnStop = false;
  let doubleTowerDmg = false;
  let spawnsBeeOnImpact = false;
  let appliesStun = false;
  let appliesFleshWound = false;
  let appliesInfection = false;
  let ignoresDeflectors = false;
  let appliesCollisionCourse = false;
  let appliesGravityTurns = 0;
  let appliesGravityWell = false;
  let spawnsDelayedDarkMatter = false;
  let special: string | null = null;

  // Determine archetype from SpellType + special spell IDs
  switch (spell.spellType) {
    case 'Ball':
      archetype = 'projectile-ball';
      break;
    case 'Bomb':
      archetype = 'projectile-bomb';
      bounces = 8;
      fuseFrames = 300;
      blastRadius = 42;
      break;
    case 'Arrow':
      archetype = 'projectile-arrow';
      homingStrength = 0.22;
      gravityScale = 0.65;
      windScale = 0.2;
      projectileCount = id === 'arcane-arrow' ? 4 : 1;
      break;
    case 'Bolt':
      archetype = 'projectile-bolt';
      projectileCount =
        id === 'pebble-shot' || id === 'thunder-shock' || id === 'frost-shards'
          ? 10
          : id === 'napalm'
            ? 12
            : id === 'blast-from-the-past'
              ? 1
              : id === 'enchanted-axes'
                ? 2
                : 6;
      blastRadius = 22;
      if (
        projectileCount > 1 &&
        damage > 0 &&
        !(spell.damage ?? '').includes('×') &&
        !(spell.damage ?? '').toLowerCase().includes(' x ')
      ) {
        damage = Math.max(5, Math.round(damage / projectileCount));
      }
      break;
    case 'Tower':
      archetype = 'tower';
      break;
    case 'Minion':
      archetype = 'minion';
      break;
    case 'Arena':
      archetype = 'arena';
      break;
    case 'Personal':
      if (isMelee) {
        archetype = 'personal-melee';
        blastRadius = 52;
        knockback = 8.5;
        damage = Math.max(30, damage);
      } else if (
        spell.roles.includes('defense') ||
        spell.tags.includes('shield') ||
        id.endsWith('-shield') ||
        id.endsWith('-ward') ||
        id.endsWith('-barrier')
      ) {
        archetype = 'personal-shield';
        shieldAmount =
          id === 'protection-shield' || id === 'radiant-ward'
            ? 50
            : id === 'invulnerability-shield'
              ? 0
              : 40;
      } else if (
        id === 'arcane-flash' ||
        id === 'fire-wave' ||
        id === 'air-surge'
      ) {
        archetype = 'personal-flash';
        blastRadius = 92;
        knockback = 10.5;
        damage = Math.max(20, damage);
      } else if (
        id === 'lichdom' ||
        id === 'shining-power' ||
        id === 'flight' ||
        id === 'bear-form' ||
        id === 'duplication' ||
        id === 'apparition'
      ) {
        archetype = 'personal-transform';
      } else {
        archetype = 'personal-buff';
      }
      break;
    case 'Targeted':
      if (
        spell.tags.includes('gate_teleport') ||
        id === 'arcane-gate' ||
        id === 'arcane-portal' ||
        id === 'blink' ||
        id === 'wormhole' ||
        id === 'faerie-jump' ||
        id === 'recall-device' ||
        id === 'frost-leap'
      ) {
        archetype = 'targeted-teleport';
      } else if (id === 'the-ol-swaparoo' || id === 'abduction') {
        archetype = 'targeted-swap';
      } else if (
        id === 'rock-slab' ||
        id === 'forest-seed' ||
        id === 'flame-wall' ||
        id === 'vine-bridge' ||
        id === 'sandbag' ||
        id === 'monolith' ||
        id === 'pyramid' ||
        id === 'stepping-stone' ||
        id === 'christmas-tree'
      ) {
        archetype = 'targeted-terrain';
      } else if (
        id === 'aura-of-decay' ||
        id === 'arcane-mist' ||
        id === 'rising-star' ||
        id === 'black-hole' ||
        id === 'gravity-well'
      ) {
        archetype = 'targeted-hazard';
      } else {
        archetype = 'targeted-strike';
        projectileCount =
          id.includes('rain') || id === 'meteor-shower' || id === 'shooting-stars' ? 5 : 1;
        blastRadius = id === 'meteor' || id === 'supernova' || id === 'fissure' ? 58 : 36;
      }
      break;
  }

  // Signature Overrides & Authentic Arcanists 2 Wiki Specs
  if (id === 'fire-ball') {
    damage = 50;
    blastRadius = 40;
  }
  if (id === 'fire-arrow') {
    damage = 50;
    blastRadius = 34;
  }
  if (id === 'lava-bomb') {
    damage = 50;
    blastRadius = 42;
    bounces = 6;
    fuseFrames = 300;
  }
  if (id === 'arcane-arrow') {
    damage = 10;
    blastRadius = 24;
  }
  // These spells also carry defense / mobility tags. Their actual cast modes take priority.
  if (id === 'the-ol-swaparoo') archetype = 'targeted-swap';
  if (id === 'arcane-flash' || id === 'fire-wave') {
    archetype = 'personal-flash';
    shieldAmount = 0;
  }
  if (id === 'arcane-flash') {
    damage = 15;
    blastRadius = 92;
    knockback = 11.5;
  }
  if (id === 'arcane-bomb') {
    damage = 10;
    blastRadius = 56;
    knockback = 10;
    clusterCount = 3;
    clusterSpellKind = 'arcane-arrow';
  }
  if (id === 'rain-of-fire') {
    initialCooldown = 3;
    damage = 25;
  }
  if (id === 'rain-of-arrows') {
    initialCooldown = 5;
    damage = 18;
  }
  if (id === 'quake') {
    initialCooldown = 3;
  }
  if (id === 'chain-lightning' || id === 'hurricane' || id === 'ice-bomb' || id === 'blizzard' || id === 'sky-ray' || id === 'cog-fall' || id === 'color-spray' || id === 'retribution' || id === 'shooting-stars' || id === 'dark-matter-bomb' || id === 'rain-of-clams' || id === 'barrage-of-bones') {
    initialCooldown = 3;
  }
  if (id === 'sandy-shores') {
    initialCooldown = 4;
  }
  if (id === 'rising-star' || id === 'volcano' || id === 'meteor-shower') {
    initialCooldown = 5;
  }
  if (id === 'magma-bomb' || id === 'ice-shield' || id === 'summon-monarchs' || id === 'verdant-javelin' || id === 'acorn') {
    initialCooldown = 1;
  }
  if (id === 'sphere-of-healing') {
    archetype = 'targeted-strike';
    blastRadius = 46;
    element = 'light';
    healing = 25;
    damage = 50;
  }
  if (id === 'thanksgiving-dinner') {
    element = 'light';
    archetype = 'targeted-strike';
    healing = 50;
    damage = 100;
  }
  if (id === 'life-dew') {
    healing = 25;
  }
  if (id === 'maelstrom' || id === 'oceans-fury' || id === 'brine-bolt' || id === 'brine-bomb') {
    element = 'normal'; // Salt water
  }
  if (id === 'pebble-shot') {
    damage = 5;
    projectileCount = 10;
    blastRadius = 22;
  }
  if (id === 'mud-ball') {
    damage = 25;
    blastRadius = 26;
    addsTerrainRadius = 26;
    addsTerrainColor = '#6b4f2b';
  }
  if (id === 'snow-ball') {
    damage = 0;
    blastRadius = 18;
    detonateAtApex = true;
    noTerrainDamage = true;
    special = 'snow-ball';
  }
  if (id === 'disruption') {
    damage = 20;
    clusterCount = 5;
    clusterSpellKind = 'mud';
    addsTerrainRadius = 22;
    addsTerrainColor = '#6b4f2b';
  }
  if (id === 'napalm') {
    damage = 0;
    blastRadius = 10;
    knockback = 1.5;
  }
  if (id === 'magma-bomb') {
    damage = 25;
    blastRadius = 38;
    clusterCount = 5;
    clusterSpellKind = 'magma';
  }
  if (id === 'napalm-bomb') {
    damage = 25;
    blastRadius = 42;
    clusterCount = 0;
    clusterSpellKind = undefined;
  }
  if (id === 'scatter-rock') {
    damage = 25;
    clusterCount = 8;
    clusterSpellKind = 'rock';
  }
  if (id === 'ice-ball') {
    damage = 25;
    blastRadius = 30;
    clusterCount = 10;
    clusterSpellKind = 'ice-shard';
    appliesFreeze = true;
  }
  if (id === 'ice-bomb') {
    damage = 35;
    initialCooldown = 3;
    clusterCount = 4;
    clusterSpellKind = 'ice-ball';
    appliesFreeze = true;
    special = 'freeze';
  }
  if (id === 'frost-shards') {
    damage = 5;
    projectileCount = 15;
    blastRadius = 18;
  }
  if (id === 'frost-arrow') {
    damage = 50;
    knockback = 10.5;
    clusterCount = 8;
    clusterSpellKind = 'ice-shard';
  }
  if (id === 'comet') {
    damage = 50;
    initialCooldown = 5;
    blastRadius = 56;
    clusterCount = 3;
    clusterSpellKind = 'ice-ball';
    appliesFreeze = true;
  }
  if (id === 'meteor') {
    damage = 85;
    blastRadius = 56;
    piercesTerrainCount = 3;
    clusterCount = 6;
    clusterSpellKind = 'rock';
  }
  if (id === 'mega-boulder') {
    gravityScale = 1.35;
    bounces = 4;
    bounceExplodes = true;
    blastRadius = 46;
    damage = 22;
  }
  if (id === 'thunder-shock') {
    damage = 5;
    projectileCount = 10;
    gravityScale = 0;
    windScale = 0;
    passesStaticShield = true;
    blastRadius = 22;
  }
  if (id === 'shock-bomb') {
    damage = 80;
    blastRadius = 52;
    knockback = 7.5;
    noTerrainDamage = true;
  }
  if (id === 'conductor-rod') {
    archetype = 'projectile-ball';
    damage = 25;
    blastRadius = 38;
    initialCooldown = 5;
    conductorRod = true;
    special = 'conductor-rod';
  }
  if (id === 'electrostatic-charge') {
    archetype = 'projectile-ball';
    damage = 25;
    blastRadius = 40;
    special = 'static-orb';
  }
  if (id === 'frost-leap') {
    archetype = 'projectile-ball';
    damage = 0;
    blastRadius = 32;
    special = 'frost-leap';
  }
  if (id === 'thorn-ball') {
    damage = 50;
    blastRadius = 28;
    spawnsThornMine = true;
  }
  if (id === 'thorn-bomb') {
    damage = 30;
    blastRadius = 38;
    special = 'thorn-bomb';
  }
  if (id === 'entangle') {
    archetype = 'projectile-ball';
    damage = 0;
    blastRadius = 36;
    appliesEntangle = true;
  }
  if (id === 'vine-bomb') {
    damage = 15;
    blastRadius = 34;
    spawnsVineRing = true;
  }
  if (id === 'vine-whip') {
    archetype = 'projectile-bolt';
    special = 'vine-whip';
  }
  if (id === 'natures-wrath') {
    archetype = 'targeted-hazard';
    initialCooldown = 3;
    special = 'natures-wrath';
  }
  if (id === 'vine-bloom') {
    archetype = 'personal-flash';
    special = 'vine-bloom';
  }
  if (id === 'shining-bolt') {
    damage = 45;
    gravityScale = 0.45;
    element = 'light';
  }
  if (id === 'forest-seed') {
    archetype = 'targeted-terrain';
    special = 'forest-seed';
  }
  if (id === 'radiant-ward') {
    archetype = 'personal-buff';
    special = 'radiant-ward';
  }
  if (id === 'curse-of-death') {
    archetype = 'targeted-hazard';
    special = 'curse-of-death';
  }
  if (id === 'death-bomb') {
    damage = 45;
    blastRadius = 48;
  }
  if (id === 'rain-of-chaos') {
    initialCooldown = 3;
    damage = 25;
  }
  if (id === 'water-ball') {
    damage = 6;
    noTerrainDamage = true;
    blastRadius = 26;
    isWaterBall = true;
  }
  if (id === 'brine-bolt') {
    archetype = 'projectile-bolt';
    projectileCount = 10;
    damage = 6;
    noTerrainDamage = true;
    blastRadius = 18;
    addsTerrainRadius = 10;
    addsTerrainColor = '#e2e8f0';
  }
  if (id === 'brine-bomb') {
    damage = 35;
    blastRadius = 44;
    clusterCount = 12;
    clusterSpellKind = 'brine';
    addsTerrainRadius = 14;
    addsTerrainColor = '#e2e8f0';
  }
  if (id === 'hydration') {
    archetype = 'projectile-ball';
    damage = 0;
    blastRadius = 46;
    initialCooldown = 3;
    isHydrationOrb = true;
  }
  if (id === 'english-summer') {
    archetype = 'targeted-hazard';
    initialCooldown = 5;
    special = 'english-summer';
  }
  if (id === 'maelstrom') {
    archetype = 'targeted-hazard';
    initialCooldown = 3;
    special = 'maelstrom';
  }
  if (id === 'rain-of-clams') {
    archetype = 'targeted-strike';
    projectileCount = 5;
    damage = 22;
    blastRadius = 34;
    bounces = 3;
    bounceExplodes = true;
    piercesTerrainCount = 2;
    initialCooldown = 3;
  }
  if (id === 'deluge') {
    archetype = 'targeted-strike';
    initialCooldown = 3;
  }
  if (id === 'new-years-rocket') {
    damage = 24;
    detonateAtApex = true;
    clusterCount = 12;
    clusterSpellKind = 'firework';
  }
  if (id === 'jingle-boom') {
    damage = 35;
    blastRadius = 62;
    knockback = 12.5;
    noTerrainDamage = true;
  }
  if (id === 'stocking-stuffer') {
    damage = 25;
    clusterCount = 6;
    clusterSpellKind = 'firework';
  }
  if (id === 'firecrackers') {
    archetype = 'projectile-bolt';
    projectileCount = 6;
    damage = 14;
    bounces = 3;
  }
  if (id === 'firework-show') {
    archetype = 'targeted-strike';
    initialCooldown = 5;
    special = 'firework-show';
  }
  if (id === 'gift-of-giving') {
    archetype = 'personal-buff';
    special = 'gift-of-giving';
  }
  if (id === 'harmony') {
    archetype = 'personal-buff';
    initialCooldown = 3;
    special = 'harmony';
  }
  if (id === 'enchanted-axes') {
    archetype = 'projectile-bolt';
    projectileCount = 2;
    damage = 25;
    ignoresDeflectors = true;
  }
  if (id === 'prickly-barrier') {
    archetype = 'targeted-hazard';
    initialCooldown = 3;
    special = 'prickly-barrier';
  }
  if (id === 'faerie-jump') {
    archetype = 'projectile-bolt';
    special = 'faerie-jump';
  }
  if (id === 'bear-claw') {
    archetype = 'targeted-strike';
    damage = 50;
    blastRadius = 44;
    knockback = 9;
  }
  if (id === 'grove-renewal') {
    archetype = 'targeted-hazard';
    special = 'grove-renewal';
  }
  if (id === 'collision-course') {
    archetype = 'projectile-ball';
    damage = 20;
    appliesCollisionCourse = true;
  }
  if (id === 'fusion') {
    archetype = 'personal-buff';
    special = 'fusion';
  }
  if (id === 'shooting-stars') {
    archetype = 'targeted-hazard';
    initialCooldown = 3;
    special = 'shooting-stars';
  }
  if (id === 'supernova') {
    archetype = 'targeted-hazard';
    initialCooldown = 5;
    special = 'supernova';
  }
  if (id === 'gravity-well') {
    archetype = 'projectile-ball';
    damage = 20;
    pullInward = true;
    appliesGravityWell = true;
  }
  if (id === 'pocket-sand') {
    archetype = 'projectile-bolt';
    projectileCount = 10;
    damage = 5;
    addsTerrainRadius = 8;
    addsTerrainColor = '#eab354';
  }
  if (id === 'sandbag') {
    archetype = 'personal-buff';
    special = 'sandbag';
  }
  if (id === 'bucket-of-sand') {
    damage = 30;
    initialCooldown = 2;
    clusterCount = 10;
    clusterSpellKind = 'sand';
    addsTerrainRadius = 12;
    addsTerrainColor = '#eab354';
  }
  if (id === 'pyramid') {
    archetype = 'targeted-hazard';
    initialCooldown = 4;
    special = 'pyramid';
  }
  if (id === 'sands-of-time') {
    archetype = 'targeted-teleport';
    initialCooldown = 0;
    special = 'sands-of-time';
  }
  if (id === 'burning-sands') {
    archetype = 'targeted-strike';
    initialCooldown = 4;
    special = 'burning-sands';
  }
  if (id === 'sandstorm') {
    archetype = 'arena';
    initialCooldown = 6;
    special = 'sandstorm';
  }
  if (id === 'mechanical-arrow') {
    damage = 50;
    shedsGearsEvery = 25;
    clusterCount = 15;
    clusterSpellKind = 'gear';
  }
  if (id === 'static-ball') {
    damage = 0;
    blastRadius = 48;
    spawnsStaticField = true;
  }
  if (id === 'blast-from-the-past') {
    damage = 15;
    knockback = 11;
    stripsFlameShield = true;
  }
  if (id === 'cuckoo-clock') {
    damage = 60;
    clusterCount = 4;
    clusterSpellKind = 'gear';
    initialCooldown = 3;
  }
  if (id === 'clockwork-bomb') {
    damage = 35;
    clusterCount = 6;
    clusterSpellKind = 'gear';
    doubleTowerDmg = true;
    addsTerrainRadius = 16;
    addsTerrainColor = '#b45309';
  }
  if (id === 'cog-fall') {
    damage = 50;
    bounces = 4;
    bounceExplodes = true;
    solidifiesOnStop = true;
    blastRadius = 44;
    initialCooldown = 3;
  }
  if (id === 'life-dew') {
    archetype = 'targeted-strike';
    healing = 25;
    special = 'life-dew';
  }
  if (id === 'morning-sun') {
    archetype = 'targeted-hazard';
    initialCooldown = 3;
    special = 'morning-sun';
  }
  if (id === 'exploding-pinecone') {
    damage = 20;
    detonateAtApex = true;
    clusterCount = 12;
    clusterSpellKind = 'thorn';
  }
  if (id === 'erosion') {
    archetype = 'projectile-bolt';
    projectileCount = 6;
    damage = 13;
    blastRadius = 34;
    initialCooldown = 1;
  }
  if (id === 'breeze') {
    archetype = 'arena';
    initialCooldown = 3;
    special = 'breeze';
  }
  if (id === 'autumn-leaves') {
    archetype = 'targeted-hazard';
    initialCooldown = 3;
    special = 'autumn-leaves';
  }
  if (id === 'butterfly-jar') {
    archetype = 'targeted-hazard';
    initialCooldown = 1;
    special = 'butterfly-jar';
  }
  if (id === 'magical-barrier') {
    archetype = 'targeted-hazard';
    initialCooldown = 3;
    special = 'magical-barrier';
  }
  if (id === 'whisper-bomb') {
    damage = 35;
    distanceDamageScale = 0.08;
  }
  if (id === 'whisper-arrow') {
    damage = 38;
  }
  if (id === 'color-spray') {
    archetype = 'projectile-bolt';
    projectileCount = 4;
    damage = 14;
    bounces = 3;
    bounceDamageBonus = 12;
    initialCooldown = 3;
  }
  if (id === 'air-surge') {
    archetype = 'projectile-bolt';
    projectileCount = 1;
    damage = 25;
    gravityScale = 0;
    windScale = 0;
    knockback = 11.5;
    blastRadius = 36;
  }
  if (id === 'glide') {
    archetype = 'personal-buff';
    special = 'glide';
  }
  if (id === 'apparition') {
    archetype = 'personal-transform';
    special = 'apparition';
  }
  if (id === 'flesh-wound') {
    archetype = 'projectile-ball';
    damage = 10;
    element = 'blood';
    appliesFleshWound = true;
    hpCost = 0;
  }
  if (id === 'blood-bath') {
    archetype = 'projectile-bomb';
    damage = 45;
    blastRadius = 54;
    element = 'blood';
    appliesStun = true;
    hpCost = 0;
  }
  if (id === 'blood-clot') {
    archetype = 'projectile-bolt';
    projectileCount = 6;
    damage = 10;
    addsTerrainRadius = 11;
    addsTerrainColor = '#881337';
    appliesBleed = true;
    initialCooldown = 3;
    hpCost = 0;
  }
  if (id === 'barrage-of-bones') {
    archetype = 'targeted-strike';
    initialCooldown = 3;
  }
  if (id === 'infection') {
    archetype = 'projectile-arrow';
    damage = 15;
    element = 'blood';
    appliesInfection = true;
    hpCost = 0;
  }
  if (id === 'blood-craze') {
    archetype = 'projectile-bolt';
    projectileCount = 5;
    damage = 10;
    pierceShield = true;
    element = 'blood';
    hpCost = 0;
  }
  if (id === 'blood-mist') {
    archetype = 'targeted-hazard';
    special = 'blood-mist';
  }
  if (id === 'blood-pact') {
    archetype = 'targeted-strike';
    special = 'blood-pact';
    hpCost = 0;
  }
  if (id === 'verdant-javelin') {
    damage = 26;
    distanceDamageScale = 0.08;
    initialCooldown = 1;
  }
  if (id === 'gravity-pulse') {
    damage = 30;
    pullInward = true;
    appliesGravityTurns = 3;
    blastRadius = Math.max(blastRadius, 64);
    knockback = Math.max(knockback, 9.5);
  }
  if (id === 'dark-matter-bomb') {
    damage = 50;
    pullInward = true;
    appliesGravityTurns = 2;
    spawnsDelayedDarkMatter = true;
    initialCooldown = 3;
    blastRadius = Math.max(blastRadius, 84);
    knockback = Math.max(knockback, 9.5);
  }
  if (id === 'drain-bolt') {
    damage = 30;
    lifestealRatio = 1.0;
    special = 'lifesteal';
  }
  if (id === 'blood-clot') {
    lifestealRatio = 0.5;
  }
  // Raise Dead only reanimates slain living minions in combat rather than spawning free Wraiths on empty ground
  if (id === 'acorn') {
    spawnsTreeOnImpact = true;
    spawnsBeeOnImpact = true;
    damage = 25;
  }
  if (id === 'arcane-portal' || id === 'wormhole') {
    archetype = 'targeted-hazard';
    special = 'portal';
  }
  if (id === 'arcane-glyph') {
    archetype = 'personal-buff';
    special = 'trap';
  }
  if (
    id === 'arcane-sigil' ||
    id === 'sand-trap' ||
    id === 'presents'
  ) {
    archetype = 'targeted-hazard';
    special = 'trap';
  }
  if (id === 'storm' || id === 'blizzard') {
    archetype = 'targeted-hazard';
  }
  if (id === 'vine-bridge') special = 'vine-bridge';
  if (id === 'chain-lightning') {
    archetype = 'projectile-bolt';
    projectileCount = 1;
    damage = 25;
    bounces = 8;
    bounceExplodes = true;
    special = 'chain-lightning';
  }
  if (id === 'vortex') {
    archetype = 'targeted-hazard';
    special = 'vortex';
  }
  if (id === 'sanctuary') {
    archetype = 'targeted-hazard';
    special = 'sanctuary';
  }
  if (id === 'duplication') special = 'duplication';
  if (id === 'bear-form') {
    archetype = 'personal-transform';
    special = 'bear-form';
  }
  if (id === 'shining-power') special = 'shining-power';
  if (id === 'calling-bell') {
    archetype = 'projectile-ball';
    damage = 0;
    blastRadius = 42;
    isCallingBell = true;
    special = 'calling-bell';
  }
  if (id === 'blood-lust') {
    damage = 70;
    hpCost = 15;
    blastRadius = 52;
    knockback = 8.5;
  }
  if (id === 'time-dilation') special = 'time-dilation';
  if (id === 'the-four-seasons') special = 'four-seasons';
  if (id === 'resurrection') special = 'resurrection';
  if (id === 'blood-pact') {
    special = 'blood-pact';
  }
  if (id === 'whisper-arrow' || id === 'whisper-bomb') {
    special = 'whisper';
  }
  if (id === 'drain-bolt' || id === 'soul-siphon') {
    special = 'lifesteal';
  }
  if (id === 'magma-bomb' || id === 'scatter-rock' || id === 'disruption') {
    clusterCount = Math.max(clusterCount, 5);
  }
  if (id === 'fissure') {
    special = 'fissure';
    damage = 50;
  }
  if (id === 'quake') {
    special = 'quake';
    damage = 0;
  }
  if (id === 'whistling-winds') {
    archetype = 'personal-buff';
    special = 'whistling-winds';
  }
  if (id === 'volcano') {
    archetype = 'targeted-strike';
    special = 'volcano';
  }
  if (id === 'imp-destruction') {
    archetype = 'targeted-strike';
    special = 'imp-detonate';
  }
  if (id === 'fire-wave') {
    damage = 25;
    blastRadius = 108;
    knockback = 13.5;
  }
  if (id === 'meteor-shower') {
    archetype = 'personal-buff';
    special = 'meteor-shower';
  }
  if (id === 'dark-defences') {
    archetype = 'personal-buff';
    special = 'dark-defences';
  }
  if (id === 'swallowing-pit') {
    archetype = 'arena';
    special = 'swallowing-pit';
  }
  if (id === 'lichdom') {
    archetype = 'personal-transform';
    special = 'lichdom';
  }
  if (id === 'shining-power' || id === 'flight') {
    archetype = 'personal-transform';
    special = 'flight';
  }
  if (id === 'invulnerability-shield') {
    special = 'invuln';
  }
  if (id === 'arcane-energiser') {
    special = 'energiser';
  }
  if (id === 'redo') {
    archetype = 'arena';
    special = 'redo';
  }
  if (id === 'black-hole') {
    special = 'black-hole';
  }
  if (id === 'sky-ray') {
    pierceShield = true;
    damage = 50;
  }
  if (id === 'oceans-fury' || id === 'maelstrom' || id === 'water-ball') {
    knockback = 10.5;
  }
  if (id === 'snow-ball' || id === 'blizzard' || id === 'ice-bomb') {
    special = 'freeze';
  }
  if (spell.bookId === 'blood' && spell.roles.includes('offense') && id !== 'blood-bath' && id !== 'flesh-wound' && id !== 'blood-clot' && id !== 'infection' && id !== 'blood-craze' && id !== 'blood-pact' && id !== 'barrage-of-bones' && id !== 'blood-mist') {
    hpCost = 12;
    special = special ?? 'blood-cost';
  }

  if (archetype === 'projectile-bolt' && id !== 'napalm') {
    gravityScale = 0;
    windScale = 0;
  }

  const isNonOffensiveUtility =
    archetype === 'personal-shield' ||
    archetype === 'personal-buff' ||
    archetype === 'personal-transform' ||
    archetype === 'targeted-teleport' ||
    archetype === 'targeted-terrain' ||
    archetype === 'tower' ||
    archetype === 'minion' ||
    (healing > 0 && damage === 0) ||
    special === 'redo' ||
    special === 'portal' ||
    special === 'sanctuary' ||
    id === 'sphere-of-healing' ||
    id === 'thanksgiving-dinner' ||
    id === 'healing-spores';

  const isOffensive =
    !isNonOffensiveUtility &&
    (damage > 0 ||
      spell.roles.includes('offense') ||
      archetype === 'targeted-strike' ||
      archetype === 'personal-flash' ||
      archetype === 'personal-melee' ||
      archetype === 'arena');

  const SHORT_RANGE_TARGETED = new Set([
    'blink',
    'faerie-jump',
    'frost-leap',
    'rock-slab',
    'vine-bridge',
    'stepping-stone',
    'sandbag',
    'monolith',
    'pyramid',
    'forest-seed',
    'flame-wall',
    'abduction',
    'recall-device',
    'christmas-tree',
  ]);
  const maxRange = archetype.startsWith('targeted') && SHORT_RANGE_TARGETED.has(id) ? 360 : Infinity;

  const visualKind: ProjectileVisualKind =
    id === 'mud-ball' || id === 'disruption'
      ? 'mud'
      : id === 'snow-ball' || id === 'blizzard'
        ? 'snow'
        : element === 'frost'
          ? 'ice'
          : id === 'mega-boulder' || id === 'scatter-rock' || id === 'pebble-shot' || id === 'meteor'
            ? 'boulder'
            : element === 'storm'
              ? 'lightning'
              : id === 'rain-of-clams'
                ? 'clam'
                : id === 'rising-star'
                  ? 'star'
                  : id === 'vine-bomb'
                    ? 'vine'
                    : element === 'water' || id === 'brine-bolt' || id === 'brine-bomb'
                      ? 'water'
                      : id.includes('thorn') || element === 'nature'
                  ? 'thorn'
                  : id === 'enchanted-axes'
                    ? 'axe'
                    : id === 'verdant-javelin'
                      ? 'arrow'
                      : id === 'new-years-rocket' || id === 'firework-show'
                        ? 'rocket'
                        : id === 'mechanical-arrow' || id === 'cog-fall' || id === 'clockwork-bomb'
                          ? 'gear'
                          : spell.bookId === 'sands'
                            ? 'sand'
                            : element === 'death'
                              ? 'skull'
                              : element === 'blood'
                                ? 'blood'
                                : element === 'light'
                                  ? 'light'
                                  : spell.bookId === 'cosmos'
                                    ? 'star'
                                    : spell.spellType === 'Arrow'
                                      ? 'arrow'
                                      : spell.spellType === 'Bomb'
                                        ? 'bomb'
                                        : element === 'flame'
                                          ? 'fireball'
                                          : 'orb';

  return {
    spell,
    archetype,
    damage,
    healing,
    shieldAmount,
    blastRadius,
    knockback,
    projectileCount,
    bounces,
    fuseFrames,
    homingStrength,
    gravityScale,
    windScale,
    maxCharges,
    initialCooldown,
    cooldownTurns,
    element,
    clusterCount,
    clusterSpellKind,
    pierceShield,
    isMud,
    raisesUndead,
    spawnsAura,
    spawnsNapalm,
    freeAction,
    isOffensive,
    isMelee,
    isFreshWater,
    hpCost,
    boltIntervalFrames,
    arrowTurnRadius,
    maxRange,
    visualKind,
    bounceExplodes,
    addsTerrainRadius,
    addsTerrainColor,
    lifestealRatio,
    pullInward,
    shedsGearsEvery,
    distanceDamageScale,
    bounceDamageBonus,
    appliesBleed,
    appliesFreeze,
    spawnsMinionSpellId,
    spawnsTreeOnImpact,
    noTerrainDamage,
    detonateAtApex,
    isSnow,
    passesStaticShield,
    conductorRod,
    piercesTerrainCount,
    appliesEntangle,
    spawnsThornMine,
    spawnsVineRing,
    isHydrationOrb,
    isWaterBall,
    spawnsStaticField,
    stripsFlameShield,
    isCallingBell,
    solidifiesOnStop,
    doubleTowerDmg,
    spawnsBeeOnImpact,
    appliesStun,
    appliesFleshWound,
    appliesInfection,
    ignoresDeflectors,
    appliesCollisionCourse,
    appliesGravityTurns,
    appliesGravityWell,
    spawnsDelayedDarkMatter,
    special,
  };
}
