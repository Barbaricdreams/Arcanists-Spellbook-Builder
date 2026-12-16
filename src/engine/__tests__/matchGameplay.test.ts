import { describe, expect, it } from 'vitest';
import data from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { MatchEngine } from '../matchEngine';
import { createMinionEntity, SUMMON_RADIUS } from '../minionCatalog';
import { traceShot, traceMinionShot } from '../flight';
import { frameArena, updateCursorAim } from '../arenaCamera';
import { FIXED_DT } from '../physics';

const { spellById, bookById } = createLookupMaps(data as SpellsDatabase);

function duel(ids = ['fire-ball'], sandbox = true) {
  const engine = new MatchEngine({
    ...DEFAULT_MATCH_SETTINGS, seed: 202612, shufflePlayers: false,
    mapStyle: 'grassy-hills', armageddon: 'none', windEnabled: false,
    sandbox, turnDelaySeconds: 0, zeroShield: false, ftt: false, ntps: false,
  }, [buildDefaultSlot(0, 'human', ids, '', 'A'), buildDefaultSlot(1, 'human', ids, '', 'B')],
  spellById, bookById);
  const { terrain } = engine;
  terrain.solidMask.fill(0);
  terrain.addTerrainRect(terrain.width / 2, 232, terrain.width, 20, '#654321');
  const [a, b] = engine.wizards;
  Object.assign(a, { x: 250, y: 210, grounded: true });
  Object.assign(b, { x: 410, y: 210, grounded: true });
  const tick = (frames: number) => {
    for (let i = 0; i < frames; i++) engine.stepAccumulated(FIXED_DT);
  };
  return { engine, a, b, tick };
}

describe('Match controls and loadouts', () => {
  it('starts with an equipped spell and rejects invalid commands without spending the turn', () => {
    const { engine, a, b } = duel();
    expect(engine.selectedSpellId).toBe('fire-ball');
    expect(engine.canWizardCastSpell(a, 'arcane-gate').ok).toBe(false);
    expect(engine.castSpell(a.id, 'arcane-gate', 0, 50, 300, 150)).toBe(false);
    expect(engine.castSpell(b.id, 'fire-ball', 0, 50, 300, 150)).toBe(false);
    expect(engine.castSpell(a.id, 'fire-ball', NaN, 50, 300, 150)).toBe(false);
    expect(a.spellsCast).toBe(0);
    expect(engine.phase).toBe('aiming');
  });

  it('uses equipped lower tiers for the book requirement even on the first cast', () => {
    const { engine, a } = duel(['volcano', 'fire-ball', 'fire-arrow', 'napalm', 'lava-bomb', 'flame-shield'], false);
    expect(engine.canWizardCastSpell(a, 'volcano').ok).toBe(false);
    engine.turnNumber = 6;
    expect(engine.canWizardCastSpell(a, 'volcano').ok).toBe(true);
    a.spellIds.pop();
    a.bookCastCounts.flame = 10;
    expect(engine.canWizardCastSpell(a, 'volcano').ok).toBe(false);
  });

  it('counts a five-turn recharge from the cast and keeps two-use Ice Bomb limited', () => {
    const { engine, a, tick } = duel(['protection-shield', 'ice-bomb'], false);
    expect(engine.castSpell(a.id, 'protection-shield', 0, 0, a.x, a.y)).toBe(true);
    for (let interval = 1; interval <= 5; interval++) {
      tick(24);
      engine.endTurn();
      tick(24);
      expect(engine.getActiveWizard()?.id).toBe(a.id);
      expect(engine.canWizardCastSpell(a, 'protection-shield').ok).toBe(interval === 5);
      if (interval < 5) engine.endTurn();
    }
    a.chargesUsed['ice-bomb'] = 1;
    expect(engine.canWizardCastSpell(a, 'ice-bomb').ok).toBe(true);
    a.chargesUsed['ice-bomb'] = 2;
    expect(engine.canWizardCastSpell(a, 'ice-bomb').reason).toBe('Out of charges');
  });

  it('fits both players and maps a CSS pointer back to the same world position', () => {
    const { engine, a, b } = duel();
    b.x = engine.terrain.width - 100;
    const cam = { x: a.x, y: a.y, zoom: 1.35, manualPan: false, autoFit: true };
    frameArena(cam, engine, 1440, 800, 2);
    const rect = { left: 15, top: 32, width: 1440, height: 800 } as DOMRect;
    for (const unit of [a, b]) {
      const x = (unit.x - cam.x) * cam.zoom + 720;
      const y = (unit.y - cam.y) * cam.zoom + 400;
      expect(x).toBeGreaterThan(40);
      expect(x).toBeLessThan(1400);
      const aim = { angleRad: 0, targetX: 0, targetY: 0 };
      updateCursorAim(aim, cam, x + rect.left, y + rect.top, rect, engine);
      expect(aim.targetX).toBeCloseTo(unit.x);
      expect(aim.targetY).toBeCloseTo(unit.y);
    }
  });

  it('places a group at the preview points inside the summon circle', () => {
    const { engine, a } = duel(['summon-imps']);
    const spots = engine.summonPositions(a, spellById.get('summon-imps')!, 1000, 210);
    expect(spots).toHaveLength(3);
    expect(engine.castSpell(a.id, 'summon-imps', 0, 0, 1000, 210)).toBe(true);
    expect(engine.minions).toHaveLength(3);
    engine.minions.forEach((m, i) => {
      expect(m).toMatchObject(spots[i]);
      expect(Math.hypot(m.x - a.x, m.y - a.y)).toBeLessThanOrEqual(SUMMON_RADIUS);
    });
  });

  it('Arcane Flash knocks a nearby enemy away without shielding or damaging the caster', () => {
    const { engine, a, b } = duel(['arcane-flash']);
    b.x = a.x + 38;
    expect(engine.castSpell(a.id, 'arcane-flash', 0, 0, b.x, b.y)).toBe(true);
    expect(a.shield).toBe(0);
    expect(a.hp).toBe(a.maxHp);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(b.vx).toBeGreaterThan(0);
  });

  it('swaps both wizards instead of placing the caster on top of the target', () => {
    const { engine, a, b } = duel(['the-ol-swaparoo']);
    expect(engine.castSpell(a.id, 'the-ol-swaparoo', 0, 0, b.x, b.y)).toBe(true);
    expect([a.x, b.x]).toEqual([410, 250]);
  });
});

