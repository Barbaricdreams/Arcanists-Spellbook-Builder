/**
 * Local player progression: 17-book Wands mastery, XP / Prestige, match history,
 * rotating Daily Quests and Achievements. Persisted in localStorage.
 */

const STORAGE_KEY = 'arcanists_progression_v1';
const HISTORY_CAP = 50;
export const XP_PER_LEVEL = 500;
export const LEVELS_PER_PRESTIGE = 20;

export interface MatchRecord {
  date: string; // ISO
  won: boolean;
  turns: number;
  damageDealt: number;
  spellsCast: number;
  kills: number;
  hpRemaining: number;
  familiarBookId: string | null;
  loadoutBookIds: string[];
  mapStyle: string;
  elementDamage: Record<string, number>;
  vsAI: boolean;
}

export interface WandProgress {
  games: number;
  wins: number;
  xp: number;
}

export interface QuestDef {
  id: string;
  title: string;
  target: number;
  xp: number;
  /** Progress contributed by a single match. */
  measure: (r: MatchRecord) => number;
}

export interface QuestState {
  id: string;
  progress: number;
  completed: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  check: (s: ProgressionState) => boolean;
}

export interface ProgressionState {
  xp: number;
  totalMatches: number;
  totalWins: number;
  totalDamage: number;
  totalKills: number;
  wands: Record<string, WandProgress>;
  history: MatchRecord[];
  questsDate: string;
  quests: QuestState[];
  achievements: Record<string, string>;
}

export const QUEST_POOL: QuestDef[] = [
  { id: 'win-1', title: 'Win a match', target: 1, xp: 120, measure: (r) => (r.won ? 1 : 0) },
  { id: 'win-underdark', title: 'Win using the Underdark Familiar', target: 1, xp: 180, measure: (r) => (r.won && r.familiarBookId === 'underdark' ? 1 : 0) },
  { id: 'win-flame', title: 'Win using the Flame Familiar', target: 1, xp: 180, measure: (r) => (r.won && r.familiarBookId === 'flame' ? 1 : 0) },
  { id: 'light-150', title: 'Deal 150 Light damage', target: 150, xp: 150, measure: (r) => r.elementDamage.light ?? 0 },
  { id: 'flame-200', title: 'Deal 200 Flame damage', target: 200, xp: 150, measure: (r) => r.elementDamage.flame ?? 0 },
  { id: 'storm-150', title: 'Deal 150 Storm damage', target: 150, xp: 150, measure: (r) => r.elementDamage.storm ?? 0 },
  { id: 'dmg-500', title: 'Deal 500 total damage', target: 500, xp: 140, measure: (r) => r.damageDealt },
  { id: 'cast-25', title: 'Cast 25 spells', target: 25, xp: 100, measure: (r) => r.spellsCast },
  { id: 'kills-3', title: 'Defeat 3 Arcanists', target: 3, xp: 160, measure: (r) => r.kills },
  { id: 'flawless', title: 'Win with 200+ HP remaining', target: 1, xp: 200, measure: (r) => (r.won && r.hpRemaining >= 200 ? 1 : 0) },
  { id: 'play-3', title: 'Play 3 matches', target: 3, xp: 110, measure: () => 1 },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-blood', title: 'First Spell', description: 'Finish your first match.', check: (s) => s.totalMatches >= 1 },
  { id: 'first-win', title: 'Apprentice Victor', description: 'Win a match.', check: (s) => s.totalWins >= 1 },
  { id: 'ten-wins', title: 'Seasoned Archmage', description: 'Win 10 matches.', check: (s) => s.totalWins >= 10 },
  { id: 'dmg-5000', title: 'Calamity', description: 'Deal 5,000 total damage.', check: (s) => s.totalDamage >= 5000 },
  { id: 'slayer', title: 'Arcanist Slayer', description: 'Defeat 25 Arcanists.', check: (s) => s.totalKills >= 25 },
  { id: 'polymath', title: 'Polymath', description: 'Win with 5 different Familiar books.', check: (s) => Object.values(s.wands).filter((w) => w.wins > 0).length >= 5 },
  { id: 'prestige-1', title: 'Prestige I', description: 'Reach Prestige Rank 1.', check: (s) => prestigeRank(s.xp) >= 1 },
];

