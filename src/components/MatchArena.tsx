import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  Film,
  Flag,
  Flame,
  RotateCcw,
  Settings,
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
import { soundEngine } from '../audio/soundEngine';
import type { UserSettings } from '../utils/settingsStorage';
import { isMinionAbilityUnlocked } from '../engine/minionCatalog';
import { findShelteringTower } from '../engine/towerMechanics';
import {
  buildReplayFile,
  downloadReplayFile,
  saveReplayToLibraryAsync,
  type ReplayFile,
  type ReplayLibraryItem,
} from '../engine/replay';
import {
  loadProgression,
  recordMatch,
  saveProgression,
  type MatchRecord,
  type RecordResult,
} from '../utils/progression';
import { tournamentRoundName, type TournamentBracket } from '../utils/tournament';
import {
  advanceCharge,
  beginLeftClick,
  cancelChargeOrTarget,
  createInitialAimState,
  releaseLeftClick,
  syncAimForSpell,
} from '../engine/aiming';
import { executeBotTurn } from '../engine/botAI';
import { FamiliarSprite, SpellSigilIcon } from './Icons';

interface MatchArenaProps {
  settings: MatchSettings;
  slots: LobbyPlayerSlot[];
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  userSettings: UserSettings;
  isOnlineMatch: boolean;
  isOnlineHost: boolean;
  myPeerId: string | null;
  incomingPackets: TurnActionPacket[];
  onConsumePackets: () => void;
  onBroadcastPacket: (packet: TurnActionPacket) => void;
  onOpenSettings: () => void;
  onExitToSetup: () => void;
  onEditSpellbook: () => void;
  tournamentBracket?: TournamentBracket | null;
  tournamentRoundName?: string | null;
  onTournamentMatchComplete?: (winnerSlotId: string) => void;
  onWatchReplay?: (file: ReplayFile) => void;
  onReplaySaved?: (items: ReplayLibraryItem[]) => void;
  onProgressionUpdated?: (res: RecordResult) => void;
}

