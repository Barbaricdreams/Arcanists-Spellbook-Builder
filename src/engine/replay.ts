import type { Spell, Spellbook } from '../types/spells';
import type { LobbyPlayerSlot, MatchSettings, ReplayEntry } from '../types/match';
import { MatchEngine } from './matchEngine';
import { hashEngineState } from './stateHash';

export const REPLAY_VERSION = 1;
const LIBRARY_KEY = 'arcanists_replay_library_v1';
const MAX_LIBRARY = 25;

export interface ReplayFile {
  version: number;
  createdAt: string;
  title: string;
  settings: MatchSettings;
  slots: LobbyPlayerSlot[];
  seed: number;
  entries: ReplayEntry[];
  result: {
    winnerLabel: string | null;
    turns: number;
    totalFrames: number;
    finalHash: number;
  };
}

export function buildReplayFile(
  engine: MatchEngine,
  settings: MatchSettings,
  slots: LobbyPlayerSlot[]
): ReplayFile {
  const cleanSlots = slots.map((s) => ({ ...s, peerId: undefined }));
  return {
    version: REPLAY_VERSION,
    createdAt: new Date().toISOString(),
    title: replayFileName(settings, slots, engine.winnerLabel).replace(/\.arcreplay\.json$/, ''),
    settings: { ...settings },
    slots: cleanSlots,
    seed: settings.seed,
    entries: engine.replayLog.map((e) => ({ ...e })),
    result: {
      winnerLabel: engine.winnerLabel,
      turns: engine.turnNumber,
      totalFrames: engine.getFrameCounter(),
      finalHash: hashEngineState(engine),
    },
  };
}

export function replayFileName(
  settings: MatchSettings,
  slots: LobbyPlayerSlot[],
  winner: string | null
): string {
  const date = new Date().toISOString().slice(0, 10);
  const names = slots
    .slice(0, settings.maxPlayers)
    .map((s) => s.name.replace(/[^A-Za-z0-9]+/g, ''))
    .join('_');
  const map = settings.mapStyle.replace(/-/g, '');
  return `${date}_${settings.turnSeconds}s_${map}_${slots.length}p_${names}${winner ? '' : '_unfinished'}.arcreplay.json`;
}

export function isReplayFile(x: unknown): x is ReplayFile {
  const r = x as ReplayFile;
  return Boolean(
    r &&
      typeof r === 'object' &&
      r.version === REPLAY_VERSION &&
      r.settings &&
      Array.isArray(r.slots) &&
      Array.isArray(r.entries) &&
      r.result
  );
}

export function parseReplay(json: string): ReplayFile {
  const parsed = JSON.parse(json);
  if (!isReplayFile(parsed)) throw new Error('Not a valid .arcreplay.json file');
  return parsed;
}

export function exportReplayJson(file: ReplayFile): string {
  return JSON.stringify(file);
}

/** Deterministic replay driver: rebuilds the engine from settings+seed and re-applies inputs. */
export class ReplayPlayer {
  engine!: MatchEngine;
  private cursor = 0;
  private readonly file: ReplayFile;
  private readonly spellById: Map<string, Spell>;
  private readonly bookById: Map<string, Spellbook>;
  private readonly onSnapshot?: ConstructorParameters<typeof MatchEngine>[4];

  constructor(
    file: ReplayFile,
    spellById: Map<string, Spell>,
    bookById: Map<string, Spellbook>,
    onSnapshot?: ConstructorParameters<typeof MatchEngine>[4]
  ) {
    this.file = file;
    this.spellById = spellById;
    this.bookById = bookById;
    this.onSnapshot = onSnapshot;
    this.reset();
  }

  reset(): void {
    this.engine = new MatchEngine(
      { ...this.file.settings, seed: this.file.seed },
      this.file.slots.map((s) => ({ ...s })),
      this.spellById,
      this.bookById,
      this.onSnapshot
    );
    this.engine.recordReplay = false;
    this.cursor = 0;
  }

  get totalFrames(): number {
    return this.file.result.totalFrames;
  }

  get frame(): number {
    return this.engine.getFrameCounter();
  }

  get done(): boolean {
    return this.frame >= this.totalFrames;
  }

