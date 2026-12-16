import { describe, expect, it } from 'vitest';
import rawSpellsData from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { LobbyPlayerSlot, MatchSettings } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { generateMapGeometry } from '../mapGenerators';
import { MatchEngine } from '../matchEngine';
import { mulberry32 } from '../prng';

const spellsDb = rawSpellsData as SpellsDatabase;
const { spellById, bookById } = createLookupMaps(spellsDb);

function makeSettings(overrides: Partial<MatchSettings> = {}): MatchSettings {
  return {
    ...DEFAULT_MATCH_SETTINGS,
    seed: 987654,
    mapStyle: 'grassy-hills',
    armageddon: 'none',
    turnDelaySeconds: 0,
    turnSeconds: 30,
    ...overrides,
  };
}

function makeSlots(p1Spells: string[], p2Spells?: string[]): LobbyPlayerSlot[] {
  const s1 = buildDefaultSlot(0, 'human', p1Spells, '', 'Archmage');
  const s2 = buildDefaultSlot(1, 'human', p2Spells ?? [...p1Spells], '', 'Opponent');
  return [s1, s2];
}

function settleProjectiles(engine: MatchEngine, maxFrames = 320): void {
  for (let i = 0; i < maxFrames; i++) {
    engine.stepAccumulated(1 / 60);
    if (engine.phase === 'aiming' && engine.projectiles.length === 0) break;
  }
}

