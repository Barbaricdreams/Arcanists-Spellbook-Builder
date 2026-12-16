import { describe, expect, it } from 'vitest';
import rawSpellsData from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { LobbyPlayerSlot, MatchSettings } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { MatchEngine } from '../matchEngine';
import { FIXED_DT } from '../physics';
import { applySanctuaryPurge, applyWaterCleanseAndShieldStrip } from '../damageMatrix';

const spellsDb = rawSpellsData as SpellsDatabase;
const { spellById, bookById } = createLookupMaps(spellsDb);
const allSpells = spellsDb.books.flatMap((b) => b.spells);

function makeSettings(overrides: Partial<MatchSettings> = {}): MatchSettings {
  return {
    ...DEFAULT_MATCH_SETTINGS,
    shufflePlayers: false,
    seed: 555111,
    mapStyle: 'grassy-hills',
    armageddon: 'none',
    turnSeconds: 45,
    windEnabled: false,
    sandbox: true,
    ...overrides,
  };
}

function makeSlots(p1Spells: string[], p2Spells: string[]): LobbyPlayerSlot[] {
  return [
    buildDefaultSlot(0, 'human', p1Spells, '', 'Mage1'),
    buildDefaultSlot(1, 'human', p2Spells, '', 'Mage2'),
  ];
}

function stepFrames(eng: MatchEngine, frames: number): void {
  for (let i = 0; i < frames; i++) {
    eng.stepAccumulated(FIXED_DT);
  }
}

