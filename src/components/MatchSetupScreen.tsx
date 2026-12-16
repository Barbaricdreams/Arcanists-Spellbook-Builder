import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Dices,
  Eye,
  FolderOpen,
  Link2,
  Play,
  Send,
  Settings,
  Trash2,
} from 'lucide-react';
import type { PresetBuild, Spell, Spellbook } from '../types/spells';
import type {
  AIDifficulty,
  ChatMessage,
  LobbyPlayerSlot,
  MatchScheme,
  MatchSettings,
  SpectatorInfo,
} from '../types/match';
import {
  ARMAGEDDON_CATALOG,
  DEFAULT_MATCH_SETTINGS,
  MAP_STYLE_CATALOG,
  buildDefaultSlot,
} from '../utils/matchStorage';
import { TerrainEngine } from '../engine/terrain';
import { VerticalSpellbookSidebar } from './VerticalSpellbookSidebar';
import { BanPickerModal } from './BanPickerModal';

interface MatchSetupScreenProps {
  settings: MatchSettings;
  slots: LobbyPlayerSlot[];
  spectators?: SpectatorInfo[];
  isSpectator?: boolean;
  isOnlineHost: boolean;
  isOnlineClient: boolean;
  roomCode: string | null;
  p2pStatus: string;
  loadoutIds: string[];
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  unlockedFamiliarBook: Spellbook | null;
  presets: PresetBuild[];
  schemes: MatchScheme[];
  chatMessages: ChatMessage[];
  onSendChat: (text: string) => void;
  onUpdateSettings: (next: MatchSettings) => void;
  onUpdateSlots: (next: LobbyPlayerSlot[]) => void;
  onSaveScheme: (name: string) => void;
  onLoadScheme: (scheme: MatchScheme) => void;
  onDeleteScheme: (id: string) => void;
  onCopyInviteLink: () => void;
  onCopySpectateLink?: () => void;
  onBackToLobby: () => void;
  onEditSpellbook: () => void;
  onOpenSettings: () => void;
  onStartMatch: () => void;
  onToggleClientReady: () => void;
}

