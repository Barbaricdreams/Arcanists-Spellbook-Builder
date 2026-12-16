import { describe, expect, it } from 'vitest';
import rawSpellsData from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { ArmageddonType, MapStyleId, MatchSettings } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { CURATED_PRESETS } from '../../utils/storage';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { TerrainEngine } from '../terrain';
import { MatchEngine } from '../matchEngine';
import { DEFAULT_WIZARD_OUTFIT, loadSavedOutfit, randomizeOutfit } from '../../utils/outfitRenderer';
import { DEFAULT_USER_SETTINGS, loadUserSettings } from '../../utils/settingsStorage';
import { soundEngine } from '../../audio/soundEngine';

const spellsDb = rawSpellsData as SpellsDatabase;
const { spellById, bookById } = createLookupMaps(spellsDb);

const ALL_21_MAPS: MapStyleId[] = [
  'grassy-hills',
  'giants-mountains',
  'elven-isles',
  'goblin-caves',
  'murky-swamp',
  'graveyard',
  'sky-castles',
  'mos-le-harmless',
  'arcane-crystals',
  'snowy-hills',
  'ocean-floor',
  'dark-fortress',
  'wasteland',
  'space-nexus',
  'kharazi-jungle',
  'alien-world',
  'ghostly-halls',
  'volcano',
  'snowy-peaks',
  'desert-sands',
  'cosmos-void',
];

function createTestSettings(overrides: Partial<MatchSettings> = {}): MatchSettings {
  return {
    ...DEFAULT_MATCH_SETTINGS,
    seed: 12345,
    mapStyle: 'grassy-hills',
    armageddon: 'none',
    turnDelaySeconds: 0,
    ...overrides,
  };
}

function advanceTurns(engine: MatchEngine, count: number): void {
  for (let i = 0; i < count; i++) {
    engine.endTurn();
    // A strike may knock a wizard into the air. Wait for landing or water recovery.
    for (let f = 0; f < 80 && engine.phase === 'turn-transition'; f++) engine.stepAccumulated(0.05);
    expect(engine.phase).not.toBe('turn-transition');
  }
}

