import type { Spell, Spellbook } from '../types/spells';
import type {
  LobbyPlayerSlot,
  LockstepFramePacket,
  MatchSettings,
  MatchUiSnapshot,
  ReplayEntry,
  SpectatorInfo,
  SyncStateSnapshot,
  TurnActionPacket,
  TurnChecksumInfo,
} from '../types/match';
import { MatchEngine } from '../engine/matchEngine';
import { decodeRleMask, encodeRleMask, hashEngineState } from '../engine/stateHash';

export { decodeRleMask, encodeRleMask };

const SESSION_TOKEN_KEY = 'arcanists_session_token_v1';
let memorySessionToken: string | null = null;

/** Returns a persistent per-browser sessionToken for reconnect slot reclamation. */
export function getOrCreateSessionToken(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const existing = window.localStorage.getItem(SESSION_TOKEN_KEY);
      if (existing && existing.length >= 8) return existing;
      const created = `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(SESSION_TOKEN_KEY, created);
      return created;
    }
  } catch {
    /* ignore storage restrictions */
  }
  if (!memorySessionToken) {
    memorySessionToken = `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
  return memorySessionToken;
}

export type LockstepNetMessage =
  | { type: 'LOCKSTEP_INPUT'; frame: LockstepFramePacket }
  | { type: 'TURN_CHECKSUM'; info: TurnChecksumInfo; senderId: string }
  | { type: 'RESYNC_REQUEST'; turnNumber: number; localHash: number; senderId: string }
  | { type: 'STATE_RESYNC'; turnNumber: number; reason: string; snapshot: SyncStateSnapshot }
  | {
      type: 'SPECTATOR_CATCHUP';
      settings: MatchSettings;
      slots: LobbyPlayerSlot[];
      replayEntries: ReplayEntry[];
      totalFrames: number;
      snapshot: SyncStateSnapshot;
      spectators: SpectatorInfo[];
    }
  | {
      type: 'RECONNECT_SYNC';
      settings: MatchSettings;
      slots: LobbyPlayerSlot[];
      replayEntries: ReplayEntry[];
      totalFrames: number;
      snapshot: SyncStateSnapshot;
      reclaimedSlotId: string;
    };

export interface LockstepSyncStats {
  verifiedTurns: number;
  mismatchCount: number;
  resyncsSent: number;
  resyncsApplied: number;
  lastVerifiedTurn: number;
  lastStateHash: number;
  lastStatusText: string;
}

export interface LockstepControllerConfig {
  role: 'host' | 'client' | 'spectator';
  localId: string;
  engine: MatchEngine;
  sendToPeer: (peerId: string | 'all', msg: LockstepNetMessage) => void;
  onStatus?: (stats: LockstepSyncStats) => void;
}

/**
 * Coordinates quantized lockstep inputs, per-turn FNV-1a checksums,
 * and automatic Host RLE snapshot resynchronization upon any mismatch.
 */
export class LockstepSyncController {
  private readonly role: 'host' | 'client' | 'spectator';
  private readonly localId: string;
  private readonly engine: MatchEngine;
  private readonly sendToPeer: (peerId: string | 'all', msg: LockstepNetMessage) => void;
  private readonly onStatus?: (stats: LockstepSyncStats) => void;

  private seq = 0;
  private localHashes = new Map<string, number>();
  private remoteHashes = new Map<string, Array<{ senderId: string; hash: number }>>();
  private verifiedKeys = new Set<string>();
  private resyncedKeys = new Set<string>();
  private seenFrameKeys = new Set<string>();
  private pendingFrames: LockstepFramePacket[] = [];

  stats: LockstepSyncStats = {
    verifiedTurns: 0,
    mismatchCount: 0,
    resyncsSent: 0,
    resyncsApplied: 0,
    lastVerifiedTurn: 0,
    lastStateHash: 0,
    lastStatusText: 'Lockstep ready',
  };

  constructor(cfg: LockstepControllerConfig) {
    this.role = cfg.role;
    this.localId = cfg.localId;
    this.engine = cfg.engine;
    this.sendToPeer = cfg.sendToPeer;
    this.onStatus = cfg.onStatus;
  }

  private turnKey(turnNumber: number, activeWizardIndex: number): string {
    return `${turnNumber}:${activeWizardIndex}`;
  }

  private emitStatus(text: string): void {
    this.stats = { ...this.stats, lastStatusText: text };
    this.onStatus?.(this.stats);
  }