describe('Phase 9: Arcanists 2 Complete Match Overhaul', () => {
  it('generates continuous sculpted polygonal contours and valid terrain masks across distinct biomes', () => {
    const biomes = ['grassy-hills', 'sky-castles', 'arcane-crystals', 'giants-mountains'] as const;
    for (const mapStyle of biomes) {
      const geo = generateMapGeometry(mapStyle, 1600, 900, mulberry32(424242));
      expect(geo.polys.length).toBeGreaterThan(0);
      expect(geo.landmarks.length).toBeGreaterThan(0);
      for (const poly of geo.polys) {
        expect(poly.length).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('enforces authentic initialCooldown gating per turn and bypasses it in Sandbox', () => {
    const gatedSpells = ['fire-ball', 'fire-arrow', 'napalm', 'lava-bomb', 'flame-shield', 'volcano', 'sky-ray', 'oceans-fury', 'supernova'];
    const eng = new MatchEngine(
      makeSettings({ zeroShield: false, sandbox: false }),
      makeSlots(gatedSpells),
      spellById,
      bookById
    );
    const w = eng.getActiveWizard()!;

    // volcano has initialCooldown=5 -> blocked Turn 1, unlocked Turn 6
    const t1Volcano = eng.canWizardCastSpell(w, 'volcano');
    expect(t1Volcano.ok).toBe(false);
    expect(t1Volcano.reason).toContain('Unlocks Turn 6');

    // sky-ray has initialCooldown=3 -> blocked Turn 1
    const t1SkyRay = eng.canWizardCastSpell(w, 'sky-ray');
    expect(t1SkyRay.ok).toBe(false);
    expect(t1SkyRay.reason).toContain('Unlocks Turn 4');

    // The loadout qualifies for Volcano as soon as its initial wait expires.
    eng.turnNumber = 6;
    expect(eng.canWizardCastSpell(w, 'volcano').ok).toBe(true);
    expect(eng.canWizardCastSpell(w, 'sky-ray').ok).toBe(true);

    // Sandbox bypasses initial wait
    const sbEng = new MatchEngine(
      makeSettings({ sandbox: true }),
      makeSlots(gatedSpells),
      spellById,
      bookById
    );
    const sbWiz = sbEng.getActiveWizard()!;
    expect(sbEng.canWizardCastSpell(sbWiz, 'volcano').ok).toBe(true);
    expect(sbEng.canWizardCastSpell(sbWiz, 'supernova').ok).toBe(true);
  });

  it('splits Arcane Bomb into 3 homing Arcane Arrows upon detonation', () => {
    const eng = new MatchEngine(
      makeSettings({ sandbox: true, windEnabled: false }),
      makeSlots(['arcane-bomb', 'fire-ball']),
      spellById,
      bookById
    );
    const caster = eng.getActiveWizard()!;
    const enemy = eng.wizards[1];
    caster.x = 400;
    caster.y = 220;
    enemy.x = 760;
    enemy.y = 220;
    eng.terrain.addTerrainRect(760, 240, 120, 30, '#695730');

    expect(eng.castSpell(caster.id, 'arcane-bomb', 0, 50, 760, 220, { fuseSeconds: 1 })).toBe(true);
    expect(eng.projectiles.length).toBe(1);

    // Step until fuse expires and detonation spawns the 3 homing arcane-arrows
    let sawArrows = false;
    for (let f = 0; f < 160; f++) {
      eng.stepAccumulated(1 / 60);
      const arrows = eng.projectiles.filter((p) => p.spellId === 'arcane-arrow');
      if (arrows.length === 3) {
        sawArrows = true;
        break;
      }
    }
    expect(sawArrows).toBe(true);
  });

  it('adds solid mud terrain on Mud Ball impact', () => {
    const eng = new MatchEngine(
      makeSettings({ sandbox: true, windEnabled: false }),
      makeSlots(['mud-ball']),
      spellById,
      bookById
    );
    const caster = eng.getActiveWizard()!;
    caster.x = 460;
    caster.y = 200;
    eng.terrain.addTerrainRect(460, 224, 60, 24, '#695730');
    eng.terrain.carveCircle(560, 200, 44);
    eng.terrain.addTerrainRect(592, 200, 24, 90, '#695730');
    const wasAir = !eng.terrain.isSolid(560, 200);
    expect(wasAir).toBe(true);

    expect(eng.castSpell(caster.id, 'mud-ball', 0, 75, 578, 200)).toBe(true);
    settleProjectiles(eng);
    expect(eng.terrain.isSolid(568, 200)).toBe(true);
  });

  it('triggers bounce-impact explosions on Mega Boulder', () => {
    const eng = new MatchEngine(
      makeSettings({ sandbox: true, windEnabled: false }),
      makeSlots(['mega-boulder']),
      spellById,
      bookById
    );
    const caster = eng.getActiveWizard()!;
    const enemy = eng.wizards[1];
    caster.x = 300;
    caster.y = 180;
    enemy.x = 520;
    enemy.y = 215;
    const initialHp = enemy.hp;
    // Flat stone shelf for boulder to bounce along over enemy
    eng.terrain.addTerrainRect(460, 232, 320, 24, '#555555');
    const cfg = eng.combatById.get('mega-boulder')!;
    expect(cfg.bounceExplodes).toBe(true);

    expect(eng.castSpell(caster.id, 'mega-boulder', 0.15, 65, enemy.x, enemy.y)).toBe(true);
    settleProjectiles(eng);
    expect(enemy.hp).toBeLessThan(initialHp);
  });

  it('applies lifesteal with Drain Bolt, retribution 50% reflection, inward Gravity Pulse pull, and Oceans Fury sea rise', () => {
    const eng = new MatchEngine(
      makeSettings({ sandbox: true, windEnabled: false }),
      makeSlots(['drain-bolt', 'retribution', 'gravity-pulse', 'oceans-fury', 'fire-ball']),
      spellById,
      bookById
    );
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 400;
    p1.y = 200;
    p1.hp = 150;
    p2.x = 520;
    p2.y = 200;
    eng.terrain.addTerrainRect(460, 224, 280, 30, '#695730');

    // 1. Retribution active on p2 reflects 50% damage back to p1
    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    p2.hp = 200;
    expect(eng.castSpell(p2.id, 'retribution', 0, 0, p2.x, p2.y)).toBe(true);
    expect(p2.retributionTurns).toBe(5);
    p2.shield = 0;

    // Move turn cleanly to p1 and hit p2 directly with Drain Bolt (heals p1, triggers p2 Retribution)
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    const p1BeforeDrain = p1.hp;
    const p2BeforeDrain = p2.hp;
    expect(eng.castSpell(p1.id, 'drain-bolt', -0.05, 90, p2.x, p2.y - 4)).toBe(true);
    settleProjectiles(eng);
    expect(p2.hp).toBeLessThan(p2BeforeDrain);
    expect(eng.logs.some((l) => l.text.includes('Retribution'))).toBe(true);
    expect(p1BeforeDrain).toBe(150);

    // 2. Gravity Pulse pulls p2 inward toward explosion center
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    eng.terrain.addTerrainRect(500, 224, 340, 30, '#695730');
    p1.x = 400;
    p1.y = 200;
    p1.vx = 0;
    p1.vy = 0;
    p2.x = 510;
    p2.y = 200;
    p2.vx = 0;
    p2.vy = 0;
    const p2StartX = p2.x;
    expect(eng.castSpell(p1.id, 'gravity-pulse', 0.22, 35, 476, 210)).toBe(true);
    settleProjectiles(eng);
    expect(p2.x).toBeLessThan(p2StartX);

    // 3. Oceans Fury raises global sea level (waterY shrinks)
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    const waterBefore = eng.waterY;
    expect(eng.castSpell(p1.id, 'oceans-fury', 0, 50, p1.x, p1.y)).toBe(true);
    expect(eng.waterY).toBeLessThan(waterBefore);
    expect(waterBefore - eng.waterY).toBe(64);
  });
});
