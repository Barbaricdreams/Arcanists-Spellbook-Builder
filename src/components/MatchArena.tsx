import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Crosshair,
  Download,
  Eye,
  Film,
  Flag,
  Flame,
  HelpCircle,
  Hourglass,
  MessageSquare,
  RotateCcw,
  ScrollText,
  Send,
  Settings,
  SkipForward,
  Sparkles,
  Trophy,
  Wind,
} from 'lucide-react';
import type { Spell, Spellbook } from '../types/spells';
import type {
  ChatChannel,
  ChatMessage,
  LobbyPlayerSlot,
  MatchSettings,
  MatchUiSnapshot,
  SpectatorInfo,
  TurnActionPacket,
  WizardEntity,
} from '../types/match';
import { MatchEngine, type AimOverlayState } from '../engine/matchEngine';
import { soundEngine } from '../audio/soundEngine';
import type { UserSettings } from '../utils/settingsStorage';
import { isMinionAbilityUnlocked } from '../engine/minionCatalog';
import { findShelteringTower } from '../engine/towerMechanics';
import {
  LockstepSyncController,
  catchUpEngineFromHistory,
  type LockstepNetMessage,
  type LockstepSyncStats,
} from '../network/lockstepSync';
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
import { frameArena, updateCursorAim } from '../engine/arenaCamera';
import { executeBotTurn } from '../engine/botAI';
import { FamiliarSprite, SpellSigilIcon } from './Icons';
import { DEFAULT_WIZARD_OUTFIT, drawWizardOutfit } from '../utils/outfitRenderer';

function WizardMedallion({ wizard }: { wizard: WizardEntity }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { outfit, color, lichForm } = wizard;
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 88, 88);
    drawWizardOutfit(ctx, 42, 65, 1, outfit ?? { ...DEFAULT_WIZARD_OUTFIT, primaryColor: color },
      { scale: 2.16, lichForm, battle: true });
  }, [outfit, color, lichForm]);
  return <canvas className="arena-portrait" ref={canvas} width={88} height={88} aria-hidden="true" />;
}

export interface MatchSyncBridge {
  sendSpectatorCatchup: (peerId: string, spectators: SpectatorInfo[]) => void;
  sendReconnectSync: (peerId: string, reclaimedSlotId: string) => void;
}

export type SyncCatchupPayload = Extract<
  LockstepNetMessage,
  { type: 'SPECTATOR_CATCHUP' | 'RECONNECT_SYNC' }
>;

interface MatchArenaProps {
  settings: MatchSettings;
  slots: LobbyPlayerSlot[];
  spellById: Map<string, Spell>;
  bookById: Map<string, Spellbook>;
  userSettings: UserSettings;
  isOnlineMatch: boolean;
  isOnlineHost: boolean;
  isSpectator?: boolean;
  spectators?: SpectatorInfo[];
  myPeerId: string | null;
  incomingPackets: TurnActionPacket[];
  onConsumePackets: () => void;
  onBroadcastPacket: (packet: TurnActionPacket) => void;
  initialSyncCatchup?: SyncCatchupPayload | null;
  lockstepMessages?: Array<{ senderId: string; msg: LockstepNetMessage }>;
  onConsumeLockstepMessages?: () => void;
  onSendLockstepMessage?: (targetPeerId: string | 'all', msg: LockstepNetMessage) => void;
  onRegisterSyncBridge?: (bridge: MatchSyncBridge | null) => void;
  chatMessages?: ChatMessage[];
  onSendChat?: (text: string, channel?: ChatChannel) => void;
  onOpenSettings: () => void;
  onExitToSetup: () => void;
  onEditSpellbook: () => void;
  tournamentBracket?: TournamentBracket | null;
  tournamentRoundName?: string | null;
  onTournamentMatchComplete?: (winnerSlotId: string) => void;
  onWatchReplay?: (file: ReplayFile) => void;
  onReplaySaved?: (items: ReplayLibraryItem[]) => void;
  onProgressionUpdated?: (res: RecordResult) => void;
  onRatedMatchResult?: (won: boolean) => void;
}

