import type { Spell, Spellbook, SpellsDatabase } from '../types/spells';

export const REQUIRED_SPELL_ID = 'arcane-gate';

export function isRequiredSpell(spellId: string): boolean {
  return spellId === REQUIRED_SPELL_ID;
}

export function normalizeLoadout(
  rawIds: string[],
  spellById: Map<string, Spell>,
  maxSlots = 16
): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];

  if (spellById.has(REQUIRED_SPELL_ID)) {
    seen.add(REQUIRED_SPELL_ID);
    normalized.push(REQUIRED_SPELL_ID);
  }

  for (const id of rawIds) {
    if (normalized.length >= maxSlots) break;
    if (seen.has(id)) continue;
    const s = spellById.get(id);
    if (s && s.tier !== 'familiar') {
      seen.add(id);
      normalized.push(id);
    }
  }

  return normalized;
}

export interface SpellLookupMaps {
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
}

export function createLookupMaps(db: SpellsDatabase): SpellLookupMaps {
  const spellById = new Map<string, Spell>();
  const bookById = new Map<string, Spellbook>();
  for (const book of db.books) {
    bookById.set(book.id, book);
    for (const spell of book.spells) {
      spellById.set(spell.id, spell);
    }
  }
  return { spellById, bookById };
}

export function isSpellSelectable(spell: Spell): boolean {
  return spell.tier !== 'familiar';
}

export function isPrerequisiteMet(spell: Spell, loadoutIds: string[]): boolean {
  if (!spell.prerequisiteId) return true;
  return loadoutIds.includes(spell.prerequisiteId);
}

export function getDependentEquippedSpells(
  spellId: string,
  loadoutIds: string[],
  spellById: Map<string, Spell>
): Spell[] {
  const dependents: Spell[] = [];
  for (const id of loadoutIds) {
    const s = spellById.get(id);
    if (s && s.prerequisiteId === spellId) {
      dependents.push(s);
    }
  }
  return dependents;
}

export function getLowerTierCountForBook(
  bookId: string,
  loadoutIds: string[],
  spellById: Map<string, Spell>
): number {
  let count = 0;
  for (const id of loadoutIds) {
    const s = spellById.get(id);
    if (s && s.bookId === bookId && (s.tier === 1 || s.tier === 2)) {
      count += 1;
    }
  }
  return count;
}

export function getEquippableCountForBook(
  bookId: string,
  loadoutIds: string[],
  spellById: Map<string, Spell>
): number {
  let count = 0;
  for (const id of loadoutIds) {
    const s = spellById.get(id);
    if (s && s.bookId === bookId && s.tier !== 'familiar') {
      count += 1;
    }
  }
  return count;
}

export function isLevel3Undercharged(
  spell: Spell,
  loadoutIds: string[],
  spellById: Map<string, Spell>,
  minLowerTier = 4
): boolean {
  if (spell.tier !== 3) return false;
  return getLowerTierCountForBook(spell.bookId, loadoutIds, spellById) < minLowerTier;
}

export function canAddSpell(
  spell: Spell,
  loadoutIds: string[],
  spellById: Map<string, Spell>,
  maxSlots = 16
): { allowed: boolean; reason?: string } {
  if (!isSpellSelectable(spell)) {
    return {
      allowed: false,
      reason: `${spell.name} is unlocked in-match via Familiar Lv ${spell.familiarLevelRequired ?? 1} and does not take a spellbook slot.`,
    };
  }
  if (loadoutIds.includes(spell.id)) {
    return {
      allowed: false,
      reason: `${spell.name} is already equipped in your spell ring.`,
    };
  }
  if (loadoutIds.length >= maxSlots) {
    return {
      allowed: false,
      reason: `Your ${maxSlots}-slot spell ring is full. Remove a spell first.`,
    };
  }
  if (!isPrerequisiteMet(spell, loadoutIds)) {
    const prereqName = spell.prerequisiteId
      ? spellById.get(spell.prerequisiteId)?.name ?? spell.prerequisiteId
      : 'its Level 1 pair';
    return {
      allowed: false,
      reason: `Locked: Equip ${prereqName} (Level 1) before adding ${spell.name}.`,
    };
  }
  return { allowed: true };
}
