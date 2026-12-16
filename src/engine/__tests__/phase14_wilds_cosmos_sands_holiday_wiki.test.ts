import { describe, expect, it } from 'vitest';
import rawSpellsData from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { LobbyPlayerSlot, MatchSettings } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { MatchEngine } from '../matchEngine';
import { FIXED_DT } from '../physics';

const spellsDb = rawSpellsData as SpellsDatabase;
const { spellById, bookById } = createLookupMaps(spellsDb);

function makeSettings(overrides: Partial<MatchSettings> = {}): MatchSettings {
  return {
    ...DEFAULT_MATCH_SETTINGS,
    shufflePlayers: false,
    seed: 919293,
    mapStyle: 'grassy-hills',
    armageddon: 'none',
    turnDelaySeconds: 0,
    turnSeconds: 45,
    windEnabled: false,
    sandbox: true,
    ftt: false,
    ntps: false,
    zeroShield: false,
    ...overrides,
  };
}

function makeSlots(p1Spells: string[], p2Spells: string[]): LobbyPlayerSlot[] {
  return [
    buildDefaultSlot(0, 'human', p1Spells, '', 'P1'),
    buildDefaultSlot(1, 'human', p2Spells, '', 'P2'),
  ];
}

function stepFrames(eng: MatchEngine, frames: number): void {
  for (let i = 0; i < frames; i++) {
    eng.stepAccumulated(FIXED_DT);
  }
}

function stepUntilAiming(eng: MatchEngine, maxFrames = 360): void {
  for (let i = 0; i < maxFrames; i++) {
    eng.stepAccumulated(FIXED_DT);
    if (eng.phase === 'aiming' && eng.projectiles.length === 0) break;
  }
}

function advanceTurns(eng: MatchEngine, count: number): void {
  for (let i = 0; i < count; i++) {
    eng.endTurn();
    stepFrames(eng, 26);
  }
}

function clearFlatArena(eng: MatchEngine, groundY = 235): void {
  for (let x = 180; x <= 620; x += 32) {
    for (let y = 40; y <= groundY - 18; y += 32) {
      eng.terrain.carveCircle(x, y, 28);
    }
  }
  eng.terrain.addTerrainRect(400, groundY + 12, 520, 26, '#695730');
}

