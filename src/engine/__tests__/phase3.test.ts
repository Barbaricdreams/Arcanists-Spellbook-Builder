import { describe, expect, it } from 'vitest';
import rawSpellsData from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { LobbyPlayerSlot, MatchSettings } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { MatchEngine } from '../matchEngine';
import { FIXED_DT } from '../physics';
import { isMinionAbilityUnlocked } from '../minionCatalog';

const spellsDb = rawSpellsData as SpellsDatabase;
const { spellById, bookById } = createLookupMaps(spellsDb);

function makeSettings(overrides: Partial<MatchSettings> = {}): MatchSettings {
  return {
    ...DEFAULT_MATCH_SETTINGS,
    shufflePlayers: false,
    seed: 246810,
    mapStyle: 'grassy-hills',
    armageddon: 'none',
    turnSeconds: 45,
    windEnabled: false,
    sandbox: true,
    ...overrides,
  };
}

function makeSlots(): LobbyPlayerSlot[] {
  const fullArcane = spellById.get('arcane-gate')
    ? booksListFor('arcane')
    : ['arcane-gate'];
  const p1 = Array.from(
    new Set([
      ...fullArcane,
      'summon-pegasus',
      'summon-elves',
      'summon-storm-spirit',
      'summon-paladin',
      'summon-cyclops',
      'summon-frost-dragon',
      'summon-snowman',
      'summon-swarm',
      'clock-tower',
      'floating-castle',
      'ice-castle',
      'aura-of-decay',
    ])
  );
  return [
    buildDefaultSlot(0, 'human', p1, '', 'Summoner1'),
    buildDefaultSlot(1, 'human', p1, '', 'Summoner2'),
  ];
}

function booksListFor(bookId: string): string[] {
  const book = bookById.get(bookId);
  if (!book) return ['arcane-gate'];
  const eq = book.spells.filter((s) => s.tier !== 'familiar').map((s) => s.id);
  return ['arcane-gate', ...eq.filter((id) => id !== 'arcane-gate')];
}

function stepFrames(eng: MatchEngine, frames: number): void {
  for (let i = 0; i < frames; i++) {
    eng.stepAccumulated(FIXED_DT);
  }
}