  stepFrames(n: number): void {
    for (let i = 0; i < n && !this.done; i++) {
      const f = this.engine.getFrameCounter();
      while (this.cursor < this.file.entries.length && this.file.entries[this.cursor].f <= f) {
        this.engine.applyReplayEntry(this.file.entries[this.cursor]);
        this.cursor += 1;
      }
      this.engine.stepOneFixedFrame();
    }
    // Apply trailing entries recorded after the final step.
    if (this.done) {
      while (this.cursor < this.file.entries.length) {
        this.engine.applyReplayEntry(this.file.entries[this.cursor]);
        this.cursor += 1;
      }
    }
  }

  runToEnd(): void {
    while (!this.done) this.stepFrames(600);
  }

  /** Rewinds and fast-forwards until the engine reaches the start of turn `n`. */
  seekToTurn(n: number): void {
    if (this.engine.turnNumber > n || (this.engine.turnNumber === n && this.frame > 0)) {
      this.reset();
    }
    while (!this.done && this.engine.turnNumber < n) this.stepFrames(1);
  }

  finalHash(): number {
    return hashEngineState(this.engine);
  }

  verify(): boolean {
    return this.finalHash() === this.file.result.finalHash;
  }
}

export interface ReplayLibraryItem {
  id: string;
  title: string;
  createdAt: string;
  winnerLabel: string | null;
  json: string;
}

const IDB_NAME = 'arcanists_replays_v1';
const IDB_STORE = 'replays';
const IDB_MAX_ITEMS = 50;

function openReplayDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function loadReplayLibrary(): ReplayLibraryItem[] {
  try {
    const raw = window.localStorage.getItem(LIBRARY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as ReplayLibraryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveReplayToLibrary(file: ReplayFile): ReplayLibraryItem[] {
  const item: ReplayLibraryItem = {
    id: `${Date.now()}-${file.seed}`,
    title: file.title,
    createdAt: file.createdAt,
    winnerLabel: file.result.winnerLabel,
    json: exportReplayJson(file),
  };
  const next = [item, ...loadReplayLibrary()].slice(0, MAX_LIBRARY);
  try {
    window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(next));
  } catch {
    /* storage full — ignore */
  }
  return next;
}

export function deleteReplayFromLibrary(id: string): ReplayLibraryItem[] {
  const next = loadReplayLibrary().filter((r) => r.id !== id);
  try {
    window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export async function loadReplayLibraryAsync(): Promise<ReplayLibraryItem[]> {
  const db = await openReplayDb();
  if (!db) return loadReplayLibrary();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as ReplayLibraryItem[]).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        if (items.length > 0) {
          resolve(items.slice(0, IDB_MAX_ITEMS));
        } else {
          resolve(loadReplayLibrary());
        }
      };
      req.onerror = () => resolve(loadReplayLibrary());
    } catch {
      resolve(loadReplayLibrary());
    }
  });
}

export async function saveReplayToLibraryAsync(file: ReplayFile): Promise<ReplayLibraryItem[]> {
  const item: ReplayLibraryItem = {
    id: `${Date.now()}-${file.seed}`,
    title: file.title,
    createdAt: file.createdAt,
    winnerLabel: file.result.winnerLabel,
    json: exportReplayJson(file),
  };
  const db = await openReplayDb();
  if (!db) return saveReplayToLibrary(file);
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  const all = await loadReplayLibraryAsync();
  if (all.length > IDB_MAX_ITEMS) {
    const excess = all.slice(IDB_MAX_ITEMS);
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      for (const old of excess) store.delete(old.id);
    } catch {
      /* ignore */
    }
    return all.slice(0, IDB_MAX_ITEMS);
  }
  return all;
}

export async function deleteReplayFromLibraryAsync(id: string): Promise<ReplayLibraryItem[]> {
  deleteReplayFromLibrary(id);
  const db = await openReplayDb();
  if (!db) return loadReplayLibrary();
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  return loadReplayLibraryAsync();
}

export function downloadReplayFile(file: ReplayFile): void {
  const blob = new Blob([exportReplayJson(file)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = replayFileName(file.settings, file.slots, file.result.winnerLabel);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
