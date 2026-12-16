const SOCIAL_STORAGE_KEY = 'arcanists_social_v1';
export const DEFAULT_ELO_RATING = 1000;

export interface SocialRatingState {
  rating: number;
  peakRating: number;
  ratedGames: number;
  ratedWins: number;
  clanTag: string;
  friends: string[];
  ignored: string[];
}

export function emptySocialState(): SocialRatingState {
  return {
    rating: DEFAULT_ELO_RATING,
    peakRating: DEFAULT_ELO_RATING,
    ratedGames: 0,
    ratedWins: 0,
    clanTag: '',
    friends: [],
    ignored: [],
  };
}

export function loadSocialState(): SocialRatingState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return emptySocialState();
    const raw = window.localStorage.getItem(SOCIAL_STORAGE_KEY);
    if (!raw) return emptySocialState();
    const parsed = JSON.parse(raw) as Partial<SocialRatingState>;
    return {
      ...emptySocialState(),
      ...parsed,
      friends: Array.isArray(parsed.friends) ? parsed.friends : [],
      ignored: Array.isArray(parsed.ignored) ? parsed.ignored : [],
    };
  } catch {
    return emptySocialState();
  }
}

export function saveSocialState(state: SocialRatingState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SOCIAL_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    /* ignore storage errors */
  }
}

export function computeEloDelta(
  myRating: number,
  opponentRating: number,
  won: boolean,
  k = 32
): number {
  const expected = 1 / (1 + Math.pow(10, (opponentRating - myRating) / 400));
  const actual = won ? 1 : 0;
  return Math.round(k * (actual - expected));
}

export function recordRatedMatch(
  prev: SocialRatingState,
  opponentRating: number,
  won: boolean
): { state: SocialRatingState; delta: number } {
  const delta = computeEloDelta(prev.rating, opponentRating, won);
  const nextRating = Math.max(100, prev.rating + delta);
  const next: SocialRatingState = {
    ...prev,
    rating: nextRating,
    peakRating: Math.max(prev.peakRating, nextRating),
    ratedGames: prev.ratedGames + 1,
    ratedWins: prev.ratedWins + (won ? 1 : 0),
  };
  saveSocialState(next);
  return { state: next, delta };
}

export function addFriend(state: SocialRatingState, name: string): SocialRatingState {
  const clean = name.trim().slice(0, 24);
  if (!clean || state.friends.some((f) => f.toLowerCase() === clean.toLowerCase())) return state;
  const next = { ...state, friends: [...state.friends, clean] };
  saveSocialState(next);
  return next;
}

export function removeFriend(state: SocialRatingState, name: string): SocialRatingState {
  const next = {
    ...state,
    friends: state.friends.filter((f) => f.toLowerCase() !== name.toLowerCase()),
  };
  saveSocialState(next);
  return next;
}

export function addIgnored(state: SocialRatingState, name: string): SocialRatingState {
  const clean = name.trim().slice(0, 24);
  if (!clean || state.ignored.some((i) => i.toLowerCase() === clean.toLowerCase())) return state;
  const next = { ...state, ignored: [...state.ignored, clean] };
  saveSocialState(next);
  return next;
}

export function removeIgnored(state: SocialRatingState, name: string): SocialRatingState {
  const next = {
    ...state,
    ignored: state.ignored.filter((i) => i.toLowerCase() !== name.toLowerCase()),
  };
  saveSocialState(next);
  return next;
}

export function setClanTag(state: SocialRatingState, tag: string): SocialRatingState {
  const clean = tag.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 6);
  const next = { ...state, clanTag: clean };
  saveSocialState(next);
  return next;
}

export function isSenderIgnored(state: SocialRatingState, sender: string): boolean {
  const s = sender.trim().toLowerCase();
  return Boolean(s && state.ignored.some((i) => i.toLowerCase() === s));
}
