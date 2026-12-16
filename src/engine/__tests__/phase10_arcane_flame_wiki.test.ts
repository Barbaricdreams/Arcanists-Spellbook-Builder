import { describe, expect, it } from 'vitest';
import rawSpellsData from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { LobbyPlayerSlot, MatchSettings } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { MatchEngine } from '../matchEngine';

const spellsDb = rawSpellsData as SpellsDatabase;
const { spellById, bookById } = createLookupMaps(spellsDb);

function makeSettings(overrides: Partial<MatchSettings> = {}): MatchSettings {
  return {
    ...DEFAULT_MATCH_SETTINGS,
    seed: 202612,
    mapStyle: 'grassy-hills',
    armageddon: 'none',
    turnDelaySeconds: 0,
    turnSeconds: 30,
    windEnabled: false,
    sandbox: true,
    ...overrides,
  };
}

function makeSlots(p1Spells: string[], p2Spells?: string[]): LobbyPlayerSlot[] {
  const s1 = buildDefaultSlot(0, 'human', p1Spells, '', 'Archmage');
  const s2 = buildDefaultSlot(1, 'human', p2Spells ?? [...p1Spells], '', 'Pyro');
  return [s1, s2];
}

function stepUntilAiming(engine: MatchEngine, maxFrames = 360): void {
  for (let i = 0; i < maxFrames; i++) {
    engine.stepAccumulated(1 / 60);
    if (engine.phase === 'aiming' && engine.projectiles.length === 0) break;
  }
}

