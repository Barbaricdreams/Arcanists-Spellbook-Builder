import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Crosshair,
  Download,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Upload,
  Wind,
  XCircle,
} from 'lucide-react';
import type { Spell, Spellbook } from '../types/spells';
import type { MatchUiSnapshot } from '../types/match';
import { createInitialAimState } from '../engine/aiming';
import { FIXED_DT } from '../engine/physics';
import { findShelteringTower } from '../engine/towerMechanics';
import {
  ReplayPlayer,
  downloadReplayFile,
  parseReplay,
  type ReplayFile,
} from '../engine/replay';

interface ReplayViewerProps {
  file: ReplayFile;
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  onBack: () => void;
  onImportReplay: (file: ReplayFile) => void;
}

const SPEEDS = [0.5, 1, 2, 4] as const;

export const ReplayViewer: React.FC<ReplayViewerProps> = ({
  file,
  spellById,
  bookById,
  onBack,
  onImportReplay,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [snapshot, setSnapshot] = useState<MatchUiSnapshot | null>(null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [framePos, setFramePos] = useState(0);
  const [showLog, setShowLog] = useState(true);
  const [verified, setVerified] = useState<boolean | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const playerRef = useRef<ReplayPlayer | null>(null);
  const playingRef = useRef(playing);
  const speedRef = useRef(speed);
  playingRef.current = playing;
  speedRef.current = speed;

  const camRef = useRef({ x: 800, y: 450, zoom: 1.0, manualPan: false });
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const idleAimRef = useRef({
    ...createInitialAimState('arcane-gate'),
    showTrajectory: false,
  });

  useEffect(() => {
    const player = new ReplayPlayer(file, spellById, bookById, (snap) => setSnapshot(snap));
    playerRef.current = player;
    const first = player.engine.getActiveWizard();
    camRef.current = {
      x: first?.x ?? player.engine.terrain.width / 2,
      y: first?.y ?? player.engine.terrain.height / 2,
      zoom: 1.0,
      manualPan: false,
    };
    player.engine.emitSnapshot();
    setFramePos(0);
    setVerified(null);
    setPlaying(true);
    return () => {
      playerRef.current = null;
    };
  }, [file, spellById, bookById]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      keysRef.current.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    const onBlur = () => keysRef.current.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const player = playerRef.current;
      const canvas = canvasRef.current;

      if (player && canvas) {
        const rect = canvas.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          (canvas.width !== Math.round(rect.width) || canvas.height !== Math.round(rect.height))
        ) {
          canvas.width = Math.round(rect.width);
          canvas.height = Math.round(rect.height);
        }

        if (playingRef.current && !player.done) {
          acc += dt * speedRef.current;
          let steps = 0;
          while (acc + 1e-9 >= FIXED_DT && !player.done && steps < 12) {
            player.stepFrames(1);
            acc -= FIXED_DT;
            steps += 1;
          }
          if (steps > 0) {
            player.engine.emitSnapshot();
            setFramePos(player.frame);
          }
          if (player.done) {
            setPlaying(false);
            setVerified(player.verify());
          }
        }

        if (keysRef.current.has('KeyQ') || keysRef.current.has('ArrowLeft')) {
          camRef.current.manualPan = true;
          camRef.current.x -= 9;
        }
        if (keysRef.current.has('KeyE') || keysRef.current.has('ArrowRight')) {
          camRef.current.manualPan = true;
          camRef.current.x += 9;
        }

        if (!camRef.current.manualPan) {
          const target =
            player.engine.projectiles[0] ??
            player.engine.getSelectedMinion() ??
            player.engine.getActiveWizard() ?? { x: 800, y: 450 };
          camRef.current.x += (target.x - camRef.current.x) * 0.12;
          camRef.current.y += (target.y - camRef.current.y) * 0.12;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          player.engine.render(
            ctx,
            canvas.width,
            canvas.height,
            camRef.current.x,
            camRef.current.y,
            camRef.current.zoom,
            idleAimRef.current
          );
        }

        if (minimapRef.current) {
          player.engine.renderMinimap(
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
  }, []);

  const turnOptions = useMemo(() => {
    const startTurn = file.settings.ftt || file.settings.ntps ? 0 : 1;
    const endTurn = Math.max(startTurn, file.result.turns);
    const list: number[] = [];
    for (let t = startTurn; t <= endTurn; t++) list.push(t);
    return list;
  }, [file]);

  const handleRestart = () => {
    const player = playerRef.current;
    if (!player) return;
    player.reset();
    player.engine.emitSnapshot();
    setFramePos(0);
    setVerified(null);
    setPlaying(true);
  };

  const handleSeekTurn = (turn: number) => {
    const player = playerRef.current;
    if (!player) return;
    player.seekToTurn(turn);
    player.engine.emitSnapshot();
    setFramePos(player.frame);
    setVerified(player.done ? player.verify() : null);
  };

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const mm = minimapRef.current;
    const player = playerRef.current;
    if (!mm || !player) return;
    const rect = mm.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    camRef.current.manualPan = true;
    camRef.current.x = rx * player.engine.terrain.width;
    camRef.current.y = ry * player.engine.terrain.height;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const text = await f.text();
      const parsed = parseReplay(text);
      setImportError(null);
      onImportReplay(parsed);
    } catch {
      setImportError('Invalid .arcreplay.json file');
    }
  };

  const progressPct =
    file.result.totalFrames > 0
      ? Math.min(100, Math.round((framePos / file.result.totalFrames) * 100))
      : 100;

  return (
    <div className="arena-shell">
      <canvas
        ref={canvasRef}
        className="arena-canvas"
        onMouseDown={(e) => {
          if (e.button === 2 || e.button === 0) {
            dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
          }
        }}
        onMouseMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = (e.clientX - dragRef.current.lastX) / camRef.current.zoom;
          const dy = (e.clientY - dragRef.current.lastY) / camRef.current.zoom;
          dragRef.current.lastX = e.clientX;
          dragRef.current.lastY = e.clientY;
          camRef.current.manualPan = true;
          camRef.current.x -= dx;
          camRef.current.y -= dy;
        }}
        onMouseUp={() => {
          dragRef.current.active = false;
        }}
        onMouseLeave={() => {
          dragRef.current.active = false;
        }}
        onWheel={(e) => {
          const delta = e.deltaY > 0 ? -0.1 : 0.1;
          camRef.current.zoom = Math.max(0.6, Math.min(1.65, camRef.current.zoom + delta));
        }}
        onContextMenu={(e) => e.preventDefault()}
      />

      {snapshot && (
        <div className="arena-top-hud">
          <div className="arena-wizards-strip">
            {snapshot.wizards.map((w) => {
              const isTurn = w.id === snapshot.activeWizardId;
              const shelter = findShelteringTower(w, snapshot.towers);
              const combinedHp = shelter ? w.hp + shelter.hp : w.hp;
              return (
                <div
                  key={w.id}
                  className={`arena-wiz-card ${isTurn ? 'is-turn' : ''} ${!w.alive ? 'is-dead' : ''}`}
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
                      {shelter ? `${combinedHp} (${w.hp}+${shelter.hp})` : `${w.hp}/${w.maxHp}`}
                    </span>
                    {w.shield > 0 && <span className="arena-shield-badge">+{w.shield}</span>}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="arena-clock-box">
            <span className="game-badge gold">REPLAY</span>
            <div className="arena-turn-num">
              T{snapshot.turnNumber}/{file.result.turns}
            </div>
            <div className="arena-wind-pill">
              <Wind size={13} />
              <span>
                {snapshot.windEnabled
                  ? `${snapshot.wind >= 0 ? '→' : '←'} ${Math.abs(Math.round(snapshot.wind * 1000))}`
                  : 'Off'}
              </span>
            </div>
          </div>

          <div className="arena-top-controls">
            <button
              type="button"
              className="game-btn game-btn-sm"
              onClick={() => {
                camRef.current.manualPan = false;
                camRef.current.zoom = 1.0;
              }}
            >
              <Crosshair size={13} />
              Follow
            </button>
            <button
              type="button"
              className="game-btn game-btn-sm"
              onClick={() => downloadReplayFile(file)}
            >
              <Download size={13} />
              Export
            </button>
            <button
              type="button"
              className="game-btn game-btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} />
              Import
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.arcreplay.json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            <button type="button" className="game-btn game-btn-sm" onClick={onBack}>
              <ArrowLeft size={13} />
              Lobby
            </button>
          </div>
        </div>
      )}

      {/* Completion & Hash Verification Banner */}
      {verified !== null && (
        <div className="replay-done-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {verified ? (
              <CheckCircle2 size={18} color="#4ade80" />
            ) : (
              <XCircle size={18} color="#fb7185" />
            )}
            <strong style={{ color: verified ? '#4ade80' : '#fb7185' }}>
              {verified ? 'Deterministic Hash Verified' : 'Hash Mismatch Detected'}
            </strong>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
              · {file.result.winnerLabel ?? 'Replay Complete'}
            </span>
          </div>
          <button type="button" className="game-btn game-btn-sm" onClick={handleRestart}>
            <RotateCcw size={13} />
            Replay Again
          </button>
        </div>
      )}

      {importError && (
        <div className="replay-done-banner" style={{ borderColor: '#ef4444' }}>
          <span style={{ color: '#fca5a5' }}>{importError}</span>
        </div>
      )}

      {snapshot && (
        <div className="arena-bottom-hud">
          <div className="arena-bottom-left">
            {showLog && (
              <div className="arena-combat-log">
                {snapshot.logs.slice(0, 5).map((entry) => (
                  <div key={entry.id} className={`arena-log-line tone-${entry.tone}`}>
                    <strong>[T{entry.turn}]</strong> {entry.text}
                  </div>
                ))}
              </div>
            )}

            <div className="replay-transport-bar">
              <button type="button" className="game-btn game-btn-sm" onClick={handleRestart} title="Restart">
                <RotateCcw size={13} />
              </button>
              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={() => handleSeekTurn(Math.max(turnOptions[0] ?? 1, snapshot.turnNumber - 1))}
                title="Previous Turn"
              >
                <SkipBack size={13} />
              </button>
              <button
                type="button"
                className="game-btn game-btn-sm game-btn-primary"
                onClick={() => setPlaying((p) => !p)}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={() =>
                  handleSeekTurn(Math.min(file.result.turns, snapshot.turnNumber + 1))
                }
                title="Next Turn"
              >
                <SkipForward size={13} />
              </button>

              <span className="opt-divider" />

              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className={`opt-chip ${speed === sp ? 'is-selected' : ''}`}
                  onClick={() => setSpeed(sp)}
                >
                  {sp}×
                </button>
              ))}

              <span className="opt-divider" />

              <label className="opt-inline-label">
                Turn:
                <select
                  className="game-select-sm"
                  value={snapshot.turnNumber}
                  onChange={(e) => handleSeekTurn(Number(e.target.value))}
                >
                  {turnOptions.map((t) => (
                    <option key={t} value={t}>
                      T{t}
                    </option>
                  ))}
                </select>
              </label>

              <div className="replay-progress-wrap" title={`${framePos} / ${file.result.totalFrames} frames`}>
                <div className="xp-bar-track" style={{ height: 8 }}>
                  <div className="xp-bar-fill" style={{ width: `${progressPct}%` }} />
                </div>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                  {framePos}/{file.result.totalFrames}f ({progressPct}%)
                </span>
              </div>

              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={() => setShowLog((v) => !v)}
              >
                {showLog ? 'Hide Log' : 'Show Log'}
              </button>
            </div>
          </div>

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
    </div>
  );
};
