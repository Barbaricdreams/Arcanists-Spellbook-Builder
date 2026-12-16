import type { LobbyPlayerSlot } from '../types/match';

export interface TournamentMatch {
  id: string;
  roundIndex: number;
  slotA: LobbyPlayerSlot | null;
  slotB: LobbyPlayerSlot | null;
  winner: LobbyPlayerSlot | null;
}

export interface TournamentBracket {
  rounds: TournamentMatch[][];
  currentRound: number;
  currentMatch: number;
  champion: LobbyPlayerSlot | null;
}

export interface ActiveTournamentMatch {
  roundIndex: number;
  matchIndex: number;
  roundName: string;
  slotA: LobbyPlayerSlot;
  slotB: LobbyPlayerSlot;
}

export function tournamentRoundName(totalRounds: number, roundIndex: number): string {
  const fromEnd = totalRounds - 1 - roundIndex;
  if (fromEnd <= 0) return 'Grand Final';
  if (fromEnd === 1) return 'Semifinals';
  if (fromEnd === 2) return 'Quarterfinals';
  return `Round ${roundIndex + 1}`;
}

/**
 * Builds a deterministic single-elimination bracket for 2–8 participants.
 * Odd slots in Round 0 receive an automatic bye into Round 1.
 */
export function createTournamentBracket(slots: LobbyPlayerSlot[]): TournamentBracket {
  const participants = slots.map((s) => ({ ...s }));
  let size = 2;
  while (size < participants.length) size *= 2;
  const roundCount = Math.max(1, Math.log2(size));

  const rounds: TournamentMatch[][] = [];
  const r0Count = size / 2;
  const r0: TournamentMatch[] = [];
  for (let i = 0; i < r0Count; i++) {
    const slotA = participants[i * 2] ?? null;
    const slotB = participants[i * 2 + 1] ?? null;
    const byeWinner = slotA && !slotB ? slotA : !slotA && slotB ? slotB : null;
    r0.push({
      id: `t-r0-m${i}`,
      roundIndex: 0,
      slotA,
      slotB,
      winner: byeWinner,
    });
  }
  rounds.push(r0);

  for (let r = 1; r < roundCount; r++) {
    const mCount = rounds[r - 1].length / 2;
    const row: TournamentMatch[] = [];
    for (let m = 0; m < mCount; m++) {
      const prevA = rounds[r - 1][m * 2];
      const prevB = rounds[r - 1][m * 2 + 1];
      const slotA = prevA.winner ? { ...prevA.winner } : null;
      const slotB = prevB.winner ? { ...prevB.winner } : null;
      row.push({
        id: `t-r${r}-m${m}`,
        roundIndex: r,
        slotA,
        slotB,
        winner: null,
      });
    }
    rounds.push(row);
  }

  return locateNextPlayable({
    rounds,
    currentRound: 0,
    currentMatch: 0,
    champion: null,
  });
}

function locateNextPlayable(bracket: TournamentBracket): TournamentBracket {
  for (let r = 0; r < bracket.rounds.length; r++) {
    for (let m = 0; m < bracket.rounds[r].length; m++) {
      const match = bracket.rounds[r][m];
      if (!match.winner && match.slotA && match.slotB) {
        return {
          ...bracket,
          currentRound: r,
          currentMatch: m,
        };
      }
    }
  }
  const finalRound = bracket.rounds[bracket.rounds.length - 1];
  const champion = finalRound?.[0]?.winner ?? null;
  return {
    ...bracket,
    champion,
  };
}

export function getActiveTournamentMatch(
  bracket: TournamentBracket
): ActiveTournamentMatch | null {
  if (bracket.champion) return null;
  const match = bracket.rounds[bracket.currentRound]?.[bracket.currentMatch];
  if (!match || !match.slotA || !match.slotB || match.winner) return null;
  return {
    roundIndex: bracket.currentRound,
    matchIndex: bracket.currentMatch,
    roundName: tournamentRoundName(bracket.rounds.length, bracket.currentRound),
    slotA: match.slotA,
    slotB: match.slotB,
  };
}

export function recordTournamentWinner(
  bracket: TournamentBracket,
  winnerSlotId: string
): TournamentBracket {
  const rounds = bracket.rounds.map((row) => row.map((m) => ({ ...m })));
  const active = rounds[bracket.currentRound]?.[bracket.currentMatch];
  if (!active) return bracket;

  const winner =
    active.slotA?.id === winnerSlotId
      ? active.slotA
      : active.slotB?.id === winnerSlotId
        ? active.slotB
        : active.slotA ?? active.slotB;

  if (!winner) return bracket;
  active.winner = { ...winner };

  const nextRound = rounds[bracket.currentRound + 1];
  if (nextRound) {
    const parentIdx = Math.floor(bracket.currentMatch / 2);
    const parent = nextRound[parentIdx];
    if (parent) {
      if (bracket.currentMatch % 2 === 0) parent.slotA = { ...winner };
      else parent.slotB = { ...winner };
    }
  }

  return locateNextPlayable({
    ...bracket,
    rounds,
  });
}