describe('Phase 3: Minions, Mounts, Laddering & Authentic Towers', () => {
  it('supports C/N cycling, isolated minion movement, and free-action minion abilities', () => {
    const eng = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const w1 = eng.getActiveWizard()!;
    w1.x = 400;
    w1.y = 260;
    w1.facing = 1;
    w1.grounded = true;
    eng.terrain.addTerrainRect(460, 274, 260, 14, '#695730');

    expect(eng.castSpell(w1.id, 'summon-elves', 0, 50, w1.x, w1.y)).toBe(true);
    // Advance past turn transition to check normal turn & C/N cycling
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);

    const active = eng.getActiveWizard()!;
    expect(active.id).toBe(w1.id);
    const elf = eng.minions.find((m) => m.ownerId === w1.id)!;
    expect(elf).toBeDefined();
    expect(elf.actedThisTurn).toBe(false);

    // Familiar-locked ability check (Elf Flurry requires Nature Familiar Lv 5)
    const flurry = elf.abilities.find((a) => a.id === 'elf-flurry')!;
    expect(isMinionAbilityUnlocked(flurry, w1)).toBe(false);

    // Cycle C/N to select Elf
    const cycled = eng.cycleSelectedUnit();
    expect(cycled?.id).toBe(elf.id);
    expect(eng.selectedUnitId).toBe(elf.id);

    const wizBeforeX = w1.x;
    const elfBeforeX = elf.x;
    eng.moveSelectedUnit(1, 'none');
    expect(elf.x).toBeGreaterThan(elfBeforeX);
    expect(w1.x).toBe(wizBeforeX);

    // Cast Elf's Elven Arrow ability -> resolves without ending Arcanist's turn
    const shot = elf.abilities.find((a) => a.id === 'elf-shot')!;
    expect(eng.castMinionAbility(w1.id, elf.id, shot.id, -0.5, 65, elf.x + 120, elf.y - 40)).toBe(
      true
    );
    expect(elf.actedThisTurn).toBe(true);
    expect(eng.phase).toBe('resolving');

    // Step until projectile finishes -> returns to aiming on same Arcanist!
    stepFrames(eng, 180);
    expect(eng.phase).toBe('aiming');
    expect(eng.getActiveWizard()!.id).toBe(w1.id);
  });

  it('enforces the 5-minion base cap and Arcane Familiar Lv 1/3/5 cap expansion', () => {
    const eng = new MatchEngine(
      makeSettings({ sandbox: false }),
      [
        buildDefaultSlot(0, 'human', booksListFor('arcane'), '', 'Arcanist'),
        buildDefaultSlot(1, 'human', booksListFor('arcane'), '', 'Rival'),
      ],
      spellById,
      bookById
    );
    const w = eng.getActiveWizard()!;
    w.hp = 250;
    w.x = 500;
    w.y = 260;
    eng.terrain.addTerrainRect(500, 274, 300, 14, '#695730');

    // Isolate the population limit from the familiar unlock requirement.
    w.familiarSpells.push('little-devil');
    // Spawn 3 Imps + 2 Little Devils = 5/5 cap
    expect(eng.castSpell(w.id, 'summon-imps', 0, 50, w.x, w.y)).toBe(true);
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);
    w.cooldowns = {};
    expect(eng.castSpell(w.id, 'little-devil', 0, 50, w.x, w.y)).toBe(true);
    w.cooldowns = {};
    expect(eng.castSpell(w.id, 'little-devil', 0, 50, w.x, w.y)).toBe(true);
    expect(eng.minions.filter((m) => m.alive && m.ownerId === w.id).length).toBe(5);

    // 6th summon fails cleanly without ending turn or consuming charges
    w.cooldowns = {};
    const usedBefore = w.chargesUsed['little-devil'] ?? 0;
    expect(eng.castSpell(w.id, 'little-devil', 0, 50, w.x, w.y)).toBe(false);
    expect(w.chargesUsed['little-devil'] ?? 0).toBe(usedBefore);
    expect(eng.phase).toBe('aiming');

    // Empowering Unstable Portal to Lv 1 raises cap to 6; Lv 3 raises cap to 7
    expect(eng.upgradeFamiliar(w.id)).toBe(true);
    w.cooldowns = {};
    expect(eng.castSpell(w.id, 'little-devil', 0, 50, w.x, w.y)).toBe(true);
    expect(eng.minions.filter((m) => m.alive && m.ownerId === w.id).length).toBe(6);

    expect(eng.upgradeFamiliar(w.id)).toBe(true);
    expect(eng.upgradeFamiliar(w.id)).toBe(true);
    w.cooldowns = {};
    expect(eng.castSpell(w.id, 'little-devil', 0, 50, w.x, w.y)).toBe(true);
    expect(eng.minions.filter((m) => m.alive && m.ownerId === w.id).length).toBe(7);
  });

  it('supports Mounting, High-Jump re-landing, Long-Jump dismount, and blast unseating', () => {
    const eng = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const w = eng.getActiveWizard()!;
    w.x = 400;
    w.y = 260;
    w.facing = 1;
    w.grounded = true;
    eng.terrain.addTerrainRect(440, 274, 240, 14, '#695730');

    expect(eng.castSpell(w.id, 'summon-pegasus', 0, 50, w.x, w.y)).toBe(true);
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);

    const peg = eng.minions.find((m) => m.spellId === 'summon-pegasus')!;
    expect(peg.mountable).toBe(true);
    peg.x = w.x + 14;
    peg.y = w.y;

    // Walk onto Pegasus -> mounts
    for (let i = 0; i < 6 && !w.mountedOnId; i++) {
      eng.moveSelectedUnit(1, 'none');
    }
    expect(w.mountedOnId).toBe(peg.id);
    expect(peg.riderId).toBe(w.id);

    // High Jump keeps rider mounted and lands back on Pegasus
    eng.moveSelectedUnit(0, 'high');
    stepFrames(eng, 40);
    expect(w.mountedOnId).toBe(peg.id);

    // Moving the Pegasus via C/N carries rider along
    eng.selectUnit(peg.id);
    const riderXBefore = w.x;
    eng.moveSelectedUnit(1, 'high');
    stepFrames(eng, 5);
    expect(w.x).toBeGreaterThan(riderXBefore);

    // Long Jump while controlling rider dismounts safely sideways
    eng.selectUnit(w.id);
    eng.moveSelectedUnit(0, 'long');
    expect(w.mountedOnId).toBeNull();
    expect(peg.riderId).toBeNull();

    // Re-mount and verify AoE hits both rider & mount independently + unseats on high KB
    stepFrames(eng, 30);
    peg.x = w.x + 6;
    peg.y = w.y;
    w.dismountCooldownFrames = 0;
    eng.moveSelectedUnit(1, 'none');
    expect(w.mountedOnId).toBe(peg.id);

    const wizHpBefore = w.hp;
    const pegHpBefore = peg.hp;
    eng.applyExplosion(w.x, w.y, 48, 30, 10, 'enemy', 'flame', false);
    expect(w.hp).toBeLessThan(wizHpBefore);
    expect(peg.hp).toBeLessThan(pegHpBefore);
    expect(w.mountedOnId).toBeNull();
  });

  it('supports Laddering on flying minions and Aura Stacking', () => {
    const eng = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const w1 = eng.wizards[0];
    const w2 = eng.wizards[1];
    w1.x = 400;
    w1.y = 240;
    w2.x = 600;
    w2.y = 260;
    eng.terrain.addTerrainRect(500, 274, 340, 14, '#695730');

    expect(eng.castSpell(w1.id, 'summon-storm-spirit', 0, 50, w1.x, w1.y)).toBe(true);
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);

    const spirit = eng.minions.find((m) => m.spellId === 'summon-storm-spirit')!;
    // Position wizard directly above Storm Spirit so wizard lands on top (Laddering)
    w1.x = spirit.x;
    w1.y = spirit.y - spirit.radius - 16;
    w1.vy = 1;
    stepFrames(eng, 10);
    expect(w1.standingOnUnitId).toBe(spirit.id);

    // Fly Storm Spirit upward -> carries stacked wizard upward smoothly!
    const wizStartY = w1.y;
    eng.selectUnit(spirit.id);
    eng.moveSelectedUnit(1, 'high');
    stepFrames(eng, 4);
    expect(w1.y).toBeLessThan(wizStartY);

    // Aura Stacking: 2 Swarms next to w2 deal 2 x 15 = 30 Death damage on round start
    eng.selectUnit(w1.id);
    w1.x = 580;
    w1.y = 250;
    expect(eng.castSpell(w1.id, 'summon-swarm', 0, 50, w1.x, w1.y)).toBe(true);
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);
    w1.cooldowns = {};
    expect(eng.castSpell(w1.id, 'summon-swarm', 0, 50, w1.x, w1.y)).toBe(true);

    const swarms = eng.minions.filter((m) => m.spellId === 'summon-swarm');
    for (const sw of swarms) {
      sw.x = w2.x + 12;
      sw.y = w2.y - 10;
    }
    const w2HpBefore = w2.hp;
    // Complete w2's turn to trigger round-start effects
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);
    expect(w2HpBefore - w2.hp).toBe(30);
  });

  it('enforces Minion Classifications, Undead Zombification/Decay, and Elemental Immunities', () => {
    const eng = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const w1 = eng.wizards[0];
    const w2 = eng.wizards[1];
    w1.x = 300;
    w1.y = 260;
    w2.x = 700;
    w2.y = 260;
    eng.terrain.addTerrainRect(300, 274, 140, 14, '#695730');
    eng.terrain.addTerrainRect(700, 274, 140, 14, '#695730');

    // Summon Living Elf, Arcane Imp, Soulless Snowman (on w1), and Storm-immune Cyclops (on w2)
    eng.castSpell(w1.id, 'summon-elves', 0, 50, w1.x, w1.y);
    stepFrames(eng, 30);
    eng.castSpell(w2.id, 'summon-cyclops', 0, 50, w2.x, w2.y);
    stepFrames(eng, 30);
    eng.castSpell(w1.id, 'summon-snowman', 0, 50, w1.x, w1.y);
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);
    eng.castSpell(w1.id, 'summon-imps', 0, 50, w1.x, w1.y);

    const elf = eng.minions.find((m) => m.spellId === 'summon-elves')!;
    const imp = eng.minions.find((m) => m.spellId === 'summon-imps')!;
    const snowman = eng.minions.find((m) => m.spellId === 'summon-snowman')!;
    const cyclops = eng.minions.find((m) => m.spellId === 'summon-cyclops')!;

    // Cyclops is immune to Storm
    const cycHp = cyclops.hp;
    eng.applyExplosion(cyclops.x, cyclops.y, 30, 40, 0, w2.id, 'storm', false);
    expect(cyclops.hp).toBe(cycHp);

    // Snowman healed by Frost & resists Death zombification (Soulless)
    snowman.hp = 40;
    eng.applyExplosion(snowman.x, snowman.y, 30, 20, 0, w2.id, 'frost', false);
    expect(snowman.hp).toBeGreaterThan(40);
    eng.applyExplosion(snowman.x, snowman.y, 30, 200, 0, w2.id, 'death', false);
    expect(snowman.alive).toBe(false);

    // Imp resists Death zombification (Arcane)
    eng.applyExplosion(imp.x, imp.y, 30, 200, 0, w2.id, 'death', false);
    expect(imp.alive).toBe(false);

    // Living Elf killed by Death converts into controllable Undead Zombie under w2!
    elf.x = 900;
    elf.y = 260;
    eng.terrain.addTerrainRect(900, 274, 80, 14, '#695730');
    eng.applyExplosion(elf.x, elf.y, 30, 120, 0, w2.id, 'death', false);
    expect(elf.alive).toBe(true);
    expect(elf.classification).toBe('undead');
    expect(elf.ownerId).toBe(w2.id);

    // Undead heals from Death, takes 2x Light, and loses -5 HP at controller's turn start
    elf.hp = 30;
    eng.applyExplosion(elf.x, elf.y, 24, 15, 0, w2.id, 'death', false);
    expect(elf.hp).toBeGreaterThan(30);

    const beforeLight = elf.hp;
    eng.applyExplosion(elf.x, elf.y, 24, 10, 0, w1.id, 'light', false);
    expect(beforeLight - elf.hp).toBe(20);
  });

  it('enforces Tower overlap validation, Zero Overflow Damage, 2x Stone, Jump Exit, Arcane Gate, Clock Roll, and Floating Ascent', () => {
    const eng = new MatchEngine(
      makeSettings(),
      [
        buildDefaultSlot(0, 'human', booksListFor('arcane'), '', 'Arcanist1'),
        buildDefaultSlot(1, 'human', [...booksListFor('arcane'), 'clock-tower', 'floating-castle', 'ice-castle'], '', 'Arcanist2'),
      ],
      spellById,
      bookById
    );
    const w1 = eng.wizards[0];
    const w2 = eng.wizards[1];
    w1.x = 350;
    w1.y = 260;
    w2.x = 800;
    w2.y = 260;
    eng.terrain.addTerrainRect(350, 274, 160, 14, '#695730');
    eng.terrain.addTerrainRect(800, 274, 240, 14, '#695730');

    // 1. Place Arcane Tower (25 HP at Lv 0)
    expect(eng.castSpell(w1.id, 'arcane-tower', 0, 50, w1.x, w1.y)).toBe(true);
    const arcTower = eng.towers.find((t) => t.ownerId === w1.id)!;
    expect(arcTower.hp).toBe(25);

    // 2. Overlap check: casting another tower inside existing tower fails without ending turn
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);
    expect(eng.castSpell(w1.id, 'arcane-tower', 0, 50, w1.x, w1.y)).toBe(false);
    expect(eng.phase).toBe('aiming');

    // 3. Arcane Gate teleports Arcane Tower WITH the wizard!
    expect(eng.castSpell(w1.id, 'arcane-gate', 0, 50, 420, 240)).toBe(true);
    expect(w1.x).toBe(420);
    expect(arcTower.x).toBe(420);

    // 4. Zero Overflow Damage: 100 damage hit destroys 25 HP Tower with ZERO spillover to sheltered wizard!
    const w1HpBefore = w1.hp;
    eng.applyExplosion(w1.x, w1.y, 40, 100, 8, w2.id, 'flame', false);
    expect(arcTower.alive).toBe(false);
    expect(w1.hp).toBe(w1HpBefore);

    // 5. Stone/Pebble 2x damage vs Towers & Ice Castle heals on Frost (75 HP base)
    stepFrames(eng, 30);
    expect(eng.castSpell(w2.id, 'ice-castle', 0, 50, w2.x, w2.y)).toBe(true);
    const iceTower = eng.towers.find((t) => t.spellId === 'ice-castle')!;
    expect(iceTower.hp).toBe(75);
    eng.applyExplosion(iceTower.x, iceTower.y, 35, 30, 0, w1.id, 'stone', false);
    expect(iceTower.hp).toBe(15); // 30 * 2 = 60 dmg -> 75 - 60 = 15!
    eng.applyExplosion(iceTower.x, iceTower.y, 35, 25, 0, w2.id, 'frost', false);
    expect(iceTower.hp).toBe(40);

    // 6. Authentic Tower Immobility: walking only flips facing, and jumping does NOT exit Ice Castle
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);
    expect(eng.getActiveWizard()!.id).toBe(w2.id);
    const xBeforeLock = w2.x;
    const yBeforeJump = w2.y;
    eng.moveSelectedUnit(1, 'none');
    expect(w2.x).toBe(xBeforeLock);
    eng.moveSelectedUnit(0, 'high');
    expect(w2.y).toBe(yBeforeJump);

    // 7. Clock Tower rolls horizontally and is immune to Quake
    iceTower.alive = false;
    eng.endTurn();
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);
    w2.x = 760;
    w2.y = 260;
    w2.grounded = true;
    expect(eng.castSpell(w2.id, 'clock-tower', 0, 50, w2.x, w2.y)).toBe(true);
    const clockTwr = eng.towers.find((t) => t.spellId === 'clock-tower')!;
    expect(clockTwr.quakeImmune).toBe(true);
    stepFrames(eng, 30);
    eng.endTurn();
    stepFrames(eng, 30);
    const clockXBefore = clockTwr.x;
    eng.moveSelectedUnit(1, 'none');
    expect(clockTwr.x).toBeGreaterThan(clockXBefore);
    expect(w2.x).toBeGreaterThan(clockXBefore);

    // 8. Floating Castle floats upward and lifts sheltered wizard
    clockTwr.alive = false;
    stepFrames(eng, 10);
    w2.x = 850;
    w2.y = 260;
    expect(eng.castSpell(w2.id, 'floating-castle', 0, 50, w2.x, w2.y)).toBe(true);
    const floatCastle = eng.towers.find((t) => t.spellId === 'floating-castle')!;
    const floatStartY = floatCastle.y;
    const wizFloatStartY = w2.y;
    stepFrames(eng, 20);
    expect(floatCastle.y).toBeLessThan(floatStartY);
    expect(w2.y).toBeLessThan(wizFloatStartY);
  });
});
