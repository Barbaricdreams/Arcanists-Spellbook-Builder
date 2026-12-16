import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Flag,
  Flame,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trophy,
  Wind,
} from 'lucide-react';
import type { Spell, Spellbook } from '../types/spells';
import type {
  LobbyPlayerSlot,
  MatchSettings,
  MatchUiSnapshot,
  TurnActionPacket,
} from '../types/match';
import { MatchEngine, type AimOverlayState } from '../engine/matchEngine';
import { computeBotDecision } from '../engine/botAI';
import { FamiliarSprite, SpellSigilIcon } from './Icons';

interface MatchArenaProps {
  settings: MatchSettings;
  slots: LobbyPlayerSlot[];
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  isOnlineMatch: boolean;
  isOnlineHost: boolean;
  myPeerId: string | null;
  incomingPackets: TurnActionPacket[];
  onConsumePackets: () => void;
  onBroadcastPacket: (packet: TurnActionPacket) => void;
  onExitToSetup: () => void;
  onEditSpellbook: () => void;
}

export const MatchArena: React.FC<MatchArenaProps> = ({
  settings,
  slots,
  spellById,
  bookById,
  isOnlineMatch,
  isOnlineHost,
  myPeerId,
  incomingPackets,
  onConsumePackets,
  onBroadcastPacket,
  onExitToSetup,
  onEditSpellbook,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MatchEngine | null>(null);

  const [snapshot, setSnapshot] = useState<MatchUiSnapshot | null>(null);
  const [rematchNonce, setRematchNonce] = useState(0);
  const [power, setPower] = useState(72);
  const [hoveredHotbarSpell, setHoveredHotbarSpell] = useState<Spell | null>(null);
  const [showLog, setShowLog] = useState(true);

  // Camera & Input Refs
  const camRef = useRef({ x: 800, y: 450, zoom: 1.0, manualPan: false });
  const aimRef = useRef<AimOverlayState>({
    angleRad: -Math.PI / 4,
    power: 72,
    targetX: 800,
    targetY: 450,
    selectedSpellId: 'arcane-gate',
    showTrajectory: true,
  });
  const keysRef = useRef<Set<string>>(new Set());
  const draggingCamRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const aiPendingTurnRef = useRef<string>('');

  // Keep aim power synced
  useEffect(() => {
    aimRef.current.power = power;
  }, [power]);

  // Initialize MatchEngine
  useEffect(() => {
    const engine = new MatchEngine(settings, slots, spellById, bookById, (snap) => {
      setSnapshot(snap);
    });
    engineRef.current = engine;
    const firstWiz = engine.getActiveWizard();
    camRef.current = {
      x: firstWiz?.x ?? engine.terrain.width / 2,
      y: firstWiz?.y ?? engine.terrain.height / 2,
      zoom: 1.0,
      manualPan: false,
    };
    aimRef.current.selectedSpellId = engine.selectedSpellId;
    aiPendingTurnRef.current = '';
    return () => {
      engineRef.current = null;
    };
  }, [settings, slots, spellById, bookById, rematchNonce]);

  // Apply incoming P2P packets
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || incomingPackets.length === 0) return;
    for (const pkt of incomingPackets) {
      engine.applyTurnActionPacket(pkt);
    }
    onConsumePackets();
  }, [incomingPackets, onConsumePackets]);

  // Main 60 FPS Simulation & Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const engine = engineRef.current;
      const canvas = canvasRef.current;
      if (engine && canvas) {
        // Resize canvas to physical container
        const rect = canvas.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          (canvas.width !== Math.round(rect.width) ||
            canvas.height !== Math.round(rect.height))
        ) {
          canvas.width = Math.round(rect.width);
          canvas.height = Math.round(rect.height);
        }

        const active = engine.getActiveWizard();
        const isLocalHumanTurn =
          active &&
          active.controller === 'human' &&
          (!isOnlineMatch || !active.peerId || active.peerId === myPeerId);

        // Keyboard movement for local human turn
        if (isLocalHumanTurn && engine.phase === 'aiming') {
          const keys = keysRef.current;
          let dx = 0;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
          const jump = keys.has('Space')
            ? 'high'
            : keys.has('KeyW') || keys.has('ArrowUp')
              ? 'short'
              : 'none';
          if (dx !== 0 || jump !== 'none') {
            engine.moveActiveWizard(dx, jump);
            if (isOnlineMatch && active) {
              onBroadcastPacket({
                type: 'MOVE_POS',
                wizardId: active.id,
                x: active.x,
                y: active.y,
                vx: active.vx,
                vy: active.vy,
                facing: active.facing,
                grounded: active.grounded,
              });
            }
          }
        }

        // Camera Pan keys (Q / E)
        if (keysRef.current.has('KeyQ')) {
          camRef.current.manualPan = true;
          camRef.current.x -= 9;
        }
        if (keysRef.current.has('KeyE')) {
          camRef.current.manualPan = true;
          camRef.current.x += 9;
        }

        // AI Bot Turn Scheduling (Host runs AI in online matches; local runs offline)
        if (
          active &&
          active.controller === 'ai' &&
          engine.phase === 'aiming' &&
          (!isOnlineMatch || isOnlineHost)
        ) {
          const turnKey = `${engine.turnNumber}-${active.id}`;
          if (aiPendingTurnRef.current !== turnKey) {
            aiPendingTurnRef.current = turnKey;
            window.setTimeout(() => {
              const cur = engineRef.current;
              if (!cur || cur.phase !== 'aiming') return;
              const bot = cur.getActiveWizard();
              if (!bot || bot.id !== active.id) return;

              const decision = computeBotDecision(cur, bot);
              if (decision.action === 'upgrade-familiar') {
                cur.upgradeFamiliar(bot.id);
                if (isOnlineMatch) {
                  onBroadcastPacket({ type: 'UPGRADE_FAMILIAR', wizardId: bot.id });
                }
                const followUp = computeBotDecision(cur, bot);
                if (followUp.spellId) {
                  cur.castSpell(
                    bot.id,
                    followUp.spellId,
                    followUp.angleRad ?? -0.6,
                    followUp.power ?? 70,
                    followUp.targetX ?? bot.x,
                    followUp.targetY ?? bot.y
                  );
                  if (isOnlineMatch) {
                    onBroadcastPacket({
                      type: 'CAST_SPELL',
                      wizardId: bot.id,
                      spellId: followUp.spellId,
                      angleRad: followUp.angleRad ?? -0.6,
                      power: followUp.power ?? 70,
                      targetX: followUp.targetX ?? bot.x,
                      targetY: followUp.targetY ?? bot.y,
                    });
                  }
                }
              } else if (decision.spellId) {
                cur.castSpell(
                  bot.id,
                  decision.spellId,
                  decision.angleRad ?? -0.6,
                  decision.power ?? 70,
                  decision.targetX ?? bot.x,
                  decision.targetY ?? bot.y
                );
                if (isOnlineMatch) {
                  onBroadcastPacket({
                    type: 'CAST_SPELL',
                    wizardId: bot.id,
                    spellId: decision.spellId,
                    angleRad: decision.angleRad ?? -0.6,
                    power: decision.power ?? 70,
                    targetX: decision.targetX ?? bot.x,
                    targetY: decision.targetY ?? bot.y,
                  });
                }
              }
            }, 680);
          }
        }

        // Step Physics
        engine.stepFrame(dt);

        // Smooth camera auto-follow (projectile > active wizard) unless manually panned
        if (!camRef.current.manualPan) {
          const followTarget =
            engine.projectiles[0] ?? engine.getActiveWizard() ?? { x: 800, y: 450 };
          camRef.current.x += (followTarget.x - camRef.current.x) * 0.1;
          camRef.current.y += (followTarget.y - camRef.current.y) * 0.1;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          aimRef.current.selectedSpellId = engine.selectedSpellId;
          engine.render(
            ctx,
            canvas.width,
            canvas.height,
            camRef.current.x,
            camRef.current.y,
            camRef.current.zoom,
            aimRef.current
          );
        }

        if (minimapRef.current) {
          engine.renderMinimap(
            minimapRef.current,
            camRef.current.x,
            camRef.current.y,
            canvas.width,
            canvas.height,
            camRef.current.zoom
          );
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [isOnlineMatch, isOnlineHost, myPeerId, onBroadcastPacket]);

  // Global keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysRef.current.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
      }
      if (e.code === 'KeyF') {
        handleFireSelected();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { wx: 800, wy: 450 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = (sx - canvas.width / 2) / camRef.current.zoom + camRef.current.x;
    const wy = (sy - canvas.height / 2) / camRef.current.zoom + camRef.current.y;
    return { wx, wy };
  };

  const activeWizard = useMemo(
    () => snapshot?.wizards.find((w) => w.id === snapshot.activeWizardId) ?? null,
    [snapshot]
  );

  const canControlActive = Boolean(
    activeWizard &&
      activeWizard.controller === 'human' &&
      snapshot?.phase === 'aiming' &&
      (!isOnlineMatch || !activeWizard.peerId || activeWizard.peerId === myPeerId)
  );

  const handleFireSelected = () => {
    const engine = engineRef.current;
    if (!engine || !canControlActive || !activeWizard) return;
    camRef.current.manualPan = false;
    const ok = engine.castSpell(
      activeWizard.id,
      engine.selectedSpellId,
      aimRef.current.angleRad,
      aimRef.current.power,
      aimRef.current.targetX,
      aimRef.current.targetY
    );
    if (ok && isOnlineMatch) {
      onBroadcastPacket({
        type: 'CAST_SPELL',
        wizardId: activeWizard.id,
        spellId: engine.selectedSpellId,
        angleRad: aimRef.current.angleRad,
        power: aimRef.current.power,
        targetX: aimRef.current.targetX,
        targetY: aimRef.current.targetY,
      });
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (draggingCamRef.current.active) {
      const dx = (e.clientX - draggingCamRef.current.lastX) / camRef.current.zoom;
      const dy = (e.clientY - draggingCamRef.current.lastY) / camRef.current.zoom;
      draggingCamRef.current.lastX = e.clientX;
      draggingCamRef.current.lastY = e.clientY;
      camRef.current.manualPan = true;
      camRef.current.x -= dx;
      camRef.current.y -= dy;
      return;
    }

    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    aimRef.current.targetX = wx;
    aimRef.current.targetY = wy;
    if (activeWizard) {
      aimRef.current.angleRad = Math.atan2(wy - (activeWizard.y - 8), wx - activeWizard.x);
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 2) {
      draggingCamRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      return;
    }
    if (e.button === 0 && canControlActive) {
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      aimRef.current.targetX = wx;
      aimRef.current.targetY = wy;
      if (activeWizard) {
        aimRef.current.angleRad = Math.atan2(wy - (activeWizard.y - 8), wx - activeWizard.x);
      }
      handleFireSelected();
    }
  };

  const handleCanvasMouseUp = () => {
    draggingCamRef.current.active = false;
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    camRef.current.zoom = Math.max(0.65, Math.min(1.65, camRef.current.zoom + delta));
  };

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const mm = minimapRef.current;
    const engine = engineRef.current;
    if (!mm || !engine) return;
    const rect = mm.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    camRef.current.manualPan = true;
    camRef.current.x = rx * engine.terrain.width;
    camRef.current.y = ry * engine.terrain.height;
  };

  const handleSelectSpell = (spellId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.selectedSpellId = spellId;
    aimRef.current.selectedSpellId = spellId;
    engine.emitSnapshot();
  };

  const handlePassTurn = () => {
    const engine = engineRef.current;
    if (!engine || !canControlActive || !activeWizard) return;
    engine.endTurn();
    if (isOnlineMatch) {
      onBroadcastPacket({ type: 'END_TURN', wizardId: activeWizard.id });
    }
  };

  const handleUpgradeFamiliar = () => {
    const engine = engineRef.current;
    if (!engine || !canControlActive || !activeWizard) return;
    if (engine.upgradeFamiliar(activeWizard.id) && isOnlineMatch) {
      onBroadcastPacket({ type: 'UPGRADE_FAMILIAR', wizardId: activeWizard.id });
    }
  };

  const handleSurrender = () => {
    const engine = engineRef.current;
    if (!engine || !activeWizard) return;
    const targetWiz =
      activeWizard.controller === 'human'
        ? activeWizard
        : snapshot?.wizards.find((w) => w.alive && w.controller === 'human');
    if (!targetWiz) return;
    engine.surrenderWizard(targetWiz.id);
    if (isOnlineMatch) {
      onBroadcastPacket({ type: 'SURRENDER', wizardId: targetWiz.id });
    }
  };

  const activeBook = activeWizard?.familiarBookId
    ? bookById.get(activeWizard.familiarBookId) ?? null
    : null;
  const displaySpell = hoveredHotbarSpell ?? (snapshot ? spellById.get(snapshot.selectedSpellId) ?? null : null);

  return (
    <div className="arena-shell">
      {/* Main Battlefield Canvas */}
      <canvas
        ref={canvasRef}
        className="arena-canvas"
        onMouseMove={handleCanvasMouseMove}
        onMouseDown={handleCanvasMouseDown}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp}
        onWheel={handleCanvasWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Top HUD Overlay (matches screenshot 4) */}
      {snapshot && (
        <div className="arena-top-hud">
          {/* Top-Left: Active Wizard HP/Shield Cards */}
          <div className="arena-wizards-strip">
            {snapshot.wizards.map((w) => {
              const isTurn = w.id === snapshot.activeWizardId;
              return (
                <div
                  key={w.id}
                  className={`arena-wiz-card ${isTurn ? 'is-turn' : ''} ${
                    !w.alive ? 'is-dead' : ''
                  }`}
                >
                  <div className="arena-wiz-name">
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: w.color,
                        display: 'inline-block',
                      }}
                    />
                    {w.name}
                  </div>
                  <div className="arena-wiz-bars">
                    <span className="arena-hp-badge">
                      {w.hp}/{w.maxHp}
                    </span>
                    {w.shield > 0 && (
                      <span className="arena-shield-badge">+{w.shield}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Top-Center: Turn Counter, Timer & Wind */}
          <div className="arena-clock-box">
            <div className="arena-turn-num" title="Current Round">
              T{snapshot.turnNumber}
            </div>
            <div className="arena-timer-num" title="Seconds Remaining">
              {snapshot.timeLeftSeconds}s
            </div>
            <div className="arena-wind-pill" title="Wind Acceleration">
              <Wind size={13} />
              <span>
                {snapshot.wind >= 0 ? '→' : '←'} {Math.abs(Math.round(snapshot.wind * 1000))}
              </span>
            </div>
            {snapshot.armageddonActive && (
              <span className="game-badge warn">
                <Flame size={11} />
                ARMAGEDDON
              </span>
            )}
          </div>

          {/* Top-Right: Camera Reset, Surrender, Exit */}
          <div className="arena-top-controls">
            <button
              type="button"
              className="game-btn game-btn-sm"
              onClick={() => {
                camRef.current.manualPan = false;
                camRef.current.zoom = 1.0;
              }}
              title="Re-center camera on active wizard"
            >
              <Crosshair size={13} />
              Center
            </button>
            <button
              type="button"
              className="game-btn game-btn-sm game-btn-danger"
              onClick={handleSurrender}
              disabled={snapshot.phase === 'finished'}
            >
              <Flag size={13} />
              Surrender
            </button>
            <button type="button" className="game-btn game-btn-sm" onClick={onExitToSetup}>
              Lobby / Setup
            </button>
          </div>
        </div>
      )}

      {/* Bottom HUD: Crimson-Gold 16-Slot Spell Hotbar (Left) + Minimap (Right) */}
      {snapshot && activeWizard && (
        <div className="arena-bottom-hud">
          <div className="arena-bottom-left">
            {/* Collapsible Combat Log */}
            {showLog && (
              <div className="arena-combat-log">
                {snapshot.logs.slice(0, 6).map((entry) => (
                  <div key={entry.id} className={`arena-log-line tone-${entry.tone}`}>
                    <strong>[T{entry.turn}]</strong> {entry.text}
                  </div>
                ))}
              </div>
            )}

            {/* Power Slider + Hovered Spell Banner + Action Controls */}
            <div className="arena-action-strip">
              <label className="arena-power-control">
                <span>Power: <strong>{power}%</strong></span>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={power}
                  onChange={(e) => setPower(Number(e.target.value))}
                />
              </label>

              {displaySpell && (
                <span className="arena-spell-banner">
                  <strong>{displaySpell.name}</strong> ({displaySpell.spellType})
                  {displaySpell.damage ? ` · ${displaySpell.damage}` : ''}
                </span>
              )}

              <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
                {activeBook && (
                  <button
                    type="button"
                    className="game-btn game-btn-sm"
                    disabled={
                      !canControlActive ||
                      activeWizard.familiarLevel >= 5 ||
                      activeWizard.hp <= 20
                    }
                    onClick={handleUpgradeFamiliar}
                    title={`Level ${activeBook.familiar.name} (-20 HP)`}
                  >
                    <Sparkles size={12} />
                    {activeBook.familiar.name} Lv{activeWizard.familiarLevel} (-20 HP)
                  </button>
                )}
                <button
                  type="button"
                  className="game-btn game-btn-sm"
                  disabled={!canControlActive}
                  onClick={handlePassTurn}
                >
                  <SkipForward size={12} />
                  Pass Turn
                </button>
                <button
                  type="button"
                  className="game-btn game-btn-sm"
                  onClick={() => setShowLog((v) => !v)}
                >
                  {showLog ? 'Hide Log' : 'Show Log'}
                </button>
              </div>
            </div>

            {/* Iconic Crimson-and-Gold Spellbook Hotbar */}
            <div className="arena-crimson-hotbar" aria-label="In-Match Spell Hotbar">
              {activeBook && (
                <div className="arena-familiar-orb" title={`${activeBook.familiar.name} Lv ${activeWizard.familiarLevel}`}>
                  <FamiliarSprite book={activeBook} size={28} />
                  <span>Lv{activeWizard.familiarLevel}</span>
                </div>
              )}

              {[...activeWizard.spellIds, ...activeWizard.familiarSpells].map((sid) => {
                const spell = spellById.get(sid);
                const cfg = engineRef.current?.combatById.get(sid);
                if (!spell || !cfg) return null;

                const book = bookById.get(spell.bookId);
                const check = engineRef.current?.canWizardCastSpell(activeWizard, sid) ?? {
                  ok: false,
                };
                const used = activeWizard.chargesUsed[sid] ?? 0;
                const remCharges =
                  settings.sandbox || cfg.maxCharges < 0
                    ? null
                    : Math.max(0, cfg.maxCharges - used);
                const cd = activeWizard.cooldowns[sid] ?? 0;
                const isSelected = snapshot.selectedSpellId === sid;

                return (
                  <button
                    key={sid}
                    type="button"
                    className={`arena-hotbar-btn ${isSelected ? 'is-selected' : ''} ${
                      !check.ok ? 'is-disabled' : ''
                    }`}
                    onClick={() => handleSelectSpell(sid)}
                    onMouseEnter={() => setHoveredHotbarSpell(spell)}
                    onMouseLeave={() => setHoveredHotbarSpell(null)}
                    title={check.ok ? `${spell.name} — Click to select` : `${spell.name}: ${check.reason}`}
                  >
                    <SpellSigilIcon
                      spell={spell}
                      accentColor={book?.accentColor ?? '#8b5cf6'}
                      size={30}
                    />
                    {remCharges !== null && (
                      <span className="hotbar-charge-tag">{remCharges}</span>
                    )}
                    {cd > 0 && <span className="hotbar-cd-overlay">{cd}t</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom-Right Interactive Minimap */}
          <div className="arena-minimap-frame">
            <canvas
              ref={minimapRef}
              width={216}
              height={122}
              className="arena-minimap-canvas"
              onMouseDown={handleMinimapClick}
              onMouseMove={(e) => {
                if (e.buttons === 1) handleMinimapClick(e);
              }}
              title="Click or drag minimap to pan camera"
            />
          </div>
        </div>
      )}

      {/* Victory Overlay */}
      {snapshot?.phase === 'finished' && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 500, textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <Trophy size={48} color="#ffd447" />
            </div>
            <h2 className="modal-title" style={{ fontSize: '1.45rem' }}>
              {snapshot.winnerLabel}
            </h2>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Completed in {snapshot.turnNumber} turns on {settings.mapStyle}.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
              {snapshot.wizards.map((w) => (
                <div key={w.id} className="saved-build-row">
                  <span style={{ fontWeight: 700, color: w.color }}>{w.name}</span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {w.damageDealt} dmg · {w.spellsCast} casts · {w.alive ? `${w.hp} HP left` : 'Defeated'}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 6 }}>
              <button
                type="button"
                className="game-btn"
                onClick={() => setRematchNonce((n) => n + 1)}
              >
                <RotateCcw size={14} />
                Rematch
              </button>
              <button type="button" className="game-btn" onClick={onExitToSetup}>
                Match Setup
              </button>
              <button type="button" className="game-btn" onClick={onEditSpellbook}>
                Spell Selection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