export const MatchSetupScreen: React.FC<MatchSetupScreenProps> = ({
  settings,
  slots,
  spectators = [],
  isSpectator = false,
  isOnlineHost,
  isOnlineClient,
  roomCode,
  p2pStatus,
  loadoutIds,
  spellById,
  bookById,
  unlockedFamiliarBook,
  presets,
  schemes,
  chatMessages,
  onSendChat,
  onUpdateSettings,
  onUpdateSlots,
  onSaveScheme,
  onLoadScheme,
  onDeleteScheme,
  onCopyInviteLink,
  onCopySpectateLink,
  onBackToLobby,
  onEditSpellbook,
  onOpenSettings,
  onStartMatch,
  onToggleClientReady,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [schemeDrawer, setSchemeDrawer] = useState<'none' | 'save' | 'load'>('none');
  const [schemeName, setSchemeName] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [banPickerOpen, setBanPickerOpen] = useState(false);

  // Render live Canvas terrain preview whenever mapStyle, seed, or dimensions change
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const engine = new TerrainEngine(
      settings.mapStyle,
      settings.seed,
      settings.mapWidthPct,
      settings.mapHeightPct
    );
    engine.renderPreview(canvas);
  }, [settings.mapStyle, settings.seed, settings.mapWidthPct, settings.mapHeightPct]);

  const readOnly = isOnlineClient;

  const handlePlayerCountChange = (count: number) => {
    if (readOnly) return;
    const clamped = Math.max(2, Math.min(8, count));
    const nextSlots = [...slots];
    while (nextSlots.length < clamped) {
      const preset = presets[nextSlots.length % presets.length];
      nextSlots.push(
        buildDefaultSlot(
          nextSlots.length,
          isOnlineHost ? 'remote' : 'ai',
          preset?.spellIds ?? loadoutIds,
          preset?.id ?? ''
        )
      );
    }
    onUpdateSettings({ ...settings, maxPlayers: clamped });
    onUpdateSlots(nextSlots.slice(0, clamped));
  };

  const updateSlot = (index: number, patch: Partial<LobbyPlayerSlot>) => {
    if (readOnly) return;
    const next = slots.map((s, idx) => (idx === index ? { ...s, ...patch } : s));
    onUpdateSlots(next);
  };

  const toggleFlag = (key: keyof MatchSettings) => {
    if (readOnly) return;
    onUpdateSettings({ ...settings, [key]: !settings[key] });
  };

  const activeMapMeta =
    MAP_STYLE_CATALOG.find((m) => m.id === settings.mapStyle) ?? MAP_STYLE_CATALOG[0];
  const activeArmMeta =
    ARMAGEDDON_CATALOG.find((a) => a.id === settings.armageddon) ?? ARMAGEDDON_CATALOG[0];

  const myClientSlot = slots.find((s) => !s.peerId && isOnlineClient) ?? slots[slots.length - 1];

  return (
    <div className="lobby-shell">
      <div className="lobby-main-grid">
        {/* Left Column: Match Player Roster (2-8 slots) */}
        <section className="lobby-left-panel" aria-label="Match Player Roster">
          <div className="lobby-profile-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ color: 'var(--flame-gold)', fontSize: '0.88rem' }}>
                {roomCode ? `Room: ${roomCode}` : 'Local / AI Match'}
              </strong>
              <span className="game-badge">
                {slots.length}/{settings.maxPlayers} Players
              </span>
            </div>
            {roomCode && (
              <div style={{ fontSize: '0.72rem', color: 'var(--sky-blue-title)' }}>
                {p2pStatus}
                {spectators.length > 0 ? ` · ${spectators.length} Spectator(s)` : ''}
              </div>
            )}
          </div>

          <div className="lobby-tab-body" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {slots.map((slot, idx) => (
              <div key={slot.id} className="setup-player-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.8rem' }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: slot.color,
                        display: 'inline-block',
                      }}
                    />
                    {slot.name}
                    {slot.disconnected && (
                      <span className="game-badge warn" style={{ fontSize: '0.6rem' }}>
                        Reconnecting
                      </span>
                    )}
                  </span>
                  {settings.gameMode === 'teams' && (
                    <button
                      type="button"
                      className="game-badge gold"
                      style={{ cursor: readOnly ? 'default' : 'pointer' }}
                      onClick={() =>
                        updateSlot(idx, { team: slot.team === 1 ? 2 : 1 })
                      }
                    >
                      Team {slot.team}
                    </button>
                  )}
                </div>

                {idx > 0 && !readOnly && (
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {settings.gameMode === 'multi-controlled' ? (
                      <span className="game-badge gold" title="Local Multi-Control active">
                        Local Multi-Control
                      </span>
                    ) : (
                      <select
                        className="game-select-sm"
                        value={slot.controller}
                        onChange={(e) => {
                          const ctrl = e.target.value as LobbyPlayerSlot['controller'];
                          updateSlot(idx, {
                            controller: ctrl,
                            ready: ctrl === 'ai' || ctrl === 'human',
                          });
                        }}
                      >
                        <option value="ai">AI Bot</option>
                        <option value="human">Hotseat Human</option>
                        {isOnlineHost && <option value="remote">Online P2P</option>}
                      </select>
                    )}

                    {slot.controller === 'ai' && (
                      <select
                        className="game-select-sm"
                        value={slot.aiDifficulty}
                        onChange={(e) =>
                          updateSlot(idx, { aiDifficulty: e.target.value as AIDifficulty })
                        }
                      >
                        <option value="easy">Easy</option>
                        <option value="normal">Normal</option>
                        <option value="archmage">Archmage</option>
                      </select>
                    )}

                    <select
                      className="game-select-sm"
                      style={{ flex: 1, minWidth: 110 }}
                      value={slot.presetId}
                      onChange={(e) => {
                        const found = presets.find((p) => p.id === e.target.value);
                        if (found) {
                          updateSlot(idx, {
                            presetId: found.id,
                            spellIds: [...found.spellIds],
                          });
                        }
                      }}
                    >
                      {presets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {idx === 0 && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                    Uses your active {loadoutIds.length}-spell Grimoire
                    {(settings.bannedBookIds.length > 0 ||
                      settings.bannedSpellIds.length > 0 ||
                      settings.originalSpellsOnly) && (
                      <span style={{ color: '#fbbf24' }}> (filters applied at start)</span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="lobby-left-actions">
            <button type="button" className="game-btn game-btn-sm" style={{ flex: 1 }} onClick={onBackToLobby}>
              <ArrowLeft size={13} />
              Lobby
            </button>
            <button type="button" className="game-btn game-btn-sm" style={{ flex: 1 }} onClick={onEditSpellbook}>
              Spellbook
            </button>
          </div>
        </section>

        {/* Center Column: Full Game Options Matrix + Live Map Preview */}
        <section className="lobby-center-panel" aria-label="Your Game Options">
          <div className="arcane-city-header">
            <h2 className="arcane-city-title" style={{ color: 'var(--flame-gold)' }}>
              Your Game — Game Options
            </h2>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="game-btn game-btn-sm game-btn-danger"
                disabled={readOnly}
                onClick={() => onUpdateSettings({ ...DEFAULT_MATCH_SETTINGS, maxPlayers: slots.length })}
              >
                Reset
              </button>
              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={() => setSchemeDrawer(schemeDrawer === 'save' ? 'none' : 'save')}
              >
                <BookmarkPlus size={13} />
                Save
              </button>
              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={() => setSchemeDrawer(schemeDrawer === 'load' ? 'none' : 'load')}
              >
                <FolderOpen size={13} />
                Load ({schemes.length})
              </button>
              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={onOpenSettings}
                title="Audio & Keybind Settings"
              >
                <Settings size={13} />
              </button>
            </div>
          </div>

          {/* Optional Save/Load Scheme Drawer */}
          {schemeDrawer !== 'none' && (
            <div className="scheme-drawer">
              {schemeDrawer === 'save' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSaveScheme(schemeName);
                    setSchemeName('');
                    setSchemeDrawer('none');
                  }}
                  style={{ display: 'flex', gap: 8, alignItems: 'center' }}
                >
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Name this match scheme (e.g. Fast Volcano 4P)..."
                    value={schemeName}
                    onChange={(e) => setSchemeName(e.target.value)}
                    maxLength={40}
                  />
                  <button type="submit" className="game-btn game-btn-sm">
                    Save Scheme
                  </button>
                </form>
              ) : schemes.length === 0 ? (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  No saved match schemes yet. Click Save to store these options in localStorage.
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {schemes.map((sc) => (
                    <div key={sc.id} className="scheme-chip">
                      <button
                        type="button"
                        className="sky-link-btn"
                        onClick={() => {
                          onLoadScheme(sc);
                          setSchemeDrawer('none');
                        }}
                      >
                        {sc.name}
                      </button>
                      <button
                        type="button"
                        className="game-btn game-btn-sm game-btn-danger"
                        style={{ padding: '2px 5px' }}
                        onClick={() => onDeleteScheme(sc.id)}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Authentic Game Options Matrix + Live Map Preview */}
          <div className="setup-matrix-with-preview">
            <div className="options-matrix">
              {/* Row: Players & Health */}
              <div className="option-row-label">Players &amp; Health</div>
              <div className="option-row-controls">
                {[2, 3, 4, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={readOnly}
                    className={`opt-chip ${settings.maxPlayers === n ? 'is-selected' : ''}`}
                    onClick={() => handlePlayerCountChange(n)}
                  >
                    {n} Players
                  </button>
                ))}
                <span className="opt-divider" />
                {[150, 250, 350, 500].map((hp) => (
                  <button
                    key={hp}
                    type="button"
                    disabled={readOnly}
                    className={`opt-chip ${settings.startingHealth === hp ? 'is-selected' : ''}`}
                    onClick={() => onUpdateSettings({ ...settings, startingHealth: hp })}
                  >
                    {hp} HP
                  </button>
                ))}
              </div>

              {/* Row: Time (Seconds) + Countdown & Delay */}
              <div className="option-row-label">Time (Seconds)</div>
              <div className="option-row-controls">
                {[20, 30, 45, 60, 90].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={readOnly}
                    className={`opt-chip ${settings.turnSeconds === sec ? 'is-selected' : ''}`}
                    onClick={() => onUpdateSettings({ ...settings, turnSeconds: sec })}
                  >
                    {sec}s
                  </button>
                ))}
                <span className="opt-divider" />
                <label className="opt-inline-label" title="Reserve chess-clock bank drained only after turn timer hits 0">
                  Bank:
                  <select
                    className="game-select-sm"
                    disabled={readOnly}
                    value={settings.countdownSeconds}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, countdownSeconds: Number(e.target.value) })
                    }
                  >
                    <option value={0}>0s</option>
                    <option value={60}>60s</option>
                    <option value={120}>120s</option>
                    <option value={180}>180s</option>
                    <option value={300}>300s</option>
                  </select>
                </label>
                <label className="opt-inline-label" title="Turn-start grace buffer before movement and casting unlock">
                  Delay:
                  <select
                    className="game-select-sm"
                    disabled={readOnly}
                    value={settings.turnDelaySeconds}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, turnDelaySeconds: Number(e.target.value) })
                    }
                  >
                    <option value={0}>0s</option>
                    <option value={2}>2s</option>
                    <option value={3}>3s</option>
                    <option value={5}>5s</option>
                  </select>
                </label>
              </div>

              {/* Row: Map Generation */}
              <div className="option-row-label">Map Generation</div>
              <div className="option-row-controls">
                <label className="opt-inline-label">
                  Width:
                  <select
                    className="game-select-sm"
                    disabled={readOnly}
                    value={settings.mapWidthPct}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, mapWidthPct: Number(e.target.value) })
                    }
                  >
                    <option value={80}>80%</option>
                    <option value={100}>100%</option>
                    <option value={125}>125%</option>
                  </select>
                </label>
                <label className="opt-inline-label">
                  Height:
                  <select
                    className="game-select-sm"
                    disabled={readOnly}
                    value={settings.mapHeightPct}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, mapHeightPct: Number(e.target.value) })
                    }
                  >
                    <option value={85}>85%</option>
                    <option value={100}>100%</option>
                    <option value={115}>115%</option>
                  </select>
                </label>
                <label className="opt-inline-label">
                  Seed:
                  <input
                    type="number"
                    className="text-input"
                    disabled={readOnly}
                    style={{ width: 92, padding: '3px 7px', fontSize: '0.75rem' }}
                    value={settings.seed}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, seed: Number(e.target.value) || 1 })
                    }
                  />
                </label>
                <button
                  type="button"
                  disabled={readOnly}
                  className="game-btn game-btn-sm"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      seed: Math.floor(100000 + Math.random() * 899999),
                    })
                  }
                  title="Generate new random map seed"
                >
                  <Dices size={13} />
                  Random
                </button>
              </div>

              {/* Row: Map Style (17 Canonical Maps) */}
              <div className="option-row-label">Map Style</div>
              <div className="option-row-controls">
                {MAP_STYLE_CATALOG.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={readOnly}
                    className={`opt-chip ${settings.mapStyle === m.id ? 'is-selected' : ''}`}
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        mapStyle: m.id,
                        armageddon: m.defaultArmageddon,
                        ftt: m.id === 'dark-fortress' ? true : settings.ftt,
                      })
                    }
                    title={m.description}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: m.accent,
                        display: 'inline-block',
                      }}
                    />
                    {m.name}
                  </button>
                ))}
              </div>

              {/* Row: Armageddon */}
              <div className="option-row-label">Armageddon</div>
              <div className="option-row-controls">
                {ARMAGEDDON_CATALOG.map((arm) => (
                  <button
                    key={arm.id}
                    type="button"
                    disabled={readOnly}
                    className={`opt-chip ${settings.armageddon === arm.id ? 'is-selected' : ''}`}
                    onClick={() => onUpdateSettings({ ...settings, armageddon: arm.id })}
                    title={arm.description}
                  >
                    {arm.name}
                  </button>
                ))}
                <span className="opt-inline-label">
                  Turn:
                  <select
                    className="game-select-sm"
                    disabled={readOnly}
                    value={settings.armageddonTurn}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, armageddonTurn: Number(e.target.value) })
                    }
                  >
                    <option value={6}>6</option>
                    <option value={8}>8</option>
                    <option value={10}>10</option>
                    <option value={15}>15</option>
                  </select>
                </span>
              </div>

              {/* Row: Advantage & Extra Options */}
              <div className="option-row-label">Rules &amp; Extras</div>
              <div className="option-row-controls">
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.shufflePlayers ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('shufflePlayers')}
                >
                  Shuffle Players
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.zeroShield ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('zeroShield')}
                >
                  Zero Shield
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.sandbox ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('sandbox')}
                >
                  Sandbox
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.noMovement ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('noMovement')}
                >
                  No Movement
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.noFamiliar ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('noFamiliar')}
                >
                  No Familiar
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.randomSpellbooks ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('randomSpellbooks')}
                >
                  Unique Random Spellbooks
                </button>
                <span className="opt-chip" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  Elementals
                  <select
                    disabled={readOnly}
                    value={settings.elementalsLevel}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        elementalsLevel: Number(e.target.value) as MatchSettings['elementalsLevel'],
                      })
                    }
                  >
                    {[0, 1, 2, 3, 4, 5].map((lv) => (
                      <option key={lv} value={lv}>
                        {lv === 0 ? 'Off' : `Lv ${lv}`}
                      </option>
                    ))}
                  </select>
                </span>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.windEnabled ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('windEnabled')}
                  title="Toggle wind acceleration across rounds"
                >
                  Wind {settings.windEnabled ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.ftt ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('ftt')}
                  title="First Turn Teleport: Turn 0 lets every Arcanist cast Arcane Gate to choose starting ground"
                >
                  FTT
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.mirror ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('mirror')}
                  title="All players copy the host's spellbook"
                >
                  Mirror
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.arcaneMonster ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('arcaneMonster')}
                  title="Host becomes a 500 HP Arcane Monster"
                >
                  Arcane Monster
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.ntps ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('ntps')}
                  title="Secret spawn selection on your half before Turn 1"
                >
                  NTPS
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.watchtower ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('watchtower')}
                  title="Non-first players start in a crumbling Watchtower"
                >
                  Watchtower
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.originalSpellsOnly ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('originalSpellsOnly')}
                  title="Classic 12-book roster"
                >
                  Original Spells Only
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.dynamicSpellbooks ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('dynamicSpellbooks')}
                  title="One spell rotates each round"
                >
                  Dynamic Spellbooks
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.chooseBooks ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('chooseBooks')}
                  title="Pick books before the match"
                >
                  Choose Books
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.spectatorsEnabled ? 'is-selected' : ''}`}
                  onClick={() => toggleFlag('spectatorsEnabled')}
                  title="Allow spectators to watch"
                >
                  Spectators
                </button>
                <button type="button" className="opt-chip" onClick={() => setBanPickerOpen(true)}>
                  Bans &amp; Auto-Include ({settings.bannedBookIds.length + settings.bannedSpellIds.length} /{' '}
                  {settings.autoIncludeSpellIds.length})
                </button>
                <span className="opt-chip" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  Who can join
                  <select
                    disabled={readOnly}
                    value={settings.whoCanJoin}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, whoCanJoin: e.target.value as MatchSettings['whoCanJoin'] })
                    }
                  >
                    <option value="invite-only">Invite Only</option>
                    <option value="clan">Clan</option>
                    <option value="friends">Friends</option>
                    <option value="similar-rating">Similar Rating</option>
                    <option value="open">Open</option>
                  </select>
                </span>
              </div>

              {/* Row: Game Mode */}
              <div className="option-row-label">Game Mode</div>
              <div className="option-row-controls">
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.gameMode === 'ffa' ? 'is-selected' : ''}`}
                  onClick={() => onUpdateSettings({ ...settings, gameMode: 'ffa' })}
                >
                  Free-For-All
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.gameMode === 'teams' ? 'is-selected' : ''}`}
                  onClick={() => onUpdateSettings({ ...settings, gameMode: 'teams' })}
                >
                  Team Game
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.gameMode === 'sandbox' ? 'is-selected' : ''}`}
                  onClick={() =>
                    onUpdateSettings({ ...settings, gameMode: 'sandbox', sandbox: true })
                  }
                >
                  Sandbox Lab
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.gameMode === 'multi-controlled' ? 'is-selected' : ''}`}
                  onClick={() => onUpdateSettings({ ...settings, gameMode: 'multi-controlled' })}
                  title="You pilot every wizard — ideal for solo spellbook testing"
                >
                  Multi-Controlled
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  className={`opt-chip ${settings.gameMode === 'tournament' ? 'is-selected' : ''}`}
                  onClick={() => onUpdateSettings({ ...settings, gameMode: 'tournament' })}
                >
                  Tournament
                </button>
              </div>
            </div>

            {/* Live Seeded Map Preview Box */}
            <aside className="map-preview-panel">
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--sky-blue-title)' }}>
                Live Map Preview — {activeMapMeta.name}
              </div>
              <canvas
                ref={previewCanvasRef}
                width={280}
                height={158}
                className="map-preview-canvas"
              />
              <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                {activeMapMeta.description}
              </div>
              <div style={{ fontSize: '0.7rem', color: '#fde68a' }}>
                <strong>Armageddon (T{settings.armageddonTurn}):</strong> {activeArmMeta.name}
              </div>
            </aside>
          </div>

          {/* Bottom Invite & Start Match Row */}
          <div className="setup-footer-actions">
            {roomCode ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="game-btn" onClick={onCopyInviteLink}>
                  <Link2 size={15} />
                  Invite Players ({roomCode})
                </button>
                {settings.spectatorsEnabled && onCopySpectateLink && (
                  <button type="button" className="game-btn" onClick={onCopySpectateLink}>
                    <Eye size={15} />
                    Spectate Link
                  </button>
                )}
              </div>
            ) : (
              <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                Ready to enter the Arena with {slots.length} Arcanists.
              </span>
            )}

            {isSpectator ? (
              <span className="spectator-banner" style={{ padding: '7px 14px', fontSize: '0.82rem' }}>
                <Eye size={14} />
                Spectating — Waiting for Host to launch...
              </span>
            ) : isOnlineClient ? (
              <button
                type="button"
                className="lobby-cta-btn cta-online"
                style={{ minWidth: 220 }}
                onClick={onToggleClientReady}
              >
                {myClientSlot?.ready ? 'Ready! (Waiting for Host)' : 'Mark Ready'}
              </button>
            ) : (
              <button
                type="button"
                className="lobby-cta-btn cta-online"
                style={{ minWidth: 240 }}
                onClick={onStartMatch}
              >
                <Play size={16} />
                START MATCH
              </button>
            )}
          </div>
        </section>

        {/* Right Column: Vertical 2x8 Player Spellbook */}
        <VerticalSpellbookSidebar
          loadoutIds={loadoutIds}
          spellById={spellById}
          bookById={bookById}
          unlockedFamiliarBook={unlockedFamiliarBook}
          onEditSpellbook={onEditSpellbook}
        />
      </div>

      {/* Bottom Chat Bar */}
      <section className="lobby-chat-bar" aria-label="Match Setup Chat">
        <div className="lobby-chat-messages">
          {chatMessages.map((msg) => (
            <div key={msg.id} className={`chat-line ${msg.system ? 'is-system' : ''}`}>
              <span className="chat-time">{msg.timestamp}</span>{' '}
              {!msg.system && <strong className="chat-sender">{msg.sender}: </strong>}
              <span>{msg.text}</span>
            </div>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!chatInput.trim()) return;
            onSendChat(chatInput.trim());
            setChatInput('');
          }}
          className="lobby-chat-input-row"
        >
          <input
            type="text"
            className="lobby-chat-input"
            placeholder="Chat with players in Match Setup..."
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            maxLength={160}
          />
          <button type="submit" className="game-btn game-btn-sm">
            <Send size={13} />
            Send
          </button>
        </form>
      </section>
      {banPickerOpen && (
        <BanPickerModal
          settings={settings}
          spellById={spellById}
          bookById={bookById}
          readOnly={readOnly}
          onChange={onUpdateSettings}
          onClose={() => setBanPickerOpen(false)}
        />
      )}
    </div>
  );
};
