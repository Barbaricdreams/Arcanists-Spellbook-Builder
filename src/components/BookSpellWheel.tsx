import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Lock, Plus, Trash } from 'lucide-react';
import type { Spell, Spellbook } from '../types/spells';
import {
  getEquippableCountForBook,
  getLowerTierCountForBook,
  isLevel3Undercharged,
  isLevel3Unlocked,
  isPrerequisiteMet,
  isRequiredSpell,
} from '../utils/rules';
import {
  BookMedallion,
  FamiliarSprite,
  OpenBookPedestal,
  SpellSigilIcon,
  WandsBundleIcon,
} from './Icons';

interface BookSpellWheelProps {
  book: Spellbook;
  loadoutIds: string[];
  minLowerTierForLv3: number;
  spellById: Map<string, Spell>;
  hoveredSpell: Spell | null;
  pinnedSpell: Spell | null;
  infoMode: 'book' | 'spell';
  showFamiliarSpells: boolean;
  onToggleFamiliarView: () => void;
  onHoverSpell: (spell: Spell | null) => void;
  onPinSpell: (spell: Spell) => void;
  onToggleSpell: (spell: Spell) => void;
  onEquipFullBook: (book: Spellbook) => void;
  onClearBook: (bookId: string) => void;
}

const WHEEL_RADIUS = 135;

