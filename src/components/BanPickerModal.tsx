import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { Spell, Spellbook } from '../types/spells';
import type { MatchSettings } from '../types/match';

interface BanPickerModalProps {
  settings: MatchSettings;
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  readOnly?: boolean;
  onChange: (next: MatchSettings) => void;
  onClose: () => void;
}

type Tab = 'bans' | 'auto';

const toggleIn = (list: string[], id: string): string[] =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

export const BanPickerModal: React.FC<BanPickerModalProps> = ({
  settings,
  spellById,
  bookById,
  readOnly = false,
  onChange,
  onClose,
}) => {
  const [tab, setTab] = useState<Tab>('bans');
  const [query, setQuery] = useState('');

  const books = useMemo(() => [...bookById.values()], [bookById]);

  const spells = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...spellById.values()]
      .filter((s) => s.tier !== 'familiar' && s.id !== 'arcane-gate')
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.bookId.includes(q));
  }, [spellById, query]);

  const handleClearTab = () => {
    if (readOnly) return;
    if (tab === 'bans') {
      onChange({ ...settings, bannedBookIds: [], bannedSpellIds: [] });
    } else {
      onChange({ ...settings, autoIncludeSpellIds: [] });
    }
  };

  const handleToggleSpell = (spellId: string) => {
    if (readOnly) return;
    if (tab === 'bans') {
      const nextBans = toggleIn(settings.bannedSpellIds, spellId);
      const nextAuto = nextBans.includes(spellId)
        ? settings.autoIncludeSpellIds.filter((id) => id !== spellId)
        : settings.autoIncludeSpellIds;
      onChange({ ...settings, bannedSpellIds: nextBans, autoIncludeSpellIds: nextAuto });
    } else {
      const nextAuto = toggleIn(settings.autoIncludeSpellIds, spellId);
      const nextBans = nextAuto.includes(spellId)
        ? settings.bannedSpellIds.filter((id) => id !== spellId)
        : settings.bannedSpellIds;
      onChange({ ...settings, autoIncludeSpellIds: nextAuto, bannedSpellIds: nextBans });
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-card modal-card-wide"
        style={{ maxHeight: '84vh', overflow: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grimoire-col-header">
          <h2 className="grimoire-col-title" style={{ margin: 0 }}>
            {tab === 'bans' ? 'Bans (Books & Spells)' : 'Auto-Include Spells'}
          </h2>
          <button type="button" className="game-btn game-btn-sm" onClick={onClose} aria-label="Close">
            <X size={14} />
            Close
          </button>
        </div>

        <div className="option-row-controls" style={{ margin: '4px 0', alignItems: 'center' }}>
          <button
            type="button"
            className={`opt-chip ${tab === 'bans' ? 'is-selected' : ''}`}
            onClick={() => setTab('bans')}
          >
            Bans ({settings.bannedBookIds.length} books · {settings.bannedSpellIds.length} spells)
          </button>
          <button
            type="button"
            className={`opt-chip ${tab === 'auto' ? 'is-selected' : ''}`}
            onClick={() => setTab('auto')}
          >
            Auto-Include ({settings.autoIncludeSpellIds.length})
          </button>
          <button
            type="button"
            className="game-btn game-btn-sm game-btn-danger"
            disabled={readOnly}
            onClick={handleClearTab}
          >
            Clear All
          </button>
          <input
            className="text-input"
            placeholder="Search spells or books…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ marginLeft: 'auto', width: 220, paddingBlock: 5, fontSize: '0.78rem' }}
          />
        </div>

        {tab === 'bans' && (
          <>
            <div style={{ fontSize: '0.78rem', marginBottom: 4, color: 'var(--text-secondary)' }}>
              Banned books
            </div>
            <div className="option-row-controls" style={{ flexWrap: 'wrap' }}>
              {books.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.bannedBookIds.includes(b.id) ? 'is-selected' : ''}`}
                  onClick={() =>
                    onChange({ ...settings, bannedBookIds: toggleIn(settings.bannedBookIds, b.id) })
                  }
                >
                  {b.shortName}
                </button>
              ))}
            </div>
          </>
        )}

        <div style={{ fontSize: '0.78rem', margin: '8px 0 4px', color: 'var(--text-secondary)' }}>
          {tab === 'bans' ? 'Banned spells' : 'Forced into every loadout (Arcane Gate remains Slot 1)'}
        </div>
        <div className="option-row-controls" style={{ flexWrap: 'wrap', gap: 5 }}>
          {spells.map((s) => {
            const list = tab === 'bans' ? settings.bannedSpellIds : settings.autoIncludeSpellIds;
            return (
              <button
                key={s.id}
                type="button"
                disabled={readOnly}
                className={`opt-chip ${list.includes(s.id) ? 'is-selected' : ''}`}
                style={{ fontSize: '0.7rem' }}
                onClick={() => handleToggleSpell(s.id)}
              >
                {s.name}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
