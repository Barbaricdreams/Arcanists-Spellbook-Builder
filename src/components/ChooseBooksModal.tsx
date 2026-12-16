import React, { useMemo, useState } from 'react';
import { BookOpen, Dices, Play, X } from 'lucide-react';
import type { Spell, Spellbook } from '../types/spells';
import type { LobbyPlayerSlot, MatchSettings } from '../types/match';
import { MAX_LOADOUT, ORIGINAL_BOOK_IDS, sanitizeLoadout } from '../engine/matchRules';

interface ChooseBooksModalProps {
  slots: LobbyPlayerSlot[];
  settings: MatchSettings;
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  onConfirm: (updatedSlots: LobbyPlayerSlot[]) => void;
  onCancel: () => void;
}

interface BookPick {
  primaryId: string;
  secondaryId: string;
}

function buildDraftLoadout(
  primaryId: string,
  secondaryId: string,
  spellById: Map<string, Spell>,
  bookById: Map<string, Spellbook>,
  settings: MatchSettings
): string[] {
  const primary = bookById.get(primaryId);
  const secondary = secondaryId && secondaryId !== primaryId ? bookById.get(secondaryId) : undefined;
  const raw: string[] = ['arcane-gate'];
  for (const b of [primary, secondary]) {
    if (!b) continue;
    for (const s of b.spells) {
      if (s.tier === 'familiar' || s.id === 'arcane-gate') continue;
      if (!raw.includes(s.id)) raw.push(s.id);
    }
  }
  return sanitizeLoadout(raw, spellById, settings).slice(0, MAX_LOADOUT);
}

export const ChooseBooksModal: React.FC<ChooseBooksModalProps> = ({
  slots,
  settings,
  spellById,
  bookById,
  onConfirm,
  onCancel,
}) => {
  const allowedBooks = useMemo(() => {
    return [...bookById.values()].filter((b) => {
      if (settings.bannedBookIds.includes(b.id)) return false;
      if (settings.originalSpellsOnly && !ORIGINAL_BOOK_IDS.includes(b.id)) return false;
      return true;
    });
  }, [bookById, settings.bannedBookIds, settings.originalSpellsOnly]);

  const [picks, setPicks] = useState<Record<string, BookPick>>(() => {
    const init: Record<string, BookPick> = {};
    slots.forEach((slot, idx) => {
      const primary = allowedBooks[idx % Math.max(1, allowedBooks.length)]?.id ?? 'flame';
      const secondary =
        allowedBooks[(idx + 1) % Math.max(1, allowedBooks.length)]?.id ?? '';
      init[slot.id] = { primaryId: primary, secondaryId: secondary === primary ? '' : secondary };
    });
    return init;
  });

  const handleRandomize = () => {
    if (allowedBooks.length === 0) return;
    const next: Record<string, BookPick> = {};
    slots.forEach((slot, idx) => {
      const pIdx = Math.floor(Math.random() * allowedBooks.length);
      const sIdx = (pIdx + 1 + (idx % Math.max(1, allowedBooks.length - 1))) % allowedBooks.length;
      const p = allowedBooks[pIdx].id;
      const s = allowedBooks[sIdx].id;
      next[slot.id] = { primaryId: p, secondaryId: s === p ? '' : s };
    });
    setPicks(next);
  };

  const handleConfirm = () => {
    const updated = slots.map((slot) => {
      const p = picks[slot.id];
      if (!p) return slot;
      return {
        ...slot,
        spellIds: buildDraftLoadout(p.primaryId, p.secondaryId, spellById, bookById, settings),
      };
    });
    onConfirm(updated);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Choose Books Draft">
      <div className="modal-card modal-card-wide" style={{ maxHeight: '84vh', overflow: 'auto' }}>
        <div className="grimoire-col-header">
          <h2 className="grimoire-col-title" style={{ margin: 0 }}>
            <BookOpen size={16} />
            Choose Books Draft
          </h2>
          <button type="button" className="game-btn game-btn-sm" onClick={onCancel}>
            <X size={14} />
            Cancel
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          Select a Primary and optional Secondary spellbook for each Arcanist.{' '}
          <code>Arcane Gate</code> stays locked in Slot 1, and bans/auto-includes are applied automatically.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {slots.map((slot) => {
            const pick = picks[slot.id] ?? { primaryId: allowedBooks[0]?.id ?? 'flame', secondaryId: '' };
            const previewIds = buildDraftLoadout(
              pick.primaryId,
              pick.secondaryId,
              spellById,
              bookById,
              settings
            );
            return (
              <div key={slot.id} className="setup-player-card" style={{ gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.84rem', color: slot.color }}>
                    {slot.name} ({slot.controller.toUpperCase()})
                  </span>
                  <span className="game-badge">{previewIds.length}/16 Spells</span>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <label className="opt-inline-label">
                    Primary:
                    <select
                      className="game-select-sm"
                      value={pick.primaryId}
                      onChange={(e) =>
                        setPicks((prev) => ({
                          ...prev,
                          [slot.id]: { ...pick, primaryId: e.target.value },
                        }))
                      }
                    >
                      {allowedBooks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.shortName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="opt-inline-label">
                    Secondary:
                    <select
                      className="game-select-sm"
                      value={pick.secondaryId}
                      onChange={(e) =>
                        setPicks((prev) => ({
                          ...prev,
                          [slot.id]: { ...pick, secondaryId: e.target.value },
                        }))
                      }
                    >
                      <option value="">None (Pure Book)</option>
                      {allowedBooks
                        .filter((b) => b.id !== pick.primaryId)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.shortName}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 4 }}>
          <button type="button" className="game-btn game-btn-sm" onClick={handleRandomize}>
            <Dices size={14} />
            Quick Randomize
          </button>
          <button
            type="button"
            className="lobby-cta-btn cta-online"
            style={{ padding: '8px 18px', fontSize: '0.84rem' }}
            onClick={handleConfirm}
          >
            <Play size={14} />
            Confirm Draft &amp; Launch
          </button>
        </div>
      </div>
    </div>
  );
};
