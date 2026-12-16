import React from 'react';
import { AlertTriangle, Info, Sparkles } from 'lucide-react';
import type { BookDistribution, Spell, Spellbook } from '../types/spells';
import {
  getEquippableCountForBook,
  getLowerTierCountForBook,
  isLevel3Undercharged,
  isPrerequisiteMet,
  isRequiredSpell,
} from '../utils/rules';
import {
  FamiliarSprite,
  LockedFamiliarEmblem,
  SpellSigilIcon,
} from './Icons';

interface PlayerSpellbookPanelProps {
  activeBook: Spellbook;
  loadoutIds: string[];
  maxSlots: number;
  minLowerTierForLv3: number;
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  unlockedFamiliarBook: BookDistribution | null;
  hoveredSpell: Spell | null;
  pinnedSpell: Spell | null;
  infoMode: 'book' | 'spell';
  showFamiliarSpells: boolean;
  onToggleFamiliarView: () => void;
  onHoverSpell: (spell: Spell | null) => void;
  onPinSpell: (spell: Spell) => void;
  onShowBookInfo: () => void;
  onRemoveSlot: (spellId: string) => void;
  onClearAll: () => void;
}

export const PlayerSpellbookPanel: React.FC<PlayerSpellbookPanelProps> = ({
  activeBook,
  loadoutIds,
  maxSlots,
  minLowerTierForLv3,
  spellById,
  bookById,
  unlockedFamiliarBook,
  hoveredSpell,
  pinnedSpell,
  infoMode,
  showFamiliarSpells,
  onToggleFamiliarView,
  onHoverSpell,
  onPinSpell,
  onShowBookInfo,
  onRemoveSlot,
  onClearAll,
}) => {
  const slots = Array.from({ length: maxSlots }, (_, idx) => {
    const id = loadoutIds[idx];
    return id ? spellById.get(id) ?? null : null;
  });

  const equippableInActiveBook = activeBook.spells.filter(
    (s) => s.tier !== 'familiar'
  ).length;
  const equippedInActiveBook = getEquippableCountForBook(
    activeBook.id,
    loadoutIds,
    spellById
  );
  const activeFamiliarUnlocked =
    equippableInActiveBook > 0 && equippedInActiveBook >= equippableInActiveBook;
  const familiarPct =
    equippableInActiveBook > 0
      ? Math.min(100, Math.round((equippedInActiveBook / equippableInActiveBook) * 100))
      : 0;

  const activeDetailSpell = hoveredSpell ?? (infoMode === 'spell' ? pinnedSpell : null);
  const detailBook = activeDetailSpell
    ? bookById.get(activeDetailSpell.bookId) ?? activeBook
    : activeBook;
  const detailPrereq = activeDetailSpell?.prerequisiteId
    ? spellById.get(activeDetailSpell.prerequisiteId)
    : null;
  const detailEquipped = activeDetailSpell
    ? loadoutIds.includes(activeDetailSpell.id)
    : false;
  const detailUndercharged = activeDetailSpell
    ? isLevel3Undercharged(
        activeDetailSpell,
        loadoutIds,
        spellById,
        minLowerTierForLv3
      )
    : false;
  const detailLowerCount = activeDetailSpell
    ? getLowerTierCountForBook(activeDetailSpell.bookId, loadoutIds, spellById)
    : 0;

  return (
    <section
      className="inspector-column"
      aria-label="Player 16-Slot Spellbook and Inspector"
      onContextMenu={(e) => {
        e.preventDefault();
        onToggleFamiliarView();
      }}
    >
      {/* Top 2x8 Player Spellbook Grid */}
      <div className="spell-grid-shell">
        <div className="spell-grid-toolbar">
          <div className="tier-legend">
            <span>
              <strong style={{ color: '#fff' }}>Your Spellbook:</strong>{' '}
              <strong style={{ color: 'var(--flame-gold)' }}>
                {loadoutIds.length} / {maxSlots}
              </strong>{' '}
              slots (click a slot to remove)
            </span>
          </div>
          <button
            type="button"
            className="sky-link-btn"
            onClick={onToggleFamiliarView}
          >
            {showFamiliarSpells
              ? '← Show Standard Book Spells on Wheel'
              : `View ${activeBook.shortName} Familiar Spells (${
                  activeBook.spells.filter((s) => s.tier === 'familiar').length
                })`}
          </button>
        </div>

        <div className="player-spellbook-row">
          {/* Authentic [X] Clear All and [i] Book Info Buttons */}
          <div className="grid-controls-col">
            <button
              type="button"
              className="grid-ctrl-btn is-clear"
              onClick={onClearAll}
              disabled={loadoutIds.length <= 1}
              title={
                loadoutIds.length <= 1
                  ? 'Arcane Gate is locked in Slot 1'
                  : 'Clear all optional spells (keeps Arcane Gate in Slot 1)'
              }
              aria-label="Clear optional spells"
            >
              ✕
            </button>
            <button
              type="button"
              className={`grid-ctrl-btn ${!activeDetailSpell ? 'is-active' : ''}`}
              onClick={() => {
                onHoverSpell(null);
                onShowBookInfo();
              }}
              title="Show active Spellbook & Familiar Overview"
              aria-label="Show Book Overview"
            >
              <Info size={20} />
            </button>
          </div>

          {/* 2 Rows x 8 Columns = 16 Player Spellbook Slots */}
          <div className="player-spellbook-matrix" aria-label="16-Slot Player Spellbook">
            {slots.map((spell, idx) => {
              if (!spell) {
                return (
                  <div
                    key={`player-empty-${idx}`}
                    className="player-slot-empty"
                    title={`Spellbook Slot ${idx + 1} (Empty)`}
                    aria-label={`Empty spellbook slot ${idx + 1}`}
                  />
                );
              }

              const spellBook = bookById.get(spell.bookId) ?? activeBook;
              const isRequired = isRequiredSpell(spell.id);
              const undercharged = isLevel3Undercharged(
                spell,
                loadoutIds,
                spellById,
                minLowerTierForLv3
              );
              const isInspected = activeDetailSpell?.id === spell.id;

              return (
                <button
                  key={spell.id}
                  type="button"
                  className={`spell-square-btn ${
                    isRequired ? 'is-required' : 'is-equipped'
                  } ${undercharged ? 'is-undercharged' : ''} ${
                    isInspected ? 'is-inspected' : ''
                  }`}
                  title={
                    isRequired
                      ? `${spell.name} (Required — Locked in Slot 1)`
                      : `${spell.name} (${spellBook.shortName}) — Click to remove`
                  }
                  aria-label={
                    isRequired
                      ? `${spell.name} (Required in Slot 1)`
                      : `Remove ${spell.name} from slot ${idx + 1}`
                  }
                  onMouseEnter={() => onHoverSpell(spell)}
                  onMouseLeave={() => onHoverSpell(null)}
                  onFocus={() => onHoverSpell(spell)}
                  onBlur={() => onHoverSpell(null)}
                  onClick={() => {
                    onPinSpell(spell);
                    onRemoveSlot(spell.id);
                  }}
                >
                  <SpellSigilIcon
                    spell={spell}
                    accentColor={spellBook.accentColor}
                    size={42}
                  />
                  {isRequired && <span className="square-tier-tag req">REQ</span>}
                  {spell.tier === 3 && <span className="square-tier-tag">III</span>}
                  {undercharged && (
                    <span
                      className="square-corner-badge warn"
                      title={`Needs ${minLowerTierForLv3}+ lower-tier spells from this book`}
                    >
                      <AlertTriangle size={10} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Side Familiar Unlock Indicator (matches reference screenshot) */}
          <div
            className={`familiar-status-crest ${
              unlockedFamiliarBook ? 'is-unlocked' : ''
            }`}
            title={
              unlockedFamiliarBook
                ? `Familiar Unlocked: ${unlockedFamiliarBook.book.familiar.name} (${unlockedFamiliarBook.book.shortName})`
                : 'No Familiar Unlocked — equip all 12 spells of one book to unlock its Familiar'
            }
          >
            {unlockedFamiliarBook ? (
              <>
                <FamiliarSprite book={unlockedFamiliarBook.book} size={46} />
                <span className="familiar-crest-label">
                  ★ {unlockedFamiliarBook.book.familiar.name}
                </span>
              </>
            ) : (
              <>
                <LockedFamiliarEmblem size={44} />
                <span className="familiar-crest-label">No Familiar</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Dark Charcoal Book / Spell Description Box */}
      <div className="charcoal-info-box" aria-live="polite">
        {activeDetailSpell ? (
          <>
            <div className="spell-detail-head">
              <div className="spell-detail-id">
                <div className="spell-detail-sprite-frame">
                  <SpellSigilIcon
                    spell={activeDetailSpell}
                    accentColor={detailBook.accentColor}
                    size={40}
                  />
                </div>
                <div>
                  <h3 className="spell-detail-name">{activeDetailSpell.name}</h3>
                  <div className="spell-detail-badges">
                    <span className="game-badge gold">
                      {activeDetailSpell.tier === 'familiar'
                        ? `Familiar Lv ${activeDetailSpell.familiarLevelRequired ?? 1}`
                        : `Level ${activeDetailSpell.tier}`}
                    </span>
                    <span className="game-badge">{activeDetailSpell.spellType}</span>
                    <span className="game-badge">{detailBook.shortName}</span>
                    {detailEquipped && <span className="game-badge success">In Spellbook</span>}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={() => {
                  onHoverSpell(null);
                  onShowBookInfo();
                }}
              >
                <Info size={13} />
                Book Overview
              </button>
            </div>

            <div className="spell-stats-strip">
              <div className="spell-stat-cell">
                <div className="spell-stat-label">Damage</div>
                <div className="spell-stat-val">{activeDetailSpell.damage ?? '—'}</div>
              </div>
              <div className="spell-stat-cell">
                <div className="spell-stat-label">Healing / Utility</div>
                <div className="spell-stat-val">{activeDetailSpell.healing ?? '—'}</div>
              </div>
              <div className="spell-stat-cell">
                <div className="spell-stat-label">Charges</div>
                <div className="spell-stat-val">{activeDetailSpell.charges}</div>
              </div>
              <div className="spell-stat-cell">
                <div className="spell-stat-label">Cooldown</div>
                <div className="spell-stat-val">{activeDetailSpell.cooldown}</div>
              </div>
            </div>

            <p className="spell-detail-desc">{activeDetailSpell.description}</p>

            {isRequiredSpell(activeDetailSpell.id) && (
              <div className="spell-rule-banner">
                Required Spell: Arcane Gate is permanently locked in Slot 1 of every Arcanist
                Spellbook.
              </div>
            )}

            {detailPrereq && (
              <div
                className={`spell-rule-banner ${
                  isPrerequisiteMet(activeDetailSpell, loadoutIds) ? '' : 'is-warn'
                }`}
              >
                {isPrerequisiteMet(activeDetailSpell, loadoutIds)
                  ? `Prerequisite met: ${detailPrereq.name} is equipped.`
                  : `Locked: Equip ${detailPrereq.name} (Level 1) first to unlock ${activeDetailSpell.name}.`}
              </div>
            )}

            {activeDetailSpell.tier === 3 && (
              <div
                className={`spell-rule-banner ${
                  detailUndercharged || detailLowerCount < minLowerTierForLv3 ? 'is-warn' : ''
                }`}
              >
                {detailLowerCount >= minLowerTierForLv3
                  ? `Unlocked: ${detailLowerCount}/${minLowerTierForLv3} lower-tier ${detailBook.shortName} spells equipped (requires 5 ${detailBook.shortName} casts in-match to charge).`
                  : `Locked: Equip at least ${minLowerTierForLv3} Level 1/2 ${detailBook.shortName} spells to unlock ${activeDetailSpell.name} (${detailLowerCount}/${minLowerTierForLv3}).`}
              </div>
            )}

            {activeDetailSpell.tier === 'familiar' && (
              <div className="spell-rule-banner">
                <Sparkles size={12} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                Familiar bonus spell—earned automatically in-match at{' '}
                {detailBook.familiar.name} Level{' '}
                {activeDetailSpell.familiarLevelRequired ?? 1}.
              </div>
            )}
          </>
        ) : (
          <>
            <div className="book-info-header">
              <h3 className="book-info-title">{activeBook.name}</h3>
              <p className="book-info-theme">{activeBook.themeDescription}</p>
            </div>

            <div className="familiar-summary-row">
              <div className="familiar-portrait-box">
                <FamiliarSprite book={activeBook} size={44} />
              </div>
              <div className="familiar-text-col">
                <div className="familiar-name-line">
                  Familiar - {activeBook.familiar.name}{' '}
                  <span style={{ color: '#fca5a5', fontWeight: 600 }}>
                    (drains {activeBook.familiar.healthCostPerLevel} health per cast)
                  </span>
                </div>
                <div>{activeBook.familiar.passiveEffect}</div>
                <div className="familiar-lv5-line">
                  <strong>At Level 5:</strong> {activeBook.familiar.level5Bonus}
                </div>
              </div>
            </div>

            <div className="familiar-progress-bar-row">
              <span>
                {activeFamiliarUnlocked
                  ? `★ ${activeBook.familiar.name} Unlocked`
                  : activeBook.familiar.unlockRequirement}
              </span>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${familiarPct}%`,
                    background: activeFamiliarUnlocked
                      ? 'linear-gradient(90deg, #f59e0b, #ffd447)'
                      : `linear-gradient(90deg, ${activeBook.accentColor}, ${activeBook.secondaryColor})`,
                  }}
                />
              </div>
              <strong>
                {equippedInActiveBook}/{equippableInActiveBook}
              </strong>
            </div>

            <div className="familiar-toggle-link-row">
              <button
                type="button"
                className="sky-link-btn"
                onClick={onToggleFamiliarView}
              >
                {showFamiliarSpells
                  ? 'Click here or Right-Click to see standard book spells'
                  : "Right-Click or Click here to see this book's familiar spells"}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
};
