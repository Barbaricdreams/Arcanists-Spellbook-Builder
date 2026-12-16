import React from 'react';
import type { Spell, Spellbook } from '../types/spells';
import { getEquippableCountForBook } from '../utils/rules';
import { BookMedallion } from './Icons';

interface BookSelectorBarProps {
  books: Spellbook[];
  activeBookId: string;
  loadoutIds: string[];
  spellById: Map<string, Spell>;
  onSelectBook: (bookId: string) => void;
}

export const BookSelectorBar: React.FC<BookSelectorBarProps> = ({
  books,
  activeBookId,
  loadoutIds,
  spellById,
  onSelectBook,
}) => {
  return (
    <nav className="book-tray" aria-label="Spellbooks">
      {books.map((book) => {
        const isActive = book.id === activeBookId;
        const equippableTotal = book.spells.filter((s) => s.tier !== 'familiar').length;
        const equippedCount = getEquippableCountForBook(book.id, loadoutIds, spellById);
        const familiarUnlocked = equippableTotal > 0 && equippedCount >= equippableTotal;

        return (
          <button
            key={book.id}
            type="button"
            className={`book-icon-btn ${isActive ? 'is-active' : ''}`}
            style={{ '--tab-accent': book.accentColor } as React.CSSProperties}
            onClick={() => onSelectBook(book.id)}
            aria-pressed={isActive}
            title={`${book.name} (${equippedCount}/${equippableTotal})`}
          >
            {(equippedCount > 0 || familiarUnlocked) && (
              <span
                className={`book-icon-count ${
                  familiarUnlocked ? 'is-unlocked' : 'has-spells'
                }`}
              >
                {familiarUnlocked ? '★' : `${equippedCount}`}
              </span>
            )}
            <BookMedallion book={book} size={32} />
            <span className="book-icon-label">{book.shortName}</span>
          </button>
        );
      })}
    </nav>
  );
};
