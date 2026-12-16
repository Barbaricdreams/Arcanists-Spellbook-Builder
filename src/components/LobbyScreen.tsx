import React, { useState } from 'react';
import {
  Bot,
  BookOpen,
  Gamepad2,
  Globe,
  Play,
  Send,
  Swords,
  Users,
} from 'lucide-react';
import type { Spell, Spellbook } from '../types/spells';
import type { ChatMessage } from '../types/match';
import { QUICK_TEMPLATES, type QuickMatchTemplate } from '../utils/matchStorage';
import { WandsBundleIcon } from './Icons';
import { VerticalSpellbookSidebar } from './VerticalSpellbookSidebar';

interface LobbyScreenProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  loadoutIds: string[];
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  unlockedFamiliarBook: Spellbook | null;
  chatMessages: ChatMessage[];
  onSendChat: (text: string) => void;
  onEditSpellbook: () => void;
  onLaunchTemplate: (template: QuickMatchTemplate) => void;
  onHostOnlineRoom: () => void;
  onJoinOnlineRoom: (roomCode: string) => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  playerName,
  onChangePlayerName,
  loadoutIds,
  spellById,
  bookById,
  unlockedFamiliarBook,
  chatMessages,
  onSendChat,
  onEditSpellbook,
  onLaunchTemplate,
  onHostOnlineRoom,
  onJoinOnlineRoom,
}) => {
  const [leftTab, setLeftTab] = useState<'lobby' | 'bots' | 'guide'>('lobby');
  const [roomInput, setRoomInput] = useState('');
  const [chatInput, setChatInput] = useState('');

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomInput.trim().toUpperCase();
    if (!cleaned) return;
    onJoinOnlineRoom(cleaned.startsWith('ARC-') ? cleaned : `ARC-${cleaned}`);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  return (
    <div className="lobby-shell">
      <div className="lobby-main-grid">
        {/* Left Column: Profile + Lobby/Bots/Guide Tabs + Spell Selection button */}
        <section className="lobby-left-panel" aria-label="Arcanist Profile and Roster">
          <div className="lobby-profile-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--flame-gold)', fontWeight: 700, fontSize: '0.82rem' }}>
                <WandsBundleIcon size={20} />
                Arcanist Profile
              </span>
              <span className="game-badge gold">Web Arena</span>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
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
              className={`lobby-tab-btn ${leftTab === 'lobby' ? 'is-active' : ''}`}
              onClick={() => setLeftTab('lobby')}
            >
              Lobby
            </button>
            <button
              type="button"
              className={`lobby-tab-btn ${leftTab === 'bots' ? 'is-active' : ''}`}
              onClick={() => setLeftTab('bots')}
            >
              AI Rivals
            </button>
            <button
              type="button"
              className={`lobby-tab-btn ${leftTab === 'guide' ? 'is-active' : ''}`}
              onClick={() => setLeftTab('guide')}
            >
              Controls
            </button>
          </div>

          <div className="lobby-tab-body">
            {leftTab === 'lobby' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <div className="lobby-roster-item is-self">
                  <span>{playerName || 'Archmage'} (You)</span>
                  <span className="game-badge gold">Ready</span>
                </div>
                <div className="lobby-roster-item">
                  <span>Bot Ignis (Pyromancer)</span>
                  <span className="game-badge">AI · Normal</span>
                </div>
                <div className="lobby-roster-item">
                  <span>Bot Seraphina (Overlight)</span>
                  <span className="game-badge">AI · Normal</span>
                </div>
                <div className="lobby-roster-item">
                  <span>Bot Malakor (Underdark)</span>
                  <span className="game-badge">AI · Archmage</span>
                </div>
                <div className="lobby-roster-item">
                  <span>Bot Chronos (Cogs)</span>
                  <span className="game-badge">AI · Normal</span>
                </div>
              </div>
            )}

            {leftTab === 'bots' && (
              <div style={{ fontSize: '0.77rem', lineHeight: 1.45, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <p style={{ margin: 0 }}>
                  <strong style={{ color: 'var(--sky-blue-title)' }}>AI Bot Difficulties:</strong>
                </p>
                <div>• <strong>Easy:</strong> Casual aiming scatter, ideal for testing spells.</div>
                <div>• <strong>Normal:</strong> Compensates for wind, uses shields &amp; Familiars.</div>
                <div>• <strong>Archmage:</strong> High-precision ballistic solver &amp; aggressive Armageddon play.</div>
              </div>
            )}

            {leftTab === 'guide' && (
              <div style={{ fontSize: '0.76rem', lineHeight: 1.45, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div><strong>Move:</strong> <code>A / D</code> or <code>← / →</code></div>
                <div><strong>Short Hop:</strong> <code>W / ↑</code> · <strong>High Jump:</strong> <code>Space</code></div>
                <div><strong>Aim &amp; Fire:</strong> Move mouse to aim trajectory, click canvas (or press <code>F</code>) to cast!</div>
                <div><strong>Targeted Spells:</strong> Click destination directly on the battlefield.</div>
                <div><strong>Camera:</strong> Drag minimap, hold right-click drag, or <code>Scroll</code> to zoom.</div>
              </div>
            )}
          </div>

          <div className="lobby-left-actions">
            <button type="button" className="game-btn" style={{ flex: 1 }} onClick={onEditSpellbook}>
              <BookOpen size={14} />
              Spell Selection
            </button>
          </div>
        </section>

        {/* Center Column: Arcane City Match Browser, Templates & P2P Join */}
        <section className="lobby-center-panel" aria-label="Arcane City Match Hub">
          <div className="arcane-city-header">
            <h2 className="arcane-city-title">Arcane City</h2>
            <span className="arcane-city-sub">All Games &amp; Custom Match Hub</span>

            <form onSubmit={handleJoinSubmit} className="join-room-form">
              <input
                type="text"
                className="text-input"
                style={{ width: 155, paddingBlock: 5, fontSize: '0.8rem', textTransform: 'uppercase' }}
                placeholder="Room Code (ARC-...)"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                maxLength={10}
              />
              <button type="submit" className="game-btn game-btn-sm">
                <Globe size={13} />
                Join Room
              </button>
            </form>
          </div>

          {/* Template Match Table matching original Arcane City table aesthetic */}
          <div className="lobby-table-wrap">
            <table className="lobby-match-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Match Preset</th>
                  <th>Rules &amp; Map</th>
                  <th>Mode</th>
                </tr>
              </thead>
              <tbody>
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
              onClick={onHostOnlineRoom}
            >
              <Users size={16} />
              Host Online Room (P2P)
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

        {/* Right Column: Authentic Vertical 2x8 Saved Spellbook */}
        <VerticalSpellbookSidebar
          loadoutIds={loadoutIds}
          spellById={spellById}
          bookById={bookById}
          unlockedFamiliarBook={unlockedFamiliarBook}
          onEditSpellbook={onEditSpellbook}
        />
      </div>

      {/* Bottom Lobby Chat & System Log */}
      <section className="lobby-chat-bar" aria-label="Lobby Chat">
        <div className="lobby-chat-messages">
          {chatMessages.map((msg) => (
            <div key={msg.id} className={`chat-line ${msg.system ? 'is-system' : ''}`}>
              <span className="chat-time">{msg.timestamp}</span>{' '}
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
