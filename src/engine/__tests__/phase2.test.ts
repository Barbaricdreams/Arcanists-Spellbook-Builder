import { describe, expect, it } from 'vitest';
import rawSpellsData from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { LobbyPlayerSlot, MatchSettings } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { MatchEngine } from '../matchEngine';
import { computeBotDecision } from '../botAI';
import {
  FIXED_DT,
  computeSpellOrigin,
  estimateTerrainNormal,
  reflectVelocity,
} from '../physics';
import {
  advanceCharge,
  beginLeftClick,
  cancelChargeOrTarget,
  createInitialAimState,
  releaseLeftClick,
} from '../aiming';

const spellsDb = rawSpellsData as SpellsDatabase;
const { spellById, bookById } = createLookupMaps(spellsDb);

function makeSettings(overrides: Partial<MatchSettings> = {}): MatchSettings {
  return {
    ...DEFAULT_MATCH_SETTINGS,
    seed: 133742,
    mapStyle: 'grassy-hills',
    armageddon: 'none',
    turnSeconds: 30,
    ...overrides,
  };
}

function makeSlots(p1Spells?: string[], p2Spells?: string[]): LobbyPlayerSlot[] {
  const defaultSpells = [
    'arcane-gate',
    'fire-ball',
    'water-ball',
    'fire-arrow',
    'arcane-arrow',
    'pebble-shot',
    'shock-bomb',
    'protection-shield',
    'stepping-stone',
    'little-devil',
    'blood-lust',
    'arcane-flash',
    'arcane-tower',
    'summon-imps',
    'flame-shield',
    'blink',
  ];
  return [
    buildDefaultSlot(0, 'human', p1Spells ?? defaultSpells, '', 'Tester1'),
    buildDefaultSlot(1, 'human', p2Spells ?? defaultSpells, '', 'Tester2'),
  ];
}

function stepSeconds(engine: MatchEngine, totalSeconds: number, dt: number): void {
  const count = Math.round(totalSeconds / dt);
  for (let i = 0; i < count; i++) {
    engine.stepAccumulated(dt);
  }
}

