import type { Spell, Spellbook } from '../types/spells';
import type { MatchSettings } from '../types/match';
import { randInt } from './prng';

/** The classic 12-book roster used by the "Original Spells Only" ruleset. */
export const ORIGINAL_BOOK_IDS: readonly string[] = [
  'arcane',
  'flame',
  'stone',
  'storm',
  'frost',
  'underdark',
  'overlight',
  'nature',
  'seas',
  'cogs',
  'seasons',
  'illusion',
];

export const MAX_LOADOUT = 16;
export const ARCANE_MONSTER_HP = 500;
export const ARCANE_MONSTER_IMP_HP = 100;
export const ARCANE_MONSTER_ARCANE_MULT = 1.5;
export const ARCANE_MONSTER_STONE_REDUCTION = 4;

type Rng = () => number;

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function isSpellAllowed(spell: Spell, settings: MatchSettings): boolean {
  if (spell.id === 'arcane-gate') return true;
  if (settings.bannedSpellIds.includes(spell.id)) return false;
  if (settings.bannedBookIds.includes(spell.bookId)) return false;
  if (settings.originalSpellsOnly && !ORIGINAL_BOOK_IDS.includes(spell.bookId)) return false;
  return true;
}

function equippablePool(
  bookById: Map<string, Spellbook>,
  settings: MatchSettings
): Spell[] {
  const out: Spell[] = [];
  for (const book of bookById.values()) {
    for (const s of book.spells) {
      if (s.tier === 'familiar' || s.id === 'arcane-gate') continue;
      if (isSpellAllowed(s, settings)) out.push(s);
    }
  }
  return out;
}

/** Arcane Gate + 6 T1 + 7 T2 + 2 T3, drawn from the allowed global pool. */
export function rollUniqueRandomLoadout(
  bookById: Map<string, Spellbook>,
  settings: MatchSettings,
  rng: Rng
): string[] {
  const pool = equippablePool(bookById, settings);
  const pick = (tier: 1 | 2 | 3, n: number): string[] =>
    shuffle(
      pool.filter((s) => s.tier === tier),
      rng
    )
      .slice(0, n)
      .map((s) => s.id);
  return ['arcane-gate', ...pick(1, 6), ...pick(2, 7), ...pick(3, 2)];
}

export function arcaneMonsterLoadout(bookById: Map<string, Spellbook>): string[] {
  const arcane = bookById.get('arcane');
  const ids = (arcane?.spells ?? [])
    .filter((s) => s.tier !== 'familiar' && s.id !== 'arcane-gate')
    .map((s) => s.id);
  return ['arcane-gate', ...ids].slice(0, MAX_LOADOUT);
}

/**
 * Applies bans, original-only filtering and auto-include spells to a loadout.
 * Arcane Gate always stays locked into slot 1.
 */
export function sanitizeLoadout(
  spellIds: string[],
  spellById: Map<string, Spell>,
  settings: MatchSettings
): string[] {
  const kept = spellIds.filter((id) => {
    if (id === 'arcane-gate') return false;
    const s = spellById.get(id);
    return Boolean(s) && isSpellAllowed(s!, settings);
  });
  const auto = settings.autoIncludeSpellIds.filter(
    (id) => id !== 'arcane-gate' && spellById.has(id) && !kept.includes(id)
  );
  // Auto-includes take priority over tail slots.
  const room = MAX_LOADOUT - 1;
  const trimmedKept = kept.slice(0, Math.max(0, room - auto.length));
  return ['arcane-gate', ...trimmedKept, ...auto].slice(0, MAX_LOADOUT);
}

/** Dynamic Spellbooks: swap one random non-Gate spell for a same-tier spell. */
export function dynamicSwap(
  spellIds: string[],
  spellById: Map<string, Spell>,
  bookById: Map<string, Spellbook>,
  settings: MatchSettings,
  rng: Rng
): string[] {
  const swappable = spellIds.filter((id) => id !== 'arcane-gate' && spellById.has(id));
  if (swappable.length === 0) return spellIds;
  const outId = swappable[randInt(rng, 0, swappable.length - 1)];
  const outTier = spellById.get(outId)!.tier;
  const candidates = equippablePool(bookById, settings).filter(
    (s) => s.tier === outTier && !spellIds.includes(s.id)
  );
  if (candidates.length === 0) return spellIds;
  const inId = candidates[randInt(rng, 0, candidates.length - 1)].id;
  return spellIds.map((id) => (id === outId ? inId : id));
}