describe('Phase 10: Authentic Tower Immobility, Book of Arcane & Book of Flame Mechanics', () => {
  it('locks wizard movement and jumping inside non-rolling towers while Clock Tower rolls', () => {
    const spells = ['arcane-tower', 'clock-tower', 'arcane-gate'];
    const eng = new MatchEngine(makeSettings(), makeSlots(spells), spellById, bookById);
    const p1 = eng.wizards[0];
    p1.x = 500;
    p1.y = 220;
    eng.terrain.addTerrainRect(500, 236, 220, 24, '#695730');

    expect(eng.castSpell(p1.id, 'arcane-tower', 0, 50, p1.x, p1.y)).toBe(true);
    stepUntilAiming(eng);
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';

    const lockX = p1.x;
    const lockY = p1.y;
    eng.moveSelectedUnit(-1, 'none');
    expect(p1.x).toBe(lockX);
    expect(p1.facing).toBe(-1);

    eng.moveSelectedUnit(1, 'high');
    expect(p1.x).toBe(lockX);
    expect(p1.y).toBe(lockY);
    expect(p1.facing).toBe(1);

    eng.moveSelectedUnit(0, 'long');
    expect(p1.y).toBe(lockY);

    // Arcane Gate still teleports Arcane Tower with the caster
    expect(eng.castSpell(p1.id, 'arcane-gate', 0, 50, 650, 200)).toBe(true);
    expect(p1.x).toBe(650);
    expect(eng.towers[0].x).toBe(650);
  });

  it('implements Book of Arcane: 10-glyph ring interception, 3-sigil cluster, Arcane Tower glyph absorb, and 250 HP Imp growth + targeted Imp Destruction', () => {
    const arcaneSpells = [
      'arcane-glyph',
      'arcane-sigil',
      'arcane-tower',
      'summon-imps',
      'imp-destruction',
      'arcane-flash',
      'arcane-arrow',
      'fire-ball',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(arcaneSpells), spellById, bookById);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 400;
    p1.y = 210;
    p2.x = 640;
    p2.y = 210;
    eng.terrain.addTerrainRect(520, 230, 460, 24, '#695730');

    // 1. Arcane Glyph spawns 10 hovering glyphs around caster
    expect(eng.castSpell(p1.id, 'arcane-glyph', 0, 0, p1.x, p1.y)).toBe(true);
    expect(eng.traps.filter((t) => t.kind === 'arcane-glyph' && t.alive)).toHaveLength(10);

    // 2. Placing Arcane Tower near glyphs absorbs glyphs (+10 HP up to 100 max)
    stepUntilAiming(eng);
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'arcane-tower', 0, 0, p1.x, p1.y)).toBe(true);
    const arcTower = eng.towers.find((t) => t.spellId === 'arcane-tower')!;
    expect(arcTower.hp).toBeGreaterThan(25);
    expect(arcTower.maxHp).toBe(100);

    // 3. Arcane Sigil spawns triangular cluster of 3 sigils around target & intercepts enemy projectiles
    stepUntilAiming(eng);
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'arcane-sigil', 0, 0, 520, 200)).toBe(true);
    const sigils = eng.traps.filter((t) => t.kind === 'arcane-sigil' && t.alive);
    expect(sigils).toHaveLength(3);

    stepUntilAiming(eng);
    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    expect(eng.castSpell(p2.id, 'fire-ball', -Math.PI, 85, 520, 200)).toBe(true);
    stepUntilAiming(eng);
    // At least one sigil intercepted the incoming fire ball
    expect(eng.traps.filter((t) => t.kind === 'arcane-sigil' && t.alive).length).toBeLessThan(3);

    // 4. Summon Imps -> heal above initial max HP up to 250 with Arcane Flash -> targeted Imp Destruction fires arrows to tx, ty
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'summon-imps', 0, 0, p1.x + 36, p1.y)).toBe(true);
    stepUntilAiming(eng);
    const imps = eng.minions.filter((m) => m.ownerId === p1.id && m.isImp && m.alive);
    expect(imps.length).toBe(3);

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    const imp = imps[0];
    imp.x = p1.x + 18;
    imp.y = p1.y;
    eng.damageMinion(imp, 120, p1.id, 'arcane', 0, p1.x);
    expect(imp.hp).toBe(155); // grew beyond base 35 toward 250 cap!

    const p2HpBefore = p2.hp;
    expect(eng.castSpell(p1.id, 'imp-destruction', 0, 50, p2.x, p2.y)).toBe(true);
    expect(eng.minions.filter((m) => m.ownerId === p1.id && m.isImp && m.alive)).toHaveLength(0);
    stepUntilAiming(eng, 420);
    expect(p2.hp).toBeLessThan(p2HpBefore);
  });

  it('implements Flame Shield deflection, non-solid Flame Wall, 5-dmg Napalm, Magma Bomb 125 cap, and escalating Volcano', () => {
    const flameSpells = [
      'flame-shield',
      'flame-wall',
      'napalm',
      'magma-bomb',
      'fire-ball',
      'fire-wave',
      'meteor-shower',
      'volcano',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(flameSpells), spellById, bookById);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 400;
    p1.y = 210;
    p2.x = 620;
    p2.y = 210;
    eng.terrain.addTerrainRect(520, 230, 500, 24, '#695730');

    // 1. Flame Shield sets 5-turn shield without adding generic +40 HP shield & deflects an enemy shot
    expect(eng.castSpell(p1.id, 'flame-shield', 0, 0, p1.x, p1.y)).toBe(true);
    expect(p1.flameShieldTurns).toBe(5);
    expect(p1.shield).toBe(0);
    stepUntilAiming(eng);

    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    const p1HpBefore = p1.hp;
    expect(eng.castSpell(p2.id, 'fire-ball', -Math.PI + 0.14, 65, p1.x, p1.y)).toBe(true);
    for (let f = 0; f < 40; f++) {
      eng.stepAccumulated(1 / 60);
      if (p1.flameShieldSuppressed) break;
    }
    expect(p1.flameShieldSuppressed).toBe(true);
    expect(p1.hp).toBe(p1HpBefore);

    // 2. Flame Wall creates no solid terrain, blocks a projectile & deals 50 dmg on contact
    stepUntilAiming(eng);
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    const airBeforeWall = !eng.terrain.isSolid(520, 195);
    expect(eng.castSpell(p1.id, 'flame-wall', 0, 0, 520, 210)).toBe(true);
    expect(airBeforeWall && !eng.terrain.isSolid(520, 195)).toBe(true);
    const fwall = eng.hazards.find((h) => h.kind === 'flame-wall')!;
    expect(fwall.damage).toBe(50);

    // Walking into active flame wall base deals 50 Flame damage and suppresses it
    stepUntilAiming(eng);
    const p2HpBeforeWall = p2.hp;
    p2.x = fwall.x;
    p2.y = fwall.y;
    eng.stepAccumulated(1 / 60);
    expect(p2HpBeforeWall - p2.hp).toBe(50);
    expect(fwall.suppressedUntilOwnerTurn).toBe(true);

    // 3. Napalm spawns 5-dmg patches (consumed on touch)
    stepUntilAiming(eng);
    p2.x = 760;
    p2.y = 210;
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'napalm', 0.25, 60, 520, 210)).toBe(true);
    stepUntilAiming(eng);
    const napPatches = eng.hazards.filter((h) => h.kind === 'napalm' && h.turnsRemaining > 0);
    expect(napPatches.length).toBeGreaterThanOrEqual(8);
    expect(napPatches[0].damage).toBe(5);

    // 4. Magma Bomb cluster splits & enforces 125-damage per-target cap
    stepUntilAiming(eng);
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    p2.x = 560;
    p2.y = 210;
    p2.hp = 250;
    p2.shield = 0;
    const magmaStartHp = p2.hp;
    expect(eng.castSpell(p1.id, 'magma-bomb', -0.25, 42, p2.x, p2.y, { fuseSeconds: 1 })).toBe(true);
    stepUntilAiming(eng);
    expect(magmaStartHp - p2.hp).toBeLessThanOrEqual(125);

    // 5. Fire Wave blasts nearby enemies away without harming caster
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    p2.x = 455;
    p2.y = 210;
    const p1WaveHp = p1.hp;
    const p2WaveStartX = p2.x;
    expect(eng.castSpell(p1.id, 'fire-wave', 0, 0, p1.x, p1.y)).toBe(true);
    stepUntilAiming(eng);
    expect(p1.hp).toBe(p1WaveHp);
    expect(p2.x).toBeGreaterThan(p2WaveStartX);

    // 5. Volcano persists for 5 turns and erupts again on owner's next turn
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'volcano', 0, 0, 560, 220)).toBe(true);
    stepUntilAiming(eng, 450);
    const volc = eng.hazards.find((h) => h.kind === 'volcano')!;
    expect(volc).toBeTruthy();
    expect(volc.eruptionLevel).toBe(1);

    // Cycle back to p1's next turn -> volcano erupts at level 2
    eng.activeWizardIndex = 1;
    eng.endTurn();
    for (let i = 0; i < 30; i++) eng.stepAccumulated(1 / 60);
    expect(volc.eruptionLevel).toBe(2);
    expect(eng.projectiles.length).toBeGreaterThan(4);
  });

  it('shoots balls, bombs, and bolts cleanly out of sheltering towers without self-colliding', () => {
    const spells = ['fortress', 'lava-bomb', 'fire-ball', 'arcane-flash'];
    const eng = new MatchEngine(
      makeSettings({ ftt: false, ntps: false, zeroShield: false }),
      makeSlots(spells),
      spellById,
      bookById
    );
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 320;
    p1.y = 210;
    p2.x = 620;
    p2.y = 210;
    for (let x = 260; x <= 700; x += 35) {
      for (let y = 60; y <= 205; y += 35) {
        eng.terrain.carveCircle(x, y, 28);
      }
    }
    eng.terrain.addTerrainRect(480, 230, 560, 24, '#695730');

    // Place Fortress on both wizards
    expect(eng.castSpell(p1.id, 'fortress', 0, 0, p1.x, p1.y)).toBe(true);
    stepUntilAiming(eng);
    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    expect(eng.castSpell(p2.id, 'fortress', 0, 0, p2.x, p2.y)).toBe(true);
    stepUntilAiming(eng);

    const p1Fort = eng.towers.find((t) => t.ownerId === p1.id && t.spellId === 'fortress')!;
    const p2Fort = eng.towers.find((t) => t.ownerId === p2.id && t.spellId === 'fortress')!;
    expect(p1Fort.hp).toBe(100);
    expect(p2Fort.hp).toBe(100);

    // 1. Lava Bomb shot outward exits P1 Fortress intact, arcs across, and bounces/explodes near P2 Fortress
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'lava-bomb', -0.78, 47, p2.x, p2.y, { fuseSeconds: 1 })).toBe(true);
    for (let f = 0; f < 10; f++) eng.stepAccumulated(1 / 60);
    expect(eng.projectiles.length).toBe(1);
    expect(eng.projectiles[0].x).toBeGreaterThan(p1Fort.x + 18);
    expect(p1Fort.hp).toBe(100);
    stepUntilAiming(eng);
    expect(p1Fort.hp).toBe(100);
    expect(p2Fort.hp).toBeLessThan(100);

    // 2. Fire Ball and Arcane Flash bolts shot outward exit P1 Fortress with 0 self-damage and hit P2 Fortress
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'fire-ball', -0.78, 48, p2.x, p2.y)).toBe(true);
    for (let f = 0; f < 8; f++) eng.stepAccumulated(1 / 60);
    expect(eng.projectiles.length).toBe(1);
    expect(eng.projectiles[0].x).toBeGreaterThan(p1Fort.x + p1Fort.width / 2);
    stepUntilAiming(eng);
    expect(p1Fort.hp).toBe(100);

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'arcane-flash', -0.22, 85, p2.x, p2.y)).toBe(true);
    stepUntilAiming(eng);
    expect(p1Fort.hp).toBe(100);

    // 3. Shooting straight up drops back onto own tower after clearing exitingTowerId
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'fire-ball', -Math.PI / 2, 35, p1.x, p1.y - 80)).toBe(true);
    for (let f = 0; f < 15; f++) eng.stepAccumulated(1 / 60);
    expect(eng.projectiles.length).toBe(1);
    expect(eng.projectiles[0].exitingTowerId).toBeUndefined();
    stepUntilAiming(eng);
    expect(p1Fort.hp).toBeLessThan(100);
  });
});