  /** Wraps a local action into a frame-stamped packet and broadcasts it. */
  sendLocalAction(packet: TurnActionPacket): LockstepFramePacket {
    this.seq += 1;
    const frame: LockstepFramePacket = {
      seq: this.seq,
      originId: this.localId,
      turnNumber: this.engine.turnNumber,
      frameTick: this.engine.getFrameCounter(),
      packet,
    };
    this.seenFrameKeys.add(`${this.localId}:${this.seq}`);
    this.sendToPeer('all', { type: 'LOCKSTEP_INPUT', frame });
    return frame;
  }

  /** Flushes any buffered future-frame packets that have reached their target tick. */
  flushReadyFrames(): void {
    if (this.pendingFrames.length === 0) return;
    const curFrame = this.engine.getFrameCounter();
    const stillWaiting: LockstepFramePacket[] = [];
    for (const f of this.pendingFrames) {
      if (f.frameTick <= curFrame) {
        this.engine.applyTurnActionPacket(f.packet);
      } else {
        stillWaiting.push(f);
      }
    }
    this.pendingFrames = stillWaiting;
  }

  /** Called whenever the local MatchEngine finishes a turn transition or match. */
  reportTurnComplete(info: TurnChecksumInfo): void {
    const key = this.turnKey(info.turnNumber, info.activeWizardIndex);
    this.localHashes.set(key, info.hash);
    this.stats.lastStateHash = info.hash;

    this.sendToPeer('all', {
      type: 'TURN_CHECKSUM',
      info,
      senderId: this.localId,
    });

    const remotes = this.remoteHashes.get(key);
    if (remotes) {
      for (const r of remotes) {
        this.compareTurnHash(key, info.turnNumber, info.hash, r.senderId, r.hash);
      }
    }
  }

  private compareTurnHash(
    key: string,
    turnNumber: number,
    localHash: number,
    senderId: string,
    remoteHash: number
  ): void {
    if (localHash === remoteHash) {
      if (!this.verifiedKeys.has(key)) {
        this.verifiedKeys.add(key);
        this.stats.verifiedTurns += 1;
        this.stats.lastVerifiedTurn = turnNumber;
        this.emitStatus(`Sync verified (T${turnNumber})`);
      }
      return;
    }

    this.stats.mismatchCount += 1;
    if (this.role === 'host') {
      if (!this.resyncedKeys.has(key)) {
        this.resyncedKeys.add(key);
        const snapshot = this.engine.exportSyncSnapshot();
        this.stats.resyncsSent += 1;
        this.sendToPeer(senderId, {
          type: 'STATE_RESYNC',
          turnNumber,
          reason: `Checksum mismatch on T${turnNumber} (host=${localHash >>> 0}, peer=${remoteHash >>> 0})`,
          snapshot,
        });
        this.emitStatus(`Resynced peer on T${turnNumber}`);
      }
    } else {
      this.sendToPeer('all', {
        type: 'RESYNC_REQUEST',
        turnNumber,
        localHash,
        senderId: this.localId,
      });
      this.emitStatus(`Desync detected on T${turnNumber}, requesting snapshot`);
    }
  }