export const MatchArena: React.FC<MatchArenaProps> = ({
  settings,
  slots,
  spellById,
  bookById,
  userSettings,
  isOnlineMatch,
  isOnlineHost,
  isSpectator = false,
  spectators = [],
  myPeerId,
  incomingPackets,
  onConsumePackets,
  onBroadcastPacket,
  initialSyncCatchup = null,
  lockstepMessages = [],
  onConsumeLockstepMessages,
  onSendLockstepMessage,
  onRegisterSyncBridge,
  chatMessages = [],
  onSendChat,
  onOpenSettings,
  onExitToSetup,
  onEditSpellbook,
  tournamentBracket,
  tournamentRoundName: roundLabel,
  onTournamentMatchComplete,
  onWatchReplay,
  onReplaySaved,
  onProgressionUpdated,
  onRatedMatchResult,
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
  const [hoveredFamiliar, setHoveredFamiliar] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showControlsHelp, setShowControlsHelp] = useState(false);
  const [confirmSurrender, setConfirmSurrender] = useState(false);
  const [lastReplayFile, setLastReplayFile] = useState<ReplayFile | null>(null);
  const [matchReward, setMatchReward] = useState<RecordResult | null>(null);
  const [matchWinnerId, setMatchWinnerId] = useState<string | null>(null);
  const [turnToast, setTurnToast] = useState<{ label: string; color: string } | null>(null);
  const [syncStats, setSyncStats] = useState<LockstepSyncStats | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [arenaChatInput, setArenaChatInput] = useState('');
  const [arenaChatChannel, setArenaChatChannel] = useState<ChatChannel>(
    isSpectator ? 'spectator' : 'game'
  );
  const finishedHandledRef = useRef(false);
  const prevTurnKeyRef = useRef('');
  const lockstepRef = useRef<LockstepSyncController | null>(null);
  const spectatorFocusIdRef = useRef('');
  const onSendLockstepRef = useRef(onSendLockstepMessage);
  onSendLockstepRef.current = onSendLockstepMessage;
  const onBroadcastPacketRef = useRef(onBroadcastPacket);
  onBroadcastPacketRef.current = onBroadcastPacket;

  // Camera & Input Refs
  const camRef = useRef({ x: 800, y: 450, zoom: 1, manualPan: false, autoFit: true });
  const cursorRef = useRef<{ x: number; y: number } | null>(null);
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
  const hudWizardRef = useRef<MatchUiSnapshot['wizards'][number] | null>(null);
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

  // Initialize MatchEngine (+ LockstepSyncController for online matches / catch-up)
  useEffect(() => {
    const handleSound = (ev: Parameters<NonNullable<ConstructorParameters<typeof MatchEngine>[5]>>[0]) => {
      soundEngine.handleEngineEvent(ev);
      if (ev.type === 'explosion' && userSettingsRef.current.screenShake) {
        shakeRef.current = Math.max(shakeRef.current, Math.min(14, ev.radius * 0.25));
      }
    };

    const handleTurnDone = (info: Parameters<NonNullable<ConstructorParameters<typeof MatchEngine>[6]>>[0]) => {
      lockstepRef.current?.reportTurnComplete(info);
    };

    let engine: MatchEngine;
    if (initialSyncCatchup) {
      const caught = catchUpEngineFromHistory(
        initialSyncCatchup.settings,
        initialSyncCatchup.slots,
        initialSyncCatchup.replayEntries,
        initialSyncCatchup.totalFrames,
        initialSyncCatchup.snapshot,
        spellById,
        bookById,
        (snap) => setSnapshot(snap),
        handleTurnDone
      );
      engine = caught.engine;
    } else {
      engine = new MatchEngine(
        settings,
        slots,
        spellById,
        bookById,
        (snap) => setSnapshot(snap),
        handleSound,
        handleTurnDone
      );
    }

    engineRef.current = engine;

    if (isOnlineMatch && onSendLockstepRef.current) {
      const ctrl = new LockstepSyncController({
        role: isSpectator ? 'spectator' : isOnlineHost ? 'host' : 'client',
        localId: myPeerId ?? (isOnlineHost ? 'host' : 'peer'),
        engine,
        sendToPeer: (target, msg) => onSendLockstepRef.current?.(target, msg),
        onStatus: (st) => setSyncStats({ ...st }),
      });
      lockstepRef.current = ctrl;
      setSyncStats({ ...ctrl.stats });

      if (isOnlineHost && onRegisterSyncBridge) {
        onRegisterSyncBridge({
          sendSpectatorCatchup: (peerId, specList) => {
            onSendLockstepRef.current?.(
              peerId,
              ctrl.buildSpectatorCatchup(settings, slots, specList)
            );
          },
          sendReconnectSync: (peerId, reclaimedSlotId) => {
            onSendLockstepRef.current?.(
              peerId,
              ctrl.buildReconnectSync(settings, slots, reclaimedSlotId)
            );
          },
        });
      }
    } else {
      lockstepRef.current = null;
      setSyncStats(null);
      onRegisterSyncBridge?.(null);
    }

    const firstWiz = engine.getActiveWizard();
    camRef.current = {
      x: firstWiz?.x ?? engine.terrain.width / 2,
      y: firstWiz?.y ?? engine.terrain.height / 2,
      zoom: 1.0,
      manualPan: false,
      autoFit: true,
    };
    const canvas = canvasRef.current;
    if (canvas) frameArena(camRef.current, engine, canvas.clientWidth, canvas.clientHeight, 1);
    aimRef.current = createInitialAimState(engine.selectedSpellId);
    setBombFuseSeconds(5);
    const initCfg = engine.combatById.get(engine.selectedSpellId);
    if (initCfg) {
      syncAimForSpell(aimRef.current, engine.selectedSpellId, initCfg.archetype, firstWiz?.lastShot ?? null);
    }
    setArrowTargetSet(false);
    aiPendingTurnRef.current = '';
    prevTurnKeyRef.current = '';
    finishedHandledRef.current = false;
    setLastReplayFile(null);
    setMatchReward(null);
    setMatchWinnerId(null);
    return () => {
      lockstepRef.current = null;
      onRegisterSyncBridge?.(null);
      engineRef.current = null;
    };
  }, [settings, slots, spellById, bookById, rematchNonce, initialSyncCatchup, isOnlineMatch, isOnlineHost, isSpectator, myPeerId]);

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
        if (!isSpectator && !rec.vsAI && isOnlineMatch) {
          onRatedMatchResult?.(won);
        }
      }
    }
  }, [snapshot?.phase, settings, slots, myPeerId, spellById, isSpectator, isOnlineMatch, onReplaySaved, onProgressionUpdated, onRatedMatchResult]);

  // Apply incoming legacy P2P packets + lockstep messages
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || incomingPackets.length === 0) return;
    for (const pkt of incomingPackets) {
      engine.applyTurnActionPacket(pkt);
    }
    onConsumePackets();
  }, [incomingPackets, onConsumePackets]);

  useEffect(() => {
    const ctrl = lockstepRef.current;
    if (!ctrl || lockstepMessages.length === 0) return;
    for (const item of lockstepMessages) {
      ctrl.handleMessage(item.senderId, item.msg);
    }
    onConsumeLockstepMessages?.();
  }, [lockstepMessages, onConsumeLockstepMessages]);

  const emitActionPacket = (packet: TurnActionPacket) => {
    if (!isOnlineMatch) return;
    if (lockstepRef.current) {
      lockstepRef.current.sendLocalAction(packet);
    } else {
      onBroadcastPacketRef.current(packet);
    }
  };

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
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const width = Math.round(rect.width * ratio);
        const height = Math.round(rect.height * ratio);
        if (width && height && (canvas.width !== width || canvas.height !== height)) {
          canvas.width = width;
          canvas.height = height;
        }

        const active = engine.getActiveWizard();
        const isLocalHumanTurn =
          !isSpectator &&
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

        // Feed movement input into fixed-timestep engine using authentic Arcanists controls
        // (Lock movement while holding LMB to charge power, and keep Arrow keys strictly for camera panning)
        const kb = userSettingsRef.current.keybinds;
        let stepMoveDx: -1 | 0 | 1 = 0;
        let stepMoveJump: 'none' | 'high' | 'long' = 'none';
        if (isLocalHumanTurn && engine.phase === 'aiming' && !aimRef.current.isCharging) {
          const keys = keysRef.current;
          let dx: -1 | 0 | 1 = 0;
          if (keys.has(kb.walkLeft) || keys.has('KeyZ') || keys.has('KeyA') || keys.has('Comma')) dx = (dx - 1) as -1 | 0 | 1;
          if (keys.has(kb.walkRight) || keys.has('KeyX') || keys.has('KeyD') || keys.has('Period')) dx = (dx + 1) as -1 | 0 | 1;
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
          stepMoveDx = dx;
          stepMoveJump = jump;
          engine.setMoveInput(dx, jump);
        } else {
          latchedJumpRef.current = 'none';
          engine.setMoveInput(0, 'none');
        }

        // Authentic 4-way Camera Pan keys (Arrow keys, matching Arcanists)
        const keysNow = keysRef.current;
        const panSpeed = 600 * dt / camRef.current.zoom;
        if (keysNow.has('ArrowLeft') || (kb.panLeft !== 'KeyQ' && keysNow.has(kb.panLeft))) {
          camRef.current.manualPan = true;
          camRef.current.x -= panSpeed;
        }
        if (keysNow.has('ArrowRight') || (kb.panRight !== 'KeyE' && keysNow.has(kb.panRight))) {
          camRef.current.manualPan = true;
          camRef.current.x += panSpeed;
        }
        if (keysNow.has('ArrowUp')) {
          camRef.current.manualPan = true;
          camRef.current.y -= panSpeed;
        }
        if (keysNow.has('ArrowDown')) {
          camRef.current.manualPan = true;
          camRef.current.y += panSpeed;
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
              if (cur !== engine || cur.phase !== 'aiming' || aiPendingTurnRef.current !== turnKey) return;
              const bot = cur.getActiveWizard();
              if (!bot || bot.id !== active.id) return;
              executeBotTurn(
                cur,
                bot,
                isOnlineMatch
                  ? (packet) => {
                      if (lockstepRef.current) lockstepRef.current.sendLocalAction(packet);
                      else onBroadcastPacketRef.current(packet);
                    }
                  : undefined
              );
            }, 680);
          }
        }

        lockstepRef.current?.flushReadyFrames();

        // Fixed-Timestep Deterministic Physics
        const steps = engine.stepAccumulated(dt);
        if (
          steps > 0 &&
          isOnlineMatch &&
          isLocalHumanTurn &&
          active &&
          engine.turnDelayRemaining <= 0 &&
          (stepMoveDx !== 0 || stepMoveJump !== 'none')
        ) {
          for (let s = 0; s < steps; s++) {
            const pkt: TurnActionPacket = {
              type: 'MOVE_INPUT',
              wizardId: active.id,
              dx: stepMoveDx,
              jump: s === 0 ? stepMoveJump : 'none',
            };
            if (lockstepRef.current) lockstepRef.current.sendLocalAction(pkt);
            else onBroadcastPacketRef.current(pkt);
          }
        }

        frameArena(camRef.current, engine, rect.width, rect.height, dt);
        const cursor = cursorRef.current;
        if (cursor && !draggingCamRef.current.active && engine.phase === 'aiming') {
          updateCursorAim(aimRef.current, camRef.current, cursor.x, cursor.y, rect, engine);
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
          ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
          aimRef.current.showTrajectory = userSettingsRef.current.showTrajectory;
          engine.render(
            ctx,
            rect.width,
            rect.height,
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
            rect.width,
            rect.height,
            camRef.current.zoom
          );
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [isOnlineMatch, isOnlineHost, isSpectator, myPeerId]);

  const activeWizard = useMemo(
    () => snapshot?.wizards.find((w) => w.id === snapshot.activeWizardId) ?? null,
    [snapshot]
  );

  const canControlActive = Boolean(
    !isSpectator &&
      activeWizard &&
      activeWizard.controller === 'human' &&
      snapshot?.phase === 'aiming' &&
      (!isOnlineMatch || !activeWizard.peerId || activeWizard.peerId === myPeerId)
  );

  // Keep player's own hotbar locked on screen during opponent / AI turns so opponent spells never leak
  const hudWizard = useMemo(() => {
    if (!snapshot) return null;
    if (isSpectator) return activeWizard;
    if (isOnlineMatch && myPeerId) {
      return snapshot.wizards.find((w) => w.peerId === myPeerId) ?? activeWizard;
    }
    const humans = snapshot.wizards.filter((w) => w.controller === 'human');
    if (humans.length === 1) return humans[0];
    if (activeWizard?.controller === 'human') return activeWizard;
    return humans.find((w) => w.alive) ?? humans[0] ?? activeWizard;
  }, [snapshot, activeWizard, isSpectator, isOnlineMatch, myPeerId]);

  activeWizardRef.current = activeWizard;
  hudWizardRef.current = hudWizard;
  canControlActiveRef.current = canControlActive;

  useEffect(() => {
    setConfirmSurrender(false);
    camRef.current.manualPan = false;
    keysRef.current.clear();
    latchedJumpRef.current = 'none';
  }, [snapshot?.activeWizardId, snapshot?.turnNumber]);

  useEffect(() => {
    if (!snapshot || snapshot.phase !== 'aiming' || !activeWizard) return;
    const key = `${snapshot.turnNumber}:${activeWizard.id}`;
    if (prevTurnKeyRef.current === key) return;
    prevTurnKeyRef.current = key;
    if (canControlActive) {
      soundEngine.playTurnStart();
    }
    setTurnToast({ label: `Turn ${snapshot.turnNumber} — ${activeWizard.name}`, color: activeWizard.color });
  }, [snapshot?.turnNumber, snapshot?.activeWizardId, snapshot?.phase, canControlActive]);

  // A quick free action can leave aiming before the notification expires.
  useEffect(() => {
    if (!turnToast) return;
    const tid = window.setTimeout(() => setTurnToast(null), 1700);
    return () => window.clearTimeout(tid);
  }, [turnToast]);

  // Keep aiming state synced when selected spell or active turn changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !snapshot) return;
    const cfg = engine.combatById.get(snapshot.selectedSpellId);
    if (cfg) {
      syncAimForSpell(
        aimRef.current,
        snapshot.selectedSpellId,
        cfg.archetype,
        activeWizard?.lastShot ?? null
      );
      setArrowTargetSet(false);
    }
  }, [snapshot?.selectedSpellId, snapshot?.activeWizardId, snapshot?.turnNumber, snapshot?.selectedUnitId, activeWizard?.inWater]);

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
      emitActionPacket({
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
    const spellId = engine.selectedSpellId;
    const ok = engine.castSpell(
      wiz.id,
      spellId,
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
        spellId,
      };
      aimRef.current.arrowTargetX = null;
      aimRef.current.arrowTargetY = null;
      setArrowTargetSet(false);
      if (isOnlineMatch) {
        emitActionPacket({
          type: 'CAST_SPELL',
          wizardId: wiz.id,
          spellId,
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

      if (e.code === 'Space' || e.code === 'Backspace' || e.code === 'Enter' || e.code.startsWith('Arrow')) {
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

      // Authentic Arcanists Number Keys: 1-5 fuse when Bomb selected; otherwise 1-9/0 select spell slot
      if (/^Digit[0-9]$/.test(e.code) && canControlActiveRef.current && !engineRef.current?.getSelectedMinion()) {
        const engine = engineRef.current;
        const selectedCfg = engine ? engine.combatById.get(engine.selectedSpellId) : null;
        if (selectedCfg?.archetype === 'projectile-bomb' && e.code >= 'Digit1' && e.code <= 'Digit5') {
          const fuse = Number(e.code.replace('Digit', ''));
          aimRef.current.bombFuseSeconds = fuse;
          setBombFuseSeconds(fuse);
        } else if (engine && hudWizardRef.current) {
          const digit = Number(e.code.replace('Digit', ''));
          const slotIdx = digit === 0 ? 9 : digit - 1;
          const allSpells = engine.turnNumber === 0 || hudWizardRef.current.inWater ? [engine.waterRecoverySpell(hudWizardRef.current)]
            : [...hudWizardRef.current.spellIds, ...hudWizardRef.current.familiarSpells];
          const chosenId = allSpells[slotIdx];
          if (chosenId) handleSelectSpell(chosenId);
        }
      }

      if (e.code === kb.cycleUnit || e.code === 'KeyC' || e.code === 'KeyN') {
        const engine = engineRef.current;
        if (engine) {
          const target = canControlActiveRef.current
            ? engine.cycleSelectedUnit()
            : isSpectator
              ? engine.cycleAllLivingUnits(spectatorFocusIdRef.current)
              : engine.getActiveWizard();
          if (target) {
            spectatorFocusIdRef.current = target.id;
            camRef.current.manualPan = false;
            camRef.current.x = target.x;
            camRef.current.y = target.y;
            if (isOnlineMatch && canControlActiveRef.current && activeWizardRef.current) {
              emitActionPacket({
                type: 'SELECT_UNIT',
                wizardId: activeWizardRef.current.id,
                unitId: target.id,
              });
            }
          }
        }
      }

      // Authentic `F`: Flip facing direction in place without risking falls
      if (e.code === 'KeyF') {
        const engine = engineRef.current;
        if (engine && canControlActiveRef.current && activeWizardRef.current) {
          if (engine.flipActiveFacing() && isOnlineMatch) {
            emitActionPacket({ type: 'FLIP_FACING', wizardId: activeWizardRef.current.id });
          }
        }
      }

      // Authentic `Q`: Pass / Skip Turn
      if (e.code === 'KeyQ' && !e.repeat) {
        const engine = engineRef.current;
        if (engine && canControlActiveRef.current && activeWizardRef.current) {
          engine.endTurn();
          if (isOnlineMatch) {
            emitActionPacket({ type: 'END_TURN', wizardId: activeWizardRef.current.id });
          }
        }
      }

      // Authentic `V`: Center Camera on Active Unit
      if (e.code === 'Escape') {
        const cfg = engineRef.current?.combatById.get(aimRef.current.selectedSpellId);
        if (cfg) cancelChargeOrTarget(aimRef.current, cfg.archetype);
        setArrowTargetSet(aimRef.current.arrowTargetX !== null);
        setShowControlsHelp(false);
      }
      if (e.code === 'KeyV') {
        camRef.current.manualPan = false;
        camRef.current.autoFit = true;
      }

      // Authentic `-` / `=`: Zoom Out / In
      if (e.code === 'Minus') {
        camRef.current.autoFit = false;
        camRef.current.zoom = Math.max(0.5, camRef.current.zoom - 0.1);
      } else if (e.code === 'Equal') {
        camRef.current.autoFit = false;
        camRef.current.zoom = Math.min(2.3, camRef.current.zoom + 0.1);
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

  const trackCursor = (e: React.MouseEvent<HTMLCanvasElement>) => {
    cursorRef.current = { x: e.clientX, y: e.clientY };
    const engine = engineRef.current;
    if (engine) updateCursorAim(aimRef.current, camRef.current, e.clientX, e.clientY,
      e.currentTarget.getBoundingClientRect(), engine);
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

    trackCursor(e);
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
      trackCursor(e);
      const { targetX: wx, targetY: wy } = aimRef.current;

      if (selMinion && activeWizard) {
        aimRef.current.angleRad = Math.atan2(wy - selMinion.y, wx - selMinion.x);
        if (selMinion.actedThisTurn) return;
        const ab =
          selMinion.abilities.find((a) => a.id === engine.selectedMinionAbilityId) ??
          selMinion.abilities[0];
        if (!ab || !isMinionAbilityUnlocked(ab, activeWizard)) return;
        if (ab.kind === 'projectile') {
          beginLeftClick(aimRef.current, 'projectile-ball', wx, wy);
        } else {
          fireMinionAbility(100, wx, wy);
        }
        return;
      }

      if (!cfg) return;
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
      trackCursor(e);
      const rel = releaseLeftClick(aimRef.current);
      if (rel.shouldFire) {
        fireCast(rel.power, aimRef.current.targetX, aimRef.current.targetY);
      }
    }
  };

  const handleCanvasMouseLeave = () => {
    cursorRef.current = null;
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
    camRef.current.autoFit = false;
    camRef.current.zoom = Math.max(0.5, Math.min(2.3, camRef.current.zoom + delta));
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
    const active = engine?.getActiveWizard();
    if (!engine || !active || !canControlActiveRef.current || !engine.canWizardCastSpell(active, spellId).ok) return;
    engine.selectedSpellId = spellId;
    const cfg = engine.combatById.get(spellId);
    if (cfg) {
      syncAimForSpell(aimRef.current, spellId, cfg.archetype, active.lastShot);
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
      emitActionPacket({ type: 'END_TURN', wizardId: activeWizard.id });
    }
  };

  const handleUpgradeFamiliar = () => {
    const engine = engineRef.current;
    if (!engine || !canControlActive || !activeWizard) return;
    if (engine.upgradeFamiliar(activeWizard.id) && isOnlineMatch) {
      emitActionPacket({ type: 'UPGRADE_FAMILIAR', wizardId: activeWizard.id });
    }
  };

  const handleSurrender = () => {
    if (isSpectator) return;
    const engine = engineRef.current;
    if (!engine || !activeWizard) return;
    const targetWiz =
      activeWizard.controller === 'human' && (!isOnlineMatch || !activeWizard.peerId || activeWizard.peerId === myPeerId)
        ? activeWizard
        : snapshot?.wizards.find(
            (w) => w.alive && w.controller === 'human' && (!isOnlineMatch || !w.peerId || w.peerId === myPeerId)
          );
    if (!targetWiz) return;
    engine.surrenderWizard(targetWiz.id);
    if (isOnlineMatch) {
      emitActionPacket({ type: 'SURRENDER', wizardId: targetWiz.id });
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
        emitActionPacket({ type: 'SELECT_UNIT', wizardId: activeWizard.id, unitId });
      }
    }
  };

  const handleSelectMinionAbility = (abilityId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.selectedMinionAbilityId = abilityId;
    engine.emitSnapshot();
  };

  const displayWizard = hudWizard ?? activeWizard;
  const activeBook = displayWizard?.familiarBookId
    ? bookById.get(displayWizard.familiarBookId) ?? null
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
  const selectedCfg = snapshot ? engineRef.current?.combatById.get(snapshot.selectedSpellId) : null;
  const selectedCheck = displayWizard && selectedCfg
    ? engineRef.current?.canWizardCastSpell(displayWizard, selectedCfg.spell.id) : null;
  const ability = selectedMinion?.abilities.find(a => a.id === snapshot?.selectedMinionAbilityId);
  const mode = selectedCfg?.archetype;
  const shot = snapshot?.phase === 'resolving' ? engineRef.current?.projectiles[0] : undefined;
  const castSpell = shot ? spellById.get(shot.spellId) : selectedCfg?.spell;
  const castTint = castSpell && bookById.get(castSpell.bookId)?.accentColor;
  const hint = activeWizard?.inWater ? 'In water · Click open space above land to return'
    : selectedMinion
    ? selectedMinion.actedThisTurn ? 'Already acted · C to switch' : ability?.kind === 'projectile' ? 'Hold to charge' : 'Click to use'
    : !selectedCheck?.ok ? selectedCheck?.reason
    : mode === 'projectile-arrow' ? arrowTargetSet ? 'Hold to launch · Right-click to clear' : 'Click a target, then hold to launch'
    : mode === 'projectile-bolt' ? 'Click to fire'
    : mode === 'projectile-ball' || mode === 'projectile-bomb' ? 'Hold to charge · Release to cast'
    : mode === 'minion' ? 'Click to summon'
    : mode?.startsWith('targeted') ? 'Click a target' : 'Click to cast';
  const hoveredCheck = useMemo(() => {
    if (!hoveredHotbarSpell || !displayWizard || !engineRef.current) return null;
    return engineRef.current.canWizardCastSpell(displayWizard, hoveredHotbarSpell.id);
  }, [hoveredHotbarSpell, displayWizard, snapshot]);
  const hoveredCfg = hoveredHotbarSpell ? engineRef.current?.combatById.get(hoveredHotbarSpell.id) ?? null : null;
  const windNorm = snapshot && snapshot.windEnabled ? Math.max(-1, Math.min(1, snapshot.wind / 0.12)) : 0;

  return (
    <div className="arena-shell">
      {/* Main Battlefield Canvas */}
      <canvas
        aria-label="Match battlefield"
        ref={canvasRef}
        className="arena-canvas"
        onMouseMove={handleCanvasMouseMove}
        onMouseDown={handleCanvasMouseDown}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseLeave}
        onWheel={handleCanvasWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Top HUD Overlay: Player Roster, Turn/Wind Instrument & Utility Controls */}
      {snapshot && (
        <div className="arena-top-hud">
          {/* Top-Left: Wizard HP/Shield Cards with Visual Bars */}
          <div className="arena-wizards-strip">
            {snapshot.wizards.map((w) => {
              const isTurn = w.id === snapshot.activeWizardId;
              const shelter = findShelteringTower(w, snapshot.towers);
              const hpPct = Math.max(0, Math.min(100, (w.hp / Math.max(1, w.maxHp)) * 100));
              const hpColor = hpPct > 50 ? '#22c55e' : hpPct > 25 ? '#facc15' : '#ef4444';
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
                  <WizardMedallion wizard={w} />
                  <div className="arena-wiz-name">
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: w.color,
                        display: 'inline-block',
                        flexShrink: 0,
                      }}
                    />
                    <span className="arena-hud-name">{w.name}</span>
                    {w.mountedName && (
                      <span className="arena-mount-tag">[{w.mountedName}]</span>
                    )}
                    <span className="arena-hp-badge" style={{ marginLeft: 'auto' }}>
                      {shelter ? `${combinedHp}` : `${w.hp}`}
                      {w.shield > 0 && <span className="arena-shield-badge"> +{w.shield}</span>}
                    </span>
                  </div>
                  <div className="arena-hp-track">
                    <div
                      className="arena-hp-fill"
                      style={{ width: `${hpPct}%`, background: hpColor }}
                    />
                    {w.shield > 0 && (
                      <div
                        className="arena-shield-fill"
                        style={{ width: `${Math.min(100, w.shield)}%` }}
                      />
                    )}
                  </div>
                  {shelter && (
                    <div className="arena-hp-track" style={{ height: 3, marginTop: 2 }}>
                      <div
                        className="arena-tower-fill"
                        style={{
                          width: `${Math.max(5, Math.min(100, (shelter.hp / Math.max(1, shelter.maxHp)) * 100))}%`,
                        }}
                      />
                    </div>
                  )}
                  {w.alive &&
                    (w.invulnTurns > 0 ||
                      w.energiserPermanent ||
                      w.energiserTurns > 0 ||
                      w.flameShieldTurns > 0 ||
                      w.windShieldTurns > 0 ||
                      w.staticShieldTurns > 0 ||
                      w.stormShieldTurns > 0 ||
                      w.iceShieldCharges > 0 ||
                      w.retributionTurns > 0 ||
                      w.lichForm ||
                      w.flying ||
                      w.frozenTurns > 0 ||
                      w.bleedTurns > 0) && (
                      <div className="arena-status-row">
                        {w.invulnTurns > 0 && <span className="arena-status-chip">INV {w.invulnTurns}t</span>}
                        {(w.energiserPermanent || w.energiserTurns > 0) && (
                          <span className="arena-status-chip">PWR {w.energiserPermanent ? '∞' : `${w.energiserTurns}t`}</span>
                        )}
                        {w.flameShieldTurns > 0 && <span className="arena-status-chip">FLM {w.flameShieldTurns}t</span>}
                        {w.windShieldTurns > 0 && <span className="arena-status-chip">WND {w.windShieldTurns}t</span>}
                        {w.staticShieldTurns > 0 && <span className="arena-status-chip">STC {w.staticShieldTurns}t</span>}
                        {w.stormShieldTurns > 0 && <span className="arena-status-chip">STM {w.stormShieldTurns}t</span>}
                        {w.iceShieldCharges > 0 && <span className="arena-status-chip">ICE {w.iceShieldCharges}</span>}
                        {w.retributionTurns > 0 && <span className="arena-status-chip">RET {w.retributionTurns}t</span>}
                        {w.lichForm && <span className="arena-status-chip">LICH</span>}
                        {w.flying && <span className="arena-status-chip">FLY</span>}
                        {w.frozenTurns > 0 && (
                          <span className="arena-status-chip is-debuff">FRZ {w.frozenTurns}t</span>
                        )}
                        {w.bleedTurns > 0 && (
                          <span className="arena-status-chip is-debuff">BLD {w.bleedTurns}t</span>
                        )}
                      </div>
                    )}
                </div>
              );
            })}
          </div>

          {/* Top-Center: Turn Counter, Timer, Delay, Countdown Bank & Visual Bidirectional Wind Gauge */}
          <div className="arena-clock-box">
            <div
              className="arena-turn-num"
              title={settings.sandbox ? 'Sandbox' : `Round ${snapshot.turnNumber} of ${snapshot.maxTurns} (Hard Draw at Turn ${snapshot.maxTurns})`}
            >
              Turn {snapshot.turnNumber}{!settings.sandbox && `/${snapshot.maxTurns}`}
            </div>
            {snapshot.turnDelayRemainingSeconds > 0 ? (
              <div className="arena-delay-badge" title="Turn-Start Grace Delay">
                DELAY {snapshot.turnDelayRemainingSeconds}s
              </div>
            ) : (
              <div
                className={`arena-timer-num ${snapshot.timeLeftSeconds <= 5 ? 'is-urgent' : ''}`}
                title="Base Turn Seconds Remaining"
              >
                <Hourglass size={15} aria-hidden="true" /> {snapshot.timeLeftSeconds}s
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
            <div
              className="arena-wind-meter"
              title={
                snapshot.windEnabled
                  ? `Wind: ${snapshot.wind >= 0 ? 'Right' : 'Left'} ${Math.abs(Math.round(snapshot.wind * 1000))}`
                  : 'Wind Disabled'
              }
            >
              <Wind size={13} color="#7dd3fc" />
              {snapshot.windEnabled ? (
                <>
                  <div className="arena-wind-track">
                    <div className="arena-wind-center-tick" />
                    <div
                      className="arena-wind-fill"
                      style={
                        windNorm >= 0
                          ? { left: '50%', width: `${windNorm * 50}%` }
                          : { right: '50%', width: `${Math.abs(windNorm) * 50}%` }
                      }
                    />
                  </div>
                  <span className="arena-wind-val">
                    {snapshot.wind >= 0 ? '→' : '←'} {Math.abs(Math.round(snapshot.wind * 1000))}
                  </span>
                </>
              ) : (
                <span className="arena-wind-val" style={{ opacity: 0.65 }}>Calm</span>
              )}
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
            {snapshot.armageddonActive ? (
              <span className="game-badge warn">
                <Flame size={11} />
                ARMAGEDDON
              </span>
            ) : (
              settings.armageddon !== 'none' &&
              snapshot.armageddonTurn > snapshot.turnNumber && (
                <span className="game-badge" title="Turns until Armageddon">
                  Armageddon {snapshot.armageddonTurn - snapshot.turnNumber}t
                </span>
              )
            )}
            {isSpectator && (
              <span className="spectator-banner" title="Read-only Spectator mode — press C/N to cycle units">
                <Eye size={12} />
                SPECTATING
              </span>
            )}
            {spectators.length > 0 && (
              <span className="game-badge" title={`Spectators: ${spectators.map((s) => s.name).join(', ')}`}>
                <Eye size={11} style={{ marginRight: 3 }} />
                {spectators.length}
              </span>
            )}
            {isOnlineMatch && syncStats && (
              <span
                className={`sync-badge ${syncStats.resyncsApplied > 0 || syncStats.resyncsSent > 0 ? 'is-resynced' : ''}`}
                title={syncStats.lastStatusText}
              >
                <CheckCircle2 size={11} />
                {syncStats.resyncsApplied > 0
                  ? `Resynced ×${syncStats.resyncsApplied}`
                  : syncStats.lastVerifiedTurn > 0
                    ? `Sync T${syncStats.lastVerifiedTurn}`
                    : 'Lockstep'}
              </span>
            )}
          </div>

          {/* Top-Right: Chat, Log, Camera Reset [V], Settings, Lobby & Safe Surrender */}
          <div className="arena-top-controls">
            {onSendChat && (
              <button
                type="button"
                className={`game-btn game-btn-sm ${chatOpen ? 'game-btn-primary' : ''}`}
                onClick={() => setChatOpen((v) => !v)}
                title="Toggle In-Match Chat"
              >
                <MessageSquare size={13} />
                Chat
              </button>
            )}
            <button
              type="button"
              className={`game-btn game-btn-sm ${showLog ? 'game-btn-primary' : ''}`}
              onClick={() => setShowLog((v) => !v)}
              title="Toggle Combat Log"
            >
              <ScrollText size={13} />
              Log
            </button>
            <button
              type="button"
              className="game-btn game-btn-sm"
              onClick={() => {
                camRef.current.manualPan = false;
                camRef.current.autoFit = true;
              }}
              title="Re-center camera on active wizard [V]"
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
            <button type="button" className="game-btn game-btn-sm" onClick={onExitToSetup}>
              {isSpectator ? 'Leave' : 'Lobby'}
            </button>
            {!isSpectator && (
              <>
                <span className="arena-top-divider" />
                {confirmSurrender ? (
                  <button
                    type="button"
                    className="game-btn game-btn-sm game-btn-danger"
                    onClick={() => {
                      setConfirmSurrender(false);
                      handleSurrender();
                    }}
                    onMouseLeave={() => setConfirmSurrender(false)}
                    disabled={snapshot.phase === 'finished'}
                    title="Click again to confirm surrender"
                  >
                    <Flag size={13} />
                    Confirm?
                  </button>
                ) : (
                  <button
                    type="button"
                    className="game-btn game-btn-sm"
                    style={{ color: '#fca5a5', borderColor: '#7f1d1d' }}
                    onClick={() => setConfirmSurrender(true)}
                    disabled={snapshot.phase === 'finished'}
                    title="Surrender current match"
                  >
                    <Flag size={13} />
                    Surrender
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Collapsible Multi-Channel In-Match Chat Drawer */}
      {chatOpen && onSendChat && (
        <div className="arena-chat-drawer">
          <div className="lobby-chat-messages" style={{ maxHeight: 150 }}>
            {chatMessages.slice(-20).map((msg) => (
              <div key={msg.id} className={`chat-line ${msg.system ? 'is-system' : ''}`}>
                {msg.channel && <span className="chat-channel-tag">[{msg.channel}]</span>}{' '}
                {!msg.system && <strong className="chat-sender">{msg.sender}: </strong>}
                <span>{msg.text}</span>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!arenaChatInput.trim()) return;
              onSendChat(arenaChatInput.trim(), arenaChatChannel);
              setArenaChatInput('');
            }}
            style={{ display: 'flex', gap: 5, alignItems: 'center' }}
          >
            <select
              className="game-select-sm"
              value={arenaChatChannel}
              onChange={(e) => setArenaChatChannel(e.target.value as ChatChannel)}
            >
              <option value="game">Game</option>
              <option value="team">Team</option>
              <option value="spectator">Spectator</option>
            </select>
            <input
              type="text"
              className="lobby-chat-input"
              placeholder="Send message..."
              value={arenaChatInput}
              onChange={(e) => setArenaChatInput(e.target.value)}
              maxLength={140}
            />
            <button type="submit" className="game-btn game-btn-sm">
              <Send size={12} />
            </button>
          </form>
        </div>
      )}

      {/* Collapsible Floating Combat Log (Bottom-Left) */}
      {snapshot && showLog && (
        <div className="arena-combat-log">
          {snapshot.logs.map((entry) => (
            <div key={entry.id} className={`arena-log-line tone-${entry.tone}`}>
              <strong>[T{entry.turn}]</strong> {entry.text}
            </div>
          ))}
        </div>
      )}

      {turnToast && snapshot?.phase === 'aiming' && (
        <div className="arena-turn-toast" style={{ borderColor: turnToast.color }}>
          <span>{turnToast.label}</span>
        </div>
      )}

      {/* Bottom HUD: Centered Compact Crimson-Gold Spellbook Bar + Bottom-Right Minimap */}
      {snapshot && displayWizard && (
        <div className="arena-bottom-hud">
          <div className="arena-bottom-spacer" />

          <div className="arena-spell-dock">
            {/* Hover Rich Spell / Familiar Tooltip */}
            {hoveredFamiliar && activeBook ? (
              <div className="arena-spell-tooltip">
                <div className="arena-tooltip-head">
                  <strong style={{ color: activeBook.accentColor }}>{activeBook.familiar.name}</strong>
                  <span className="game-badge gold">Familiar Lv {displayWizard.familiarLevel}/5</span>
                </div>
                <p className="arena-tooltip-desc">{activeBook.familiar.passiveEffect}</p>
                <div className="arena-tooltip-meta">
                  <span>Click Familiar orb to empower (-20 HP)</span>
                </div>
              </div>
            ) : hoveredHotbarSpell ? (
              <div className="arena-spell-tooltip">
                <div className="arena-tooltip-head">
                  <strong>{hoveredHotbarSpell.name}</strong>
                  <span className="game-badge">{hoveredHotbarSpell.spellType} · Lv {hoveredHotbarSpell.tier}</span>
                  {hoveredCfg?.isWaterBall ? (
                    <span className="game-badge warn">6 impact · 3 per drop</span>
                  ) : hoveredCfg && hoveredCfg.damage > 0 && (hoveredCfg.archetype.startsWith('projectile') || hoveredCfg.archetype === 'personal-flash') ? (
                    <span className="game-badge warn">Base {hoveredCfg.damage}{hoveredCfg.projectileCount > 1 && ` × ${hoveredCfg.projectileCount}`}</span>
                  ) : hoveredHotbarSpell.damage && (
                    <span className="game-badge warn">{hoveredHotbarSpell.damage}</span>
                  )}
                  {hoveredHotbarSpell.healing && (
                    <span className="game-badge" style={{ color: '#4ade80' }}>{hoveredHotbarSpell.healing}</span>
                  )}
                </div>
                <p className="arena-tooltip-desc">{displayWizard.inWater
                  ? 'Teleport immediately to open space above dry land. The landing marker shows where you will touch down.'
                  : hoveredCfg?.isWaterBall ? 'On impact, 18 droplets fan out along your shot and bounce off terrain. Skim the water to send 36 back up.'
                  : hoveredHotbarSpell.description}</p>
                <div className="arena-tooltip-meta">
                  {displayWizard.inWater ? <span>Recovery · Ends your turn</span> : <span>{settings.sandbox || hoveredCfg?.maxCharges === -1 ? 'Unlimited' : `${Math.max(0, (hoveredCfg?.maxCharges ?? 0) - (displayWizard.chargesUsed[hoveredHotbarSpell.id] ?? 0))} uses left`}</span>}
                  {!displayWizard.inWater && !settings.sandbox && <span>Cooldown {hoveredCfg?.cooldownTurns} turns</span>}
                  {!settings.sandbox && hoveredCfg && hoveredCfg.initialCooldown > 0 && (
                    <span>Wait: Turn {hoveredCfg.initialCooldown + 1}+</span>
                  )}
                  {hoveredCheck && !hoveredCheck.ok && hoveredCheck.reason && (
                    <span style={{ color: '#fca5a5', fontWeight: 700 }}>{hoveredCheck.reason}</span>
                  )}
                </div>
              </div>
            ) : showControlsHelp ? (
              <div className="arena-spell-tooltip arena-controls-popover">
                <div className="arena-tooltip-head">
                  <strong style={{ color: '#ffd447' }}>Arcanists Match Controls</strong>
                </div>
                <div className="arena-controls-grid">
                  <span><strong>Z / X</strong> Walk Left / Right</span>
                  <span><strong>F</strong> Flip Facing In Place</span>
                  <span><strong>Shift / Bksp</strong> High Jump (Fly Up)</span>
                  <span><strong>Ctrl / Enter</strong> Long Jump (Fly Down / Dismount)</span>
                  <span><strong>LMB Hold</strong> Charge Ball / Bomb / Arrow</span>
                  <span><strong>LMB Click</strong> Fire Bolt Immediately / Target</span>
                  <span><strong>Alt + Aim</strong> Extend Shot Outward</span>
                  <span><strong>1–5 (Bomb)</strong> Fuse · <strong>1–0</strong> Spell Slot</span>
                  <span><strong>Aim assist</strong> Amber ticks show bounces · Ring shows bomb blast · Red × means blocked</span>
                  <span><strong>Arrows / RMB Drag</strong> Pan Camera</span>
                  <span><strong>V</strong> Center · <strong>C</strong> Cycle Minion · <strong>Q</strong> Pass</span>
                </div>
              </div>
            ) : null}

            {/* Minimal Context Pill — ONLY rendered when actively relevant */}
            {snapshot.phase === 'resolving' ? (
              <div className="arena-context-pill">
                <Sparkles size={12} color="#ffd447" />
                <strong className="arena-cast-name" style={{ color: castTint }}>
                  {castSpell || shot ? `Casting ${castSpell?.name ?? shot?.name}` : 'Resolving effects'}
                </strong>
              </div>
            ) : !canControlActive && snapshot.phase === 'aiming' && activeWizard ? (
              <div className="arena-context-pill">
                <span>{activeWizard.name}&apos;s Turn...</span>
              </div>
            ) : canControlActive && snapshot.phase === 'aiming' ? (
                <div className="arena-context-pill">
                  <strong className="arena-cast-name" style={{ color: castTint }}>
                    {ability?.name ?? selectedCfg?.spell.name}
                  </strong>
                  <span>{hint}</span>
                  {!selectedMinion && selectedCfg?.freeAction && <span className="arena-free">Free action</span>}
                  {!selectedMinion && mode === 'projectile-bomb' && (
                    <div className="arena-fuse-pills" title="Bomb Fuse (Keys 1-5)">
                      <span>Bomb Fuse:</span>
                      {[1, 2, 3, 4, 5].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          className={`opt-chip ${bombFuseSeconds === sec ? 'is-selected' : ''}`}
                          style={{ padding: '1px 6px', fontSize: '0.68rem' }}
                          onClick={() => {
                            aimRef.current.bombFuseSeconds = sec;
                            setBombFuseSeconds(sec);
                          }}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  )}
                  {altExtendActive && (
                    <span className="game-badge" style={{ color: '#38bdf8' }}>
                      ALT EXTEND ACTIVE
                    </span>
                  )}
                </div>
            ) : null}

            {/* Unit Switcher & Minion Cap Strip (C / N cycling) */}
            {ownedMinions.length > 0 && canControlActive && activeWizard && !activeWizard.inWater && (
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

            {/* Iconic Crimson-and-Gold Spellbook Hotbar (Always Shows Local Player's Own Book) */}
            {selectedMinion && canControlActive && activeWizard ? (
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
                      {ab.damage > 0 ? ` (${selectedMinion.isImp && ab.kind === 'self-destruct' ? selectedMinion.hp : ab.damage})` : ''}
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
                  Arcanist [C]
                </button>
              </div>
            ) : (
              <div
                className={`arena-crimson-hotbar ${!canControlActive ? 'is-waiting-turn' : ''}`}
                aria-label="In-Match Spell Hotbar"
              >
                {activeBook && !displayWizard.inWater && (
                  <button
                    type="button"
                    className="arena-familiar-orb"
                    disabled={
                      !canControlActive ||
                      displayWizard.familiarLevel >= 5 ||
                      displayWizard.hp <= 20
                    }
                    onClick={handleUpgradeFamiliar}
                    onMouseEnter={() => setHoveredFamiliar(true)}
                    onMouseLeave={() => setHoveredFamiliar(false)}
                    title={`${activeBook.familiar.name} Lv ${displayWizard.familiarLevel} — Click to upgrade (-20 HP)`}
                  >
                    <FamiliarSprite book={activeBook} size={23} />
                    <span>Lv{displayWizard.familiarLevel}</span>
                  </button>
                )}

                {(snapshot.turnNumber === 0 || displayWizard.inWater ? [engineRef.current?.waterRecoverySpell(displayWizard) ?? 'arcane-gate'] : [...displayWizard.spellIds, ...displayWizard.familiarSpells]).map((sid, idx) => {
                  const spell = spellById.get(sid);
                  const cfg = engineRef.current?.combatById.get(sid);
                  if (!spell || !cfg) return null;

                  const book = bookById.get(spell.bookId);
                  const check = engineRef.current?.canWizardCastSpell(displayWizard, sid) ?? {
                    ok: false,
                  };
                  const used = displayWizard.chargesUsed[sid] ?? 0;
                  const remCharges =
                    displayWizard.inWater || settings.sandbox || cfg.maxCharges < 0
                      ? null
                      : Math.max(0, cfg.maxCharges - used);
                  const cd = displayWizard.inWater ? 0 : displayWizard.cooldowns[sid] ?? 0;
                  const initWait =
                    !settings.sandbox &&
                    cfg.initialCooldown > 0 &&
                    snapshot.turnNumber > 0 &&
                    snapshot.turnNumber <= cfg.initialCooldown
                      ? cfg.initialCooldown - snapshot.turnNumber + 1
                      : 0;
                  const isSelected = canControlActive && snapshot.selectedSpellId === sid;
                  const keyLabel = idx < 9 ? `${idx + 1}` : idx === 9 ? '0' : null;
                  return (
                    <button
                      key={sid}
                      type="button"
                      className={`arena-hotbar-btn ${isSelected ? 'is-selected' : ''} ${
                        !check.ok ? 'is-disabled' : ''
                      }`}
                      aria-disabled={!check.ok || !canControlActive}
                      aria-label={spell.name}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectSpell(sid)}
                      onMouseEnter={() => setHoveredHotbarSpell(spell)}
                      onMouseLeave={() => setHoveredHotbarSpell(null)}
                      title={check.ok ? `${spell.name} — Click to select` : `${spell.name}: ${check.reason}`}
                    >
                      <SpellSigilIcon
                        spell={spell}
                        accentColor={book?.accentColor ?? '#8b5cf6'}
                        size={29}
                      />
                      {keyLabel && <span className="arena-hotbar-key">{keyLabel}</span>}
                      {remCharges !== null && (
                        <span className="hotbar-charge-tag">{remCharges}</span>
                      )}
                      {cd > 0 ? (
                        <span className="hotbar-cd-overlay">{cd}t</span>
                      ) : initWait > 0 ? (
                        <span className="hotbar-cd-overlay" style={{ fontSize: '0.62rem', color: '#93c5fd' }}>
                          {initWait}t
                        </span>
                      ) : null}
                    </button>
                  );
                })}

                <div className="arena-hotbar-actions">
                  <button
                    type="button"
                    className="game-btn game-btn-sm"
                    disabled={!canControlActive}
                    onClick={handlePassTurn}
                    title="Pass Turn [Q]"
                  >
                    <SkipForward size={12} />
                    Pass
                  </button>
                  <button
                    type="button"
                    className={`game-btn game-btn-sm ${showControlsHelp ? 'game-btn-primary' : ''}`}
                    onClick={() => setShowControlsHelp((v) => !v)}
                    title="Keyboard & Aiming Controls Reference"
                  >
                    <HelpCircle size={12} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom-Right Interactive Minimap */}
          <div className="arena-minimap-frame">
            <canvas
              ref={minimapRef}
              width={204}
              height={114}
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
