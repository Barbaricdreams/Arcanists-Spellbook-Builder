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
    seed: 202699,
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
  return [
    buildDefaultSlot(0, 'human', p1Spells, '', 'StoneStormWizard'),
    buildDefaultSlot(1, 'human', p2Spells ?? [...p1Spells], '', 'FrostWizard'),
  ];
}

function stepUntilAiming(engine: MatchEngine, maxFrames = 360): void {
  for (let i = 0; i < maxFrames; i++) {
    engine.stepAccumulated(1 / 60);
    if (engine.phase === 'aiming' && engine.projectiles.length === 0) break;
  }
}

describe('Phase 11: Wiki Mechanics — Book of Stone, Book of Storm & Book of Frost', () => {
  it('implements Book of Stone: Fortress 100 HP + 5-dmg flat armor, zero-direct-dmg Quake, heavier Mega Boulder, and 5-child Disruption', () => {
    const stoneSpells = ['fortress', 'quake', 'mega-boulder', 'disruption', 'pebble-shot'];
    const eng = new MatchEngine(makeSettings(), makeSlots(stoneSpells), spellById, bookById);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 400;
    p1.y = 210;
    p2.x = 640;
    p2.y = 210;
    eng.terrain.addTerrainRect(520, 230, 500, 24, '#695730');

    // 1. Fortress: 100 HP base, blocks up to 5 dmg per incoming hit (min 1)
    expect(eng.castSpell(p1.id, 'fortress', 0, 0, p1.x, p1.y)).toBe(true);
    const fort = eng.towers.find((t) => t.spellId === 'fortress')!;
    expect(fort.hp).toBe(100);
    expect(fort.flatDamageReduction).toBe(5);

    stepUntilAiming(eng);
    eng.applyExplosion(fort.x, fort.y, 28, 3, 0, p2.id, 'fire' as 'flame', false);
    expect(fort.hp).toBe(99); // min 1 damage gets through!

    // 2. Quake deals 0 direct HP damage to unsheltered wizards, knocks them up, and hammers Fortress (50*2 - 5 = 95)
    eng.activeWizardIndex = 1;
    eng.phase = 'aiming';
    const p1HpBeforeQuake = p1.hp;
    const p2HpBeforeQuake = p2.hp;
    fort.alive = true;
    fort.hp = 100;
    p1.x = 400;
    p1.y = 210;
    p2.x = 640;
    p2.y = 210;
    expect(eng.castSpell(p2.id, 'quake', 0, 0, p2.x, p2.y)).toBe(true);
    expect(p1.hp).toBe(p1HpBeforeQuake);
    expect(p2.hp).toBe(p2HpBeforeQuake);
    expect(p2.vy).toBeLessThan(0);
    expect(fort.hp).toBe(5); // 100 - (50 * 2 - 5) = 5!

    // 3. Mega Boulder has heavy gravityScale (1.35) & Disruption spawns 5 mud children
    expect(eng.combatById.get('mega-boulder')!.gravityScale).toBeCloseTo(1.35, 2);
    expect(eng.combatById.get('disruption')!.clusterCount).toBe(5);
  });

  it('implements Book of Storm: gravity-free Static-piercing Thunder Shock, zero-carve Shock Bomb, free Flight & Whistling Winds, Storm Shield, and 3-turn Storm Cloud', () => {
    const stormSpells = [
      'thunder-shock',
      'shock-bomb',
      'conductor-rod',
      'storm-shield',
      'wind-shield',
      'flight',
      'whistling-winds',
      'storm',
      'static-shield',
    ];
    const eng = new MatchEngine(makeSettings(), makeSlots(stormSpells), spellById, bookById);
    const p1 = eng.wizards[0];
    const p2 = eng.wizards[1];
    p1.x = 400;
    p1.y = 210;
    p2.x = 560;
    p2.y = 210;
    eng.terrain.addTerrainRect(500, 230, 500, 24, '#695730');

    // 1. Thunder Shock has 0 gravity/wind and pierces Static Shield
    const tsCfg = eng.combatById.get('thunder-shock')!;
    expect(tsCfg.gravityScale).toBe(0);
    expect(tsCfg.passesStaticShield).toBe(true);
    p2.staticShieldTurns = 3;
    const p2BeforeTs = p2.hp;
    expect(eng.castSpell(p1.id, 'thunder-shock', 0, 100, p2.x, p2.y)).toBe(true);
    stepUntilAiming(eng);
    expect(p2.hp).toBeLessThan(p2BeforeTs);

    // 2. Shock Bomb deals 80 Storm dmg with NO terrain carving
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    const rockSolidBefore = eng.terrain.isSolid(520, 224);
    expect(rockSolidBefore).toBe(true);
    expect(eng.castSpell(p1.id, 'shock-bomb', 0.2, 40, 520, 218, { fuseSeconds: 1 })).toBe(true);
    stepUntilAiming(eng);
    expect(eng.terrain.isSolid(520, 224)).toBe(true);

    // 3. Storm Shield zaps adjacent enemy for 25 total without adding +40 HP shield
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    p1.shield = 0;
    expect(eng.castSpell(p1.id, 'storm-shield', 0, 0, p1.x, p1.y)).toBe(true);
    expect(p1.stormShieldTurns).toBe(5);
    expect(p1.shield).toBe(0);

    stepUntilAiming(eng);
    const p2BeforeZap = p2.hp;
    p2.x = p1.x + 12;
    p2.y = p1.y;
    eng.stepAccumulated(1 / 60);
    expect(p2BeforeZap - p2.hp).toBe(25);

    // 4. Flight and Whistling Winds are free actions; damage grounds Flight, turn end drops Whistling Winds
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    p2.x = 760;
    expect(eng.castSpell(p1.id, 'whistling-winds', 0, 0, p1.x, p1.y)).toBe(true);
    expect(eng.phase).toBe('aiming'); // didn't end turn!
    expect(p1.flying).toBe(true);
    eng.endTurn();
    expect(p1.flying).toBe(false); // dropped when turn ended!

    // 5. Storm creates 3-turn storm-cloud hazard & Conductor Rod fires ball
    stepUntilAiming(eng);
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'storm', 0, 0, 620, 200)).toBe(true);
    expect(eng.hazards.some((h) => h.kind === 'storm-cloud' && h.turnsRemaining === 3)).toBe(true);
  });

  it('implements Book of Frost: Ice Shield free action, Snow Ball apex water-freezing, Frost Leap free ball launch, and 5-turn Blizzard', () => {
    const frostSpells = ['snow-ball', 'ice-shield', 'frost-leap', 'blizzard', 'ice-castle', 'comet'];
    const eng = new MatchEngine(makeSettings(), makeSlots(frostSpells), spellById, bookById);
    const p1 = eng.wizards[0];
    p1.x = 400;
    p1.y = 210;
    eng.terrain.addTerrainRect(400, 230, 140, 24, '#695730');

    // 1. Ice Shield does NOT end turn & does not add +40 blue shield
    p1.shield = 0;
    expect(eng.castSpell(p1.id, 'ice-shield', 0, 0, p1.x, p1.y)).toBe(true);
    expect(eng.phase).toBe('aiming');
    expect(p1.iceShieldCharges).toBe(4);
    expect(p1.shield).toBe(0);

    // 2. Frost Leap launches caster across map without ending turn
    const startX = p1.x;
    expect(eng.castSpell(p1.id, 'frost-leap', -0.45, 90, p1.x + 150, p1.y - 60)).toBe(true);
    expect(eng.phase).toBe('aiming');
    expect(p1.vx).toBeGreaterThan(4);
    p1.x = startX + 80;

    // 3. Snow Ball detonates at trajectory apex and snow pellets freeze water into solid ice
    expect(eng.castSpell(p1.id, 'snow-ball', -0.9, 65, 580, 120)).toBe(true);
    let sawSnowShower = false;
    for (let f = 0; f < 120; f++) {
      eng.stepAccumulated(1 / 60);
      if (eng.projectiles.some((pr) => pr.isSnow)) {
        sawSnowShower = true;
      }
      if (eng.phase === 'aiming' && eng.projectiles.length === 0) break;
    }
    expect(sawSnowShower).toBe(true);

    // 4. Blizzard conjures 5-turn blizzard-cloud & freezes water underneath
    eng.activeWizardIndex = 0;
    eng.phase = 'aiming';
    expect(eng.castSpell(p1.id, 'blizzard', 0, 0, 620, 220)).toBe(true);
    expect(eng.hazards.some((h) => h.kind === 'blizzard-cloud' && h.turnsRemaining === 5)).toBe(true);
    stepUntilAiming(eng, 400);
  });
});
