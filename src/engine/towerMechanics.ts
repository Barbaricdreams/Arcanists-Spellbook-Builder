import type { DamageElement, MinionEntity, TowerEntity, WizardEntity } from '../types/match';
import type { Spell } from '../types/spells';
import { roundFix, stepHorizontalWalk } from './physics';

export interface TowerSpec {
  name: string;
  baseHp: number;
  width: number;
  height: number;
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
}

const TOWER_SPECS: Record<string, TowerSpec> = {
  'arcane-tower': {
    name: 'Arcane Tower',
    baseHp: 25,
    width: 34,
    height: 56,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: false,
    arcaneAbsorb: true,
    snowHeal: false,
    floatingAscent: false,
    canRoll: false,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
  },
  fortress: {
    name: 'Fortress',
    baseHp: 100,
    width: 38,
    height: 58,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: false,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: false,
    canRoll: false,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
    flatDamageReduction: 5,
  },
  'ice-castle': {
    name: 'Ice Castle',
    baseHp: 75,
    width: 36,
    height: 56,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: false,
    arcaneAbsorb: false,
    snowHeal: true,
    floatingAscent: false,
    canRoll: false,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
  },
  'den-of-darkness': {
    name: 'Den of Darkness',
    baseHp: 100,
    width: 36,
    height: 56,
    healPerTurn: 10,
    hasDecayAura: true,
    quakeImmune: false,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: false,
    canRoll: false,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
  },
  'castle-of-light': {
    name: 'Castle of Light',
    baseHp: 120,
    width: 36,
    height: 56,
    healPerTurn: 10,
    hasDecayAura: false,
    quakeImmune: false,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: false,
    canRoll: false,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
  },
  'nature-sanctuary': {
    name: 'Sanctuary',
    baseHp: 75,
    width: 36,
    height: 56,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: false,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: false,
    canRoll: false,
    dispelAura: true,
    isWatchtower: false,
    crumbleOnTurn: null,
  },
  'clock-tower': {
    name: 'Clock Tower',
    baseHp: 75,
    width: 34,
    height: 56,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: true,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: false,
    canRoll: true,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
  },
  'tree-house': {
    name: 'Tree House',
    baseHp: 100,
    width: 36,
    height: 56,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: false,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: false,
    canRoll: false,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
  },
  'floating-castle': {
    name: 'Floating Castle',
    baseHp: 100,
    width: 36,
    height: 56,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: true,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: true,
    canRoll: false,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
  },
  macair: {
    name: 'MACAIR',
    baseHp: 50,
    width: 36,
    height: 56,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: true,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: true,
    canRoll: true,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
  },
  'sand-castle': {
    name: 'Sand Castle',
    baseHp: 100,
    width: 36,
    height: 56,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: false,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: false,
    canRoll: false,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
    sandImmune: true,
    decayPerTurn: 25,
  },
  'snow-globe': {
    name: 'Snow Globe',
    baseHp: 75,
    width: 36,
    height: 56,
    healPerTurn: 10,
    hasDecayAura: false,
    quakeImmune: false,
    arcaneAbsorb: false,
    snowHeal: true,
    floatingAscent: false,
    canRoll: false,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
  },
  watchtower: {
    name: 'Watchtower',
    baseHp: 60,
    width: 34,
    height: 54,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: false,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: false,
    canRoll: false,
    dispelAura: false,
    isWatchtower: true,
    crumbleOnTurn: 1,
  },
};

export function validateTowerPlacement(
  caster: WizardEntity,
  wizards: WizardEntity[],
  minions: MinionEntity[],
  towers: TowerEntity[]
): { ok: boolean; reason?: string } {
  for (const w of wizards) {
    if (!w.alive || w.id === caster.id) continue;
    if (Math.abs(w.x - caster.x) < 34 && Math.abs(w.y - caster.y) < 48) {
      return { ok: false, reason: 'Blocked by another Arcanist' };
    }
  }
  for (const m of minions) {
    if (!m.alive) continue;
    if (Math.abs(m.x - caster.x) < 28 && Math.abs(m.y - caster.y) < 42) {
      return { ok: false, reason: 'Blocked by a Minion' };
    }
  }
  for (const t of towers) {
    if (!t.alive) continue;
    if (Math.abs(t.x - caster.x) < 34 && Math.abs(t.y - caster.y) < 50) {
      return { ok: false, reason: 'Already inside a Tower' };
    }
  }
  return { ok: true };
}

