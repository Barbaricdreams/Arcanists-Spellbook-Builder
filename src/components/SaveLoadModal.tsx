import React, { useState } from 'react';
import { BookmarkPlus, FolderOpen, Link2, Sparkles, Trash2, X } from 'lucide-react';
import type { SavedBuild } from '../types/spells';

interface SaveLoadModalProps {
  isOpen: boolean;
  loadoutCount: number;
  savedBuilds: SavedBuild[];
  presets: SavedBuild[];
  onClose: () => void;
  onSaveBuild: (name: string) => void;
  onLoadBuild: (build: SavedBuild) => void;
  onDeleteBuild: (id: string) => void;
  onCopyShareLink: () => void;
}

export const SaveLoadModal: React.FC<SaveLoadModalProps> = ({
  isOpen,
  loadoutCount,
  savedBuilds,
  presets,
  onClose,
  onSaveBuild,
  onLoadBuild,
  onDeleteBuild,
  onCopyShareLink,
}) => {
  const [buildName, setBuildName] = useState('');

  if (!isOpen) return null;

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (loadoutCount === 0) return;
    onSaveBuild(buildName);
    setBuildName('');
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Save or Load Build">
      <div className="modal-card">
        <div className="modal-header">
          <h3 className="modal-title">Save &amp; Load Grimoire Builds</h3>
          <button type="button" className="game-btn game-btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSaveSubmit} className="input-row">
          <input
            type="text"
            className="text-input"
            placeholder="Name your build (e.g. Flame Gate Rush)..."
            value={buildName}
            onChange={(e) => setBuildName(e.target.value)}
            maxLength={48}
          />
          <button
            type="submit"
            className="game-btn"
            disabled={loadoutCount === 0}
            title={loadoutCount === 0 ? 'Equip at least 1 spell before saving' : 'Save build'}
          >
            <BookmarkPlus size={15} />
            Save ({loadoutCount})
          </button>
          <button
            type="button"
            className="game-btn"
            onClick={onCopyShareLink}
            disabled={loadoutCount === 0}
            title="Copy a shareable URL for friends"
          >
            <Link2 size={15} />
            Share
          </button>
        </form>

        <div>
          <h4
            style={{
              margin: '0 0 8px',
              fontSize: '0.84rem',
              color: 'var(--text-secondary)',
            }}
          >
            Your Saved Builds (localStorage)
          </h4>
          {savedBuilds.length === 0 ? (
            <div
              style={{
                padding: '12px',
                borderRadius: 10,
                background: 'rgba(9, 13, 24, 0.7)',
                border: '1px dashed rgba(255,255,255,0.12)',
                fontSize: '0.78rem',
                color: 'var(--text-muted)',
              }}
            >
              No saved builds yet. Equip spells and click Save above to store a build locally.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {savedBuilds.map((build) => (
                <div key={build.id} className="saved-build-row">
                  <div>
                    <div className="saved-build-name">{build.name}</div>
                    <div className="saved-build-meta">
                      {build.spellIds.length} spells · Saved {build.updatedAt}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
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
              ))}
            </div>
          )}
        </div>

        <div>
          <h4
            style={{
              margin: '4px 0 8px',
              fontSize: '0.84rem',
              color: 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Sparkles size={14} color="#f4d678" />
            Starter Arcanist Presets
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {presets.map((preset) => (
              <div key={preset.id} className="saved-build-row">
                <div>
                  <div className="saved-build-name">{preset.name}</div>
                  <div className="saved-build-meta">{preset.spellIds.length} spells · Preset</div>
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
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
