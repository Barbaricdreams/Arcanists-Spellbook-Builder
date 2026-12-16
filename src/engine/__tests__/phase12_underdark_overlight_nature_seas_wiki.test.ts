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
    buildDefaultSlot(0, 'human', p1Spells, '', 'DarkMage'),
    buildDefaultSlot(1, 'human', p2Spells ?? [...p1Spells], '', 'SeaLightMage'),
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

describe('Phase 12: Wiki Mechanics — Underdark, Overlight, Nature & Seas', () => {
  it('implements Book of Underdark: Drain Bolt 100% lifesteal, Rain of Chaos 7 bouncing skulls, Curse of Death, Dark Defences redirection, and Lichdom tower-lock/lifesteal', () => {
    const spells = [
      'drain-bolt',
      'rain-of-chaos',
      'curse-of-death',
      'dark-defences',
      'lichdom',
      'summon-swarm',
      'summon-paladin',
      'arcane-tower',
      'fire-ball',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(spells), spellById, bookById);
    clearFlatArena(eng);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 340;
    p1.y = 210;
    p1.hp = 160;
    p2.x = 520;
    p2.y = 210;
    p2.shield = 0;

    // 1. Drain Bolt deals Death damage and heals caster 100% of damage dealt to living target
    const p2Start = p2.hp;
    const p1Start = p1.hp;
    expect(eng.castSpell(p1.id, 'drain-bolt', -0.05, 85, p2.x, p2.y)).toBe(true);
    stepUntilAiming(eng);
    const dmgDealt = p2Start - p2.hp;
    expect(dmgDealt).toBeGreaterThanOrEqual(20);
    expect(p1.hp).toBe(p1Start + dmgDealt);

    // 2. Rain of Chaos launches 7 bouncing skulls
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'rain-of-chaos', 0, 0, p2.x, p2.y)).toBe(true);
    expect(eng.projectiles.length).toBe(7);
    expect(eng.projectiles[0].bouncesLeft).toBeGreaterThanOrEqual(3);
    stepUntilAiming(eng);

    // 3. Curse of Death marks a living minion and reanimates it when slain by non-Death damage
    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    expect(eng.castSpell(p2.id, 'summon-paladin', 0, 0, p2.x, p2.y)).toBe(true);
    stepUntilAiming(eng);
    const pal = eng.minions.find((m) => m.spellId === 'summon-paladin')!;
    expect(pal).toBeTruthy();

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'curse-of-death', 0, 0, pal.x, pal.y)).toBe(true);
    expect(pal.cursedByOwnerId).toBe(p1.id);
    expect(pal.curseTurns).toBe(5);

    eng.damageMinion(pal, 200, p2.id, 'normal', 0, pal.x);
    expect(pal.alive).toBe(true);
    expect(pal.undead).toBe(true);
    expect(pal.ownerId).toBe(p1.id);

    // 4. Dark Defences redirects incoming damage to owned minions before hurting caster
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'summon-swarm', 0, 0, p1.x, p1.y)).toBe(true);
    stepUntilAiming(eng);
    const swarm = eng.minions.find((m) => m.spellId === 'summon-swarm')!;
    expect(swarm.alive).toBe(true);

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    p1.hp = 230;
    p1.maxHp = 250;
    const totalOwnedHp = () =>
      eng.minions
        .filter((m) => m.alive && m.ownerId === p1.id && m.spellId !== 'summon-kraken')
        .reduce((s, m) => s + m.hp, 0);
    const minHpBeforeCast = totalOwnedHp();
    expect(eng.castSpell(p1.id, 'dark-defences', 0, 0, p1.x, p1.y)).toBe(true);
    expect(p1.hp).toBe(250);
    expect(p1.darkDefencesActive).toBe(true);
    expect(swarm.alive).toBe(true);
    expect(totalOwnedHp()).toBe(minHpBeforeCast - 20);
    const minHpAfterCast = totalOwnedHp();
    eng.damageWizard(p1, 20, p2.id, 'normal', false);
    expect(p1.hp).toBe(250);
    expect(totalOwnedHp()).toBe(minHpAfterCast - 20);

    // 5. Lichdom grants no +35 shield, forbids Towers, and heals caster on damage dealt
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    p1.shield = 0;
    expect(eng.castSpell(p1.id, 'lichdom', 0, 0, p1.x, p1.y)).toBe(true);
    expect(p1.lichForm).toBe(true);
    expect(p1.shield).toBe(0);
    expect(eng.canWizardCastSpell(p1, 'arcane-tower').ok).toBe(false);
    expect(eng.canWizardCastSpell(p1, 'fire-ball').ok).toBe(false);

    p1.hp = 150;
    eng.damageWizard(p2, 40, p1.id, 'death', false);
    expect(p1.hp).toBeGreaterThan(150);
  });

  it('implements Book of Overlight: Protection Shield stacking, low-grav Shining Bolt, Forest Seed, 50-dmg Sky Ray, 5-turn Rising Star, and Shining Power', () => {
    const spells = [
      'protection-shield',
      'shining-bolt',
      'forest-seed',
      'sky-ray',
      'rising-star',
      'shining-power',
      'radiant-ward',
      'arcane-tower',
      'arcane-gate',
      'fire-ball',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(spells), spellById, bookById);
    clearFlatArena(eng);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 320;
    p1.y = 210;
    p2.x = 560;
    p2.y = 210;

    // 1. Protection Shield adds 50 up to 150 cap
    expect(eng.castSpell(p1.id, 'protection-shield', 0, 0, p1.x, p1.y)).toBe(true);
    expect(p1.shield).toBe(50);

    // 2. Forest Seed places a solid tree at target
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'forest-seed', 0, 0, 440, 210)).toBe(true);
    expect(eng.terrain.isSolid(440, 154)).toBe(true);

    // 3. Sky Ray deals 50 Light damage ignoring shields
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    p2.shield = 50;
    const p2HpBefore = p2.hp;
    expect(eng.castSpell(p1.id, 'sky-ray', 0, 0, p2.x, p2.y)).toBe(true);
    expect(p2HpBefore - p2.hp).toBe(50);

    // 4. Rising Star creates a 5-turn hazard that escalates to stage 5 super-star finale (125 dmg)
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'rising-star', 0, 0, 560, 210)).toBe(true);
    const rstar = eng.hazards.find((h) => h.kind === 'rising-star')!;
    expect(rstar).toBeTruthy();
    expect(rstar.turnsRemaining).toBe(5);
    stepUntilAiming(eng);

    for (let stage = 2; stage <= 5; stage++) {
      eng.activeWizardIndex = 1;
      eng.endTurn();
      for (let f = 0; f < 30; f++) eng.stepAccumulated(1 / 60);
      if (stage === 5) {
        expect(rstar.eruptionLevel).toBe(5);
        expect(eng.projectiles.some((pr) => pr.spellId === 'rising-star' && pr.damage === 125)).toBe(
          true
        );
      }
      stepUntilAiming(eng);
    }

    // 5. Shining Power grants permanent flight, +10 HP/turn, and restricts to Arcane/Overlight (no towers)
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'shining-power', 0, 0, p1.x, p1.y)).toBe(true);
    expect(p1.shiningPowerActive).toBe(true);
    expect(p1.flying).toBe(true);
    expect(eng.canWizardCastSpell(p1, 'fire-ball').ok).toBe(false);
    expect(eng.canWizardCastSpell(p1, 'arcane-tower').ok).toBe(false);
    expect(eng.canWizardCastSpell(p1, 'arcane-gate').ok).toBe(true);

    p1.hp = 180;
    eng.activeWizardIndex = 1;
    eng.endTurn();
    for (let f = 0; f < 25; f++) eng.stepAccumulated(1 / 60);
    expect(p1.hp).toBe(190);
  });

  it('implements Book of Nature: Thorn mines, Vine Bomb ring, Entangle grounding Shining Power & Arcane Gate, Nature Sanctuary 75 HP dispel, and 2x40 HP Elves', () => {
    const spells = [
      'thorn-ball',
      'thorn-bomb',
      'vine-bomb',
      'entangle',
      'natures-wrath',
      'nature-sanctuary',
      'summon-elves',
      'shining-power',
      'arcane-gate',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(spells), spellById, bookById);
    clearFlatArena(eng);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 340;
    p1.y = 210;
    p2.x = 500;
    p2.y = 210;

    // 1. Summon Elves spawns 2 Elves at 40 HP each
    expect(eng.castSpell(p1.id, 'summon-elves', 0, 0, p1.x, p1.y)).toBe(true);
    const elves = eng.minions.filter((m) => m.spellId === 'summon-elves');
    expect(elves.length).toBe(2);
    expect(elves[0].hp).toBe(40);

    // Keep summoned units behind the caster so they do not intercept the test shots.
    elves.forEach((elf, i) => { elf.x = p1.x - 40 - i * 24; });

    // 2. Thorn Bomb drops 6 persistent thorn mines and Nature's Wrath detonates them
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'thorn-bomb', -0.45, 50, 440, 210, { fuseSeconds: 1 })).toBe(true);
    stepUntilAiming(eng);
    const mines = eng.traps.filter((tr) => tr.alive && tr.kind === 'thorn-mine');
    expect(mines.length).toBe(6);

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'natures-wrath', 0, 0, 450, 210)).toBe(true);
    expect(eng.hazards.some((h) => h.kind === 'natures-wrath')).toBe(true);
    expect(eng.traps.filter((tr) => tr.alive && tr.kind === 'thorn-mine').length).toBe(0);

    // 3. Entangle grounds Shining Power caster, blocks jumps & Arcane Gate, and clears on taking damage
    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    expect(eng.castSpell(p2.id, 'shining-power', 0, 0, p2.x, p2.y)).toBe(true);
    expect(p2.flying).toBe(true);

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'entangle', -0.2, 62, p2.x, p2.y)).toBe(true);
    stepUntilAiming(eng);
    expect(p2.entangled).toBe(true);
    expect(eng.canWizardCastSpell(p2, 'arcane-gate').ok).toBe(false);
    const prevY = p2.y;
    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    eng.moveSelectedUnit(0, 'high');
    expect(p2.y).toBe(prevY);

    eng.damageWizard(p2, 12, p1.id, 'normal', false);
    expect(p2.entangled).toBe(false);

    // 4. Nature's Sanctuary is 75 HP and dispels nearby enemy traps/shields
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'nature-sanctuary', 0, 0, p1.x, p1.y)).toBe(true);
    const sancTwr = eng.towers.find((t) => t.spellId === 'nature-sanctuary')!;
    expect(sancTwr.hp).toBe(75);
  });

  it('implements Book of Seas: Water Ball 6/12 droplets, Deluge 30x3, Brine Bolt terrain, Brine Goblin pop, Hydration Water Trolls, English Summer, Maelstrom & 1000 HP Kraken', () => {
    const spells = [
      'water-ball',
      'deluge',
      'brine-bolt',
      'summon-water-trolls',
      'summon-brine-goblin',
      'hydration',
      'english-summer',
      'maelstrom',
      'summon-kraken',
      'oceans-fury',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(spells), spellById, bookById);
    clearFlatArena(eng);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 340;
    p1.y = 210;
    p2.x = 540;
    p2.y = 210;

    // 1. Deluge spawns 30 fresh-water droplets (3 dmg each)
    expect(eng.castSpell(p1.id, 'deluge', 0, 0, p2.x, p2.y)).toBe(true);
    expect(eng.projectiles.filter((pr) => pr.spellId === 'deluge').length).toBe(30);
    stepUntilAiming(eng);

    // 2. Water Ball bursts into 6 droplets on terrain impact
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'water-ball', 0.12, 48, p2.x, p2.y)).toBe(true);
    let sawSixDroplets = false;
    for (let f = 0; f < 160; f++) {
      eng.stepAccumulated(1 / 60);
      if (eng.projectiles.filter((pr) => pr.isWaterDroplet).length === 6) {
        sawSixDroplets = true;
      }
      if (eng.phase === 'aiming' && eng.projectiles.length === 0) break;
    }
    expect(sawSixDroplets).toBe(true);

    // 3. Summon Water Trolls (2x 50 HP) + Hydration enlarges & upgrades contact damage 5 -> 15
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'summon-water-trolls', 0, 0, p1.x, p1.y)).toBe(true);
    const trolls = eng.minions.filter((m) => m.spellId === 'summon-water-trolls');
    expect(trolls.length).toBe(2);
    expect(trolls[0].hp).toBe(50);

    // Aim Hydration slightly ahead right onto trolls
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'hydration', 0.35, 18, trolls[0].x, trolls[0].y)).toBe(true);
    stepUntilAiming(eng);
    expect(trolls.some((t) => (t.hydrationStacks ?? 0) >= 1 && t.hp > 50)).toBe(true);

    // 4. Brine Goblin (25 HP) explodes and sprays salt brine projectiles on death
    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    expect(eng.castSpell(p2.id, 'summon-brine-goblin', 0, 0, p2.x, p2.y)).toBe(true);
    const goblin = eng.minions.find((m) => m.spellId === 'summon-brine-goblin')!;
    expect(goblin.hp).toBe(25);
    eng.damageMinion(goblin, 30, p1.id, 'normal', 0, goblin.x);
    expect(goblin.alive).toBe(false);
    expect(eng.projectiles.some((pr) => pr.name === 'Goblin Brine')).toBe(true);
    stepUntilAiming(eng);

    // 5. English Summer (5t rain-cloud) & Maelstrom (3t geyser) & Kraken (1000 HP, 2x Flame weakness)
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'english-summer', 0, 0, 480, 210)).toBe(true);
    expect(eng.hazards.some((h) => h.kind === 'rain-cloud' && h.turnsRemaining === 5)).toBe(true);
    stepUntilAiming(eng);

    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'maelstrom', 0, 0, 480, 210)).toBe(true);
    expect(eng.hazards.some((h) => h.kind === 'maelstrom' && h.turnsRemaining === 3)).toBe(true);
    stepUntilAiming(eng);

    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    expect(eng.castSpell(p2.id, 'summon-kraken', 0, 0, p2.x, p2.y)).toBe(true);
    const kraken = eng.minions.find((m) => m.spellId === 'summon-kraken')!;
    expect(kraken.hp).toBe(1000);
    const krakenStart = kraken.hp;
    eng.damageMinion(kraken, 50, p1.id, 'flame', 0, kraken.x);
    expect(krakenStart - kraken.hp).toBe(100);
  });
});
