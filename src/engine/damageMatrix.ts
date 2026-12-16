import type { DamageElement, WizardEntity } from '../types/match';

export interface ElementalDamageResult {
  finalDmg: number;
  healAmt: number;
  immuneReason?: string;
  applyBleed?: { turns: number; damage: number };
  blocksSoulJar: boolean;
}

/**
 * Central resolver for the official 8-type Arcanists Elemental Damage Matrix:
 * - Arcane: no self-damage (except Imp Self-Destruct via `allowSelfArcane`)
 * - Light: 2x vs Lichdom/Undead, blocks Soul Jar resurrection
 * - Death: heals Lichdom/Undead
 * - Flame: blocked by Flame Shield
 * - Storm: halved by Storm Shield
 * - Fresh Water: reduced/blocked by Seas Seahorse Familiar (Lv 3 / Lv 5)
 * - Stone / Pet Rock: flat -1 dmg/hit per Stone Familiar level
 * - Blood: inflicts Bleed DoT (cleansed by Water)
 */
export function resolveWizardElementalDamage(params: {
  wiz: WizardEntity;
  rawDmg: number;
  attackerId: string;
  element: DamageElement;
  spellId?: string;
  isFreshWater?: boolean;
  allowSelfArcane?: boolean;
}): ElementalDamageResult {
  const { wiz, rawDmg, attackerId, element, spellId, isFreshWater, allowSelfArcane } = params;
  const blocksSoulJar = element === 'light';

  if (element === 'arcane' && attackerId === wiz.id && !allowSelfArcane) {
    return {
      finalDmg: 0,
      healAmt: 0,
      immuneReason: 'Arcane Self-Immune',
      blocksSoulJar,
    };
  }

  if (element === 'death' && wiz.lichForm) {
    return {
      finalDmg: 0,
      healAmt: Math.min(wiz.maxHp - wiz.hp, Math.max(0, rawDmg)),
      blocksSoulJar,
    };
  }

  if (element === 'flame' && wiz.flameShieldTurns > 0) {
    return {
      finalDmg: 0,
      healAmt: 0,
      immuneReason: 'Flame Shield',
      blocksSoulJar,
    };
  }

  let dmg = rawDmg;

  if (element === 'light' && wiz.lichForm) {
    dmg *= 2;
  }

  if (element === 'storm' && wiz.stormShieldTurns > 0) {
    dmg = Math.max(1, Math.round(dmg * 0.5));
  }

  if (element === 'water' && isFreshWater && wiz.familiarBookId === 'seas' && wiz.familiarLevel > 0) {
    if (wiz.familiarLevel >= 5) {
      return {
        finalDmg: 0,
        healAmt: 0,
        immuneReason: 'Seahorse Immunity',
        blocksSoulJar,
      };
    }
    if (wiz.familiarLevel >= 3 && (spellId === 'deluge' || spellId === 'english-summer')) {
      return {
        finalDmg: 0,
        healAmt: 0,
        immuneReason: 'Seahorse Immunity',
        blocksSoulJar,
      };
    }
    const reduction = Math.min(0.6, wiz.familiarLevel * 0.15);
    dmg = Math.max(1, Math.round(dmg * (1 - reduction)));
  }

  if (wiz.familiarBookId === 'stone' && wiz.familiarLevel > 0) {
    dmg = Math.max(1, dmg - wiz.familiarLevel);
  }

  const applyBleed =
    element === 'blood' && dmg > 0 ? { turns: 3, damage: 8 } : undefined;

  return {
    finalDmg: dmg,
    healAmt: 0,
    applyBleed,
    blocksSoulJar,
  };
}

/**
 * Touching water cleanses Blood bleed DoT and strips all personal shields EXCEPT Static Shield (Book of Cogs).
 */
export function applyWaterCleanseAndShieldStrip(wiz: WizardEntity): {
  cleansedBleed: boolean;
  strippedShields: boolean;
} {
  const cleansedBleed = wiz.bleedTurns > 0;
  const hadShields =
    wiz.shield > 0 ||
    wiz.flameShieldTurns > 0 ||
    wiz.windShieldTurns > 0 ||
    wiz.iceShieldCharges > 0 ||
    wiz.stormShieldTurns > 0;

  wiz.bleedTurns = 0;
  wiz.bleedDamage = 0;
  wiz.bleedOwnerId = null;
  wiz.infectedTurns = 0;
  wiz.infectedOwnerId = null;
  wiz.entangled = false;

  wiz.shield = 0;
  wiz.flameShieldTurns = 0;
  wiz.windShieldTurns = 0;
  wiz.iceShieldCharges = 0;
  wiz.stormShieldTurns = 0;

  return {
    cleansedBleed,
    strippedShields: hadShields,
  };
}

/**
 * Sanctuary purges all personal buffs and shields EXCEPT Lichdom, Shining Power, and Arcane Energiser.
 */
export function applySanctuaryPurge(wiz: WizardEntity): boolean {
  const hadAny =
    wiz.shield > 0 ||
    wiz.flameShieldTurns > 0 ||
    wiz.windShieldTurns > 0 ||
    wiz.staticShieldTurns > 0 ||
    wiz.iceShieldCharges > 0 ||
    wiz.stormShieldTurns > 0 ||
    wiz.invulnTurns > 0 ||
    wiz.bearFormTurns > 0 ||
    wiz.santaFormTurns > 0 ||
    wiz.apparitionTurns > 0 ||
    Boolean(wiz.entangled) ||
    (wiz.flying && !wiz.shiningPowerActive);

  wiz.shield = 0;
  wiz.flameShieldTurns = 0;
  wiz.windShieldTurns = 0;
  wiz.staticShieldTurns = 0;
  wiz.iceShieldCharges = 0;
  wiz.stormShieldTurns = 0;
  wiz.invulnTurns = 0;
  wiz.bearFormTurns = 0;
  wiz.santaFormTurns = 0;
  wiz.apparitionTurns = 0;
  wiz.entangled = false;
  wiz.flying = wiz.shiningPowerActive;

  // Preserved by official rule: lichForm, shiningPowerActive, energiserTurns, energiserPermanent
  return hadAny;
}
