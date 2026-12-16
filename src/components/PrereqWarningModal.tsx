import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { Spell } from '../types/spells';

interface PrereqWarningModalProps {
  spellToRemove: Spell | null;
  dependents: Spell[];
  onCancel: () => void;
  onConfirmCascadeRemove: () => void;
}

export const PrereqWarningModal: React.FC<PrereqWarningModalProps> = ({
  spellToRemove,
  dependents,
  onCancel,
  onConfirmCascadeRemove,
}) => {
  if (!spellToRemove || dependents.length === 0) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Prerequisite Removal Warning"
    >
      <div className="modal-card" style={{ maxWidth: 450 }}>
        <div className="modal-header">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={18} color="#f59e0b" />
            Spell Prerequisite Warning
          </h3>
          <button type="button" className="game-btn game-btn-sm" onClick={onCancel} aria-label="Cancel">
            <X size={15} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>{spellToRemove.name}</strong> (Level{' '}
          {spellToRemove.tier}) is required by the following equipped spell
          {dependents.length > 1 ? 's' : ''}:
        </p>

        <div className="tag-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {dependents.map((dep) => (
            <span key={dep.id} className="game-badge warn">
              {dep.name} (Level {dep.tier})
            </span>
          ))}
        </div>

        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Removing {spellToRemove.name} will also remove {dependents.map((d) => d.name).join(', ')}{' '}
          from your spell ring.
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
          <button type="button" className="game-btn game-btn-sm" onClick={onCancel}>
            Keep Spells
          </button>
          <button type="button" className="game-btn game-btn-sm game-btn-danger" onClick={onConfirmCascadeRemove}>
            {dependents.length > 1
              ? `Remove All (${1 + dependents.length})`
              : `Remove Both (${1 + dependents.length})`}
          </button>
        </div>
      </div>
    </div>
  );
};