export const MatchArena: React.FC<MatchArenaProps> = ({
  settings,
  slots,
  spellById,
  bookById,
  userSettings,
  isOnlineMatch,
  isOnlineHost,
  myPeerId,
  incomingPackets,
  onConsumePackets,
  onBroadcastPacket,
  onOpenSettings,
  onExitToSetup,
  onEditSpellbook,
  tournamentBracket,
  tournamentRoundName: roundLabel,
  onTournamentMatchComplete,
  onWatchReplay,
  onReplaySaved,
  onProgressionUpdated,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MatchEngine | null>(null);

  const [snapshot, setSnapshot] = useState<MatchUiSnapshot | null>(null);
  const [rematchNonce, setRematchNonce] = useState(0);
  const [bombFuseSeconds, setBombFuseSeconds] = useState(5);
  const [arrowTargetSet, setArrowTargetSet] = useState(false);
  const [altExtendActive, setAltExtendActive] = useState(false);
  const [hoveredHotbarSpell, setHoveredHotbarSpell] = useState<Spell | null>(null);
  const [showLog, setShowLog] = useState(true);
  const [lastReplayFile, setLastReplayFile] = useState<ReplayFile | null>(null);
  const [matchReward, setMatchReward] = useState<RecordResult | null>(null);
  const [matchWinnerId, setMatchWinnerId] = useState<string | null>(null);
  const finishedHandledRef = useRef(false);

  // Camera & Input Refs
  const camRef = useRef({ x: 800, y: 450, zoom: 1.0, manualPan: false });
  const aimRef = useRef<AimOverlayState>(createInitialAimState('arcane-gate'));
  const keysRef = useRef<Set<string>>(new Set());
  const latchedJumpRef = useRef<'none' | 'high' | 'long'>('none');
  const draggingCamRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
  });
  const aiPendingTurnRef = useRef<string>('');
  const canControlActiveRef = useRef(false);
  const activeWizardRef = useRef<MatchUiSnapshot['wizards'][number] | null>(null);
  const userSettingsRef = useRef(userSettings);
  userSettingsRef.current = userSettings;
  const shakeRef = useRef(0);
  const lastTickSecRef = useRef(-1);

  useEffect(() => {
    aimRef.current.showTrajectory = userSettings.showTrajectory;
  }, [userSettings.showTrajectory]);

  // Keep aim bomb fuse synced
  useEffect(() => {
    aimRef.current.bombFuseSeconds = bombFuseSeconds;
  }, [bombFuseSeconds]);

  // Initialize MatchEngine
  useEffect(() => {
    const engine = new MatchEngine(
      settings,
      slots,
      spellById,
      bookById,
      (snap) => {
        setSnapshot(snap);
      },
      (ev) => {
        soundEngine.handleEngineEvent(ev);
        if (ev.type === 'explosion' && userSettingsRef.current.screenShake) {
          shakeRef.current = Math.max(shakeRef.current, Math.min(14, ev.radius * 0.25));
        }
      }
    );
    engineRef.current = engine;
    const firstWiz = engine.getActiveWizard();
    camRef.current = {
      x: firstWiz?.x ?? engine.terrain.width / 2,
      y: firstWiz?.y ?? engine.terrain.height / 2,
      zoom: 1.0,
      manualPan: false,
    };
    const initCfg = engine.combatById.get(engine.selectedSpellId);
    if (initCfg) {
      syncAimForSpell(aimRef.current, engine.selectedSpellId, initCfg.archetype, firstWiz?.lastShot ?? null);
    }
    setArrowTargetSet(false);
    aiPendingTurnRef.current = '';
    finishedHandledRef.current = false;
    setLastReplayFile(null);
    setMatchReward(null);
    setMatchWinnerId(null);
    return () => {
      engineRef.current = null;
    };
  }, [settings, slots, spellById, bookById, rematchNonce]);

  // Persist replay & progression once when match reaches finished phase
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || snapshot?.phase !== 'finished' || finishedHandledRef.current) return;
    finishedHandledRef.current = true;

    const replayFile = buildReplayFile(engine, settings, slots);
    setLastReplayFile(replayFile);
    void saveReplayToLibraryAsync(replayFile).then((items) => {
      onReplaySaved?.(items);
    });

    const living = engine.wizards.filter((w) => w.alive);
    const winningWiz = living.length > 0 ? living[0] : engine.wizards[0];
    setMatchWinnerId(winningWiz?.id ?? null);

    if (!settings.sandbox) {
      const localWiz =
        (myPeerId ? engine.wizards.find((w) => w.peerId === myPeerId) : undefined) ??
        engine.wizards.find((w) => w.id === slots[0]?.id) ??
        engine.wizards.find((w) => w.controller === 'human');
      if (localWiz) {
        const won = living.some((w) => w.team === localWiz.team);
        const bookSet = new Set<string>();
        for (const sid of localWiz.spellIds) {
          const b = spellById.get(sid)?.bookId;
          if (b) bookSet.add(b);
        }
        const rec: MatchRecord = {
          date: new Date().toISOString(),
          won,
          turns: engine.turnNumber,
          damageDealt: localWiz.damageDealt,
          spellsCast: localWiz.spellsCast,
          kills: localWiz.kills,
          hpRemaining: Math.max(0, localWiz.hp),
          familiarBookId: localWiz.familiarBookId,
          loadoutBookIds: [...bookSet],
          mapStyle: settings.mapStyle,
          elementDamage: engine.elementDamageBy[localWiz.id] ?? {},
          vsAI: engine.wizards.some((w) => w.id !== localWiz.id && w.controller === 'ai'),
        };
        const res = recordMatch(loadProgression(), rec);
        saveProgression(res.state);
        setMatchReward(res);
        onProgressionUpdated?.(res);
      }
    }
  }, [snapshot?.phase, settings, slots, myPeerId, spellById, onReplaySaved, onProgressionUpdated]);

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

        // Advance Hold-LMB charge gauge smoothly
        if (isLocalHumanTurn && engine.phase === 'aiming' && engine.turnDelayRemaining <= 0) {
          advanceCharge(aimRef.current, dt);
          if (aimRef.current.isCharging) {
            soundEngine.playCharge(aimRef.current.power);
          }
        } else if (aimRef.current.isCharging) {
          aimRef.current.isCharging = false;
        }

        // Countdown warning tick (<5s)
        if (engine.phase === 'aiming' && engine.turnDelayRemaining <= 0) {
          const sec = Math.ceil(engine.turnTimerSeconds);
          if (sec > 0 && sec <= 5 && sec !== lastTickSecRef.current) {
            lastTickSecRef.current = sec;
            soundEngine.playTick(sec <= 2);
          }
        }

        // Feed movement input into fixed-timestep engine using custom keybinds + fallbacks
        const kb = userSettingsRef.current.keybinds;
        if (isLocalHumanTurn && engine.phase === 'aiming') {
          const keys = keysRef.current;
          let dx = 0;
          if (keys.has(kb.walkLeft) || keys.has('KeyZ') || keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
          if (keys.has(kb.walkRight) || keys.has('KeyX') || keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
          const heldJump: 'none' | 'high' | 'long' =
            keys.has(kb.highJump) ||
            keys.has('Backspace') ||
            keys.has('ShiftLeft') ||
            keys.has('ShiftRight') ||
            keys.has('Space')
              ? 'high'
              : keys.has(kb.longJump) ||
                  keys.has('Enter') ||
                  keys.has('ControlLeft') ||
                  keys.has('ControlRight')
                ? 'long'
                : 'none';
          const jump = latchedJumpRef.current !== 'none' ? latchedJumpRef.current : heldJump;
          latchedJumpRef.current = 'none';
          engine.setMoveInput(dx, jump);
        } else {
          engine.setMoveInput(0, 'none');
        }

        // Camera Pan keys (custom panLeft / panRight or Q / E)
        if (keysRef.current.has(kb.panLeft) || keysRef.current.has('KeyQ')) {
          camRef.current.manualPan = true;
          camRef.current.x -= 9;
        }
        if (keysRef.current.has(kb.panRight) || keysRef.current.has('KeyE')) {
          camRef.current.manualPan = true;
          camRef.current.x += 9;
        }

        // AI Bot Turn Scheduling (Host runs AI in online matches; local runs offline)
        if (engine.phase !== 'aiming') {
          aiPendingTurnRef.current = '';
        }
        if (
          active &&
          active.controller === 'ai' &&
          engine.phase === 'aiming' &&
          engine.turnDelayRemaining <= 0 &&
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
              executeBotTurn(
                cur,
                bot,
                isOnlineMatch ? (packet) => onBroadcastPacket(packet) : undefined
              );
            }, 680);
          }
        }

        // Fixed-Timestep Deterministic Physics
        const steps = engine.stepAccumulated(dt);
        if (steps > 0 && isOnlineMatch && isLocalHumanTurn && active && engine.turnDelayRemaining <= 0) {
          const keys = keysRef.current;
          const moving =
            keys.has('KeyZ') ||
            keys.has('KeyX') ||
            keys.has('KeyA') ||
            keys.has('KeyD') ||
            keys.has('ArrowLeft') ||
            keys.has('ArrowRight') ||
            keys.has('Backspace') ||
            keys.has('Enter') ||
            keys.has('Space');
          if (moving) {
            const selMinion = engine.getSelectedMinion();
            if (selMinion) {
              onBroadcastPacket({
                type: 'MOVE_MINION',
                wizardId: active.id,
                minionId: selMinion.id,
                x: selMinion.x,
                y: selMinion.y,
                vx: selMinion.vx,
                vy: selMinion.vy,
                facing: selMinion.facing,
                grounded: selMinion.grounded,
              });
            } else {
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

        // Smooth camera auto-follow (projectile > selected minion > active wizard) unless manually panned
        if (!camRef.current.manualPan) {
          const followTarget =
            engine.projectiles[0] ??
            engine.getSelectedMinion() ??
            engine.getActiveWizard() ?? { x: 800, y: 450 };
          camRef.current.x += (followTarget.x - camRef.current.x) * 0.1;
          camRef.current.y += (followTarget.y - camRef.current.y) * 0.1;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          let shakeX = 0;
          let shakeY = 0;
          if (shakeRef.current > 0.25) {
            shakeX = Math.sin(now * 0.08) * shakeRef.current;
            shakeY = Math.cos(now * 0.11) * shakeRef.current * 0.7;
            shakeRef.current *= 0.86;
          } else {
            shakeRef.current = 0;
          }
          aimRef.current.selectedSpellId = engine.selectedSpellId;
          aimRef.current.showTrajectory = userSettingsRef.current.showTrajectory;
          engine.render(
            ctx,
            canvas.width,
            canvas.height,
            camRef.current.x + shakeX,
            camRef.current.y + shakeY,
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

  activeWizardRef.current = activeWizard;
  canControlActiveRef.current = canControlActive;

  // Keep aiming state synced when selected spell or active turn changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !snapshot) return;
    const cfg = engine.combatById.get(snapshot.selectedSpellId);
    if (cfg && aimRef.current.selectedSpellId !== snapshot.selectedSpellId) {
      syncAimForSpell(
        aimRef.current,
        snapshot.selectedSpellId,
        cfg.archetype,
        activeWizard?.lastShot ?? null
      );
      setArrowTargetSet(false);
    }
  }, [snapshot?.selectedSpellId, snapshot?.activeWizardId, activeWizard?.lastShot]);

  const fireMinionAbility = (powerValue: number, targetX: number, targetY: number) => {
    const engine = engineRef.current;
    const wiz = activeWizardRef.current;
    const minion = engine?.getSelectedMinion();
    if (!engine || !canControlActiveRef.current || !wiz || !minion) return;
    const abilityId = engine.selectedMinionAbilityId ?? minion.abilities[0]?.id;
    if (!abilityId) return;
    camRef.current.manualPan = false;
    const ok = engine.castMinionAbility(
      wiz.id,
      minion.id,
      abilityId,
      aimRef.current.angleRad,
      powerValue,
      targetX,
      targetY
    );
    if (ok && isOnlineMatch) {
      onBroadcastPacket({
        type: 'MINION_ABILITY',
        wizardId: wiz.id,
        minionId: minion.id,
        abilityId,
        angleRad: aimRef.current.angleRad,
        power: powerValue,
        targetX,
        targetY,
      });
    }
  };

  const fireCast = (powerValue: number, targetX: number, targetY: number) => {
    const engine = engineRef.current;
    const wiz = activeWizardRef.current;
    if (!engine || !canControlActiveRef.current || !wiz) return;
    if (engine.getSelectedMinion()) {
      fireMinionAbility(powerValue, targetX, targetY);
      return;
    }
    camRef.current.manualPan = false;
    const tx = aimRef.current.arrowTargetX ?? targetX;
    const ty = aimRef.current.arrowTargetY ?? targetY;
    const opts = {
      altExtend: aimRef.current.altExtend,
      fuseSeconds: aimRef.current.bombFuseSeconds,
    };
    const ok = engine.castSpell(
      wiz.id,
      engine.selectedSpellId,
      aimRef.current.angleRad,
      powerValue,
      tx,
      ty,
      opts
    );
    if (ok) {
      aimRef.current.lastShot = {
        angleRad: aimRef.current.angleRad,
        power: powerValue,
        spellId: engine.selectedSpellId,
      };
      aimRef.current.arrowTargetX = null;
      aimRef.current.arrowTargetY = null;
      setArrowTargetSet(false);
      if (isOnlineMatch) {
        onBroadcastPacket({
          type: 'CAST_SPELL',
          wizardId: wiz.id,
          spellId: engine.selectedSpellId,
          angleRad: aimRef.current.angleRad,
          power: powerValue,
          targetX: tx,
          targetY: ty,
          altExtend: opts.altExtend,
          fuseSeconds: opts.fuseSeconds,
        });
      }
    }
  };

  // Global keyboard bindings (stable single attachment)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      soundEngine.unlock();
      keysRef.current.add(e.code);
      const kb = userSettingsRef.current.keybinds;

      if (e.code === 'Space' || e.code === 'Backspace' || e.code === 'Enter') {
        e.preventDefault();
      }
      if (e.code === 'AltLeft' || e.code === 'AltRight' || e.altKey) {
        if (e.code === 'AltLeft' || e.code === 'AltRight') e.preventDefault();
        aimRef.current.altExtend = true;
        setAltExtendActive(true);
      }
      if (
        e.code === kb.highJump ||
        e.code === 'Backspace' ||
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'Space'
      ) {
        latchedJumpRef.current = 'high';
      } else if (
        e.code === kb.longJump ||
        e.code === 'Enter' ||
        e.code === 'ControlLeft' ||
        e.code === 'ControlRight'
      ) {
        latchedJumpRef.current = 'long';
      }

      if (e.code >= 'Digit1' && e.code <= 'Digit5') {
        const fuse = Number(e.code.replace('Digit', ''));
        aimRef.current.bombFuseSeconds = fuse;
        setBombFuseSeconds(fuse);
      }

      if (e.code === kb.cycleUnit || e.code === 'KeyC' || e.code === 'KeyN') {
        const engine = engineRef.current;
        if (engine) {
          const target = canControlActiveRef.current
            ? engine.cycleSelectedUnit()
            : engine.getActiveWizard();
          if (target) {
            camRef.current.manualPan = false;
            camRef.current.x = target.x;
            camRef.current.y = target.y;
            if (isOnlineMatch && canControlActiveRef.current && activeWizardRef.current) {
              onBroadcastPacket({
                type: 'SELECT_UNIT',
                wizardId: activeWizardRef.current.id,
                unitId: target.id,
              });
            }
          }
        }
      }

      if (e.code === 'KeyF') {
        fireCast(aimRef.current.power, aimRef.current.targetX, aimRef.current.targetY);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      if (e.code === 'AltLeft' || e.code === 'AltRight' || !e.altKey) {
        if (e.code === 'AltLeft' || e.code === 'AltRight' || (!e.altKey && aimRef.current.altExtend)) {
          aimRef.current.altExtend = false;
          setAltExtendActive(false);
        }
      }
    };
    const onBlur = () => {
      keysRef.current.clear();
      aimRef.current.altExtend = false;
      aimRef.current.isCharging = false;
      setAltExtendActive(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [isOnlineMatch, onBroadcastPacket]);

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

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (draggingCamRef.current.active) {
      const dx = (e.clientX - draggingCamRef.current.lastX) / camRef.current.zoom;
      const dy = (e.clientY - draggingCamRef.current.lastY) / camRef.current.zoom;
      if (
        Math.hypot(
          e.clientX - draggingCamRef.current.startX,
          e.clientY - draggingCamRef.current.startY
        ) > 5
      ) {
        draggingCamRef.current.moved = true;
      }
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
    const selMinion = engineRef.current?.getSelectedMinion();
    if (selMinion) {
      aimRef.current.angleRad = Math.atan2(wy - selMinion.y, wx - selMinion.x);
    } else if (activeWizard) {
      aimRef.current.angleRad = Math.atan2(wy - (activeWizard.y - 8), wx - activeWizard.x);
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    soundEngine.unlock();
    const engine = engineRef.current;
    if (!engine) return;
    const cfg = engine.combatById.get(engine.selectedSpellId);
    const selMinion = engine.getSelectedMinion();

    if (e.button === 2) {
      if (aimRef.current.isCharging) {
        cancelChargeOrTarget(aimRef.current, cfg?.archetype ?? 'projectile-ball');
        return;
      }
      draggingCamRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
      return;
    }

    if (e.button === 0 && canControlActive) {
      if (engine.turnDelayRemaining > 0) return;
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      aimRef.current.targetX = wx;
      aimRef.current.targetY = wy;

      if (selMinion && activeWizard) {
        aimRef.current.angleRad = Math.atan2(wy - selMinion.y, wx - selMinion.x);
        if (selMinion.actedThisTurn) return;
        const ab =
          selMinion.abilities.find((a) => a.id === engine.selectedMinionAbilityId) ??
          selMinion.abilities[0];
        if (!ab || !isMinionAbilityUnlocked(ab, activeWizard)) return;
        if (ab.kind === 'projectile' || ab.kind === 'bolt') {
          beginLeftClick(aimRef.current, 'projectile-ball', wx, wy);
        } else {
          fireMinionAbility(aimRef.current.power, wx, wy);
        }
        return;
      }

      if (!cfg) return;
      if (activeWizard) {
        aimRef.current.angleRad = Math.atan2(wy - (activeWizard.y - 8), wx - activeWizard.x);
      }

      const check = engine.canWizardCastSpell(activeWizard!, engine.selectedSpellId);
      if (!check.ok) return;

      const stepResult = beginLeftClick(aimRef.current, cfg.archetype, wx, wy);
      if (stepResult === 'mark-arrow') {
        setArrowTargetSet(true);
      } else if (stepResult === 'cast-instant') {
        fireCast(aimRef.current.power, wx, wy);
      }
    }
  };

  const handleCanvasMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    const cfg = engine?.combatById.get(engine.selectedSpellId);

    if (e.button === 2) {
      if (draggingCamRef.current.active && !draggingCamRef.current.moved && cfg) {
        const res = cancelChargeOrTarget(aimRef.current, cfg.archetype);
        if (res === 'cleared-arrow-target') {
          setArrowTargetSet(false);
        }
      }
      draggingCamRef.current.active = false;
      return;
    }

    if (e.button === 0) {
      const rel = releaseLeftClick(aimRef.current);
      if (rel.shouldFire) {
        fireCast(rel.power, aimRef.current.targetX, aimRef.current.targetY);
      }
    }
  };

  const handleCanvasMouseLeave = () => {
    draggingCamRef.current.active = false;
    if (aimRef.current.isCharging) {
      const engine = engineRef.current;
      const cfg = engine?.combatById.get(engine.selectedSpellId);
      if (cfg) {
        cancelChargeOrTarget(aimRef.current, cfg.archetype);
      }
    }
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
    const cfg = engine.combatById.get(spellId);
    if (cfg) {
      syncAimForSpell(aimRef.current, spellId, cfg.archetype, activeWizard?.lastShot ?? null);
    } else {
      aimRef.current.selectedSpellId = spellId;
    }
    setArrowTargetSet(false);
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

  const handleSelectUnit = (unitId: string) => {
    const engine = engineRef.current;
    if (!engine || !canControlActive || !activeWizard) return;
    if (engine.selectUnit(unitId)) {
      const target =
        unitId === activeWizard.id
          ? activeWizard
          : engine.minions.find((m) => m.id === unitId);
      if (target) {
        camRef.current.manualPan = false;
        camRef.current.x = target.x;
        camRef.current.y = target.y;
      }
      if (isOnlineMatch) {
        onBroadcastPacket({ type: 'SELECT_UNIT', wizardId: activeWizard.id, unitId });
      }
    }
  };

  const handleSelectMinionAbility = (abilityId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.selectedMinionAbilityId = abilityId;
    engine.emitSnapshot();
  };

  const activeBook = activeWizard?.familiarBookId
    ? bookById.get(activeWizard.familiarBookId) ?? null
    : null;
  const ownedMinions = useMemo(
    () =>
      snapshot && activeWizard
        ? snapshot.minions.filter((m) => m.alive && m.ownerId === activeWizard.id)
        : [],
    [snapshot, activeWizard]
  );
  const selectedMinion = useMemo(
    () =>
      snapshot && activeWizard && snapshot.selectedUnitId !== activeWizard.id
        ? ownedMinions.find((m) => m.id === snapshot.selectedUnitId) ?? null
        : null,
    [snapshot, activeWizard, ownedMinions]
  );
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
        onMouseLeave={handleCanvasMouseLeave}
        onWheel={handleCanvasWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Top HUD Overlay (matches screenshot 4) */}
      {snapshot && (
        <div className="arena-top-hud">
          {/* Top-Left: Active Wizard HP/Shield Cards (with Combined Tower HP) */}
          <div className="arena-wizards-strip">
            {snapshot.wizards.map((w) => {
              const isTurn = w.id === snapshot.activeWizardId;
              const shelter = findShelteringTower(w, snapshot.towers);
              const combinedHp = shelter ? w.hp + shelter.hp : w.hp;
              return (
                <div
                  key={w.id}
                  className={`arena-wiz-card ${isTurn ? 'is-turn' : ''} ${
                    !w.alive ? 'is-dead' : ''
                  }`}
                  title={
                    shelter
                      ? `${w.name}: ${w.hp} HP + ${shelter.hp} HP (${shelter.name})`
                      : `${w.name}: ${w.hp}/${w.maxHp} HP`
                  }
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
                    {w.mountedName && (
                      <span className="arena-mount-tag">[{w.mountedName}]</span>
                    )}
                  </div>
                  <div className="arena-wiz-bars">
                    <span className="arena-hp-badge">
                      {shelter ? `${combinedHp} (${w.hp}+${shelter.hp})` : `${w.hp}/${w.maxHp}`}
                    </span>
                    {w.shield > 0 && (
                      <span className="arena-shield-badge">+{w.shield}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Top-Center: Turn Counter, Timer, Delay, Countdown Bank & Wind */}
          <div className="arena-clock-box">
            <div
              className="arena-turn-num"
              title={`Round ${snapshot.turnNumber} of ${snapshot.maxTurns} (Hard Draw at Turn ${snapshot.maxTurns})`}
            >
              T{snapshot.turnNumber}/{snapshot.maxTurns}
            </div>
            {snapshot.turnDelayRemainingSeconds > 0 ? (
              <div className="arena-delay-badge" title="Turn-Start Grace Delay">
                DELAY {snapshot.turnDelayRemainingSeconds}s
              </div>
            ) : (
              <div className="arena-timer-num" title="Base Turn Seconds Remaining">
                {snapshot.timeLeftSeconds}s
              </div>
            )}
            {settings.countdownSeconds > 0 && (
              <div
                className={`arena-bank-badge ${snapshot.usingCountdownBank ? 'is-draining' : ''}`}
                title="Reserve Countdown Chess-Clock Bank"
              >
                Bank {snapshot.countdownBankSeconds}s
              </div>
            )}
            <div className="arena-wind-pill" title={snapshot.windEnabled ? 'Wind Acceleration' : 'Wind Disabled'}>
              <Wind size={13} />
              <span>
                {snapshot.windEnabled
                  ? `${snapshot.wind >= 0 ? '→' : '←'} ${Math.abs(Math.round(snapshot.wind * 1000))}`
                  : 'Off'}
              </span>
            </div>
            {snapshot.zeroShieldActive && (
              <span className="game-badge warn" title="Zero Shield: No offensive spells on Turn 1">
                ZERO SHIELD
              </span>
            )}
            {snapshot.noMovementLocked && (
              <span className="game-badge" title="No Movement: Walking locked after Turn 1">
                NO MOVE
              </span>
            )}
            {snapshot.arenaSeason && (
              <span className="game-badge" title="Active Arena Season">
                {snapshot.arenaSeason.toUpperCase()}
              </span>
            )}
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
              className="game-btn game-btn-sm"
              onClick={onOpenSettings}
              title="Audio, Trajectory & Keybind Settings"
            >
              <Settings size={13} />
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

            {/* Aim Mode Status, Bomb Fuse Chips & Action Controls */}
            <div className="arena-action-strip">
              <div className="arena-aim-hint">
                {displaySpell?.spellType === 'Arrow' && !arrowTargetSet ? (
                  <span style={{ color: '#fb923c', fontWeight: 700 }}>
                    Step 1: Click Target · Step 2: Hold LMB to Fire
                  </span>
                ) : displaySpell?.spellType === 'Bomb' ? (
                  <span style={{ color: '#fca5a5', fontWeight: 700 }}>
                    Hold LMB to Throw · RMB Cancel
                  </span>
                ) : (
                  <span>
                    Hold LMB Charge · RMB Cancel · {altExtendActive ? 'ALT EXTEND ON' : 'Alt Extend'} · Z/X Walk · Backspace/Enter Jump
                  </span>
                )}
              </div>

              {displaySpell?.spellType === 'Bomb' && (
                <div className="arena-fuse-pills" title="Bomb Fuse (Keys 1-5)">
                  <span>Fuse:</span>
                  {[1, 2, 3, 4, 5].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      className={`opt-chip ${bombFuseSeconds === sec ? 'is-selected' : ''}`}
                      style={{ padding: '1px 6px', fontSize: '0.68rem' }}
                      onClick={() => setBombFuseSeconds(sec)}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              )}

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

            {/* Unit Switcher & Minion Cap Strip (C / N cycling) */}
            {ownedMinions.length > 0 && (
              <div className="arena-unit-switcher" aria-label="Controllable Units">
                <span className="arena-minion-cap">
                  Minions {snapshot.activeMinionCount}/{snapshot.maxMinionCap}
                </span>
                <button
                  type="button"
                  className={`opt-chip ${snapshot.selectedUnitId === activeWizard.id ? 'is-selected' : ''}`}
                  disabled={!canControlActive}
                  onClick={() => handleSelectUnit(activeWizard.id)}
                >
                  {activeWizard.name}
                </button>
                {ownedMinions.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`opt-chip ${snapshot.selectedUnitId === m.id ? 'is-selected' : ''}`}
                    disabled={!canControlActive}
                    onClick={() => handleSelectUnit(m.id)}
                    title={`${m.name} (${m.classification.toUpperCase()} · ${m.hp} HP)`}
                  >
                    {m.name} ({m.hp}){m.actedThisTurn ? ' ✓' : ''}
                  </button>
                ))}
              </div>
            )}

            {/* Iconic Crimson-and-Gold Spellbook Hotbar (or Active Minion 1-4 Ability Bar) */}
            {selectedMinion ? (
              <div className="arena-crimson-hotbar arena-minion-hotbar" aria-label="Minion Ability Bar">
                <div className="arena-minion-badge-pill">
                  <strong>{selectedMinion.name}</strong>
                  <span>
                    {selectedMinion.classification.toUpperCase()} · {selectedMinion.hp}/{selectedMinion.maxHp} HP
                  </span>
                </div>
                {selectedMinion.abilities.map((ab) => {
                  const unlocked = isMinionAbilityUnlocked(ab, activeWizard);
                  const isSel =
                    (snapshot.selectedMinionAbilityId ?? selectedMinion.abilities[0]?.id) === ab.id;
                  const disabled = selectedMinion.actedThisTurn || !unlocked;
                  return (
                    <button
                      key={ab.id}
                      type="button"
                      className={`game-btn game-btn-sm ${isSel && !disabled ? 'is-selected' : ''}`}
                      disabled={disabled}
                      onClick={() => handleSelectMinionAbility(ab.id)}
                      title={
                        !unlocked
                          ? `Requires Familiar Lv ${ab.minFamiliarLevel}`
                          : selectedMinion.actedThisTurn
                            ? 'Minion already acted this turn'
                            : ab.description
                      }
                    >
                      {ab.name}
                      {ab.damage > 0 ? ` (${ab.damage})` : ''}
                      {!unlocked ? ` [Lv${ab.minFamiliarLevel}]` : ''}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="game-btn game-btn-sm"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => handleSelectUnit(activeWizard.id)}
                >
                  Back to Arcanist [C]
                </button>
              </div>
            ) : (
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
            )}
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
          <div className="modal-card" style={{ maxWidth: 560, textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <Trophy size={48} color="#ffd447" />
            </div>
            <h2 className="modal-title" style={{ fontSize: '1.45rem' }}>
              {snapshot.winnerLabel}
            </h2>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              {roundLabel ? `${roundLabel} · ` : ''}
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

            {matchReward && (
              <div className="quest-card" style={{ textAlign: 'left' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: '#ffd447', fontSize: '0.82rem' }}>
                    +{matchReward.xpGained} XP Earned
                  </strong>
                  <span className="game-badge gold">
                    Total {matchReward.state.xp} XP
                  </span>
                </div>
                {matchReward.completedQuests.length > 0 && (
                  <div style={{ fontSize: '0.74rem', color: '#4ade80' }}>
                    Quests Completed: {matchReward.completedQuests.map((q) => q.title).join(', ')}
                  </div>
                )}
                {matchReward.newAchievements.length > 0 && (
                  <div style={{ fontSize: '0.74rem', color: '#7dd3fc' }}>
                    Unlocked: {matchReward.newAchievements.map((a) => a.title).join(', ')}
                  </div>
                )}
              </div>
            )}

            {tournamentBracket && (
              <div className="tournament-bracket-box">
                <strong style={{ color: 'var(--sky-blue-title)', fontSize: '0.78rem' }}>
                  Tournament Bracket
                </strong>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                  {tournamentBracket.rounds.map((round, rIdx) => (
                    <div key={rIdx} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        {tournamentRoundName(tournamentBracket.rounds.length, rIdx)}
                      </span>
                      {round.map((m) => (
                        <div key={m.id} className="saved-build-row" style={{ padding: '4px 8px', fontSize: '0.7rem' }}>
                          <span>{m.slotA?.name ?? 'TBD'} vs {m.slotB?.name ?? 'TBD'}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', marginTop: 4 }}>
              {tournamentBracket && matchWinnerId && onTournamentMatchComplete && (
                <button
                  type="button"
                  className="game-btn game-btn-primary"
                  onClick={() => onTournamentMatchComplete(matchWinnerId)}
                >
                  <Trophy size={14} />
                  Next Tournament Match
                </button>
              )}
              {lastReplayFile && onWatchReplay && (
                <button
                  type="button"
                  className="game-btn"
                  onClick={() => onWatchReplay(lastReplayFile)}
                >
                  <Film size={14} />
                  Watch Replay
                </button>
              )}
              {lastReplayFile && (
                <button
                  type="button"
                  className="game-btn"
                  onClick={() => downloadReplayFile(lastReplayFile)}
                >
                  <Download size={14} />
                  Export .arcreplay.json
                </button>
              )}
              {!tournamentBracket && (
                <button
                  type="button"
                  className="game-btn"
                  onClick={() => setRematchNonce((n) => n + 1)}
                >
                  <RotateCcw size={14} />
                  Rematch
                </button>
              )}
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
