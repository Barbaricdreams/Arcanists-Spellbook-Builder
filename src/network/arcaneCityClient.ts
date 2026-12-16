import type { ChatMessage, MapStyleId } from '../types/match';

export interface PublicRoomListing {
  roomCode: string;
  owner: string;
  players: number;
  maxPlayers: number;
  avgRating: number;
  mapStyle: MapStyleId;
  optionsSummary: string;
  status: 'join' | 'spectate' | 'playing';
  elapsedMinutes: number;
  spectators: number;
}

export interface ArcaneCityHandlers {
  onRooms: (rooms: PublicRoomListing[]) => void;
  onStatus: (status: 'offline' | 'connecting' | 'connected' | 'error') => void;
  onChat?: (msg: ChatMessage) => void;
}

/**
 * Optional Tier-B realtime WebSocket client for a live Arcane City room directory
 * & global lobby chat (PartyKit / Cloudflare Durable Objects compatible).
 * Remains completely dormant unless a server URL is configured in Settings.
 */
export class ArcaneCityClient {
  private ws: WebSocket | null = null;
  private handlers: ArcaneCityHandlers;

  constructor(handlers: ArcaneCityHandlers) {
    this.handlers = handlers;
  }

  connect(serverUrl: string): void {
    this.disconnect();
    const url = serverUrl.trim();
    if (!url || typeof WebSocket === 'undefined') {
      this.handlers.onStatus('offline');
      return;
    }
    try {
      this.handlers.onStatus('connecting');
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => {
        this.handlers.onStatus('connected');
        ws.send(JSON.stringify({ type: 'LIST_ROOMS' }));
      };
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data)) as
            | { type: 'ROOMS'; rooms: PublicRoomListing[] }
            | { type: 'CHAT'; message: ChatMessage };
          if (data.type === 'ROOMS' && Array.isArray(data.rooms)) {
            this.handlers.onRooms(data.rooms);
          } else if (data.type === 'CHAT' && data.message) {
            this.handlers.onChat?.(data.message);
          }
        } catch {
          /* ignore malformed frames */
        }
      };
      ws.onerror = () => this.handlers.onStatus('error');
      ws.onclose = () => this.handlers.onStatus('offline');
    } catch {
      this.handlers.onStatus('error');
    }
  }

  publishRoom(room: PublicRoomListing): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'PUBLISH_ROOM', room }));
    }
  }

  sendLobbyChat(message: ChatMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'CHAT', message }));
    }
  }

  disconnect(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        /* ignore */
      }
      this.ws = null;
    }
    this.handlers.onRooms([]);
    this.handlers.onStatus('offline');
  }
}