describe('Phase 2: Deterministic Physics, Aiming & Turn Loop', () => {
  it('runs bit-identically across 60 Hz, 144 Hz, and jittered frame deltas', () => {
    const settings = makeSettings({ seed: 98765 });
    const slots = makeSlots();

    const eng60 = new MatchEngine(settings, slots, spellById, bookById);
    const eng144 = new MatchEngine(settings, slots, spellById, bookById);
    const engJitter = new MatchEngine(settings, slots, spellById, bookById);

    // Settle for exactly 1.0 second
    stepSeconds(eng60, 1.0, 1 / 60);
    stepSeconds(eng144, 1.0, 1 / 144);
    const jitterPattern = [0.011, 0.023, 0.008, 0.019, 0.031, 0.008]; // sums to 0.100s
    for (let rep = 0; rep < 10; rep++) {
      for (const dt of jitterPattern) engJitter.stepAccumulated(dt);
    }

    for (const eng of [eng60, eng144, engJitter]) {
      const active = eng.getActiveWizard()!;
      eng.castSpell(active.id, 'fire-ball', -0.65, 78, active.x + 200, active.y - 100);
    }

    stepSeconds(eng60, 3.0, 1 / 60);
    stepSeconds(eng144, 3.0, 1 / 144);
    for (let rep = 0; rep < 30; rep++) {
      for (const dt of jitterPattern) engJitter.stepAccumulated(dt);
    }

    expect(eng144.wind).toBe(eng60.wind);
    expect(engJitter.wind).toBe(eng60.wind);
    expect(eng144.turnNumber).toBe(eng60.turnNumber);
    expect(eng144.wizards.map((w) => [w.x, w.y, w.hp])).toEqual(
      eng60.wizards.map((w) => [w.x, w.y, w.hp])
    );
    expect(engJitter.wizards.map((w) => [w.x, w.y, w.hp])).toEqual(
      eng60.wizards.map((w) => [w.x, w.y, w.hp])
    );
  });

  it('estimates surface normals and reflects bombs off angled/vertical walls', () => {
    const w = 40;
    const h = 40;
    const wallMask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 20; x < w; x++) {
        wallMask[y * w + x] = 1;
      }
    }

    const wallNormal = estimateTerrainNormal(wallMask, w, h, 20, 20, 3);
    expect(wallNormal.nx).toBeLessThan(-0.9);
    expect(Math.abs(wallNormal.ny)).toBeLessThan(0.1);

    const bounced = reflectVelocity(8, 2, wallNormal.nx, wallNormal.ny, 0.58, 0.78);
    expect(bounced.vx).toBeLessThan(0);
    expect(bounced.vy).toBeGreaterThan(0);
    expect(bounced.stuck).toBe(false);

    // 45-degree slope (solid where x + y >= 40)
    const slopeMask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x + y >= 40) slopeMask[y * w + x] = 1;
      }
    }
    const slopeNormal = estimateTerrainNormal(slopeMask, w, h, 20, 20, 3);
    expect(slopeNormal.nx).toBeLessThan(-0.5);
    expect(slopeNormal.ny).toBeLessThan(-0.5);
  });

  it('bounces Water Ball into 12 water droplets at the waterline', () => {
    const eng = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const w = eng.getActiveWizard()!;
    // Position wizard safely above open water with clear flight path to waterline
    w.x = 40;
    w.y = eng.waterY - 90;
    w.grounded = true;
    eng.terrain.carveCircle(110, eng.waterY - 70, 100);
    eng.terrain.carveCircle(210, eng.waterY - 50, 100);
    eng.terrain.addTerrainRect(40, eng.waterY - 76, 36, 12, '#695730');

    const ok = eng.castSpell(w.id, 'water-ball', 0.35, 45, 150, eng.waterY);
    expect(ok).toBe(true);

    let maxDroplets = 0;
    for (let i = 0; i < 120; i++) {
      eng.stepAccumulated(FIXED_DT);
      const drops = eng.projectiles.filter((p) => p.isWaterDroplet).length;
      if (drops > maxDroplets) maxDroplets = drops;
      if (maxDroplets === 12) break;
    }

    expect(maxDroplets).toBe(12);
  });

  it('implements 2-stage target marking and 3-stage turn curves for Arrows', () => {
    const aim = createInitialAimState('fire-arrow');
    expect(beginLeftClick(aim, 'projectile-arrow', 900, 300)).toBe('mark-arrow');
    expect(aim.arrowTargetX).toBe(900);
    expect(beginLeftClick(aim, 'projectile-arrow', 900, 300)).toBe('start-charge');
    advanceCharge(aim, 0.5);
    expect(aim.power).toBeGreaterThan(40);
    expect(cancelChargeOrTarget(aim, 'projectile-arrow')).toBe('cancelled-charge');
    expect(releaseLeftClick(aim).shouldFire).toBe(false);

    const engArcane = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const engFire = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);

    for (const eng of [engArcane, engFire]) {
      const w = eng.getActiveWizard()!;
      w.x = 500;
      w.y = 200;
      eng.terrain.addTerrainRect(500, 214, 60, 10, '#695730');
    }

    const wA = engArcane.getActiveWizard()!;
    const wF = engFire.getActiveWizard()!;
    // Fire almost straight up while target is far to the right so arrow must turn ~90 degrees
    engArcane.castSpell(wA.id, 'arcane-arrow', -Math.PI / 2, 75, 950, 200);
    engFire.castSpell(wF.id, 'fire-arrow', -Math.PI / 2, 75, 950, 200);

    expect(engArcane.projectiles[0].arrowStage).toBe('launch');
    expect(engArcane.projectiles[0].arrowTurnRadius).toBeLessThan(
      engFire.projectiles[0].arrowTurnRadius!
    );

    let arcaneLockFrame = -1;
    let fireLockFrame = -1;
    for (let f = 1; f <= 120; f++) {
      engArcane.stepAccumulated(FIXED_DT);
      engFire.stepAccumulated(FIXED_DT);
      if (arcaneLockFrame < 0 && engArcane.projectiles[0]?.arrowStage === 'lock') {
        arcaneLockFrame = f;
      }
      if (fireLockFrame < 0 && engFire.projectiles[0]?.arrowStage === 'lock') {
        fireLockFrame = f;
      }
    }

    expect(arcaneLockFrame).toBeGreaterThan(14);
    expect(fireLockFrame).toBeGreaterThan(arcaneLockFrame);
  });

  it('fires Bolt volleys sequentially and aborts on point-blank self-hit', () => {
    const eng = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const w = eng.getActiveWizard()!;
    w.x = 400;
    w.y = 220;
    eng.terrain.addTerrainRect(400, 234, 60, 10, '#695730');

    // Open air shot -> emits multiple bolts over time
    eng.castSpell(w.id, 'pebble-shot', -Math.PI / 4, 80, 600, 100);
    eng.stepAccumulated(FIXED_DT); // bolt 1
    expect(eng.projectiles.length).toBe(1);
    stepSeconds(eng, 0.25, FIXED_DT); // several more bolts spawned
    expect(eng.projectiles.length).toBeGreaterThan(2);

    // Point-blank wall shot -> aborts remaining volley
    const engSelf = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const ws = engSelf.getActiveWizard()!;
    ws.x = 400;
    ws.y = 220;
    engSelf.terrain.addTerrainRect(400, 234, 60, 10, '#695730');
    // Wall 22px in front of caster
    engSelf.terrain.addTerrainRect(422, 212, 10, 40, '#695730');

    engSelf.castSpell(ws.id, 'pebble-shot', 0, 100, 500, 212);
    stepSeconds(engSelf, 0.3, FIXED_DT);

    expect(engSelf.floatingTexts.some((ft) => ft.text === 'Volley Aborted!')).toBe(true);
    expect(engSelf.projectiles.length).toBe(0);
  });

  it('supports Alt-extend origin piercing past thin terrain walls', () => {
    const engNoAlt = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const engAlt = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);

    for (const eng of [engNoAlt, engAlt]) {
      const w = eng.getActiveWizard()!;
      w.x = 300;
      w.y = 220;
      eng.terrain.addTerrainRect(300, 234, 60, 10, '#695730');
      // 6px thin wall at x = 328..334 (between normal 18px spawn and 42px Alt-extend spawn)
      eng.terrain.addTerrainRect(331, 212, 6, 40, '#695730');
    }

    const w1 = engNoAlt.getActiveWizard()!;
    const w2 = engAlt.getActiveWizard()!;
    const originAlt = computeSpellOrigin(w2.x, w2.y, 0, true, (x, y) => engAlt.terrain.isSolid(x, y));
    expect(originAlt.extended).toBe(true);
    expect(originAlt.x).toBeGreaterThan(336);

    engNoAlt.castSpell(w1.id, 'fire-ball', 0, 80, 500, 212, { altExtend: false });
    engAlt.castSpell(w2.id, 'fire-ball', 0, 80, 500, 212, { altExtend: true });

    // After 3 frames, non-Alt has already detonated on the wall; Alt-extended flies past x=360
    for (let i = 0; i < 3; i++) {
      engNoAlt.stepAccumulated(FIXED_DT);
      engAlt.stepAccumulated(FIXED_DT);
    }

    expect(engNoAlt.projectiles.length).toBe(0);
    expect(engAlt.projectiles.length).toBe(1);
    expect(engAlt.projectiles[0].x).toBeGreaterThan(355);
  });

  it('implements High Jump, Long Jump, and overhead ceiling clamping', () => {
    const engHigh = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const engLong = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);

    for (const eng of [engHigh, engLong]) {
      const w = eng.getActiveWizard()!;
      w.x = 400;
      w.y = 300;
      w.facing = 1;
      w.grounded = true;
      eng.terrain.addTerrainRect(480, 314, 240, 10, '#695730');
    }

    const startY = 300;
    const startX = 400;
    engHigh.moveActiveWizard(0, 'high');
    engLong.moveActiveWizard(0, 'long');

    let minHighY = startY;
    let minLongY = startY;
    for (let i = 0; i < 45; i++) {
      engHigh.stepAccumulated(FIXED_DT);
      engLong.stepAccumulated(FIXED_DT);
      minHighY = Math.min(minHighY, engHigh.getActiveWizard()!.y);
      minLongY = Math.min(minLongY, engLong.getActiveWizard()!.y);
    }

    expect(startY - minHighY).toBeGreaterThan(startY - minLongY);
    expect(engLong.getActiveWizard()!.x - startX).toBeGreaterThan(
      engHigh.getActiveWizard()!.x - startX
    );

    // Ceiling clamp test: low ceiling 11px above head prevents walking into overhang
    const engCeil = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const wc = engCeil.getActiveWizard()!;
    wc.x = 400;
    wc.y = 300;
    wc.grounded = true;
    engCeil.terrain.addTerrainRect(420, 314, 120, 10, '#695730');
    engCeil.terrain.addTerrainRect(416, 286, 30, 10, '#695730'); // blocks y - 11 starting at x = 399
    const beforeX = wc.x;
    engCeil.moveActiveWizard(1, 'none');
    expect(wc.x).toBe(beforeX);
  });

  it('enforces Zero Shield, No Movement, Free Actions, Countdown, Delay, Wind Toggle, and Turn 60 Draw', () => {
    // 1. Zero Shield blocks offensive spells on Turn 1, allows on Turn 2, bot AI handles gracefully
    const engZS = new MatchEngine(
      makeSettings({ zeroShield: true, windEnabled: false }),
      makeSlots(['arcane-gate', 'fire-ball'], ['arcane-gate', 'fire-ball']),
      spellById,
      bookById
    );
    expect(engZS.wind).toBe(0);
    const wz1 = engZS.getActiveWizard()!;
    expect(wz1.shield).toBe(0);
    expect(engZS.canWizardCastSpell(wz1, 'fire-ball').ok).toBe(false);
    expect(engZS.canWizardCastSpell(wz1, 'arcane-gate').ok).toBe(true);

    // Bot with only fire-ball (temporarily filter) returns 'pass' cleanly
    const engBotZS = new MatchEngine(
      makeSettings({ zeroShield: true }),
      makeSlots(['fire-ball'], ['fire-ball']),
      spellById,
      bookById
    );
    const botDecision = computeBotDecision(engBotZS, engBotZS.getActiveWizard()!);
    expect(botDecision.action).toBe('pass');

    // Advance past both wizards' Turn 1 -> Turn 2 unlocks offensive spells
    engZS.endTurn();
    stepSeconds(engZS, 0.5, FIXED_DT);
    engZS.endTurn();
    stepSeconds(engZS, 0.5, FIXED_DT);
    expect(engZS.turnNumber).toBe(2);
    expect(engZS.wind).toBe(0);
    expect(engZS.canWizardCastSpell(engZS.getActiveWizard()!, 'fire-ball').ok).toBe(true);

    // 2. No Movement allows Turn 1 walking, locks Turn 2 walking
    const engNM = new MatchEngine(makeSettings({ noMovement: true }), makeSlots(), spellById, bookById);
    const wnm = engNM.getActiveWizard()!;
    wnm.x = 400;
    wnm.y = 300;
    wnm.grounded = true;
    engNM.terrain.addTerrainRect(400, 314, 120, 10, '#695730');
    engNM.moveActiveWizard(1, 'none');
    expect(wnm.x).toBeGreaterThan(400);

    engNM.endTurn();
    stepSeconds(engNM, 0.5, FIXED_DT);
    engNM.endTurn();
    stepSeconds(engNM, 0.5, FIXED_DT);
    expect(engNM.turnNumber).toBe(2);
    const t2Wiz = engNM.getActiveWizard()!;
    const t2X = t2Wiz.x;
    engNM.moveActiveWizard(1, 'none');
    expect(t2Wiz.x).toBe(t2X);

    // 3. Free Action spells do not end turn
    const engFree = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const wf = engFree.getActiveWizard()!;
    expect(engFree.castSpell(wf.id, 'stepping-stone', 0, 50, wf.x + 50, wf.y)).toBe(true);
    expect(engFree.phase).toBe('aiming');
    expect(engFree.getActiveWizard()!.id).toBe(wf.id);

    // 4. Turn Delay + Countdown Bank
    const engClock = new MatchEngine(
      makeSettings({ turnSeconds: 2, turnDelaySeconds: 2, countdownSeconds: 5 }),
      makeSlots(),
      spellById,
      bookById
    );
    const wc = engClock.getActiveWizard()!;
    // During 2s delay, casting is blocked
    expect(engClock.castSpell(wc.id, 'stepping-stone', 0, 50, wc.x, wc.y)).toBe(false);
    stepSeconds(engClock, 2.05, FIXED_DT);
    expect(engClock.turnDelayRemaining).toBe(0);
    // Drain 2s base timer + 1s of countdown bank
    stepSeconds(engClock, 3.0, FIXED_DT);
    expect(engClock.turnTimerSeconds).toBe(0);
    expect(engClock.usingCountdownBank).toBe(true);
    expect(wc.countdownBankSeconds).toBeLessThan(5);
    expect(engClock.phase).toBe('aiming');

    // 5. Turn 60 Hard Draw
    const engDraw = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    engDraw.turnNumber = 60;
    engDraw.activeWizardIndex = 1;
    engDraw.endTurn();
    stepSeconds(engDraw, 0.5, FIXED_DT);
    expect(engDraw.phase).toBe('finished');
    expect(engDraw.winnerLabel).toContain('60-Turn');
  });
});
