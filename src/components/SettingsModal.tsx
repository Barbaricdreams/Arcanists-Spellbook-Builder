import React, { useEffect, useState } from 'react';
import { Globe, Keyboard, RotateCcw, Sliders, Volume2, VolumeX, X } from 'lucide-react';
import {
  DEFAULT_KEYBINDS,
  DEFAULT_NETWORK_RELAY,
  DEFAULT_USER_SETTINGS,
  formatKeyCodeLabel,
  type KeybindConfig,
  type UserSettings,
} from '../utils/settingsStorage';
import { soundEngine } from '../audio/soundEngine';

interface SettingsModalProps {
  isOpen: boolean;
  settings: UserSettings;
  onUpdate: (next: UserSettings) => void;
  onClose: () => void;
}

const KEYBIND_LABELS: Array<{ key: keyof KeybindConfig; label: string }> = [
  { key: 'walkLeft', label: 'Walk Left' },
  { key: 'walkRight', label: 'Walk Right' },
  { key: 'highJump', label: 'High Jump' },
  { key: 'longJump', label: 'Long Jump' },
  { key: 'cycleUnit', label: 'Cycle Unit' },
  { key: 'panLeft', label: 'Pan Camera Left' },
  { key: 'panRight', label: 'Pan Camera Right' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  onUpdate,
  onClose,
}) => {
  const [capturingKey, setCapturingKey] = useState<keyof KeybindConfig | null>(null);

  useEffect(() => {
    if (!isOpen || !capturingKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setCapturingKey(null);
        return;
      }
      onUpdate({
        ...settings,
        keybinds: {
          ...settings.keybinds,
          [capturingKey]: e.code,
        },
      });
      setCapturingKey(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, capturingKey, settings, onUpdate]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Game Settings">
      <div className="modal-card" style={{ maxWidth: 580 }}>
        <div className="grimoire-col-header">
          <h2 className="grimoire-col-title">
            <Sliders size={16} />
            Audio, Visual &amp; Keybind Settings
          </h2>
          <button type="button" className="game-btn game-btn-sm" onClick={onClose}>
            <X size={14} />
            Close
          </button>
        </div>

        {/* Audio Section */}
        <div className="grimoire-col" style={{ gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '0.84rem', color: 'var(--flame-gold)' }}>Web Audio Soundscape</strong>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playExplosion('arcane', 1);
                }}
              >
                Test SFX
              </button>
              <button
                type="button"
                className={`game-btn game-btn-sm ${settings.muted ? '' : 'game-btn-primary'}`}
                onClick={() => onUpdate({ ...settings, muted: !settings.muted })}
              >
                {settings.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                {settings.muted ? 'Muted' : 'Sound On'}
              </button>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.79rem' }}>
            <span>SFX Volume ({Math.round(settings.sfxVolume * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.sfxVolume * 100)}
              onChange={(e) => onUpdate({ ...settings, sfxVolume: Number(e.target.value) / 100 })}
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.79rem' }}>
            <span>Ambience Volume ({Math.round(settings.musicVolume * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.musicVolume * 100)}
              onChange={(e) => onUpdate({ ...settings, musicVolume: Number(e.target.value) / 100 })}
            />
          </label>
        </div>

        {/* Battlefield Visuals */}
        <div className="grimoire-col" style={{ gap: 8 }}>
          <strong style={{ fontSize: '0.84rem', color: 'var(--flame-gold)' }}>Arena Feedback</strong>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.79rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.screenShake}
              onChange={(e) => onUpdate({ ...settings, screenShake: e.target.checked })}
            />
            Screen Shake on Explosions
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.79rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.showTrajectory}
              onChange={(e) => onUpdate({ ...settings, showTrajectory: e.target.checked })}
            />
            Show Aim Trajectory &amp; Reticle Assist
          </label>
        </div>

        {/* Keybinds */}
        <div className="grimoire-col" style={{ gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '0.84rem', color: 'var(--flame-gold)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Keyboard size={14} />
              Custom Keybinds
            </strong>
            <button
              type="button"
              className="game-btn game-btn-sm"
              onClick={() =>
                onUpdate({
                  ...DEFAULT_USER_SETTINGS,
                  keybinds: { ...DEFAULT_KEYBINDS },
                  network: { ...DEFAULT_NETWORK_RELAY },
                })
              }
            >
              <RotateCcw size={12} />
              Reset Defaults
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {KEYBIND_LABELS.map((item) => {
              const isWaiting = capturingKey === item.key;
              return (
                <div
                  key={item.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: '#11131f',
                    border: '1px solid #3a4263',
                    borderRadius: 3,
                    padding: '4px 8px',
                    fontSize: '0.76rem',
                  }}
                >
                  <span>{item.label}</span>
                  <button
                    type="button"
                    className={`game-btn game-btn-sm ${isWaiting ? 'game-btn-primary' : ''}`}
                    onClick={() => setCapturingKey(item.key)}
                  >
                    {isWaiting ? 'Press Key...' : formatKeyCodeLabel(settings.keybinds[item.key])}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Multiplayer & ICE/TURN Relay */}
        <div className="grimoire-col" style={{ gap: 7 }}>
          <strong style={{ fontSize: '0.84rem', color: 'var(--flame-gold)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Globe size={14} />
            Multiplayer ICE/TURN &amp; Arcane City Server
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <input
              type="text"
              className="text-input"
              placeholder="TURN URL (e.g. turn:relay.example.com:3478)"
              value={settings.network.turnUrl}
              onChange={(e) =>
                onUpdate({
                  ...settings,
                  network: { ...settings.network, turnUrl: e.target.value },
                })
              }
              style={{ gridColumn: '1 / -1', fontSize: '0.74rem', padding: '5px 8px' }}
            />
            <input
              type="text"
              className="text-input"
              placeholder="TURN Username (optional)"
              value={settings.network.turnUsername}
              onChange={(e) =>
                onUpdate({
                  ...settings,
                  network: { ...settings.network, turnUsername: e.target.value },
                })
              }
              style={{ fontSize: '0.74rem', padding: '5px 8px' }}
            />
            <input
              type="password"
              className="text-input"
              placeholder="TURN Credential (optional)"
              value={settings.network.turnCredential}
              onChange={(e) =>
                onUpdate({
                  ...settings,
                  network: { ...settings.network, turnCredential: e.target.value },
                })
              }
              style={{ fontSize: '0.74rem', padding: '5px 8px' }}
            />
            <input
              type="text"
              className="text-input"
              placeholder="Arcane City WS Server URL (optional Tier B)"
              value={settings.network.arcaneCityServerUrl}
              onChange={(e) =>
                onUpdate({
                  ...settings,
                  network: { ...settings.network, arcaneCityServerUrl: e.target.value },
                })
              }
              style={{ gridColumn: '1 / -1', fontSize: '0.74rem', padding: '5px 8px' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
