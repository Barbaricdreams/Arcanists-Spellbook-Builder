import { describe, expect, it } from 'vitest';
import rawSpellsData from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { LobbyPlayerSlot, MatchSettings } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { MatchEngine } from '../matchEngine';
import { FIXED_DT } from '../physics';
import { mulberry32 } from '../prng';
import { computeBotDecision, executeBotTurn, planBotTurn } from '../botAI';
import {
  ARCANE_MONSTER_HP,
  ARCANE_MONSTER_IMP_HP,
  ORIGINAL_BOOK_IDS,
  rollUniqueRandomLoadout,
  sanitizeLoadout,
} from '../matchRules';
import {
  ReplayPlayer,
  buildReplayFile,
  exportReplayJson,
  parseReplay,
} from '../replay';
import { findShelteringTower } from '../towerMechanics';
import {
  createTournamentBracket,
  getActiveTournamentMatch,
  recordTournamentWinner,
} from '../../utils/tournament';
import {
  emptyProgression,
  levelFromXp,
  pickDailyQuests,
  prestigeRank,
  recordMatch,
} from '../../utils/progression';

const spellsDb = rawSpellsData as SpellsDatabase;
const { spellById, bookById } = createLookupMaps(spellsDb);

function makeSettings(overrides: Partial<MatchSettings> = {}): MatchSettings {
  return {
    ...DEFAULT_MATCH_SETTINGS,
    seed: 551199,
    mapStyle: 'grassy-hills',
    armageddon: 'none',
    turnSeconds: 30,
    shufflePlayers: false,
    ...overrides,
  };
}

function fullBookLoadout(bookId: string): string[] {
  const book = bookById.get(bookId)!;
  const ids = book.spells.filter((s) => s.tier !== 'familiar').map((s) => s.id);
  return ids.includes('arcane-gate') ? ids : ['arcane-gate', ...ids.slice(0, 15)];
}

function mixedLoadout(): string[] {
  return [
    'arcane-gate',
    'pebble-shot',
    'scatter-rock',
    'quake',
    'meteor',
    'fissure',
    'fire-ball',
    'fire-arrow',
    'water-ball',
    'shock-bomb',
    'protection-shield',
    'arcane-tower',
    'summon-imps',
    'blink',
    'rain-of-fire',
    'frost-arrow',
  ];
}

function makeSlots(
  p1Spells = fullBookLoadout('flame'),
  p2Spells = fullBookLoadout('stone'),
  ctrl1: LobbyPlayerSlot['controller'] = 'human',
  ctrl2: LobbyPlayerSlot['controller'] = 'human'
): LobbyPlayerSlot[] {
  return [
    buildDefaultSlot(0, ctrl1, p1Spells, '', 'P1', 'archmage'),
    buildDefaultSlot(1, ctrl2, p2Spells, '', 'P2', 'archmage'),
  ];
}

function advanceTurns(engine: MatchEngine, count: number): void {
  for (let i = 0; i < count; i++) {
    engine.endTurn();
    for (let f = 0; f < 40; f++) {
      engine.stepAccumulated(FIXED_DT);
      if (engine.phase === 'aiming') break;
    }
  }
}

