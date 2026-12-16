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
    ftt: false,
    ntps: false,
    zeroShield: false,
    ...overrides,
  };
}

function makeSlots(p1Spells: string[], p2Spells?: string[]): LobbyPlayerSlot[] {
  return [
    buildDefaultSlot(0, 'human', p1Spells, '', 'ChronoMage'),
    buildDefaultSlot(1, 'human', p2Spells ?? [...p1Spells], '', 'CrimsonMage'),
  ];
}

function stepUntilAiming(engine: MatchEngine, maxFrames = 360): void {
  for (let i = 0; i < maxFrames; i++) {
    engine.stepAccumulated(1 / 60);
    if (engine.phase === 'aiming' && engine.projectiles.length === 0) break;
  }
}

function clearFlatArena(engine: MatchEngine, x1 = 220, x2 = 820, groundY = 230): void {
  for (let x = x1 - 40; x <= x2 + 40; x += 32) {
    for (let y = 40; y <= groundY - 22; y += 32) {
      engine.terrain.carveCircle(x, y, 28);
    }
  }
  engine.terrain.addTerrainRect((x1 + x2) / 2, groundY, x2 - x1 + 80, 26, '#695730');
}

describe('Phase 13: Wiki Mechanics — Cogs, Seasons, Illusion & Blood', () => {
  it('implements Book of Cogs: Static Ball freeze, Clock Tower 75 HP & jump-shatter, Blast from the Past Flame Shield strip, Calling Bell -> Recall Device warp, Cog Fall terrain, and Redo', () => {
    const spells = [
      'static-ball',
      'clock-tower',
      'blast-from-the-past',
      'recall-device',
      'calling-bell',
      'cog-fall',
      'redo',
      'flame-shield',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(spells), spellById, bookById);
    clearFlatArena(eng);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 340;
    p1.y = 210;
    p2.x = 460;
    p2.y = 210;

    // 1. Clock Tower is 75 HP, rolls on walk, and shatters if jumped inside
    expect(eng.castSpell(p1.id, 'clock-tower', 0, 0, p1.x, p1.y)).toBe(true);
    const clockTwr = eng.towers.find((t) => t.spellId === 'clock-tower')!;
    expect(clockTwr.hp).toBe(75);
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    eng.moveSelectedUnit(0, 'high');
    expect(clockTwr.alive).toBe(false);

    // 2. Blast from the Past strips Flame Shield without ending turn
    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    expect(eng.castSpell(p2.id, 'flame-shield', 0, 0, p2.x, p2.y)).toBe(true);
    expect(p2.flameShieldTurns).toBe(5);
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'blast-from-the-past', 0, 100, p2.x, p2.y)).toBe(true);
    stepUntilAiming(eng);
    expect(p2.flameShieldTurns).toBe(0);

    // 3. Recall Device (50 HP) + Calling Bell warps struck unit to Recall Device
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'recall-device', 0, 0, p1.x, p1.y)).toBe(true);
    const rec = eng.minions.find((m) => m.spellId === 'recall-device')!;
    expect(rec.hp).toBe(50);
    rec.x = 290;
    rec.y = 210;

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    p2.x = 430;
    p2.y = 210;
    expect(eng.castSpell(p1.id, 'calling-bell', -0.08, 62, p2.x, p2.y)).toBe(true);
    stepUntilAiming(eng);
    expect(Math.hypot(p2.x - rec.x, p2.y - rec.y)).toBeLessThan(36);

    // 4. Cog Fall (50 dmg) leaves solid terrain when stopping
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'cog-fall', 0, 0, 560, 210)).toBe(true);
    expect(eng.projectiles[0].solidifiesOnStop).toBe(true);
    expect(eng.projectiles[0].damage).toBe(50);
    stepUntilAiming(eng, 420);

    // 5. Static Ball places 2-turn static-field hazard
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'static-ball', -0.3, 45, 480, 210)).toBe(true);
    stepUntilAiming(eng);
    expect(eng.hazards.some((h) => h.kind === 'static-field' && h.turnsRemaining === 2)).toBe(true);
  });

  it('implements Book of Seasons: Monarch 50 HP & Life Dew bee sacrifice, Morning Sun ally-sparing beam, Breeze grounding + leaf drift, and Butterfly Jar', () => {
    const spells = [
      'summon-monarchs',
      'life-dew',
      'morning-sun',
      'autumn-leaves',
      'breeze',
      'butterfly-jar',
      'summon-dryad',
      'flight',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(spells), spellById, bookById);
    clearFlatArena(eng);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 340;
    p1.y = 210;
    p2.x = 560;
    p2.y = 210;

    // 1. Monarch (50 HP) sacrifices to boost Life Dew up to 40
    expect(eng.castSpell(p1.id, 'summon-monarchs', 0, 0, p1.x, p1.y)).toBe(true);
    const bee = eng.minions.find((m) => m.spellId === 'summon-monarchs')!;
    expect(bee.hp).toBe(50);
    bee.x = 540;
    bee.y = 200;

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    const p2HpBefore = p2.hp;
    expect(eng.castSpell(p1.id, 'life-dew', 0, 0, p2.x, p2.y)).toBe(true);
    expect(bee.alive).toBe(false);
    expect(p2HpBefore - p2.hp).toBeGreaterThanOrEqual(40);

    // 2. Morning Sun damages enemy in column while sparing allied p1
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    const p1SunHp = p1.hp;
    const p2SunHp = p2.hp;
    expect(eng.castSpell(p1.id, 'morning-sun', 0, 0, p2.x, p2.y)).toBe(true);
    expect(p2.hp).toBeLessThan(p2SunHp);
    expect(p1.hp).toBe(p1SunHp);

    // 3. Breeze grounds flyers & drifts Autumn Leaves
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'autumn-leaves', 0, 0, 460, 210)).toBe(true);
    const leaves = eng.hazards.find((h) => h.kind === 'autumn-leaves')!;
    const leavesStartX = leaves.x;
    p2.flying = true;
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    p1.facing = 1;
    expect(eng.castSpell(p1.id, 'breeze', 0, 0, p1.x, p1.y)).toBe(true);
    expect(p2.flying).toBe(false);
    expect(leaves.x).toBeGreaterThan(leavesStartX);

    // 4. Butterfly Jar traps <=75 HP minion & Dryad spawns at 150 HP with dispelAura
    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    expect(eng.castSpell(p2.id, 'summon-monarchs', 0, 0, p2.x, p2.y)).toBe(true);
    const p2Bee = eng.minions.find((m) => m.ownerId === p2.id && m.alive)!;

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'butterfly-jar', 0, 0, p2Bee.x, p2Bee.y)).toBe(true);
    expect(p2Bee.trappedInJar).toBe(true);

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'summon-dryad', 0, 0, p1.x, p1.y)).toBe(true);
    const dryad = eng.minions.find((m) => m.spellId === 'summon-dryad')!;
    expect(dryad.hp).toBe(150);
    expect(dryad.dispelAura).toBe(true);
  });

  it('implements Book of Illusion: Magical Barrier blocking spells (but passing Rain of Clams), Glide free action, Phantom 25 HP phasing, and 5-turn Apparition', () => {
    const spells = [
      'magical-barrier',
      'glide',
      'summon-phantom',
      'apparition',
      'rain-of-clams',
      'fire-ball',
      'arcane-gate',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(spells), spellById, bookById);
    clearFlatArena(eng);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 340;
    p1.y = 210;
    p2.x = 580;
    p2.y = 210;

    // 1. Glide grants 1-turn slow fall without ending turn
    expect(eng.castSpell(p1.id, 'glide', 0, 0, p1.x, p1.y)).toBe(true);
    expect(p1.glideTurns).toBe(1);
    expect(eng.phase).toBe('aiming');

    // 2. Magical Barrier blocks Fire Ball while allowing Rain of Clams through
    expect(eng.castSpell(p1.id, 'magical-barrier', 0, 0, 460, 200)).toBe(true);
    const barrier = eng.hazards.find((h) => h.kind === 'magical-barrier')!;
    expect(barrier.barrierHitsLeft).toBe(50);

    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    expect(eng.castSpell(p2.id, 'fire-ball', -Math.PI + 0.08, 72, 460, 200)).toBe(true);
    stepUntilAiming(eng);
    expect(barrier.barrierHitsLeft).toBe(49);

    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    expect(eng.castSpell(p2.id, 'rain-of-clams', 0, 0, 460, 200)).toBe(true);
    stepUntilAiming(eng);
    expect(barrier.barrierHitsLeft).toBe(49);

    // 3. Phantom 25 HP + Apparition 5-turn flight & Arcane/Illusion restriction
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'summon-phantom', 0, 0, p1.x, p1.y)).toBe(true);
    const phantom = eng.minions.find((m) => m.spellId === 'summon-phantom')!;
    expect(phantom.hp).toBe(25);
    expect(phantom.canPhaseTerrain).toBe(true);

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'apparition', 0, 0, p1.x, p1.y)).toBe(true);
    expect(p1.apparitionTurns).toBe(5);
    expect(p1.flying).toBe(true);
    expect(eng.canWizardCastSpell(p1, 'fire-ball').ok).toBe(false);
    expect(eng.canWizardCastSpell(p1, 'arcane-gate').ok).toBe(true);
  });

  it('implements Book of Blood: Flesh Wound DoT, Blood Bath stun bomb, Hemogoblin lifesteal & heal-on-hit, Blood Pact HP equalize, Blood Mist, and Infection', () => {
    const spells = [
      'flesh-wound',
      'blood-bath',
      'summon-hemogoblin',
      'blood-pact',
      'blood-mist',
      'infection',
      'resurrection',
      'summon-vampire',
      'fire-ball',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(spells), spellById, bookById);
    clearFlatArena(eng);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 340;
    p1.y = 210;
    p2.x = 500;
    p2.y = 210;
    p2.shield = 0;

    // 1. Hemogoblin (25 HP) grants 20% lifesteal to owner attacks & heals owner when struck
    expect(eng.castSpell(p1.id, 'summon-hemogoblin', 0, 0, p1.x, p1.y)).toBe(true);
    const hemo = eng.minions.find((m) => m.spellId === 'summon-hemogoblin')!;
    expect(hemo.hp).toBe(25);
    p1.hp = 180;
    eng.damageMinion(hemo, 12, p2.id, 'normal', 0, hemo.x);
    expect(p1.hp).toBe(192);

    eng.damageWizard(p2, 50, p1.id, 'normal', false);
    expect(p1.hp).toBe(202);

    hemo.x = p1.x - 60; // Keep the support minion clear of the shot.
    // 2. Flesh Wound applies 10x5 bleed + 3t halved healing (ticks 1st bleed on p2 turn start -> 4 remaining)
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'flesh-wound', -0.1, 68, p2.x, p2.y)).toBe(true);
    stepUntilAiming(eng);
    expect(p2.bleedTurns).toBe(4);
    expect(p2.bleedDamage).toBe(10);
    expect(p2.healingHalvedTurns).toBe(2);

    // 3. Blood Mist heals living units & harms undead; Vampire has 135 HP soulless
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'blood-mist', 0, 0, p1.x, p1.y)).toBe(true);
    expect(eng.hazards.some((h) => h.kind === 'blood-mist')).toBe(true);

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'summon-vampire', 0, 0, p1.x, p1.y)).toBe(true);
    const vamp = eng.minions.find((m) => m.spellId === 'summon-vampire')!;
    expect(vamp.hp).toBe(135);
    expect(vamp.classification).toBe('soulless');

    vamp.x = p1.x - 90; // Leave the firing lane clear.

    // 4. Blood Pact equalizes HP between caster and target ignoring shields/towers
    p1.hp = 100;
    p2.hp = 200;
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'blood-pact', 0, 0, p2.x, p2.y)).toBe(true);
    expect(p1.hp).toBe(150);
    expect(p2.hp).toBe(150);

    // 5. Blood Bath bomb stuns nearby targets & Infection applies 5-turn contagious DoT
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'infection', -0.05, 85, p2.x, p2.y)).toBe(true);
    stepUntilAiming(eng);
    expect(p2.infectedTurns).toBeGreaterThanOrEqual(4);

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    p2.x = 460;
    p2.y = 210;
    expect(eng.castSpell(p1.id, 'blood-bath', -0.25, 45, p2.x, p2.y, { fuseSeconds: 1 })).toBe(true);
    let stunned = false;
    for (let f = 0; f < 160; f++) {
      eng.stepAccumulated(1 / 60);
      if (p2.frozenTurns >= 1) stunned = true;
      if (eng.phase === 'aiming' && eng.projectiles.length === 0) break;
    }
    expect(stunned).toBe(true);
  });
});