  /** Processes an incoming lockstep protocol message from a peer or host. */
  handleMessage(senderId: string, msg: LockstepNetMessage): void {
    if (msg.type === 'LOCKSTEP_INPUT') {
      const origin = msg.frame.originId ?? senderId;
      const fKey = `${origin}:${msg.frame.seq}`;
      if (origin === this.localId || this.seenFrameKeys.has(fKey)) {
        return;
      }
      this.seenFrameKeys.add(fKey);
      if (msg.frame.frameTick <= this.engine.getFrameCounter()) {
        this.engine.applyTurnActionPacket(msg.frame.packet);
      } else {
        this.pendingFrames.push(msg.frame);
      }
      if (this.role === 'host') {
        this.sendToPeer('all', msg);
      }
      return;
    }

    if (msg.type === 'TURN_CHECKSUM') {
      const key = this.turnKey(msg.info.turnNumber, msg.info.activeWizardIndex);
      const list = this.remoteHashes.get(key) ?? [];
      list.push({ senderId: msg.senderId || senderId, hash: msg.info.hash });
      this.remoteHashes.set(key, list);

      const localHash = this.localHashes.get(key);
      if (localHash !== undefined) {
        this.compareTurnHash(
          key,
          msg.info.turnNumber,
          localHash,
          msg.senderId || senderId,
          msg.info.hash
        );
      }
      return;
    }

    if (msg.type === 'RESYNC_REQUEST') {
      if (this.role === 'host') {
        const key = this.turnKey(msg.turnNumber, this.engine.activeWizardIndex);
        if (!this.resyncedKeys.has(key)) {
          this.resyncedKeys.add(key);
          const snapshot = this.engine.exportSyncSnapshot();
          this.stats.resyncsSent += 1;
          this.sendToPeer(senderId, {
            type: 'STATE_RESYNC',
            turnNumber: msg.turnNumber,
            reason: `Peer requested resync on T${msg.turnNumber}`,
            snapshot,
          });
          this.emitStatus(`Sent snapshot to peer (T${msg.turnNumber})`);
        }
      }
      return;
    }

    if (msg.type === 'STATE_RESYNC') {
      if (this.role !== 'host') {
        this.engine.applySyncSnapshot(msg.snapshot);
        this.pendingFrames = [];
        const key = this.turnKey(msg.snapshot.turnNumber, msg.snapshot.activeWizardIndex);
        this.localHashes.set(key, msg.snapshot.stateHash);
        this.stats.resyncsApplied += 1;
        this.stats.lastStateHash = msg.snapshot.stateHash;
        this.stats.lastVerifiedTurn = msg.snapshot.turnNumber;
        this.emitStatus(`Recovered sync via Host snapshot (T${msg.snapshot.turnNumber})`);
      }
    }
  }

  buildSpectatorCatchup(
    settings: MatchSettings,
    slots: LobbyPlayerSlot[],
    spectators: SpectatorInfo[]
  ): LockstepNetMessage {
    return {
      type: 'SPECTATOR_CATCHUP',
      settings: { ...settings },
      slots: slots.map((s) => ({ ...s })),
      replayEntries: this.engine.replayLog.map((e) => ({ ...e })),
      totalFrames: this.engine.getFrameCounter(),
      snapshot: this.engine.exportSyncSnapshot(),
      spectators: spectators.map((sp) => ({ ...sp })),
    };
  }

  buildReconnectSync(
    settings: MatchSettings,
    slots: LobbyPlayerSlot[],
    reclaimedSlotId: string
  ): LockstepNetMessage {
    return {
      type: 'RECONNECT_SYNC',
      settings: { ...settings },
      slots: slots.map((s) => ({ ...s })),
      replayEntries: this.engine.replayLog.map((e) => ({ ...e })),
      totalFrames: this.engine.getFrameCounter(),
      snapshot: this.engine.exportSyncSnapshot(),
      reclaimedSlotId,
    };
  }
}

/**
 * Deterministically fast-forwards a fresh MatchEngine from replay history up to
 * `totalFrames` (typically < 50ms), falling back to the RLE snapshot if needed.
 */
export function catchUpEngineFromHistory(
  settings: MatchSettings,
  slots: LobbyPlayerSlot[],
  replayEntries: ReplayEntry[],
  totalFrames: number,
  snapshot: SyncStateSnapshot,
  spellById: Map<string, Spell>,
  bookById: Map<string, Spellbook>,
  onSnapshot?: (snap: MatchUiSnapshot) => void,
  onTurnComplete?: (info: TurnChecksumInfo) => void
): { engine: MatchEngine; fastForwarded: boolean; hashMatched: boolean } {
  const engine = new MatchEngine(
    { ...settings },
    slots.map((s) => ({ ...s })),
    spellById,
    bookById,
    onSnapshot,
    undefined
  );
  engine.recordReplay = false;

  let cursor = 0;
  for (let i = 0; i < totalFrames; i++) {
    const f = engine.getFrameCounter();
    while (cursor < replayEntries.length && replayEntries[cursor].f <= f) {
      engine.applyReplayEntry(replayEntries[cursor]);
      cursor += 1;
    }
    engine.stepOneFixedFrame();
  }
  while (cursor < replayEntries.length) {
    engine.applyReplayEntry(replayEntries[cursor]);
    cursor += 1;
  }

  const hashMatched = hashEngineState(engine) === snapshot.stateHash;
  if (!hashMatched) {
    engine.applySyncSnapshot(snapshot);
  }
  engine.setOnTurnComplete(onTurnComplete);
  return { engine, fastForwarded: true, hashMatched };
}
