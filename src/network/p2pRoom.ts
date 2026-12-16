import Peer, { type DataConnection } from 'peerjs';
import type {
  ChatMessage,
  LobbyPlayerSlot,
  MatchSettings,
  TurnActionPacket,
  WizardOutfit,
} from '../types/match';

export type RoomNetMessage =
  | { type: 'JOIN_HELLO'; name: string; spellIds: string[]; outfit?: WizardOutfit }
  | { type: 'ROOM_STATE'; settings: MatchSettings; slots: LobbyPlayerSlot[] }
  | { type: 'CHAT'; message: ChatMessage }
  | { type: 'START_MATCH'; settings: MatchSettings; slots: LobbyPlayerSlot[] }
  | { type: 'TURN_ACTION'; packet: TurnActionPacket }
  | {
      type: 'PLAYER_READY';
      slotId: string;
      ready: boolean;
      spellIds?: string[];
      name?: string;
      outfit?: WizardOutfit;
    };

export interface RoomEventHandlers {
  onStatusChange: (status: 'disconnected' | 'connecting' | 'hosting' | 'connected' | 'error', detail?: string) => void;
  onRoomState: (settings: MatchSettings, slots: LobbyPlayerSlot[]) => void;
  onChat: (msg: ChatMessage) => void;
  onStartMatch: (settings: MatchSettings, slots: LobbyPlayerSlot[]) => void;
  onTurnAction: (packet: TurnActionPacket) => void;
  onPeerJoinRequest: (
    peerId: string,
    name: string,
    spellIds: string[],
    outfit?: WizardOutfit
  ) => void;
  onPeerPlayerUpdate: (
    peerId: string,
    data: { ready: boolean; spellIds?: string[]; name?: string; outfit?: WizardOutfit }
  ) => void;
  onPeerDisconnected: (peerId: string) => void;
}

const PEER_PREFIX = 'arcanists-arena-room-';

export class P2PRoomManager {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private hostConn: DataConnection | null = null;
  private handlers: RoomEventHandlers;
  isHost = false;
  roomCode: string | null = null;
  myPeerId: string | null = null;

  constructor(handlers: RoomEventHandlers) {
    this.handlers = handlers;
  }

  hostRoom(roomCode: string): void {
    this.destroy();
    this.isHost = true;
    this.roomCode = roomCode.toUpperCase();
    this.handlers.onStatusChange('connecting', `Opening room ${this.roomCode}...`);

    const peerId = `${PEER_PREFIX}${this.roomCode}`;
    const peer = new Peer(peerId);
    this.peer = peer;

    peer.on('open', (id) => {
      this.myPeerId = id;
      this.handlers.onStatusChange('hosting', `Hosting Room ${this.roomCode}`);
    });

    peer.on('connection', (conn) => {
      conn.on('open', () => {
        this.connections.set(conn.peer, conn);
      });
      conn.on('data', (raw) => {
        const msg = raw as RoomNetMessage;
        this.handleHostIncoming(conn.peer, msg);
      });
      conn.on('close', () => {
        this.connections.delete(conn.peer);
        this.handlers.onPeerDisconnected(conn.peer);
      });
    });

    peer.on('error', (err) => {
      this.handlers.onStatusChange('error', err.message || 'PeerJS error');
    });
  }

  joinRoom(
    roomCode: string,
    myName: string,
    mySpellIds: string[],
    outfit?: WizardOutfit
  ): void {
    this.destroy();
    this.isHost = false;
    this.roomCode = roomCode.toUpperCase();
    this.handlers.onStatusChange('connecting', `Connecting to ${this.roomCode}...`);

    const peer = new Peer();
    this.peer = peer;

    peer.on('open', (id) => {
      this.myPeerId = id;
      const targetId = `${PEER_PREFIX}${this.roomCode}`;
      const conn = peer.connect(targetId, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        this.handlers.onStatusChange('connected', `Connected to ${this.roomCode}`);
        conn.send({
          type: 'JOIN_HELLO',
          name: myName,
          spellIds: mySpellIds,
          outfit,
        } satisfies RoomNetMessage);
      });

      conn.on('data', (raw) => {
        const msg = raw as RoomNetMessage;
        this.handleClientIncoming(msg);
      });

      conn.on('close', () => {
        this.handlers.onStatusChange('disconnected', 'Host closed the room');
      });

      conn.on('error', (err) => {
        this.handlers.onStatusChange('error', err.message || 'Connection failed');
      });
    });

    peer.on('error', (err) => {
      this.handlers.onStatusChange('error', err.message || 'Could not reach room');
    });
  }

  private handleHostIncoming(peerId: string, msg: RoomNetMessage): void {
    if (msg.type === 'JOIN_HELLO') {
      this.handlers.onPeerJoinRequest(peerId, msg.name, msg.spellIds, msg.outfit);
    } else if (msg.type === 'CHAT') {
      this.handlers.onChat(msg.message);
      this.broadcast(msg, peerId);
    } else if (msg.type === 'PLAYER_READY') {
      this.handlers.onPeerPlayerUpdate(peerId, {
        ready: msg.ready,
        spellIds: msg.spellIds,
        name: msg.name,
        outfit: msg.outfit,
      });
    } else if (msg.type === 'TURN_ACTION') {
      this.handlers.onTurnAction(msg.packet);
      this.broadcast(msg, peerId);
    }
  }

  private handleClientIncoming(msg: RoomNetMessage): void {
    if (msg.type === 'ROOM_STATE') {
      this.handlers.onRoomState(msg.settings, msg.slots);
    } else if (msg.type === 'CHAT') {
      this.handlers.onChat(msg.message);
    } else if (msg.type === 'START_MATCH') {
      this.handlers.onStartMatch(msg.settings, msg.slots);
    } else if (msg.type === 'TURN_ACTION') {
      this.handlers.onTurnAction(msg.packet);
    }
  }

  broadcast(msg: RoomNetMessage, excludePeerId?: string): void {
    if (this.isHost) {
      for (const [pid, conn] of this.connections.entries()) {
        if (pid !== excludePeerId && conn.open) {
          conn.send(msg);
        }
      }
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  destroy(): void {
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.isHost = false;
    this.roomCode = null;
    this.myPeerId = null;
  }
}
