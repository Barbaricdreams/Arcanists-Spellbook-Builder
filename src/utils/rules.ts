import type { Spell, Spellbook, SpellsDatabase } from '../types/spells';

export const REQUIRED_SPELL_ID = 'arcane-gate';
export const LEVEL3_MIN_LOWER_TIER = 5;

export function isRequiredSpell(spellId: string): boolean {
  return spellId === REQUIRED_SPELL_ID;
}

export function normalizeLoadout(
  rawIds: string[],
  spellById: Map<string, Spell>,
  maxSlots = 16,
  minLowerTier = LEVEL3_MIN_LOWER_TIER
): string[] {
  const seen = new Set<string>();
  let normalized: string[] = [];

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

  // Iteratively prune any Level 2 or Level 3 spells whose prerequisites are unmet
  let changed = true;
  while (changed) {
    changed = false;
    const lowerCounts = new Map<string, number>();
    for (const id of normalized) {
      const s = spellById.get(id);
      if (s && (s.tier === 1 || s.tier === 2)) {
        lowerCounts.set(s.bookId, (lowerCounts.get(s.bookId) ?? 0) + 1);
      }
    }

    const equippedSet = new Set(normalized);
    const next: string[] = [];
    for (const id of normalized) {
      if (id === REQUIRED_SPELL_ID) {
        next.push(id);
        continue;
      }
      const s = spellById.get(id);
      if (!s) {
        changed = true;
        continue;
      }
      if (s.prerequisiteId && !equippedSet.has(s.prerequisiteId)) {
        changed = true;
        continue;
      }
      if (s.tier === 3 && (lowerCounts.get(s.bookId) ?? 0) < minLowerTier) {
        changed = true;
        continue;
      }
      next.push(id);
    }
    normalized = next;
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
  spellById: Map<string, Spell>,
  minLowerTier = LEVEL3_MIN_LOWER_TIER
): Spell[] {
  const dependents: Spell[] = [];
  const dependentIds = new Set<string>();

  for (const id of loadoutIds) {
    const s = spellById.get(id);
    if (s && s.prerequisiteId === spellId) {
      dependents.push(s);
      dependentIds.add(s.id);
    }
  }

  const removed = spellById.get(spellId);
  if (removed && (removed.tier === 1 || removed.tier === 2)) {
    const remainingIds = loadoutIds.filter((id) => id !== spellId && !dependentIds.has(id));
    if (getLowerTierCountForBook(removed.bookId, remainingIds, spellById) < minLowerTier) {
      for (const id of remainingIds) {
        const s = spellById.get(id);
        if (s && s.bookId === removed.bookId && s.tier === 3 && !dependentIds.has(s.id)) {
          dependents.push(s);
          dependentIds.add(s.id);
        }
      }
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

export function isLevel3Unlocked(
  spell: Spell,
  loadoutIds: string[],
  spellById: Map<string, Spell>,
  minLowerTier = LEVEL3_MIN_LOWER_TIER
): boolean {
  if (spell.tier !== 3) return true;
  return getLowerTierCountForBook(spell.bookId, loadoutIds, spellById) >= minLowerTier;
}

export function isLevel3Undercharged(
  spell: Spell,
  loadoutIds: string[],
  spellById: Map<string, Spell>,
  minLowerTier = LEVEL3_MIN_LOWER_TIER
): boolean {
  if (spell.tier !== 3) return false;
  return getLowerTierCountForBook(spell.bookId, loadoutIds, spellById) < minLowerTier;
}

export function canAddSpell(
  spell: Spell,
  loadoutIds: string[],
  spellById: Map<string, Spell>,
  maxSlots = 16,
  minLowerTier = LEVEL3_MIN_LOWER_TIER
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
  if (spell.tier === 3 && !isLevel3Unlocked(spell, loadoutIds, spellById, minLowerTier)) {
    const current = getLowerTierCountForBook(spell.bookId, loadoutIds, spellById);
    return {
      allowed: false,
      reason: `Locked: Equip at least ${minLowerTier} Level 1/2 spells from this book before adding ${spell.name} (${current}/${minLowerTier}).`,
    };
  }
  return { allowed: true };
}