export const BookSpellWheel: React.FC<BookSpellWheelProps> = ({
  book,
  loadoutIds,
  minLowerTierForLv3,
  spellById,
  hoveredSpell,
  pinnedSpell,
  infoMode,
  showFamiliarSpells,
  onToggleFamiliarView,
  onHoverSpell,
  onPinSpell,
  onToggleSpell,
  onEquipFullBook,
  onClearBook,
}) => {
  const [hoveredPrereqId, setHoveredPrereqId] = useState<string | null>(null);

  const equippableSpells = useMemo(
    () =>
      book.spells
        .filter((s) => s.tier !== 'familiar')
        .sort((a, b) => Number(a.tier) - Number(b.tier)),
    [book]
  );

  const familiarSpells = useMemo(
    () => book.spells.filter((s) => s.tier === 'familiar'),
    [book]
  );

  const wheelSpells = showFamiliarSpells ? familiarSpells : equippableSpells;
  const equippedInBook = getEquippableCountForBook(book.id, loadoutIds, spellById);
  const lowerTierInBook = getLowerTierCountForBook(book.id, loadoutIds, spellById);
  const activeDetailSpell = hoveredSpell ?? (infoMode === 'spell' ? pinnedSpell : null);

  return (
    <section
      className="ring-column"
      aria-label={`${book.name} Selector Wheel`}
      onContextMenu={(e) => {
        e.preventDefault();
        onToggleFamiliarView();
      }}
    >
      <div className="ring-container">
        <div className="ring-guide-circle" />

        {/* Center Hub: Active Spellbook Icon (or Familiar) perched on Open Tome */}
        <div className="ring-center-hub-book">
          <OpenBookPedestal accentColor={book.accentColor}>
            {showFamiliarSpells ? (
              <FamiliarSprite book={book} size={58} />
            ) : (
              <BookMedallion book={book} size={58} />
            )}
          </OpenBookPedestal>
        </div>

        {/* Empty-familiar-spells helper if book has passive familiar only (e.g. Wilds/Druidism) */}
        {showFamiliarSpells && wheelSpells.length === 0 && (
          <div className="familiar-empty-ring-note">
            <span>{book.familiar.name} grants passive upgrades only (no standalone familiar spell).</span>
          </div>
        )}

        {/* Circular Book Spells */}
        {wheelSpells.map((spell, index) => {
          const total = Math.max(1, wheelSpells.length);
          const angleRad = (index / total) * 2 * Math.PI - Math.PI / 2;
          const x = Math.round(Math.cos(angleRad) * WHEEL_RADIUS);
          const y = Math.round(Math.sin(angleRad) * WHEEL_RADIUS);
          const wrapStyle: React.CSSProperties = {
            transform: `translate(${x}px, ${y}px)`,
          };

          const isRequired = isRequiredSpell(spell.id);
          const isEquipped = loadoutIds.includes(spell.id);
          const isFamiliarOnly = spell.tier === 'familiar';
          const prereqMet = isPrerequisiteMet(spell, loadoutIds);
          const isLevel2Locked = !isFamiliarOnly && spell.tier === 2 && !prereqMet;
          const isLevel3Locked =
            !isFamiliarOnly &&
            spell.tier === 3 &&
            !isEquipped &&
            !isLevel3Unlocked(spell, loadoutIds, spellById, minLowerTierForLv3);
          const isLocked = isLevel2Locked || isLevel3Locked;
          const undercharged =
            isEquipped &&
            isLevel3Undercharged(spell, loadoutIds, spellById, minLowerTierForLv3);
          const isPrereqHighlight = hoveredPrereqId === spell.id;
          const isInspected = activeDetailSpell?.id === spell.id;
          const prereqName = spell.prerequisiteId
            ? spellById.get(spell.prerequisiteId)?.name
            : null;

          const classes = ['ring-slot'];
          if (isLocked) classes.push('is-locked');
          else if (spell.tier === 3) classes.push('is-tier3');
          else classes.push('is-available');

          if (isRequired) classes.push('is-required');
          else if (isEquipped) classes.push('is-equipped');
          if (undercharged) classes.push('is-warning');
          if (isPrereqHighlight) classes.push('is-prereq-highlight');
          if (isInspected) classes.push('is-inspected');

          return (
            <div key={spell.id} className="ring-slot-wrapper" style={wrapStyle}>
              <button
                type="button"
                className={classes.join(' ')}
                aria-disabled={isLocked || isFamiliarOnly}
                aria-label={`${spell.name} (${
                  isRequired
                    ? 'Required in Slot 1'
                    : spell.tier === 'familiar'
                      ? 'Familiar'
                      : `Level ${spell.tier}`
                })`}
                onMouseEnter={() => {
                  onHoverSpell(spell);
                  if (spell.prerequisiteId) {
                    setHoveredPrereqId(spell.prerequisiteId);
                  }
                }}
                onMouseLeave={() => {
                  onHoverSpell(null);
                  setHoveredPrereqId(null);
                }}
                onFocus={() => onHoverSpell(spell)}
                onBlur={() => onHoverSpell(null)}
                onClick={() => {
                  onPinSpell(spell);
                  onToggleSpell(spell);
                }}
              >
                <SpellSigilIcon spell={spell} accentColor={book.accentColor} size={35} />

                {(isRequired || spell.tier === 3 || spell.tier === 'familiar') && (
                  <span className={`ring-slot-tier-pill ${isRequired ? 'req' : ''}`}>
                    {isRequired
                      ? 'REQ'
                      : spell.tier === 'familiar'
                        ? `F${spell.familiarLevelRequired ?? 1}`
                        : 'III'}
                  </span>
                )}

                {isEquipped && !undercharged && (
                  <span className="ring-slot-badge is-equipped" title="Equipped in your Spellbook">
                    <Check size={10} strokeWidth={3} />
                  </span>
                )}
                {undercharged && (
                  <span
                    className="ring-slot-badge is-warn"
                    title={`Needs ${minLowerTierForLv3}+ lower-tier spells from this book`}
                  >
                    <AlertTriangle size={10} />
                  </span>
                )}
                {isLocked && (
                  <span
                    className="ring-slot-badge is-lock"
                    title={
                      isLevel3Locked
                        ? `Requires ${minLowerTierForLv3} Lv 1/2 ${book.shortName} spells (${lowerTierInBook}/${minLowerTierForLv3})`
                        : `Requires ${prereqName ?? 'Level 1 pair'}`
                    }
                  >
                    <Lock size={9} />
                  </span>
                )}
              </button>

              <div className="ring-slot-tooltip" role="tooltip">
                <div style={{ fontWeight: 700, fontSize: '0.79rem', color: '#ffd447' }}>
                  {spell.name}
                </div>
                <div style={{ fontSize: '0.69rem', color: '#cfd6e6', marginTop: 1 }}>
                  {spell.tier === 'familiar'
                    ? `Familiar Lv ${spell.familiarLevelRequired ?? 1}`
                    : `Level ${spell.tier}`}{' '}
                  · {spell.spellType}
                </div>
                <div
                  style={{
                    fontSize: '0.67rem',
                    color: isLocked
                      ? '#fca5a5'
                      : undercharged
                        ? '#fcd34d'
                        : '#74c6ff',
                    marginTop: 3,
                  }}
                >
                  {isLevel3Locked
                    ? `🔒 Requires ${minLowerTierForLv3} Lv 1/2 ${book.shortName} spells (${lowerTierInBook}/${minLowerTierForLv3})`
                    : isLevel2Locked && prereqName
                      ? `🔒 Requires ${prereqName} (Lv 1)`
                      : isRequired
                        ? 'Required in Slot 1 (cannot be removed)'
                        : isFamiliarOnly
                          ? 'Earned in-match via Familiar'
                          : isEquipped
                            ? 'Click to remove from Spellbook'
                            : 'Click to add to Spellbook'}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="ring-status-readout">
        <div
          className="ring-status-title"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <WandsBundleIcon size={20} />
          {showFamiliarSpells
            ? `${book.familiar.name} Familiar Spells`
            : `${book.shortName} · ${equippedInBook} / ${equippableSpells.length} Equipped`}
        </div>
        <div className="ring-status-sub">
          {showFamiliarSpells
            ? 'Right-click wheel to return to standard spells'
            : 'Click any unlocked spell on the wheel to add to your Spellbook'}
        </div>
      </div>

      <div className="ring-action-row">
        <button
          type="button"
          className="game-btn game-btn-sm"
          onClick={() => onEquipFullBook(book)}
          disabled={equippedInBook === equippableSpells.length}
        >
          <Plus size={13} />
          Equip {book.shortName} ({equippedInBook}/{equippableSpells.length})
        </button>
        {(book.id === 'arcane' ? equippedInBook > 1 : equippedInBook > 0) && (
          <button
            type="button"
            className="game-btn game-btn-sm game-btn-danger"
            onClick={() => onClearBook(book.id)}
          >
            <Trash size={13} />
            Clear {book.shortName}
          </button>
        )}
      </div>
    </section>
  );
};
