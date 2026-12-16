import { describe, expect, it } from 'vitest';
import rawSpellsData from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { LobbyPlayerSlot, MatchSettings } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { MatchEngine } from '../matchEngine';
import { beginLeftClick, createInitialAimState } from '../aiming';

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
    'pebble-shot',
    'blink',
    'rock-slab',
  ];
  const s1 = buildDefaultSlot(0, 'human', p1Spells ?? [...defaultSpells], '', 'Archmage');
  const s2 = buildDefaultSlot(1, 'human', p2Spells ?? [...defaultSpells], '', 'Opponent');
  return [s1, s2];
}

describe('Phase 8: Authentic Arcanists Controls, Aiming & Targeted Restrictions', () => {
  it('fires Bolt spells immediately without entering a power-charge hold state', () => {
    const aim = createInitialAimState('pebble-shot');
    expect(beginLeftClick(aim, 'projectile-bolt', 720, 240)).toBe('cast-instant');
    expect(aim.isCharging).toBe(false);

    // Balls and bombs still require charging power
    expect(beginLeftClick(aim, 'projectile-ball', 720, 240)).toBe('start-charge');
    expect(aim.isCharging).toBe(true);
  });

  it('blocks Arcane Gate into solid terrain and underwater, and allows open air above water', () => {
    const eng = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const w = eng.getActiveWizard()!;
    w.x = 300;
    w.y = 200;
    eng.terrain.addTerrainRect(300, 214, 80, 14, '#695730');
    eng.terrain.addTerrainRect(620, 260, 60, 60, '#695730');

    // Blocked by solid terrain
    const solidCheck = eng.validateTargetedCast(w, 'arcane-gate', 620, 260);
    expect(solidCheck.ok).toBe(false);
    expect(solidCheck.reason).toBe('Blocked by Terrain');
    expect(eng.castSpell(w.id, 'arcane-gate', 0, 50, 620, 260)).toBe(false);

    // Blocked underwater
    const waterCheck = eng.validateTargetedCast(w, 'arcane-gate', 620, eng.waterY + 12);
    expect(waterCheck.ok).toBe(false);
    expect(waterCheck.reason).toBe('Cannot Gate Into Water');
    expect(eng.castSpell(w.id, 'arcane-gate', 0, 50, 620, eng.waterY + 12)).toBe(false);

    // Allowed in open air anywhere (global range)
    const airCheck = eng.validateTargetedCast(w, 'arcane-gate', 1200, 180);
    expect(airCheck.ok).toBe(true);
    expect(airCheck.maxRange).toBe(Infinity);
    expect(eng.castSpell(w.id, 'arcane-gate', 0, 50, 1200, 180)).toBe(true);
    expect(w.x).toBe(1200);
    expect(w.y).toBe(180);
  });

  it('enforces finite maxRange on short-range targeted spells while keeping Arcane Gate global', () => {
    const eng = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const w = eng.getActiveWizard()!;
    w.x = 240;
    w.y = 200;

    // Blink / Rock Slab have 360px range -> fail at 700px, succeed at 260px
    const blinkFar = eng.validateTargetedCast(w, 'blink', 940, 200);
    expect(blinkFar.ok).toBe(false);
    expect(blinkFar.reason).toBe('Out of Range');
    expect(blinkFar.maxRange).toBe(360);

    const slabFar = eng.validateTargetedCast(w, 'rock-slab', 940, 200);
    expect(slabFar.ok).toBe(false);
    expect(slabFar.reason).toBe('Out of Range');

    const slabNear = eng.validateTargetedCast(w, 'rock-slab', 500, 200);
    expect(slabNear.ok).toBe(true);

    // Underwater Rock Slab blocked (within 360px range)
    w.y = eng.waterY - 120;
    const slabWater = eng.validateTargetedCast(w, 'rock-slab', 300, eng.waterY + 4);
    expect(slabWater.ok).toBe(false);
    expect(slabWater.reason).toBe('Cannot Build Underwater');
  });

  it('flips wizard facing in place via flipActiveFacing and replays via FLIP_FACING packet', () => {
    const eng1 = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);
    const eng2 = new MatchEngine(makeSettings(), makeSlots(), spellById, bookById);

    const w1 = eng1.getActiveWizard()!;
    const startX = w1.x;
    const startY = w1.y;
    const startFacing = w1.facing;

    expect(eng1.flipActiveFacing()).toBe(true);
    expect(w1.facing).toBe(startFacing === 1 ? -1 : 1);
    expect(w1.x).toBe(startX);
    expect(w1.y).toBe(startY);

    eng2.applyTurnActionPacket({ type: 'FLIP_FACING', wizardId: eng2.getActiveWizard()!.id });
    expect(eng2.getActiveWizard()!.facing).toBe(w1.facing);
  });
});