export function levelFromXp(xp: number): number {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

export function prestigeRank(xp: number): number {
  return Math.floor((levelFromXp(xp) - 1) / LEVELS_PER_PRESTIGE);
}

export function emptyProgression(): ProgressionState {
  return {
    xp: 0,
    totalMatches: 0,
    totalWins: 0,
    totalDamage: 0,
    totalKills: 0,
    wands: {},
    history: [],
    questsDate: '',
    quests: [],
    achievements: {},
  };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dayKey(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** Deterministically picks 3 distinct quests for a given date. */
export function pickDailyQuests(date: string): QuestDef[] {
  const pool = [...QUEST_POOL];
  const out: QuestDef[] = [];
  let seed = hashString(date);
  while (out.length < 3 && pool.length > 0) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0;
    out.push(pool.splice(seed % pool.length, 1)[0]);
  }
  return out;
}

export function ensureDailyQuests(state: ProgressionState, date: string = dayKey()): ProgressionState {
  if (state.questsDate === date && state.quests.length === 3) return state;
  return {
    ...state,
    questsDate: date,
    quests: pickDailyQuests(date).map((q) => ({ id: q.id, progress: 0, completed: false })),
  };
}

export function loadProgression(): ProgressionState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProgressionState;
      return ensureDailyQuests({ ...emptyProgression(), ...parsed });
    }
  } catch {
    /* ignore */
  }
  return ensureDailyQuests(emptyProgression());
}

export function saveProgression(state: ProgressionState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export interface RecordResult {
  state: ProgressionState;
  xpGained: number;
  completedQuests: QuestDef[];
  newAchievements: AchievementDef[];
}

export function matchXp(r: MatchRecord): number {
  return Math.round(50 + r.damageDealt / 5 + r.kills * 20 + (r.won ? 100 : 0));
}

export function recordMatch(prev: ProgressionState, r: MatchRecord): RecordResult {
  let state = ensureDailyQuests(prev, r.date.slice(0, 10));
  let xpGained = matchXp(r);

  const completedQuests: QuestDef[] = [];
  const quests = state.quests.map((q) => {
    if (q.completed) return q;
    const def = QUEST_POOL.find((d) => d.id === q.id);
    if (!def) return q;
    const progress = Math.min(def.target, q.progress + def.measure(r));
    const completed = progress >= def.target;
    if (completed) {
      completedQuests.push(def);
      xpGained += def.xp;
    }
    return { ...q, progress, completed };
  });

  const wands = { ...state.wands };
  const bookIds = r.familiarBookId ? [r.familiarBookId] : [];
  for (const id of bookIds) {
    const w = wands[id] ?? { games: 0, wins: 0, xp: 0 };
    wands[id] = {
      games: w.games + 1,
      wins: w.wins + (r.won ? 1 : 0),
      xp: w.xp + matchXp(r),
    };
  }

  state = {
    ...state,
    xp: state.xp + xpGained,
    totalMatches: state.totalMatches + 1,
    totalWins: state.totalWins + (r.won ? 1 : 0),
    totalDamage: state.totalDamage + r.damageDealt,
    totalKills: state.totalKills + r.kills,
    wands,
    history: [r, ...state.history].slice(0, HISTORY_CAP),
    quests,
  };

  const newAchievements: AchievementDef[] = [];
  const achievements = { ...state.achievements };
  for (const a of ACHIEVEMENTS) {
    if (!achievements[a.id] && a.check(state)) {
      achievements[a.id] = r.date;
      newAchievements.push(a);
    }
  }
  state = { ...state, achievements };
  return { state, xpGained, completedQuests, newAchievements };
}

export function favoriteBook(state: ProgressionState): string | null {
  let best: string | null = null;
  let games = 0;
  for (const [id, w] of Object.entries(state.wands)) {
    if (w.games > games) {
      games = w.games;
      best = id;
    }
  }
  return best;
}

export function accuracyLabel(state: ProgressionState): string {
  if (state.totalMatches === 0) return '—';
  return `${Math.round((state.totalWins / state.totalMatches) * 100)}% win rate`;
}