export function createTowerEntity(
  id: string,
  owner: WizardEntity,
  spellId: string,
  spell: Spell | undefined,
  color: string
): TowerEntity {
  const spec = TOWER_SPECS[spellId] ?? {
    name: spell?.name ?? 'Tower',
    baseHp: 100,
    width: 34,
    height: 56,
    healPerTurn: 0,
    hasDecayAura: false,
    quakeImmune: false,
    arcaneAbsorb: false,
    snowHeal: false,
    floatingAscent: false,
    canRoll: false,
    dispelAura: false,
    isWatchtower: false,
    crumbleOnTurn: null,
  };

  let startHp = spec.baseHp;
  if (spellId === 'arcane-tower' && owner.familiarBookId === 'arcane') {
    startHp = owner.familiarLevel >= 5 ? 75 : owner.familiarLevel >= 3 ? 50 : 25;
  }
  if (spellId === 'sand-castle' && owner.sandbagBonusHp && owner.sandbagBonusHp > 0) {
    startHp = Math.min(125, startHp + owner.sandbagBonusHp);
    owner.sandbagBonusHp = 0;
  }

  return {
    id,
    ownerId: owner.id,
    team: owner.team,
    spellId,
    name: spec.name,
    icon: spell?.icon ?? 'icons/spells/arcane/arcane-tower.png',
    x: owner.x,
    y: owner.y - 8,
    width: spec.width,
    height: spec.height,
    hp: startHp,
    maxHp: spellId === 'arcane-tower' ? 100 : spellId === 'sand-castle' ? 125 : startHp,
    healPerTurn: spec.healPerTurn,
    hasDecayAura: spec.hasDecayAura,
    quakeImmune: spec.quakeImmune,
    arcaneAbsorb: spec.arcaneAbsorb,
    snowHeal: spec.snowHeal,
    floatingAscent: spec.floatingAscent,
    canRoll: spec.canRoll,
    dispelAura: spec.dispelAura,
    isWatchtower: spec.isWatchtower,
    crumbleOnTurn: spec.crumbleOnTurn,
    flatDamageReduction: spec.flatDamageReduction,
    sandImmune: spec.sandImmune,
    decayPerTurn: spec.decayPerTurn,
    color,
    alive: true,
  };
}

export function findShelteringTower(wizard: WizardEntity, towers: TowerEntity[]): TowerEntity | null {
  if (!wizard.alive) return null;
  return (
    towers.find(
      (t) => t.alive && Math.abs(t.x - wizard.x) <= 22 && Math.abs(t.y - wizard.y) <= 34
    ) ?? null
  );
}

/**
 * Applies damage or elemental healing to a Tower.
 * Pebbles (`stone`) deal 2x damage; excess damage NEVER overflows to the sheltered Wizard.
 */
export function applyTowerDamage(
  tower: TowerEntity,
  rawDmg: number,
  element: DamageElement
): { healed: number; damageDealt: number; destroyed: boolean } {
  if (!tower.alive) return { healed: 0, damageDealt: 0, destroyed: false };

  if (tower.arcaneAbsorb && element === 'arcane') {
    const heal = Math.max(0, Math.min(tower.maxHp - tower.hp, rawDmg));
    tower.hp += heal;
    return { healed: heal, damageDealt: 0, destroyed: false };
  }

  if (tower.snowHeal && element === 'frost') {
    const heal = Math.max(0, Math.min(tower.maxHp - tower.hp, rawDmg));
    tower.hp += heal;
    return { healed: heal, damageDealt: 0, destroyed: false };
  }

  if (tower.sandImmune && element === 'stone') {
    return { healed: 0, damageDealt: 0, destroyed: false };
  }

  const raw = element === 'stone' ? rawDmg * 2 : rawDmg;
  const dmg = tower.flatDamageReduction ? Math.max(1, raw - tower.flatDamageReduction) : raw;
  tower.hp -= dmg;
  if (tower.hp <= 0) {
    tower.hp = 0;
    tower.alive = false;
    return { healed: 0, damageDealt: dmg, destroyed: true };
  }
  return { healed: 0, damageDealt: dmg, destroyed: false };
}

export function teleportTowerWithWizard(tower: TowerEntity, newX: number, newY: number): void {
  tower.x = newX;
  tower.y = newY - 8;
}

export function stepFloatingTower(
  tower: TowerEntity,
  wizards: WizardEntity[],
  isSolid: (x: number, y: number) => boolean
): void {
  if (!tower.alive || !tower.floatingAscent) return;
  const topY = tower.y - tower.height / 2 - 4;
  if (topY <= 36) return;
  if (isSolid(tower.x, topY) || isSolid(tower.x - 10, topY) || isSolid(tower.x + 10, topY)) {
    return;
  }

  const dy = -1.2;
  tower.y = roundFix(tower.y + dy);
  for (const w of wizards) {
    if (w.alive && Math.abs(w.x - tower.x) <= 22 && Math.abs(w.y - (tower.y - dy)) <= 34) {
      w.y = roundFix(w.y + dy);
      w.vy = 0;
    }
  }
}

export function rollClockTower(
  tower: TowerEntity,
  wizard: WizardEntity,
  dx: number,
  worldWidth: number,
  isSolid: (x: number, y: number) => boolean
): boolean {
  if (!tower.alive || !tower.canRoll || dx === 0) return false;
  const prevX = wizard.x;
  const prevY = wizard.y;
  const moved = stepHorizontalWalk(wizard, dx, worldWidth, isSolid);
  if (!moved) return false;
  tower.x = roundFix(tower.x + (wizard.x - prevX));
  tower.y = roundFix(tower.y + (wizard.y - prevY));
  return true;
}