describe('Flight and turn resolution', () => {
  it('predicts the actual first impact and applies full damage on a direct hit', () => {
    const { engine, a, b, tick } = duel();
    const path = traceShot(engine, a, engine.combatById.get('fire-ball')!, 0, 100, b);
    expect(path.end).toBe('impact');
    expect(engine.castSpell(a.id, 'fire-ball', 0, 100, b.x, b.y)).toBe(true);
    const ball = engine.projectiles[0];
    tick(20);
    expect(ball.x).toBeCloseTo(path.x);
    expect(ball.y).toBeCloseTo(path.y);
    expect(b.hp).toBe(b.maxHp - 50);
    expect(engine.projectiles).toHaveLength(0);
  });

  it('lets a minion intercept a ball before the wizard behind it', () => {
    const { engine, a, b, tick } = duel();
    const guard = createMinionEntity('guard', b, 'summon-paladin', spellById.get('summon-paladin'), 330, 208, '#ffffff');
    engine.minions.push(guard);
    const path = traceShot(engine, a, engine.combatById.get('fire-ball')!, 0, 100, b);
    expect(path.x).toBeLessThan(guard.x);
    expect(engine.castSpell(a.id, 'fire-ball', 0, 100, b.x, b.y)).toBe(true);
    tick(15);
    expect(guard.hp).toBeLessThan(guard.maxHp);
    expect(b.hp).toBe(b.maxHp);
  });

  it('launches a minion ability from its preview position and preserves the owner turn', () => {
    const { engine, a, b, tick } = duel();
    const imp = createMinionEntity('imp', a, 'summon-imps', spellById.get('summon-imps'), 320, 210, '#abcdef');
    engine.minions.push(imp);
    const ability = imp.abilities.find(ab => ab.kind === 'projectile')!;
    const path = traceMinionShot(engine, imp, ability, 0, 95);
    expect(engine.castMinionAbility(a.id, imp.id, 'missing', 0, 95, b.x, b.y)).toBe(false);
    expect(engine.castMinionAbility(a.id, imp.id, ability.id, 0, 95, b.x, b.y)).toBe(true);
    const shot = engine.projectiles[0];
    tick(10);
    expect(shot.x).toBeCloseTo(path.x);
    expect(shot.y).toBeCloseTo(path.y);
    expect(b.hp).toBe(b.maxHp - ability.damage);
    expect(engine.phase).toBe('aiming');
    expect(engine.getActiveWizard()?.id).toBe(a.id);
    expect(imp.actedThisTurn).toBe(true);
  });

  it('bounces a bomb off a unit, then releases three fresh arrows on the fuse tick', () => {
    const { engine, a, b, tick } = duel(['arcane-bomb']);
    expect(engine.castSpell(a.id, 'arcane-bomb', 0, 75, b.x, b.y, { fuseSeconds: 1 })).toBe(true);
    expect(engine.logs[0].text).toContain('75% · 0° · 1s fuse');
    tick(16);
    expect(engine.projectiles[0].vx).toBeLessThan(0);
    expect(b.hp).toBe(b.maxHp);
    tick(43);
    expect(engine.projectiles).toHaveLength(1);
    tick(1);
    expect(engine.projectiles).toHaveLength(3);
    for (const child of engine.projectiles) {
      expect(child).toMatchObject({ ageFrames: 0, spellId: 'arcane-arrow', damage: 10 });
      expect(child.vy).toBeLessThan(0);
    }
  });

  it('drops shots leaving the side of the map without splashing a nearby caster', () => {
    const { engine, a, tick } = duel();
    a.x = 31;
    expect(engine.castSpell(a.id, 'fire-ball', Math.PI, 100, 0, a.y)).toBe(true);
    tick(8);
    expect(engine.projectiles).toHaveLength(0);
    expect(a.hp).toBe(a.maxHp);
    expect(engine.terrain.isSolid(3, 225)).toBe(true);
  });

  it('releases control after a vertical bolt volley misses above the arena', () => {
    const { engine, a, b, tick } = duel(['thunder-shock']);
    expect(engine.castSpell(a.id, 'thunder-shock', -Math.PI / 2, 100, a.x, 0)).toBe(true);
    tick(160);
    expect(engine.projectiles).toHaveLength(0);
    expect(engine.phase).toBe('aiming');
    expect(engine.getActiveWizard()?.id).toBe(b.id);
  });
});