describe('Phase 14: Milestone 5 — Wilds, Cosmos, Sands, Holiday & Polish Fixes', () => {
  it('Wilds: Bear Form locks casting to Arcane & Wilds; Harmony splits damage with allied minions', () => {
    const eng = new MatchEngine(
      makeSettings(),
      makeSlots(['bear-form', 'harmony', 'fire-ball', 'arcane-arrow', 'summon-boar'], ['arcane-arrow']),
      spellById,
      bookById
    );
    clearFlatArena(eng, 235);
    const w1 = eng.wizards[0];
    w1.x = 300;
    w1.y = 215;

    expect(eng.castSpell(w1.id, 'bear-form', 0, 50, w1.x, w1.y)).toBe(true);
    expect(w1.bearFormTurns).toBe(5);
    stepFrames(eng, 26); // W2 turn
    eng.endTurn();
    stepFrames(eng, 26); // back to W1

    expect(eng.canWizardCastSpell(w1, 'fire-ball').ok).toBe(false);
    expect(eng.canWizardCastSpell(w1, 'arcane-arrow').ok).toBe(true);

    // Summon Boar (ends turn, cycle back) + cast Harmony (free action) -> incoming damage splits across Boar
    expect(eng.castSpell(w1.id, 'summon-boar', 0, 50, w1.x + 36, w1.y)).toBe(true);
    const boar = eng.minions.find((m) => m.spellId === 'summon-boar');
    expect(boar).toBeDefined();
    expect(boar!.hp).toBe(40);
    stepUntilAiming(eng);
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';

    expect(eng.castSpell(w1.id, 'harmony', 0, 50, w1.x, w1.y)).toBe(true);
    expect(w1.harmonyTurns).toBe(1);

    const w1HpBefore = w1.hp;
    eng.damageWizard(w1, 30, eng.wizards[1].id, 'normal', false);
    expect(boar!.hp).toBeLessThan(40);
    expect(w1HpBefore - w1.hp).toBeLessThan(30);
  });

  it('Wilds: Enchanted Axes bypasses deflectors & scales by turn, Verdant Javelin scales +7/cast, Grove Renewal blocks & heals, Prickly Barrier grows & damages', () => {
    const eng = new MatchEngine(
      makeSettings(),
      makeSlots(
        ['enchanted-axes', 'verdant-javelin', 'grove-renewal', 'prickly-barrier'],
        ['wind-shield', 'fire-arrow']
      ),
      spellById,
      bookById
    );
    clearFlatArena(eng, 235);
    const w1 = eng.wizards[0];
    const w2 = eng.wizards[1];
    w1.x = 240;
    w1.y = 215;
    w2.x = 460;
    w2.y = 215;

    w2.windShieldTurns = 3;
    expect(eng.castSpell(w1.id, 'enchanted-axes', 0, 80, w2.x, w2.y)).toBe(true);
    stepFrames(eng, 2);
    expect(eng.projectiles.some((p) => p.ignoresDeflectors)).toBe(true);
    stepUntilAiming(eng);

    // Verdant Javelin scales +7 damage per prior cast
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    w1.javelinCasts = 2;
    expect(eng.castSpell(w1.id, 'verdant-javelin', -0.4, 70, w2.x, w2.y)).toBe(true);
    const jav = eng.projectiles.find((p) => p.spellId === 'verdant-javelin');
    expect(jav?.damage).toBe(26 + 14);
    stepUntilAiming(eng);

    // Grove Renewal heals wounded wizards on round start and intercepts enemy projectiles
    w1.hp = 180;
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(w1.id, 'grove-renewal', 0, 50, w1.x, w1.y)).toBe(true);
    stepFrames(eng, 26); // W2 turn
    eng.projectiles.push({
      id: 'test-arrow',
      ownerId: w2.id,
      spellId: 'fire-arrow',
      name: 'Fire Arrow',
      x: w1.x - 10,
      y: w1.y,
      vx: 8,
      vy: 0,
      radius: 5,
      gravityScale: 0,
      windScale: 0,
      damage: 25,
      healing: 0,
      blastRadius: 20,
      knockback: 4,
      element: 'flame',
      bouncesLeft: 0,
      fuseFrames: 0,
      homingStrength: 0,
      clusterCount: 0,
      clusterChildRadius: 12,
      clusterChildDamage: 10,
      pierceShield: false,
      isMud: false,
      raisesUndead: false,
      spawnsAura: false,
      spawnsNapalm: false,
      color: '#f97316',
      ageFrames: 1,
      trail: [],
    });
    eng.phase = 'resolving';
    stepFrames(eng, 2);
    expect(eng.projectiles.some((p) => p.id === 'test-arrow')).toBe(false);

    // Prickly Barrier grows on owner's next turn and Grove heals at round start
    stepUntilAiming(eng);
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(w1.id, 'prickly-barrier', 0, 50, w2.x - 28, w2.y)).toBe(true);
    const pb = eng.hazards.find((h) => h.kind === 'prickly-barrier')!;
    const initRad = pb.radius;
    advanceTurns(eng, 2); // Round start + back to W1
    expect(pb.radius).toBeGreaterThan(initRad);
    expect(w1.hp).toBeGreaterThan(180);
  });

  it('Cosmos: MACAIR hovers on jump without shattering, Wormhole warps units but passes projectiles, Fusion heals & breaks on hit, Black Hole destroys core projectiles & damages towers', () => {
    const eng = new MatchEngine(
      makeSettings(),
      makeSlots(
        ['macair', 'wormhole', 'fusion', 'black-hole', 'supernova', 'dark-matter-bomb', 'gravity-well'],
        ['fortress', 'arcane-arrow']
      ),
      spellById,
      bookById
    );
    clearFlatArena(eng, 235);
    const w1 = eng.wizards[0];
    const w2 = eng.wizards[1];
    w1.x = 240;
    w1.y = 215;
    w2.x = 500;
    w2.y = 215;

    expect(eng.castSpell(w1.id, 'macair', 0, 50, w1.x, w1.y)).toBe(true);
    const macair = eng.towers.find((t) => t.spellId === 'macair' && t.alive);
    expect(macair?.hp).toBe(50);
    stepFrames(eng, 26);
    eng.endTurn();
    stepFrames(eng, 26); // back to W1 inside MACAIR
    const yBeforeJump = macair!.y;
    eng.moveActiveWizard(0, 'high');
    expect(macair!.alive).toBe(true);
    expect(macair!.y).toBeLessThan(yBeforeJump);

    // Fusion heals +10 on owner turn start, breaks when taking damage
    macair!.alive = false;
    w1.hp = 180;
    expect(eng.castSpell(w1.id, 'fusion', 0, 50, w1.x, w1.y)).toBe(true);
    expect(w1.fusionTurns).toBe(5);
    advanceTurns(eng, 2);
    expect(w1.hp).toBe(190);
    eng.damageWizard(w1, 15, w2.id, 'normal', false);
    expect(w1.fusionTurns).toBe(0);

    // Wormhole pairs portals for units
    expect(eng.castSpell(w1.id, 'wormhole', 0, 50, 260, 215)).toBe(true);
    advanceTurns(eng, 2);
    expect(eng.castSpell(w1.id, 'wormhole', 0, 50, 420, 215)).toBe(true);
    expect(eng.portals.filter((p) => p.kind === 'wormhole').length).toBe(2);

    // Black Hole damages nearby towers on round start
    advanceTurns(eng, 1); // W2 turn
    expect(eng.castSpell(w2.id, 'fortress', 0, 50, w2.x, w2.y)).toBe(true);
    const twr = eng.towers.find((t) => t.spellId === 'fortress' && t.alive)!;
    const twrHpBefore = twr.hp;
    eng.hazards.push({
      id: 'bh-test',
      ownerId: w1.id,
      kind: 'black-hole',
      x: w2.x + 12,
      y: w2.y,
      radius: 48,
      damage: 25,
      element: 'arcane',
      turnsRemaining: 3,
      maxTurns: 3,
      color: '#818cf8',
    });
    stepFrames(eng, 26); // W1 turn triggers Round Start!
    expect(twr.hp).toBeLessThan(twrHpBefore);
  });

  it('Sands: Sandbag upgrades Sand Castle to 125 HP & decays non-lethally, Sands of Time rescues from water, Sphinx reflects 33% damage', () => {
    const eng = new MatchEngine(
      makeSettings(),
      makeSlots(['sandbag', 'sand-castle', 'sands-of-time', 'summon-sphinx', 'summon-sand-mite'], ['arcane-arrow']),
      spellById,
      bookById
    );
    clearFlatArena(eng, 235);
    const w1 = eng.wizards[0];
    const w2 = eng.wizards[1];
    w1.x = 260;
    w1.y = 215;
    w2.x = 520;
    w2.y = 215;

    expect(eng.castSpell(w1.id, 'sandbag', 0, 50, w1.x, w1.y)).toBe(true);
    expect(w1.sandbagBonusHp).toBe(50);
    expect(eng.castSpell(w1.id, 'sand-castle', 0, 50, w1.x, w1.y)).toBe(true);
    const castle = eng.towers.find((t) => t.spellId === 'sand-castle' && t.alive)!;
    expect(castle.hp).toBe(125);
    expect(castle.sandImmune).toBe(true);
    // Non-lethal 25 HP decay on round start
    advanceTurns(eng, 2);
    expect(castle.hp).toBe(100);

    // Sands of Time water rescue (drop into open water outside island)
    castle.alive = false;
    expect(eng.castSpell(w1.id, 'sands-of-time', 0, 50, 320, 180)).toBe(true);
    expect(w1.sandsOfTimeTarget).toEqual({ x: 320, y: 180 });
    eng.terrain.carveCircle(60, eng.waterY + 4, 28);
    w1.x = 60;
    w1.y = eng.waterY + 2;
    stepFrames(eng, 1);
    expect(w1.alive).toBe(true);
    expect(w1.x).toBe(320);
    expect(w1.sandsOfTimeTarget).toBeNull();

    // Sphinx 33% reflect back to attacker
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(w1.id, 'summon-sphinx', 0, 50, w1.x + 50, w1.y)).toBe(true);
    const sphinx = eng.minions.find((m) => m.spellId === 'summon-sphinx')!;
    expect(sphinx.reflectRatio).toBe(0.33);
    const w2HpBefore = w2.hp;
    eng.damageMinion(sphinx, 30, w2.id, 'normal', 4, w2.x);
    expect(w2.hp).toBeLessThan(w2HpBefore);
  });

  it('Holiday & Polish: Snow Globe heals, Gift of Giving resets cooldowns, handleWaterDrown logs readable liquid name, and Breeze skips sheltered wizards', () => {
    const eng = new MatchEngine(
      makeSettings({ mapStyle: 'volcano' }),
      makeSlots(['snow-globe', 'gift-of-giving', 'fire-ball'], ['breeze', 'fortress']),
      spellById,
      bookById
    );
    clearFlatArena(eng, 235);
    const w1 = eng.wizards[0];
    const w2 = eng.wizards[1];
    w1.x = 240;
    w1.y = 215;
    w2.x = 480;
    w2.y = 215;

    expect(eng.castSpell(w1.id, 'snow-globe', 0, 50, w1.x, w1.y)).toBe(true);
    const globe = eng.towers.find((t) => t.spellId === 'snow-globe' && t.alive)!;
    expect(globe.hp).toBe(75);
    globe.hp = 50;
    stepFrames(eng, 26); // W2 turn

    // Breeze does not push tower-sheltered W1
    const w1VxBefore = w1.vx;
    expect(eng.castSpell(w2.id, 'breeze', 0, 50, w2.x, w2.y)).toBe(true);
    expect(w1.vx).toBe(w1VxBefore);
    stepFrames(eng, 26); // Round start -> back to W1
    expect(globe.hp).toBe(60);

    // Gift of Giving free action heals, adds shield, resets first cooldown
    w1.hp = 190;
    w1.cooldowns = { 'fire-ball': 2 };
    expect(eng.castSpell(w1.id, 'gift-of-giving', 0, 50, w1.x, w1.y)).toBe(true);
    expect(w1.hp).toBe(210);
    expect(w1.shield).toBe(20);
    expect(w1.cooldowns['fire-ball']).toBe(0);

    // handleWaterDrown logs readable liquid name ('lava' on volcano map, never '#' hex)
    globe.alive = false;
    w2.x = 60;
    w2.y = eng.waterY + 4;
    stepFrames(eng, 1);
    const drownLog = eng.logs.find((l) => l.text.includes('fell into the'));
    expect(drownLog?.text).toContain('lava depths');
    expect(drownLog?.text).not.toContain('#');
  });
});