describe('Phase 4: Complete 17 Books, 230 Spells & Elemental Damage Matrix', () => {
  it('executes every single spell in spellsData.json (230/230) cleanly without errors', () => {
    expect(allSpells.length).toBe(230);

    for (const spell of allSpells) {
      const eng = new MatchEngine(
        makeSettings({ mapWidthPct: 60, mapHeightPct: 75 }),
        makeSlots([spell.id], ['arcane-gate']),
        spellById,
        bookById
      );
      const w1 = eng.wizards[0];
      const w2 = eng.wizards[1];
      w1.x = 240;
      w1.y = 220;
      w1.hp = 250;
      w2.x = 520;
      w2.y = 220;
      eng.terrain.carveCircle(w1.x, w1.y - 4, 26);
      eng.terrain.carveCircle(w2.x, w2.y - 4, 26);
      eng.terrain.addTerrainRect(240, 234, 120, 12, '#695730');
      eng.terrain.addTerrainRect(520, 234, 120, 12, '#695730');

      const ok = eng.castSpell(w1.id, spell.id, -0.35, 72, w2.x, w2.y);
      expect(ok, `Spell failed to cast: ${spell.id}`).toBe(true);
      expect(w1.spellsCast).toBe(1);

      stepFrames(eng, 35);
      for (let i = 35; i < 1000 && eng.phase !== 'aiming' && eng.phase !== 'finished'; i++) {
        eng.stepAccumulated(FIXED_DT);
      }
      expect(['aiming', 'finished'], `Stuck after casting ${spell.id}`).toContain(eng.phase);
      if (eng.phase !== 'finished') expect(eng.projectiles, spell.id).toHaveLength(0);
      for (const wiz of eng.wizards) {
        expect(Number.isFinite(wiz.x)).toBe(true);
        expect(Number.isFinite(wiz.y)).toBe(true);
        expect(Number.isFinite(wiz.hp)).toBe(true);
      }
    }
  });

  it('enforces the 8-type Elemental Matrix, Soul Jar Light block, Seahorse, Blood cleanse & Sanctuary', () => {
    // 1. Arcane self-immunity
    const engArc = new MatchEngine(
      makeSettings(),
      makeSlots(['arcane-flash'], ['arcane-gate']),
      spellById,
      bookById
    );
    const wa = engArc.wizards[0];
    const hpBeforeArc = wa.hp;
    engArc.castSpell(wa.id, 'arcane-flash', 0, 50, wa.x, wa.y);
    expect(wa.hp).toBe(hpBeforeArc);

    // 2. Sphere of Healing (+25 Living / 50 Lich) & Thanksgiving Dinner (+50 Living / 100 Lich)
    const engLight = new MatchEngine(
      makeSettings(),
      makeSlots(['sphere-of-healing', 'thanksgiving-dinner'], ['lichdom']),
      spellById,
      bookById
    );
    const wl1 = engLight.wizards[0];
    const wl2 = engLight.wizards[1];
    wl1.x = 300;
    wl1.y = 240;
    wl1.hp = 150;
    wl2.x = 500;
    wl2.y = 240;
    wl2.lichForm = true;
    engLight.terrain.addTerrainRect(300, 254, 100, 12, '#695730');
    engLight.terrain.addTerrainRect(500, 254, 100, 12, '#695730');

    engLight.castSpell(wl1.id, 'sphere-of-healing', 0, 50, wl1.x, wl1.y);
    expect(wl1.hp).toBe(175);
    stepFrames(engLight, 30);
    engLight.endTurn();
    stepFrames(engLight, 30);

    engLight.castSpell(wl1.id, 'sphere-of-healing', 0, 50, wl2.x, wl2.y);
    expect(wl2.hp).toBe(150); // 50 * 2 (Lich Light weakness) = 100 dmg!
    stepFrames(engLight, 30);
    engLight.endTurn();
    stepFrames(engLight, 30);

    wl1.hp = 150;
    engLight.castSpell(wl1.id, 'thanksgiving-dinner', 0, 50, wl1.x, wl1.y);
    expect(wl1.hp).toBe(200);
    stepFrames(engLight, 30);
    engLight.endTurn();
    stepFrames(engLight, 30);

    engLight.castSpell(wl1.id, 'thanksgiving-dinner', 0, 50, wl2.x, wl2.y);
    expect(wl2.alive).toBe(false); // 100 * 2 vs Lich

    // 3. Light kill blocks Lv 5 Soul Jar; Flame kill triggers Soul Jar
    const engJar = new MatchEngine(makeSettings(), makeSlots(['arcane-gate'], ['arcane-gate']), spellById, bookById);
    const wj = engJar.wizards[1];
    wj.familiarBookId = 'underdark';
    wj.familiarLevel = 5;
    wj.soulJarX = 500;
    wj.soulJarY = 220;
    wj.soulJarUsed = false;
    wj.hp = 20;
    engJar.damageWizard(wj, 50, 'attacker', 'flame', true);
    expect(wj.alive).toBe(true);
    expect(wj.hp).toBe(100);
    expect(wj.soulJarUsed).toBe(true);

    wj.soulJarUsed = false;
    wj.hp = 20;
    engJar.damageWizard(wj, 50, 'attacker', 'light', true);
    expect(wj.alive).toBe(false);

    // 4. Lv 5 Seahorse blocks fresh water (water-ball / deluge) but NOT salt water (oceans-fury)
    const engSea = new MatchEngine(makeSettings(), makeSlots(['arcane-gate'], ['arcane-gate']), spellById, bookById);
    const ws = engSea.wizards[1];
    ws.familiarBookId = 'seas';
    ws.familiarLevel = 5;
    const wsHp = ws.hp;
    engSea.damageWizard(ws, 40, 'attacker', 'water', false, 'water-ball', true);
    expect(ws.hp).toBe(wsHp);
    engSea.damageWizard(ws, 40, 'attacker', 'normal', false, 'oceans-fury', false);
    expect(ws.hp).toBe(wsHp - 40);

    // 5. Blood Bleed + Water Cleanse + Static Shield survival + Sanctuary Purge rules
    const wStatus = engSea.wizards[0];
    wStatus.shield = 50;
    wStatus.staticShieldTurns = 3;
    wStatus.lichForm = true;
    wStatus.shiningPowerActive = true;
    wStatus.energiserTurns = 4;
    engSea.damageWizard(wStatus, 10, 'attacker', 'blood', true, 'flesh-wound');
    expect(wStatus.bleedTurns).toBeGreaterThan(0);

    const cleanse = applyWaterCleanseAndShieldStrip(wStatus);
    expect(cleanse.cleansedBleed).toBe(true);
    expect(wStatus.bleedTurns).toBe(0);
    expect(wStatus.shield).toBe(0);
    expect(wStatus.staticShieldTurns).toBe(3); // Static Shield survives water!

    applySanctuaryPurge(wStatus);
    expect(wStatus.staticShieldTurns).toBe(0);
    expect(wStatus.lichForm).toBe(true);
    expect(wStatus.shiningPowerActive).toBe(true);
    expect(wStatus.energiserTurns).toBe(4);
  });

  it('implements Static Shield freeze, Redo full restore, Vine Bridge, Portals, Black Hole, and Sand Trap', () => {
    // 1. Static Shield freezes incoming enemy Fire Ball mid-air
    const engStatic = new MatchEngine(
      makeSettings(),
      makeSlots(['static-shield'], ['fire-ball']),
      spellById,
      bookById
    );
    const w1 = engStatic.wizards[0];
    const w2 = engStatic.wizards[1];
    w1.x = 300;
    w1.y = 260;
    w2.x = 460;
    w2.y = 260;
    engStatic.terrain.addTerrainRect(300, 274, 100, 12, '#695730');
    engStatic.terrain.addTerrainRect(460, 274, 100, 12, '#695730');

    expect(engStatic.castSpell(w1.id, 'static-shield', 0, 50, w1.x, w1.y)).toBe(true);
    stepFrames(engStatic, 30);
    engStatic.castSpell(w2.id, 'fire-ball', Math.PI, 80, w1.x, w1.y);
    stepFrames(engStatic, 20);
    expect(engStatic.projectiles.some((p) => p.frozenByStaticShield)).toBe(true);

    // 2. Redo restores carved terrain craters and unit HP from previous turn
    const engRedo = new MatchEngine(
      makeSettings(),
      makeSlots(['fire-ball', 'redo'], ['arcane-gate']),
      spellById,
      bookById
    );
    const wr1 = engRedo.wizards[0];
    const wr2 = engRedo.wizards[1];
    wr1.x = 300;
    wr1.y = 250;
    wr2.x = 500;
    wr2.y = 250;
    engRedo.terrain.addTerrainRect(300, 264, 100, 12, '#695730');
    engRedo.terrain.addTerrainRect(500, 264, 140, 24, '#695730');
    engRedo.endTurn();
    stepFrames(engRedo, 30);
    engRedo.endTurn();
    stepFrames(engRedo, 30);

    // Carve a crater on wr2's platform and verify solidMask changed
    const checkX = 500;
    const checkY = 264;
    expect(engRedo.terrain.isSolid(checkX, checkY)).toBe(true);
    engRedo.applyExplosion(checkX, checkY, 36, 40, 0, wr1.id, 'flame', false);
    expect(engRedo.terrain.isSolid(checkX, checkY)).toBe(false);
    expect(wr2.hp).toBeLessThan(250);

    // Cast Redo -> restores crater & HP!
    expect(engRedo.castSpell(wr1.id, 'redo', 0, 50, wr1.x, wr1.y)).toBe(true);
    expect(engRedo.terrain.isSolid(checkX, checkY)).toBe(true);
    expect(engRedo.wizards[1].hp).toBe(250);

    // 3. Vine Bridge draws walkable terrain between two points as a free action
    const engVine = new MatchEngine(
      makeSettings(),
      makeSlots(['vine-bridge'], ['arcane-gate']),
      spellById,
      bookById
    );
    const wv = engVine.wizards[0];
    wv.x = 300;
    wv.y = 200;
    engVine.terrain.carveCircle(360, 210, 80);
    expect(engVine.terrain.isSolid(360, 210)).toBe(false);
    expect(engVine.castSpell(wv.id, 'vine-bridge', 0, 50, 420, 210)).toBe(true);
    expect(engVine.terrain.isSolid(360, 210)).toBe(true);
    expect(engVine.phase).toBe('aiming');

    // 4. Arcane Portal / Wormhole teleports flying projectiles between linked portals
    const engPortal = new MatchEngine(
      makeSettings(),
      makeSlots(['arcane-portal', 'fire-ball'], ['arcane-gate']),
      spellById,
      bookById
    );
    const wp = engPortal.wizards[0];
    wp.x = 260;
    wp.y = 220;
    engPortal.terrain.addTerrainRect(260, 234, 100, 12, '#695730');
    engPortal.castSpell(wp.id, 'arcane-portal', 0, 50, 340, 210);
    stepFrames(engPortal, 30);
    engPortal.endTurn();
    stepFrames(engPortal, 30);
    engPortal.castSpell(wp.id, 'arcane-portal', 0, 50, 900, 210);
    stepFrames(engPortal, 30);
    engPortal.endTurn();
    stepFrames(engPortal, 30);

    engPortal.castSpell(wp.id, 'fire-ball', 0, 75, 340, 210);
    stepFrames(engPortal, 8);
    expect(engPortal.projectiles[0].x).toBeGreaterThan(850);

    // 5. Black Hole bends passing projectile trajectory mid-flight
    const engBH = new MatchEngine(
      makeSettings(),
      makeSlots(['black-hole', 'fire-ball'], ['arcane-gate']),
      spellById,
      bookById
    );
    const wbh = engBH.wizards[0];
    wbh.x = 260;
    wbh.y = 260;
    engBH.terrain.addTerrainRect(260, 274, 100, 12, '#695730');
    engBH.castSpell(wbh.id, 'black-hole', 0, 50, 340, 210);
    stepFrames(engBH, 30);
    engBH.endTurn();
    stepFrames(engBH, 30);
    engBH.castSpell(wbh.id, 'fire-ball', 0, 80, 500, 250);
    const vyBefore = engBH.projectiles[0].vy;
    stepFrames(engBH, 8);
    // Black Hole above the flight path at (340, 210) bends vy upward (negative)
    expect(engBH.projectiles[0].vy).toBeLessThan(vyBefore);

    // 6. Sand Trap is invisible to enemies and deals 15 dmg + ends enemy turn on contact
    const engTrap = new MatchEngine(
      makeSettings(),
      makeSlots(['sand-trap'], ['arcane-gate']),
      spellById,
      bookById
    );
    const wt1 = engTrap.wizards[0];
    const wt2 = engTrap.wizards[1];
    wt2.x = 500;
    wt2.y = 240;
    engTrap.terrain.addTerrainRect(500, 254, 140, 12, '#695730');
    engTrap.castSpell(wt1.id, 'sand-trap', 0, 50, 560, 240);
    expect(engTrap.traps[0].invisibleToEnemies).toBe(true);
    stepFrames(engTrap, 30); // now wt2's turn
    expect(engTrap.getActiveWizard()!.id).toBe(wt2.id);
    const wt2Hp = wt2.hp;
    wt2.x = 560;
    wt2.y = 240;
    stepFrames(engTrap, 2);
    expect(wt2.hp).toBe(wt2Hp - 15);
    expect(engTrap.phase).toBe('turn-transition');
  });
});
