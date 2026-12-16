import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Compass,
  FolderOpen,
  Link2,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PresetBuild,
  PresetPlaystyle,
  SavedBuild,
  Spell,
  Spellbook,
} from '../types/spells';
import { PRESET_PLAYSTYLES } from '../utils/storage';
import { BookMedallion, SpellSigilIcon } from './Icons';

interface SaveLoadModalProps {
  isOpen: boolean;
  currentLoadoutIds: string[];
  savedBuilds: SavedBuild[];
  presets: PresetBuild[];
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  onClose: () => void;
  onSaveBuild: (name: string) => void;
  onLoadBuild: (build: SavedBuild) => void;
  onDeleteBuild: (id: string) => void;
  onCopyShareLink: () => void;
}

export const SaveLoadModal: React.FC<SaveLoadModalProps> = ({
  isOpen,
  currentLoadoutIds,
  savedBuilds,
  presets,
  spellById,
  bookById,
  onClose,
  onSaveBuild,
  onLoadBuild,
  onDeleteBuild,
  onCopyShareLink,
}) => {
  const [buildName, setBuildName] = useState('');
  const [selectedPlaystyle, setSelectedPlaystyle] = useState<'ALL' | PresetPlaystyle>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const playstyleCounts = useMemo(() => {
    const map = new Map<PresetPlaystyle, number>();
    for (const style of PRESET_PLAYSTYLES) map.set(style, 0);
    for (const p of presets) {
      map.set(p.playstyle, (map.get(p.playstyle) ?? 0) + 1);
    }
    return map;
  }, [presets]);

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return presets.filter((preset) => {
      if (selectedPlaystyle !== 'ALL' && preset.playstyle !== selectedPlaystyle) {
        return false;
      }
      if (!q) return true;
      const book = bookById.get(preset.primaryBookId);
      const haystack = [
        preset.name,
        preset.playstyle,
        preset.difficulty,
        preset.summary,
        preset.keyCombo,
        book?.name ?? '',
        book?.familiar.name ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [presets, selectedPlaystyle, searchQuery, bookById]);

  if (!isOpen) return null;

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentLoadoutIds.length === 0) return;
    onSaveBuild(buildName);
    setBuildName('');
  };

  const renderMiniSpellStrip = (ids: string[]) => (
    <div className="mini-spell-strip">
      {ids.map((id, idx) => {
        const spell = spellById.get(id);
        if (!spell) return null;
        const book = bookById.get(spell.bookId);
        return (
          <span key={`${id}-${idx}`} className="mini-spell-chip" title={spell.name}>
            <SpellSigilIcon
              spell={spell}
              accentColor={book?.accentColor ?? '#8b5cf6'}
              size={18}
            />
          </span>
        );
      })}
    </div>
  );

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Save or Load Build">
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <div>
            <h3 className="modal-title">Grimoire Build Library &amp; Presets</h3>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 2 }}>
              Save your custom 16-spell builds locally, copy share links for friends, or load
              curated Meta &amp; Hybrid playstyles on the right.
            </div>
          </div>
          <button type="button" className="game-btn game-btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={15} />
            Close
          </button>
        </div>

        <div className="grimoire-modal-columns">
          {/* Left Column: Current Loadout + Save/Share + Your Saved Builds */}
          <section className="grimoire-col" aria-label="Your Saved Builds">
            <div className="grimoire-col-header">
              <h4 className="grimoire-col-title">
                <BookmarkPlus size={15} />
                Your Saved Builds ({savedBuilds.length})
              </h4>
              <span className="game-badge gold">Current: {currentLoadoutIds.length}/16</span>
            </div>

            <div className="active-loadout-preview">
              <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                {currentLoadoutIds.length > 0
                  ? 'Active Spellbook Loadout:'
                  : 'Your Spellbook is empty—load a preset or pick spells on the wheel.'}
              </div>
              {currentLoadoutIds.length > 0 && renderMiniSpellStrip(currentLoadoutIds)}
            </div>

            <form onSubmit={handleSaveSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <input
                type="text"
                className="text-input"
                placeholder="Name your build (e.g. Flame Gate Rush)..."
                value={buildName}
                onChange={(e) => setBuildName(e.target.value)}
                maxLength={48}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="submit"
                  className="game-btn game-btn-sm"
                  style={{ flex: 1 }}
                  disabled={currentLoadoutIds.length === 0}
                >
                  <BookmarkPlus size={14} />
                  Save ({currentLoadoutIds.length})
                </button>
                <button
                  type="button"
                  className="game-btn game-btn-sm"
                  style={{ flex: 1 }}
                  onClick={onCopyShareLink}
                  disabled={currentLoadoutIds.length === 0}
                >
                  <Link2 size={14} />
                  Copy Share URL
                </button>
              </div>
            </form>

            <div className="grimoire-scroll-area">
              {savedBuilds.length === 0 ? (
                <div
                  style={{
                    padding: '14px',
                    borderRadius: 3,
                    background: '#11131e',
                    border: '1px dashed #3f4766',
                    fontSize: '0.77rem',
                    lineHeight: 1.45,
                    color: 'var(--text-muted)',
                  }}
                >
                  No personal builds saved in <code>localStorage</code> yet. Equip spells, give
                  your build a name above, and click <strong>Save</strong>.
                </div>
              ) : (
                savedBuilds.map((build) => (
                  <div
                    key={build.id}
                    className="saved-build-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', gap: 7 }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className="saved-build-name">{build.name}</div>
                        <div className="saved-build-meta">
                          {build.spellIds.length} spells · Saved {build.updatedAt}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="game-btn game-btn-sm"
                          onClick={() => onLoadBuild(build)}
                        >
                          <FolderOpen size={13} />
                          Load
                        </button>
                        <button
                          type="button"
                          className="game-btn game-btn-sm game-btn-danger"
                          onClick={() => onDeleteBuild(build.id)}
                          aria-label={`Delete ${build.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    {renderMiniSpellStrip(build.spellIds)}
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Right Column: Expanded Curated Presets Library with Playstyle Dropdown */}
          <section className="grimoire-col" aria-label="Curated Arcanists Presets Library">
            <div className="grimoire-col-header">
              <h4 className="grimoire-col-title">
                <Sparkles size={15} />
                Curated Playstyle &amp; Meta Presets ({filteredPresets.length} / {presets.length})
              </h4>

              <div className="presets-filter-bar">
                <label
                  htmlFor="playstyle-filter"
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <Compass size={14} color="#74c6ff" />
                  Playstyle:
                </label>
                <select
                  id="playstyle-filter"
                  className="game-select"
                  value={selectedPlaystyle}
                  onChange={(e) =>
                    setSelectedPlaystyle(e.target.value as 'ALL' | PresetPlaystyle)
                  }
                >
                  <option value="ALL">All Playstyles ({presets.length})</option>
                  {PRESET_PLAYSTYLES.map((style) => (
                    <option key={style} value={style}>
                      {style} ({playstyleCounts.get(style) ?? 0})
                    </option>
                  ))}
                </select>

                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Search
                    size={13}
                    color="#939eb8"
                    style={{ position: 'absolute', left: 9, pointerEvents: 'none' }}
                  />
                  <input
                    type="text"
                    className="text-input"
                    style={{ paddingLeft: 28, width: 215, fontSize: '0.78rem', paddingBlock: 7 }}
                    placeholder="Search book, familiar, combo..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="grimoire-scroll-area">
              {filteredPresets.length === 0 ? (
                <div
                  style={{
                    padding: '24px',
                    textAlign: 'center',
                    color: 'var(--text-muted)',
                    fontSize: '0.84rem',
                  }}
                >
                  No presets match that playstyle/search filter. Try switching to{' '}
                  <strong>All Playstyles</strong>.
                </div>
              ) : (
                <div className="presets-grid">
                  {filteredPresets.map((preset) => {
                    const primaryBook = bookById.get(preset.primaryBookId);
                    return (
                      <article key={preset.id} className="preset-card">
                        <div className="preset-card-top">
                          <div className="preset-card-id">
                            {primaryBook && <BookMedallion book={primaryBook} size={36} />}
                            <div style={{ minWidth: 0 }}>
                              <h5 className="preset-card-title">{preset.name}</h5>
                              <div className="preset-badges-row">
                                <span className="game-badge gold">{preset.playstyle}</span>
                                <span className="game-badge">{preset.difficulty}</span>
                                <span
                                  className={`game-badge ${
                                    preset.isFullBook ? 'success' : ''
                                  }`}
                                >
                                  {preset.isFullBook && primaryBook
                                    ? `★ ${primaryBook.familiar.name} Familiar`
                                    : 'Hybrid Mix'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            className="game-btn game-btn-sm"
                            onClick={() => onLoadBuild(preset)}
                          >
                            <FolderOpen size={13} />
                            Load
                          </button>
                        </div>

                        <p className="preset-summary">{preset.summary}</p>

                        <div className="preset-combo">
                          <strong>Key Combo:</strong> {preset.keyCombo}
                        </div>

                        {renderMiniSpellStrip(preset.spellIds)}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