describe('Phase 5: 17-Map Suite, Converging Armageddons, Outfits & Web Audio', () => {
  it('generates valid non-empty terrain and in-bounds spawns for all 17 canonical maps + aliases', () => {
    for (const mapStyle of ALL_21_MAPS) {
      const terrain = new TerrainEngine(mapStyle, 777, 100, 100);
      let solidCount = 0;
      for (let i = 0; i < terrain.solidMask.length; i += 37) {
        if (terrain.solidMask[i] === 1) solidCount++;
      }
      expect(solidCount).toBeGreaterThan(20);

      const spawns = terrain.findSafeSpawnPoints(2, 777);
      expect(spawns).toHaveLength(2);
      for (const sp of spawns) {
        expect(sp.x).toBeGreaterThan(0);
        expect(sp.x).toBeLessThan(terrain.width);
        expect(sp.y).toBeLessThan(terrain.initialWaterY);
      }
    }
  });

  it('gives Arcane Crystals a 2x wide / 0.5x tall aspect ratio and Dark Fortress a narrow tall citadel + Turn-0 FTT', () => {
    const crystals = new TerrainEngine('arcane-crystals', 101, 100, 100);
    expect(crystals.width).toBeGreaterThanOrEqual(crystals.height * 2);

    const slots = [
      buildDefaultSlot(0, 'human', CURATED_PRESETS[0].spellIds, CURATED_PRESETS[0].id, 'P1'),
      buildDefaultSlot(1, 'human', CURATED_PRESETS[0].spellIds, CURATED_PRESETS[0].id, 'P2'),
    ];
    const engine = new MatchEngine(
      createTestSettings({ mapStyle: 'dark-fortress', ftt: false }),
      slots,
      spellById,
      bookById
    );
    expect(engine.terrain.height).toBeGreaterThan(engine.terrain.width);
    expect(engine.turnNumber).toBe(0);
    expect(engine.settings.ftt).toBe(true);
  });

  it('creates an overhead subterranean roof across Goblin Caves', () => {
    const caves = new TerrainEngine('goblin-caves', 202, 100, 100);
    const roofY = caves.findGroundY(caves.width / 2, 0);
    expect(roofY).not.toBeNull();
    expect(roofY!).toBeLessThan(120);

    // Ensure spawns happen inside the cavern below the ceiling
    const spawns = caves.findSafeSpawnPoints(2, 202);
    expect(spawns[0].y).toBeGreaterThan(150);
  });

  it('converges Armageddon strikes progressively toward the center over successive turns', () => {
    const slots = [
      buildDefaultSlot(0, 'human', CURATED_PRESETS[0].spellIds, CURATED_PRESETS[0].id, 'P1'),
      buildDefaultSlot(1, 'human', CURATED_PRESETS[0].spellIds, CURATED_PRESETS[0].id, 'P2'),
    ];
    const engine = new MatchEngine(
      createTestSettings({
        armageddon: 'comet-shower',
        armageddonTurn: 3,
        sandbox: true,
      }),
      slots,
      spellById,
      bookById
    );
    const midX = engine.terrain.width / 2;

    // Advance into Turn 3 (first Armageddon wave -> outer edges)
    advanceTurns(engine, 4);
    expect(engine.turnNumber).toBe(3);
    const earlyAvgDist =
      engine.lastArmageddonStrikeXs.reduce((acc, x) => acc + Math.abs(x - midX), 0) /
      Math.max(1, engine.lastArmageddonStrikeXs.length);

    // Advance to Turn 11 (conv = 1 -> converged near center)
    advanceTurns(engine, 16);
    expect(engine.turnNumber).toBeGreaterThanOrEqual(11);
    const lateAvgDist =
      engine.lastArmageddonStrikeXs.reduce((acc, x) => acc + Math.abs(x - midX), 0) /
      Math.max(1, engine.lastArmageddonStrikeXs.length);

    expect(earlyAvgDist).toBeGreaterThan(lateAvgDist);
  });

  it('executes specialized Armageddons safely and keeps Arcane Arrows harmless to the active caster', () => {
    const slots = [
      buildDefaultSlot(0, 'human', CURATED_PRESETS[0].spellIds, CURATED_PRESETS[0].id, 'P1'),
      buildDefaultSlot(1, 'human', CURATED_PRESETS[0].spellIds, CURATED_PRESETS[0].id, 'P2'),
    ];
    const variants: ArmageddonType[] = [
      'arcane-arrows',
      'volcano-eruption',
      'summon-monkeys',
      'summon-wolf',
      'presents',
      'sky-ray',
      'rain-of-clams',
      'duplication',
    ];

    for (const arm of variants) {
      const engine = new MatchEngine(
        createTestSettings({ armageddon: arm, armageddonTurn: 1, sandbox: true }),
        slots,
        spellById,
        bookById
      );
      if (arm === 'arcane-arrows') {
        const startWizHp = new Map(engine.wizards.map((w) => [w.id, w.hp]));
        // Advance 2 turns so Turn 1->2 triggers round start
        advanceTurns(engine, 2);
        const active = engine.getActiveWizard()!;
        expect(active.hp).toBe(startWizHp.get(active.id));
      } else {
        advanceTurns(engine, 2);
      }
      expect(engine.lastArmageddonStrikeXs.length).toBeGreaterThan(0);
    }
  });

  it('keeps outfit storage, user settings storage, and Web Audio soundEngine safe in headless Node', () => {
    expect(loadSavedOutfit()).toEqual(DEFAULT_WIZARD_OUTFIT);
    const rand = randomizeOutfit(99);
    expect(rand.hat).toBeTruthy();
    expect(loadUserSettings()).toEqual(DEFAULT_USER_SETTINGS);

    soundEngine.applySettings(DEFAULT_USER_SETTINGS);
    soundEngine.unlock();
    soundEngine.playLaunch('arcane');
    soundEngine.playExplosion('flame', 1.2);
    soundEngine.playTick(true);
    soundEngine.playVictory();
  });
});
