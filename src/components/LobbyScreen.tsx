import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  Download,
  Eye,
  Film,
  Gamepad2,
  Globe,
  Play,
  Send,
  Settings,
  Shield,
  Shirt,
  Swords,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Spell, Spellbook } from '../types/spells';
import type { ChatChannel, ChatMessage, WizardOutfit } from '../types/match';
import { QUICK_TEMPLATES, type QuickMatchTemplate } from '../utils/matchStorage';
import { drawWizardOutfit } from '../utils/outfitRenderer';
import {
  ACHIEVEMENTS,
  QUEST_POOL,
  XP_PER_LEVEL,
  accuracyLabel,
  favoriteBook,
  levelFromXp,
  prestigeRank,
  type ProgressionState,
} from '../utils/progression';
import {
  addFriend,
  addIgnored,
  removeFriend,
  removeIgnored,
  setClanTag,
  type SocialRatingState,
} from '../utils/socialAndRating';
import type { PublicRoomListing } from '../network/arcaneCityClient';
import {
  downloadReplayFile,
  parseReplay,
  type ReplayFile,
  type ReplayLibraryItem,
} from '../engine/replay';
import { WandsBundleIcon } from './Icons';
import { VerticalSpellbookSidebar } from './VerticalSpellbookSidebar';

interface LobbyScreenProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  wizardOutfit: WizardOutfit;
  loadoutIds: string[];
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  unlockedFamiliarBook: Spellbook | null;
  chatMessages: ChatMessage[];
  progression: ProgressionState;
  replayLibrary: ReplayLibraryItem[];
  socialState: SocialRatingState;
  onUpdateSocial: (next: SocialRatingState) => void;
  publicRooms?: PublicRoomListing[];
  arcadeServerStatus?: 'offline' | 'connecting' | 'connected' | 'error';
  onSendChat: (text: string, channel?: ChatChannel) => void;
  onEditSpellbook: () => void;
  onOpenCharacterCreation: () => void;
  onOpenSettings: () => void;
  onLaunchTemplate: (template: QuickMatchTemplate) => void;
  onHostOnlineRoom: (mode?: 'unrated' | 'rated' | 'team-rated') => void;
  onJoinOnlineRoom: (roomCode: string) => void;
  onSpectateOnlineRoom: (roomCode: string) => void;
  onWatchReplay: (file: ReplayFile) => void;
  onImportReplay: (file: ReplayFile) => void;
  onDeleteReplay: (id: string) => void;
  onWarnToast?: (message: string) => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  playerName,
  onChangePlayerName,
  wizardOutfit,
  loadoutIds,
  spellById,
  bookById,
  unlockedFamiliarBook,
  chatMessages,
  progression,
  replayLibrary,
  socialState,
  onUpdateSocial,
  publicRooms = [],
  arcadeServerStatus = 'offline',
  onSendChat,
  onEditSpellbook,
  onOpenCharacterCreation,
  onOpenSettings,
  onLaunchTemplate,
  onHostOnlineRoom,
  onJoinOnlineRoom,
  onSpectateOnlineRoom,
  onWatchReplay,
  onImportReplay,
  onDeleteReplay,
  onWarnToast,
}) => {
  const [leftTab, setLeftTab] = useState<'quests' | 'wands' | 'replays' | 'social' | 'guide'>('quests');
  const [roomInput, setRoomInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | ChatChannel>('all');
  const [friendInput, setFriendInput] = useState('');
  const [ignoreInput, setIgnoreInput] = useState('');
  const [clanInput, setClanInput] = useState(socialState.clanTag);
  const outfitCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const replayFileInputRef = useRef<HTMLInputElement | null>(null);

  const level = levelFromXp(progression.xp);
  const prestige = prestigeRank(progression.xp);
  const levelXp = progression.xp % XP_PER_LEVEL;
  const levelPct = Math.round((levelXp / XP_PER_LEVEL) * 100);
  const favBookId = favoriteBook(progression);
  const favBookName = favBookId ? bookById.get(favBookId)?.shortName ?? favBookId : 'None';

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const text = await f.text();
      const parsed = parseReplay(text);
      onImportReplay(parsed);
    } catch {
      onWarnToast?.('Invalid .arcreplay.json file');
    }
  };

  useEffect(() => {
    const canvas = outfitCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, '#14172b');
    g.addColorStop(1, '#252b4a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#3b4466';
    ctx.beginPath();
    ctx.ellipse(canvas.width / 2, canvas.height * 0.84, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    drawWizardOutfit(ctx, canvas.width / 2, canvas.height * 0.54, 1, wizardOutfit, {
      scale: 2.0,
    });
  }, [wizardOutfit]);

  const normalizeRoomCode = (raw: string): string => {
    const cleaned = raw.trim().toUpperCase();
    return cleaned.startsWith('ARC-') ? cleaned : `ARC-${cleaned}`;
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomInput.trim()) return;
    onJoinOnlineRoom(normalizeRoomCode(roomInput));
  };

  const handleSpectateClick = () => {
    if (!roomInput.trim()) {
      onWarnToast?.('Enter a Room Code (ARC-...) to spectate.');
      return;
    }
    onSpectateOnlineRoom(normalizeRoomCode(roomInput));
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const ch: ChatChannel = chatFilter === 'all' ? 'lobby' : chatFilter;
    onSendChat(chatInput.trim(), ch);
    setChatInput('');
  };

  const visibleMessages = chatMessages.filter(
    (m) => chatFilter === 'all' || m.system || (m.channel ?? 'lobby') === chatFilter
  );

  return (
    <div className="lobby-shell">
      <div className="lobby-main-grid">
        {/* Left Column: Profile + Quests/Wands/Replays/Guide Tabs + Spell Selection button */}
        <section className="lobby-left-panel" aria-label="Arcanist Profile and Progression">
          <div className="lobby-profile-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--flame-gold)', fontWeight: 700, fontSize: '0.82rem' }}>
                <WandsBundleIcon size={18} />
                Lv {level}
                {prestige > 0 && <span className="game-badge gold">P{prestige}</span>}
                {socialState.clanTag && <span className="game-badge">[{socialState.clanTag}]</span>}
              </span>
              <span className="game-badge gold" title={`Peak ${socialState.peakRating} ELO`}>
                {socialState.rating} ELO
              </span>
            </div>

            <div className="xp-bar-track" title={`${levelXp} / ${XP_PER_LEVEL} XP to Lv ${level + 1}`}>
              <div className="xp-bar-fill" style={{ width: `${levelPct}%` }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.67rem', color: 'var(--text-secondary)' }}>
              <span>{progression.totalWins}W/{progression.totalMatches}M · {accuracyLabel(progression)}</span>
              <span>Fav: {favBookName}</span>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
              Wizard Name:
              <input
                type="text"
                className="text-input"
                value={playerName}
                maxLength={22}
                onChange={(e) => onChangePlayerName(e.target.value)}
                placeholder="Enter your Arcanist name..."
              />
            </label>
          </div>

          <div className="lobby-tabs-row">
            <button
              type="button"
              className={`lobby-tab-btn ${leftTab === 'quests' ? 'is-active' : ''}`}
              onClick={() => setLeftTab('quests')}
            >
              Quests
            </button>
            <button
              type="button"
              className={`lobby-tab-btn ${leftTab === 'wands' ? 'is-active' : ''}`}
              onClick={() => setLeftTab('wands')}
            >
              Wands
            </button>
            <button
              type="button"
              className={`lobby-tab-btn ${leftTab === 'replays' ? 'is-active' : ''}`}
              onClick={() => setLeftTab('replays')}
            >
              Replays ({replayLibrary.length})
            </button>
            <button
              type="button"
              className={`lobby-tab-btn ${leftTab === 'social' ? 'is-active' : ''}`}
              onClick={() => setLeftTab('social')}
            >
              Social
            </button>
            <button
              type="button"
              className={`lobby-tab-btn ${leftTab === 'guide' ? 'is-active' : ''}`}
              onClick={() => setLeftTab('guide')}
            >
              Guide
            </button>
          </div>

          <div className="lobby-tab-body">
            {leftTab === 'quests' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--sky-blue-title)' }}>
                  Daily Quests ({progression.questsDate})
                </div>
                {progression.quests.map((q) => {
                  const def = QUEST_POOL.find((d) => d.id === q.id);
                  if (!def) return null;
                  const pct = Math.min(100, Math.round((q.progress / def.target) * 100));
                  return (
                    <div key={q.id} className={`quest-card ${q.completed ? 'is-done' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                        <span style={{ fontSize: '0.73rem', fontWeight: 700, color: q.completed ? '#4ade80' : '#fff' }}>
                          {q.completed && <CheckCircle2 size={11} style={{ marginRight: 4, verticalAlign: 'middle' }} />}
                          {def.title}
                        </span>
                        <span className="game-badge gold">+{def.xp} XP</span>
                      </div>
                      <div className="xp-bar-track" style={{ height: 5 }}>
                        <div className="xp-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div style={{ fontSize: '0.66rem', color: 'var(--text-secondary)' }}>
                        {q.progress} / {def.target}
                      </div>
                    </div>
                  );
                })}

                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--sky-blue-title)', marginTop: 4 }}>
                  Achievements ({Object.keys(progression.achievements).length}/{ACHIEVEMENTS.length})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {ACHIEVEMENTS.map((a) => {
                    const unlocked = Boolean(progression.achievements[a.id]);
                    return (
                      <span
                        key={a.id}
                        className={`game-badge ${unlocked ? 'gold' : ''}`}
                        style={{ opacity: unlocked ? 1 : 0.45 }}
                        title={`${a.title}: ${a.description}`}
                      >
                        <Award size={10} style={{ marginRight: 3 }} />
                        {a.title}
                      </span>
                    );
                  })}
                </div>

                {progression.history.length > 0 && (
                  <>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--sky-blue-title)', marginTop: 4 }}>
                      Recent Matches
                    </div>
                    {progression.history.slice(0, 5).map((h, i) => (
                      <div key={`${h.date}-${i}`} className="lobby-roster-item" style={{ fontSize: '0.69rem' }}>
                        <span>
                          <strong style={{ color: h.won ? '#4ade80' : '#fca5a5' }}>
                            {h.won ? 'W' : 'L'}
                          </strong>{' '}
                          {h.mapStyle} · T{h.turns}
                        </span>
                        <span style={{ color: 'var(--text-secondary)' }}>{h.damageDealt} dmg</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {leftTab === 'wands' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {[...bookById.values()].map((b) => {
                  const w = progression.wands[b.id] ?? { games: 0, wins: 0, xp: 0 };
                  const wandRank = Math.floor(w.xp / 250);
                  const pct = Math.round(((w.xp % 250) / 250) * 100);
                  return (
                    <div key={b.id} className="wand-row">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.73rem' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              background: b.accentColor,
                              display: 'inline-block',
                            }}
                          />
                          {b.shortName}
                        </span>
                        <span style={{ fontSize: '0.67rem', color: 'var(--text-secondary)' }}>
                          Wand {wandRank} · {w.wins}W/{w.games}G
                        </span>
                      </div>
                      <div className="xp-bar-track" style={{ height: 4 }}>
                        <div className="xp-bar-fill" style={{ width: `${pct}%`, background: b.accentColor }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {leftTab === 'replays' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <button
                  type="button"
                  className="game-btn game-btn-sm"
                  onClick={() => replayFileInputRef.current?.click()}
                >
                  <Upload size={12} />
                  Import .arcreplay.json
                </button>
                <input
                  ref={replayFileInputRef}
                  type="file"
                  accept=".json,.arcreplay.json"
                  style={{ display: 'none' }}
                  onChange={handleImportFile}
                />
                {replayLibrary.length === 0 ? (
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                    No saved replays yet. Finish a match or import a <code>.arcreplay.json</code> file.
                  </div>
                ) : (
                  replayLibrary.map((item) => (
                    <div key={item.id} className="replay-row">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                        <strong style={{ fontSize: '0.71rem', color: '#fff', wordBreak: 'break-word' }}>
                          {item.title}
                        </strong>
                      </div>
                      <div style={{ fontSize: '0.66rem', color: 'var(--text-secondary)' }}>
                        {item.winnerLabel ?? 'Finished'} · {item.createdAt.slice(0, 10)}
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="game-btn game-btn-sm game-btn-primary"
                          style={{ flex: 1, paddingBlock: 3 }}
                          onClick={() => {
                            try {
                              onWatchReplay(parseReplay(item.json));
                            } catch {
                              onWarnToast?.('Could not parse replay');
                            }
                          }}
                        >
                          <Film size={11} />
                          Watch
                        </button>
                        <button
                          type="button"
                          className="game-btn game-btn-sm"
                          style={{ paddingBlock: 3 }}
                          title="Export .arcreplay.json"
                          onClick={() => {
                            try {
                              downloadReplayFile(parseReplay(item.json));
                            } catch {
                              onWarnToast?.('Could not export replay');
                            }
                          }}
                        >
                          <Download size={11} />
                        </button>
                        <button
                          type="button"
                          className="game-btn game-btn-sm game-btn-danger"
                          style={{ paddingBlock: 3 }}
                          title="Delete replay"
                          onClick={() => onDeleteReplay(item.id)}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {leftTab === 'social' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onUpdateSocial(setClanTag(socialState, clanInput));
                  }}
                  style={{ display: 'flex', gap: 4, alignItems: 'center' }}
                >
                  <Shield size={13} color="#7dd3fc" />
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Clan Tag (6 chars)"
                    maxLength={6}
                    value={clanInput}
                    onChange={(e) => setClanInput(e.target.value)}
                    style={{ flex: 1, paddingBlock: 4, fontSize: '0.73rem', textTransform: 'uppercase' }}
                  />
                  <button type="submit" className="game-btn game-btn-sm">
                    Set
                  </button>
                </form>

                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--sky-blue-title)' }}>
                  Friends ({socialState.friends.length})
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!friendInput.trim()) return;
                    onUpdateSocial(addFriend(socialState, friendInput));
                    setFriendInput('');
                  }}
                  style={{ display: 'flex', gap: 4 }}
                >
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Add friend name..."
                    value={friendInput}
                    onChange={(e) => setFriendInput(e.target.value)}
                    style={{ flex: 1, paddingBlock: 4, fontSize: '0.73rem' }}
                  />
                  <button type="submit" className="game-btn game-btn-sm">
                    <UserPlus size={12} />
                  </button>
                </form>
                {socialState.friends.map((f) => (
                  <div key={f} className="social-row">
                    <span>{f}</span>
                    <button
                      type="button"
                      className="game-btn game-btn-sm game-btn-danger"
                      style={{ padding: '2px 5px' }}
                      onClick={() => onUpdateSocial(removeFriend(socialState, f))}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                ))}

                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#fca5a5', marginTop: 2 }}>
                  Ignore List ({socialState.ignored.length})
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!ignoreInput.trim()) return;
                    onUpdateSocial(addIgnored(socialState, ignoreInput));
                    setIgnoreInput('');
                  }}
                  style={{ display: 'flex', gap: 4 }}
                >
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Mute player name..."
                    value={ignoreInput}
                    onChange={(e) => setIgnoreInput(e.target.value)}
                    style={{ flex: 1, paddingBlock: 4, fontSize: '0.73rem' }}
                  />
                  <button type="submit" className="game-btn game-btn-sm">
                    Mute
                  </button>
                </form>
                {socialState.ignored.map((ig) => (
                  <div key={ig} className="social-row">
                    <span>{ig}</span>
                    <button
                      type="button"
                      className="game-btn game-btn-sm"
                      style={{ padding: '2px 5px' }}
                      onClick={() => onUpdateSocial(removeIgnored(socialState, ig))}
                    >
                      Unmute
                    </button>
                  </div>
                ))}
              </div>
            )}

            {leftTab === 'guide' && (
              <div style={{ fontSize: '0.75rem', lineHeight: 1.45, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div><strong>Move:</strong> <code>Z / X</code> (or <code>A/D</code>, <code>←/→</code>)</div>
                <div><strong>High Jump:</strong> <code>Backspace</code> · <strong>Long Jump:</strong> <code>Enter</code></div>
                <div><strong>Aim &amp; Fire:</strong> Hold Left-Click to charge, Right-Click cancels; <code>Alt</code> Extends.</div>
                <div><strong>Units &amp; Fuse:</strong> <code>C / N</code> cycles minions; <code>1–5</code> sets bomb fuse.</div>
                <div><strong>Camera:</strong> <code>Q / E</code> pan, Right-drag, or <code>Scroll</code> to zoom.</div>
                <div style={{ marginTop: 4 }}><strong style={{ color: 'var(--sky-blue-title)' }}>AI Difficulties:</strong></div>
                <div>• <strong>Easy:</strong> Casual scatter for testing.</div>
                <div>• <strong>Normal:</strong> Wind &amp; shield awareness.</div>
                <div>• <strong>Archmage:</strong> Ring-out, tower-breaker &amp; minion micro solver.</div>
              </div>
            )}
          </div>

          <div className="lobby-left-actions" style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="game-btn" style={{ flex: 1 }} onClick={onEditSpellbook}>
              <BookOpen size={14} />
              Spells
            </button>
            <button type="button" className="game-btn" onClick={onOpenSettings} title="Audio & Keybind Settings">
              <Settings size={14} />
            </button>
          </div>
        </section>

        {/* Center Column: Arcane City Match Browser, Templates & P2P Join */}
        <section className="lobby-center-panel" aria-label="Arcane City Match Hub">
          <div className="arcane-city-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 className="arcane-city-title">Arcane City</h2>
              <span className="arcane-city-sub">
                {arcadeServerStatus === 'connected'
                  ? 'Live Server Connected'
                  : 'All Games & P2P Match Hub'}
              </span>
            </div>

            <form onSubmit={handleJoinSubmit} className="join-room-form">
              <input
                type="text"
                className="text-input"
                style={{ width: 150, paddingBlock: 5, fontSize: '0.8rem', textTransform: 'uppercase' }}
                placeholder="Room Code (ARC-...)"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                maxLength={10}
              />
              <button type="submit" className="game-btn game-btn-sm">
                <Globe size={13} />
                Join Room
              </button>
              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={handleSpectateClick}
                title="Spectate live P2P match"
              >
                <Eye size={13} />
                Spectate
              </button>
            </form>
          </div>

          {/* Template Match Table matching original Arcane City table aesthetic */}
          <div className="lobby-table-wrap">
            <table className="lobby-match-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Owner / Preset</th>
                  <th>Players / Rules</th>
                  <th>Rating / Mode</th>
                </tr>
              </thead>
              <tbody>
                {publicRooms.map((rm) => (
                  <tr key={rm.roomCode}>
                    <td>
                      <button
                        type="button"
                        className="game-btn game-btn-sm lobby-join-btn"
                        onClick={() =>
                          rm.status === 'spectate' || rm.status === 'playing'
                            ? onSpectateOnlineRoom(rm.roomCode)
                            : onJoinOnlineRoom(rm.roomCode)
                        }
                      >
                        {rm.status === 'join' ? <Play size={12} /> : <Eye size={12} />}
                        {rm.status === 'join' ? 'Join' : 'Spectate'}
                      </button>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, color: '#fff' }}>
                        {rm.owner} ({rm.roomCode})
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.77rem' }}>
                      {rm.players}/{rm.maxPlayers} · {rm.mapStyle} · {rm.optionsSummary}
                    </td>
                    <td>
                      <span className="game-badge gold">
                        {rm.avgRating} ELO · {rm.elapsedMinutes}m
                      </span>
                    </td>
                  </tr>
                ))}
                {QUICK_TEMPLATES.map((tpl) => (
                  <tr key={tpl.id}>
                    <td>
                      <button
                        type="button"
                        className="game-btn game-btn-sm lobby-join-btn"
                        onClick={() => onLaunchTemplate(tpl)}
                      >
                        <Play size={12} />
                        Configure
                      </button>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, color: '#fff' }}>{tpl.title}</div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.77rem' }}>
                      {tpl.subtitle}
                    </td>
                    <td>
                      <span className="game-badge gold">{tpl.badge}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Iconic Bottom Queue / Mode Action Buttons */}
          <div className="lobby-bottom-cta-row">
            <button
              type="button"
              className="lobby-cta-btn cta-ai"
              onClick={() => onLaunchTemplate(QUICK_TEMPLATES[0])}
            >
              <Bot size={16} />
              Quick AI Match
            </button>
            <button
              type="button"
              className="lobby-cta-btn cta-online"
              onClick={() => onHostOnlineRoom('rated')}
              title="Host a 1v1 Rated P2P Room"
            >
              <Trophy size={16} />
              Rated Queue (P2P)
            </button>
            <button
              type="button"
              className="lobby-cta-btn cta-online"
              onClick={() => onHostOnlineRoom('team-rated')}
              title="Host a 2v2 Team Rated P2P Room"
            >
              <Users size={16} />
              Team Rated (P2P)
            </button>
            <button
              type="button"
              className="lobby-cta-btn cta-sandbox"
              onClick={() => onLaunchTemplate(QUICK_TEMPLATES[4])}
            >
              <Gamepad2 size={16} />
              Sandbox Practice
            </button>
          </div>
        </section>

        {/* Right Column: Vertical 2x8 Saved Spellbook + Saved Outfit Pedestal */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
          <VerticalSpellbookSidebar
            loadoutIds={loadoutIds}
            spellById={spellById}
            bookById={bookById}
            unlockedFamiliarBook={unlockedFamiliarBook}
            onEditSpellbook={onEditSpellbook}
          />
          <div
            className="lobby-profile-card"
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
          >
            <canvas
              ref={outfitCanvasRef}
              width={92}
              height={96}
              style={{ borderRadius: 4, border: '1px solid #48527a', flexShrink: 0 }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
              <strong style={{ color: 'var(--flame-gold)', fontSize: '0.8rem' }}>Saved Outfit</strong>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                Customize hat, robe, staves &amp; colors.
              </span>
              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={onOpenCharacterCreation}
              >
                <Shirt size={13} />
                Character Creation
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Lobby Chat & System Log */}
      <section className="lobby-chat-bar" aria-label="Lobby Chat">
        <div className="chat-filter-row">
          {(['all', 'lobby', 'game', 'clan', 'spectator'] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              className={`opt-chip ${chatFilter === ch ? 'is-selected' : ''}`}
              style={{ padding: '1px 7px', fontSize: '0.66rem' }}
              onClick={() => setChatFilter(ch)}
            >
              {ch.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="lobby-chat-messages">
          {visibleMessages.map((msg) => (
            <div key={msg.id} className={`chat-line ${msg.system ? 'is-system' : ''}`}>
              <span className="chat-time">{msg.timestamp}</span>{' '}
              {msg.channel && <span className="chat-channel-tag">[{msg.channel}]</span>}{' '}
              {!msg.system && <strong className="chat-sender">{msg.sender}: </strong>}
              <span>{msg.text}</span>
            </div>
          ))}
        </div>
        <form onSubmit={handleChatSubmit} className="lobby-chat-input-row">
          <Swords size={14} color="#ffd447" />
          <input
            type="text"
            className="lobby-chat-input"
            placeholder={`${playerName || 'Archmage'}: Say something in Arcane City...`}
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
    </div>
  );
};
