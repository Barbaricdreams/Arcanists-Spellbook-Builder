import React from 'react';
import { BookOpen } from 'lucide-react';
import type { Spell, Spellbook } from '../types/spells';
import { isRequiredSpell } from '../utils/rules';
import {
  FamiliarSprite,
  LockedFamiliarEmblem,
  SpellSigilIcon,
  WizardCrestIcon,
} from './Icons';

interface VerticalSpellbookSidebarProps {
  loadoutIds: string[];
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  unlockedFamiliarBook: Spellbook | null;
  onEditSpellbook: () => void;
}

export const VerticalSpellbookSidebar: React.FC<VerticalSpellbookSidebarProps> = ({
  loadoutIds,
  spellById,
  bookById,
  unlockedFamiliarBook,
  onEditSpellbook,
}) => {
  const slots = Array.from({ length: 16 }, (_, idx) => {
    const id = loadoutIds[idx];
    return id ? spellById.get(id) ?? null : null;
  });

  return (
    <aside className="vertical-spellbook-sidebar" aria-label="Equipped Spellbook Sidebar">
      <div className="vertical-sb-header">Saved Book ({loadoutIds.length}/16)</div>

      <div className="vertical-sb-grid">
        {slots.map((spell, idx) => {
          if (!spell) {
            return <div key={`vsb-empty-${idx}`} className="vsb-slot-empty" />;
          }
          const book = bookById.get(spell.bookId);
          const req = isRequiredSpell(spell.id);
          return (
            <div
              key={`${spell.id}-${idx}`}
              className={`vsb-slot-filled ${req ? 'is-required' : ''}`}
              title={`${spell.name}${book ? ` (${book.shortName})` : ''}`}
            >
              <SpellSigilIcon
                spell={spell}
                accentColor={book?.accentColor ?? '#8b5cf6'}
                size={32}
              />
            </div>
          );
        })}
      </div>

      <div className="vertical-sb-familiar">
        {unlockedFamiliarBook ? (
          <>
            <FamiliarSprite book={unlockedFamiliarBook} size={38} />
            <span style={{ color: 'var(--flame-gold)' }}>
              ★ {unlockedFamiliarBook.familiar.name}
            </span>
          </>
        ) : (
          <>
            <LockedFamiliarEmblem size={36} />
            <span style={{ color: 'var(--text-muted)' }}>No Familiar</span>
          </>
        )}
      </div>

      <div className="vertical-sb-wizard">
        <WizardCrestIcon
          size={62}
          accentColor={unlockedFamiliarBook?.accentColor ?? '#ff8c2b'}
        />
      </div>

      <button
        type="button"
        className="game-btn game-btn-sm"
        style={{ width: '100%' }}
        onClick={onEditSpellbook}
      >
        <BookOpen size={13} />
        Edit Spellbook
      </button>
    </aside>
  );
};