describe('Phase 6: Full Match Options, AI v2, Replays & Progression', () => {
  it('executes FTT + Watchtower + Zero Shield + Elementals Lv3 end-to-end', () => {
    const settings = makeSettings({
      ftt: true,
      watchtower: true,
      zeroShield: true,
      elementalsLevel: 3,
    });
    const eng = new MatchEngine(
      settings,
      makeSlots(mixedLoadout(), mixedLoadout()),
      spellById,
      bookById
    );

    expect(eng.turnNumber).toBe(0);
    expect(eng.towers.length).toBe(0); // Deferred until Turn 1 after Turn-0 teleport

    for (const w of eng.wizards) {
      expect(w.familiarBookId).not.toBeNull();
      expect(w.familiarLevel).toBe(3);
      expect(w.familiarSpells.length).toBeGreaterThan(0);
    }

    const p1 = eng.getActiveWizard()!;
    expect(eng.canWizardCastSpell(p1, 'fire-ball').ok).toBe(false);
    expect(eng.canWizardCastSpell(p1, 'arcane-gate').ok).toBe(true);

    // P1 teleports on Turn 0 (free — no charge spent)
    const p1Y = Math.max(40, (eng.terrain.findGroundY(360, 20) ?? 300) - 20);
    expect(eng.castSpell(p1.id, 'arcane-gate', 0, 50, 360, p1Y)).toBe(true);
    expect(p1.chargesUsed['arcane-gate'] ?? 0).toBe(0);
    for (let f = 0; f < 40; f++) eng.stepAccumulated(FIXED_DT);

    // P2 teleports on Turn 0
    const p2 = eng.getActiveWizard()!;
    expect(p2.id).not.toBe(p1.id);
    const p2Y = Math.max(40, (eng.terrain.findGroundY(960, 20) ?? 300) - 20);
    expect(eng.castSpell(p2.id, 'arcane-gate', 0, 50, 960, p2Y)).toBe(true);
    for (let f = 0; f < 40; f++) eng.stepAccumulated(FIXED_DT);

    // Turn 1 starts: Watchtower spawns for non-first player, Zero Shield locks offense
    expect(eng.turnNumber).toBe(1);
    const p2Tower = findShelteringTower(eng.wizards[1], eng.towers);
    expect(p2Tower).toBeDefined();
    expect(p2Tower!.isWatchtower).toBe(true);
    expect(eng.canWizardCastSpell(eng.wizards[0], 'fire-ball').ok).toBe(false);

    // End Turn 1 for P1 then P2; P2's Watchtower crumbles at end of P2's Turn 1
    advanceTurns(eng, 2);
    expect(eng.turnNumber).toBe(2);
    expect(p2Tower!.alive).toBe(false);
    expect(eng.canWizardCastSpell(eng.wizards[0], 'fire-ball').ok).toBe(true);
  });

  it('enforces NTPS half-map spawns, Mirror + Shuffle, Original Spells Only, Bans & Auto-Include', () => {
    const ntpsEng = new MatchEngine(
      makeSettings({ ntps: true }),
      makeSlots(),
      spellById,
      bookById
    );
    expect(ntpsEng.turnNumber).toBe(0);
    const p1 = ntpsEng.wizards[0];
    expect(ntpsEng.canWizardCastSpell(p1, 'fire-ball').ok).toBe(false);
    // P1 is restricted to the left half
    expect(ntpsEng.castSpell(p1.id, 'arcane-gate', 0, 50, 1450, 140)).toBe(true);
    expect(p1.x).toBeLessThanOrEqual(ntpsEng.terrain.width / 2);
    expect(p1.chargesUsed['arcane-gate'] ?? 0).toBe(0);

    // Mirror + ShufflePlayers copies Host (slot 0) loadout even if shuffled
    const mirrorSlots = [
      buildDefaultSlot(0, 'human', fullBookLoadout('storm'), '', 'Host'),
      buildDefaultSlot(1, 'human', fullBookLoadout('frost'), '', 'Guest'),
    ];
    const mirrorEng = new MatchEngine(
      makeSettings({ mirror: true, shufflePlayers: true, seed: 9999 }),
      mirrorSlots,
      spellById,
      bookById
    );
    expect(mirrorEng.wizards[0].spellIds).toEqual(mirrorSlots[0].spellIds);
    expect(mirrorEng.wizards[1].spellIds).toEqual(mirrorSlots[0].spellIds);

    // Original Spells Only + Bans + Auto-Include + Unique Random Spellbooks
    const ruleSettings = makeSettings({
      originalSpellsOnly: true,
      bannedBookIds: ['flame'],
      bannedSpellIds: ['arcane-arrow'],
      autoIncludeSpellIds: ['blink'],
    });
    const sanitized = sanitizeLoadout(
      ['arcane-gate', 'fire-ball', 'arcane-arrow', 'blood-lust'],
      spellById,
      ruleSettings
    );
    expect(sanitized[0]).toBe('arcane-gate');
    expect(sanitized).toContain('blink');
    expect(sanitized).not.toContain('fire-ball');
    expect(sanitized).not.toContain('arcane-arrow');
    expect(sanitized).not.toContain('blood-lust'); // Blood is not in ORIGINAL_BOOK_IDS

    const rolled = rollUniqueRandomLoadout(bookById, ruleSettings, mulberry32(42));
    expect(rolled[0]).toBe('arcane-gate');
    expect(rolled.length).toBe(16);
    for (const sid of rolled) {
      const sp = spellById.get(sid)!;
      expect(ORIGINAL_BOOK_IDS).toContain(sp.bookId);
      expect(sp.bookId).not.toBe('flame');
      expect(sid).not.toBe('arcane-arrow');
    }
  });

  it('implements Arcane Monster, Dynamic Spellbooks, Multi-Controlled & Tournament bracket', () => {
    const monsterEng = new MatchEngine(
      makeSettings({ arcaneMonster: true }),
      makeSlots(),
      spellById,
      bookById
    );
    const monster = monsterEng.wizards[0];
    const challenger = monsterEng.wizards[1];
    expect(monster.arcaneMonster).toBe(true);
    expect(monster.hp).toBe(ARCANE_MONSTER_HP);
    expect(monster.familiarBookId).toBeNull();

    // Arcane damage heals monster, Stone reduction cuts non-arcane damage by 4, Imps spawn at 100 HP
    monster.hp = 400;
    monsterEng.damageWizard(monster, 30, challenger.id, 'arcane', false);
    expect(monster.hp).toBe(430);
    monsterEng.damageWizard(monster, 20, challenger.id, 'flame', false);
    expect(monster.hp).toBe(430 - (20 - 4));

    const hpBefore = challenger.hp;
    monsterEng.damageWizard(challenger, 20, monster.id, 'arcane', false);
    expect(hpBefore - challenger.hp).toBe(30); // 1.5x Arcane damage

    monsterEng.castSpell(monster.id, 'summon-imps', 0, 50, monster.x + 20, monster.y);
    const imp = monsterEng.minions.find((m) => m.ownerId === monster.id);
    expect(imp?.hp).toBe(ARCANE_MONSTER_IMP_HP);

    // Dynamic Spellbooks rotates spells starting Turn 2
    const dynEng = new MatchEngine(
      makeSettings({ dynamicSpellbooks: true }),
      makeSlots(fullBookLoadout('flame'), fullBookLoadout('stone')),
      spellById,
      bookById
    );
    const initialP1 = [...dynEng.wizards[0].spellIds];
    advanceTurns(dynEng, 2);
    expect(dynEng.turnNumber).toBe(2);
    expect(dynEng.wizards[0].spellIds[0]).toBe('arcane-gate');
    expect(dynEng.wizards[0].spellIds).not.toEqual(initialP1);

    // Multi-Controlled forces all local slots to human
    const multiEng = new MatchEngine(
      makeSettings({ gameMode: 'multi-controlled' }),
      makeSlots(fullBookLoadout('flame'), fullBookLoadout('stone'), 'ai', 'ai'),
      spellById,
      bookById
    );
    expect(multiEng.wizards.every((w) => w.controller === 'human')).toBe(true);

    // 4-player Tournament bracket: Semifinals -> Grand Final -> Champion
    const tSlots = [
      buildDefaultSlot(0, 'human', mixedLoadout(), '', 'Alice'),
      buildDefaultSlot(1, 'ai', mixedLoadout(), '', 'Bob'),
      buildDefaultSlot(2, 'ai', mixedLoadout(), '', 'Cara'),
      buildDefaultSlot(3, 'ai', mixedLoadout(), '', 'Dan'),
    ];
    let bracket = createTournamentBracket(tSlots);
    const m1 = getActiveTournamentMatch(bracket)!;
    expect(m1.roundName).toBe('Semifinals');
    expect(m1.slotA.name).toBe('Alice');
    bracket = recordTournamentWinner(bracket, m1.slotA.id);

    const m2 = getActiveTournamentMatch(bracket)!;
    expect(m2.roundName).toBe('Semifinals');
    bracket = recordTournamentWinner(bracket, m2.slotB.id);

    const finals = getActiveTournamentMatch(bracket)!;
    expect(finals.roundName).toBe('Grand Final');
    expect(finals.slotA.name).toBe('Alice');
    expect(finals.slotB.name).toBe('Dan');
    bracket = recordTournamentWinner(bracket, finals.slotA.id);
    expect(bracket.champion?.name).toBe('Alice');
  });

  it('records and deterministically replays an AI match with matching FNV-1a state hash', () => {
    const settings = makeSettings({
      seed: 778899,
      mapStyle: 'elven-isles',
      turnSeconds: 30,
    });
    const slots = makeSlots(mixedLoadout(), mixedLoadout(), 'ai', 'ai');
    const eng = new MatchEngine(settings, slots, spellById, bookById);

    for (let t = 0; t < 4 && eng.phase !== 'finished'; t++) {
      const bot = eng.getActiveWizard()!;
      eng.setMoveInput(t % 2 === 0 ? 1 : -1, 'high');
      eng.stepAccumulated(FIXED_DT * 3);
      eng.setMoveInput(0, 'none');
      executeBotTurn(eng, bot);
      for (let f = 0; f < 220; f++) {
        eng.stepAccumulated(FIXED_DT);
        if (eng.phase === 'aiming' || (eng.phase as string) === 'finished') break;
      }
    }

    const replayFile = buildReplayFile(eng, settings, slots);
    expect(replayFile.entries.length).toBeGreaterThan(0);

    const parsed = parseReplay(exportReplayJson(replayFile));
    const player = new ReplayPlayer(parsed, spellById, bookById);
    player.runToEnd();

    expect(player.verify()).toBe(true);
    expect(player.engine.wizards.map((w) => [w.x, w.y, w.hp])).toEqual(
      eng.wizards.map((w) => [w.x, w.y, w.hp])
    );

    // Seek to Turn 2 accurately
    if (replayFile.result.turns >= 2) {
      player.seekToTurn(2);
      expect(player.engine.turnNumber).toBe(2);
    }
  });

  it('Tactical AI v2 plays deterministically, targets towers with Stone, uses minions & obeys Zero Shield', () => {
    const settings = makeSettings({ seed: 24680, zeroShield: true });
    const slots = makeSlots(mixedLoadout(), mixedLoadout(), 'ai', 'ai');
    const e1 = new MatchEngine(settings, slots, spellById, bookById);
    const e2 = new MatchEngine(settings, slots, spellById, bookById);

    // Zero Shield Turn 1: AI must not pick an offensive spell
    const d1 = computeBotDecision(e1, e1.wizards[0]);
    const d2 = computeBotDecision(e2, e2.wizards[0]);
    expect(d1).toEqual(d2);
    if (d1.action === 'cast' && d1.spellId) {
      expect(e1.combatById.get(d1.spellId)?.isOffensive).toBe(false);
    }

    // Advance to Turn 2, shelter enemy in a Tower, and summon a minion for AI
    advanceTurns(e1, 2);
    const bot = e1.getActiveWizard()!;
    const enemy = e1.wizards[1];
    // Give both units solid ground right under them so minion micro & tower placement succeed cleanly
    e1.terrain.addTerrainRect(enemy.x, enemy.y + 18, 120, 20, '#695730');
    e1.terrain.addTerrainRect(bot.x, bot.y + 18, 180, 20, '#695730');
    e1.activeWizardIndex = 1;
    enemy.spellIds[0] = 'fortress';
    expect(e1.castSpell(enemy.id, 'fortress', 0, 50, enemy.x, enemy.y)).toBe(true);
    e1.activeWizardIndex = 0;
    e1.phase = 'aiming';
    e1.castSpell(bot.id, 'summon-imps', 0, 50, bot.x + 20, bot.y);
    e1.phase = 'aiming';
    for (const m of e1.minions) m.spawnedThisTurn = false;
    delete bot.cooldowns['pebble-shot'];
    delete bot.cooldowns['quake'];
    delete bot.cooldowns['scatter-rock'];
    delete bot.cooldowns['meteor'];

    const steps = planBotTurn(e1, bot);
    expect(steps.some((s) => s.kind === 'minion-move' || s.kind === 'minion-ability')).toBe(true);

    // With enemy sheltered in Fortress, AI favors tower-breaker (quake / pebble-shot / scatter-rock / meteor)
    bot.hp = bot.maxHp;
    bot.familiarLevel = 3;
    const towerDecision = computeBotDecision(e1, bot);
    expect(towerDecision.action).toBe('cast');
    expect(['quake', 'pebble-shot', 'scatter-rock', 'meteor']).toContain(towerDecision.spellId);
  });

  it('tracks XP, Prestige, Wands, Daily Quests & Achievements deterministically', () => {
    const q1 = pickDailyQuests('2026-12-16');
    const q2 = pickDailyQuests('2026-12-16');
    expect(q1.map((q) => q.id)).toEqual(q2.map((q) => q.id));
    expect(new Set(q1.map((q) => q.id)).size).toBe(3);

    let prog = emptyProgression();
    const res = recordMatch(prog, {
      date: '2026-12-16T05:00:00.000Z',
      won: true,
      turns: 8,
      damageDealt: 600,
      spellsCast: 12,
      kills: 2,
      hpRemaining: 210,
      familiarBookId: 'underdark',
      loadoutBookIds: ['underdark'],
      mapStyle: 'graveyard',
      elementDamage: { light: 180, death: 220 },
      vsAI: true,
    });

    expect(res.xpGained).toBeGreaterThan(200);
    expect(res.state.wands.underdark.wins).toBe(1);
    expect(res.state.wands.underdark.games).toBe(1);
    expect(res.newAchievements.some((a) => a.id === 'first-blood')).toBe(true);
    expect(res.newAchievements.some((a) => a.id === 'first-win')).toBe(true);

    // Prestige check at 10,000+ XP (Lv 21 -> Prestige 1)
    expect(levelFromXp(10000)).toBe(21);
    expect(prestigeRank(10000)).toBe(1);
  });
});
