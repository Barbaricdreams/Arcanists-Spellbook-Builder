import type { Spell } from '../types/spells';
import type { DamageElement } from '../types/match';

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
  cooldownTurns: number;
  element: DamageElement;
  clusterCount: number;
  pierceShield: boolean;
  isMud: boolean;
  raisesUndead: boolean;
  spawnsAura: boolean;
  spawnsNapalm: boolean;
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
  blood: 'death',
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

export function resolveSpellCombat(spell: Spell): SpellCombatConfig {
  const id = spell.id;
  const element = BOOK_ELEMENTS[spell.bookId] ?? 'normal';
  const maxCharges = parseMaxCharges(spell.charges);
  const cooldownTurns = parseCooldownTurns(spell.cooldown);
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
  let isMud = id === 'mud-ball' || id === 'disruption' || id === 'pocket-sand';
  let raisesUndead = id === 'raise-dead' || id === 'death-bomb' || id === 'curse-of-death';
  let spawnsAura = id === 'aura-of-decay' || id === 'death-bomb' || id === 'arcane-mist';
  let spawnsNapalm = id === 'napalm' || id === 'napalm-bomb';
  let special: string | null = null;

  // Determine archetype from SpellType + special spell IDs
  switch (spell.spellType) {
    case 'Ball':
      archetype = 'projectile-ball';
      break;
    case 'Bomb':
      archetype = 'projectile-bomb';
      bounces = 3;
      fuseFrames = 95;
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
      projectileCount = id === 'pebble-shot' || id === 'napalm' ? 6 : 3;
      blastRadius = 22;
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
      if (spell.roles.includes('defense') || spell.tags.includes('shield')) {
        archetype = 'personal-shield';
        shieldAmount = id === 'protection-shield' ? 50 : id === 'invulnerability-shield' ? 0 : 40;
      } else if (
        id === 'arcane-flash' ||
        id === 'fire-wave' ||
        id === 'air-surge' ||
        id === 'gravity-pulse'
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
        id === 'duplication'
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

  // Signature Overrides
  if (id === 'sphere-of-healing' || id === 'life-dew') {
    healing = id === 'sphere-of-healing' ? 30 : 25;
  }
  if (id === 'drain-bolt' || id === 'blood-bath' || id === 'soul-siphon') {
    special = 'lifesteal';
  }
  if (id === 'magma-bomb' || id === 'scatter-rock' || id === 'disruption') {
    clusterCount = 5;
  }
  if (id === 'mega-boulder') {
    bounces = 3;
    blastRadius = 48;
    damage = 40;
  }
  if (id === 'fissure') {
    special = 'fissure';
    damage = 45;
  }
  if (id === 'quake') {
    special = 'quake';
    damage = 20;
  }
  if (id === 'volcano') {
    special = 'volcano';
  }
  if (id === 'imp-destruction') {
    archetype = 'personal-flash';
    special = 'imp-detonate';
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
    special = 'lichdom';
  }
  if (id === 'shining-power' || id === 'flight' || id === 'glide') {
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
    damage = 42;
  }
  if (id === 'oceans-fury' || id === 'maelstrom' || id === 'water-ball') {
    knockback = 10.5;
  }
  if (id === 'snow-ball' || id === 'blizzard' || id === 'ice-bomb') {
    special = 'freeze';
  }
  if (spell.bookId === 'blood' && spell.roles.includes('offense') && id !== 'blood-bath') {
    special = special ?? 'blood-cost';
  }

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
    cooldownTurns,
    element,
    clusterCount,
    pierceShield,
    isMud,
    raisesUndead,
    spawnsAura,
    spawnsNapalm,
    special,
  };
}
