import { describe, expect, it } from 'vitest';
import data from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { executeBotTurn } from '../botAI';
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

describe('Water recovery', () => {
  it('survives a knockback off a ledge and uses the next turn to Gate back to land', () => {
    const { engine, a, b, tick } = duel(['arcane-flash', 'arcane-gate'], false);
    engine.terrain.solidMask.fill(0);
    engine.terrain.addTerrainRect(230, 232, 150, 20, '#654321');
    b.x = 292;
    expect(engine.castSpell(a.id, 'arcane-flash', 0, 100, b.x, b.y)).toBe(true);
    expect(b.vx).toBeGreaterThan(0);
    const afterHit = b.hp;
    tick(25);
    expect(engine.phase).toBe('turn-transition');
    expect(engine.getActiveWizard()?.id).toBe(a.id);
    tick(75);
    expect(b.inWater).toBe(true);
    expect(b.hp).toBe(afterHit);
    expect(b.alive).toBe(true);
    expect(engine.phase).toBe('aiming');
    expect(engine.getActiveWizard()?.id).toBe(b.id);
    expect(engine.selectedSpellId).toBe('arcane-gate');
    const x = b.x;
    engine.moveSelectedUnit(1, 'high');
    tick(30);
    expect(b.x).toBe(x);
    expect(b.y).toBe(engine.waterY);
    expect(engine.castSpell(b.id, 'arcane-flash', 0, 100, a.x, a.y)).toBe(false);
    expect(engine.castSpell(b.id, 'arcane-gate', 0, 0, 170, engine.waterY)).toBe(false);
    expect(engine.castSpell(b.id, 'arcane-gate', 0, 0, 170, 229)).toBe(false);
    expect(engine.castSpell(b.id, 'arcane-gate', 0, 0, 880, 100)).toBe(false);
    expect(b.spellsCast).toBe(0);
    expect(engine.validateTargetedCast(b, 'arcane-gate', 180, 200).landing).toEqual({ x: 180, y: 220 });
    expect(engine.castSpell(b.id, 'arcane-gate', 0, 0, 180, 200)).toBe(true);
    expect(b.inWater).toBe(false);
    expect(b.x).toBe(180);
    expect(b.cooldowns['arcane-gate']).toBe(5);
    tick(30);
    expect(b.grounded).toBe(true);
    expect(engine.getActiveWizard()?.id).toBe(a.id);
    expect(engine.logs.filter(l => l.text.startsWith(b.name + ' fell into'))).toHaveLength(1);
    expect(a.inWater).toBe(true);
    expect(engine.selectedSpellId).toBe('arcane-gate');
  });

  it('leaves the current caster alone when a different wizard sinks and restores recovery across a sync', () => {
    const { engine, a, b, tick } = duel(['fire-ball', 'arcane-gate'], false);
    Object.assign(b, { y: engine.waterY + 2, shield: 50, bleedTurns: 3, staticShieldTurns: 2 });
    tick(3);
    expect(engine.getActiveWizard()?.id).toBe(a.id);
    expect(engine.selectedSpellId).toBe('fire-ball');
    expect(b).toMatchObject({ inWater: true, shield: 0, bleedTurns: 0, staticShieldTurns: 2 });
    engine.endTurn();
    tick(25);
    const peer = duel(['fire-ball', 'arcane-gate'], false).engine;
    peer.applySyncSnapshot(engine.exportSyncSnapshot());
    expect(peer.getActiveWizard()?.inWater).toBe(true);
    expect(peer.selectedSpellId).toBe('arcane-gate');
    peer.applyTurnActionPacket({ type: 'CAST_SPELL', wizardId: b.id, spellId: 'arcane-gate',
      angleRad: 0, power: 50, targetX: 550, targetY: 195 });
    expect(peer.wizards[1]).toMatchObject({ inWater: false, x: 550, alive: true });
    expect(peer.phase).toBe('turn-transition');
  });

  it('handles a second fall, rising water and a bot with no Gate slot', () => {
    const { engine, a, tick } = duel(['fire-ball'], false);
    a.controller = 'ai';
    a.y = engine.waterY + 1;
    tick(1);
    engine.waterY -= 12;
    tick(3);
    expect(a.y).toBe(engine.waterY);
    expect(engine.selectedSpellId).toBe('arcane-gate');
    executeBotTurn(engine, a);
    expect(a.inWater).toBe(false);
    expect(a.spellIds).toEqual(['fire-ball']);
    expect(engine.canWizardCastSpell(a, 'arcane-gate').ok).toBe(false);
    tick(28);
    a.y = engine.waterY + 1;
    tick(2);
    expect(a.inWater).toBe(true);
    expect(engine.logs.filter(l => l.text.includes('fell into'))).toHaveLength(2);
  });

  it('keeps a real defeat lethal even if the wizard has already sunk', () => {
    const { engine, a, b, tick } = duel(['arcane-gate'], false);
    b.y = engine.waterY + 1;
    tick(3);
    expect(b.alive).toBe(true);
    engine.damageWizard(b, b.hp + 20, a.id, 'normal', true);
    expect(b.alive).toBe(false);
    expect(engine.phase).toBe('finished');
  });

  it('can escape a second time while ordinary Gate is recharging', () => {
    const { engine, a, tick } = duel(['arcane-gate'], false);
    a.cooldowns['arcane-gate'] = 3;
    expect(engine.canWizardCastSpell(a, 'arcane-gate').ok).toBe(false);
    a.y = engine.waterY + 1;
    tick(1);
    expect(engine.canWizardCastSpell(a, 'arcane-gate').ok).toBe(true);
    const cam = { x: a.x, y: a.y, zoom: 1.35, autoFit: true, manualPan: false };
    frameArena(cam, engine, 1080, 720, 2);
    expect(cam.zoom * engine.terrain.width).toBeLessThan(1080);
    expect(engine.castSpell(a.id, 'arcane-gate', 0, 0, 500, 219)).toBe(true);
    expect(a.y).toBe(208);
    expect(a.cooldowns['arcane-gate']).toBe(5);
  });

  it('lets a wizard with a Seahorse stand on the surface', () => {
    const { engine, a, tick } = duel();
    Object.assign(a, { y: engine.waterY - 12, familiarBookId: 'seas', familiarLevel: 1 });
    tick(40);
    expect(a).toMatchObject({ grounded: true, inWater: false, y: engine.waterY - 12 });
    expect(engine.selectedSpellId).toBe('fire-ball');
  });
});

describe('Aim assist and actual flight', () => {
  it.each([1, 2, 3, 4, 5])('predicts a %is fuse through terrain bounces', (fuseSeconds) => {
    const { engine, a, b, tick } = duel(['lava-bomb']);
    b.x = 1050;
    const cfg = engine.combatById.get('lava-bomb')!;
    const path = traceShot(engine, a, cfg, -0.3, 45, b, false, fuseSeconds);
    expect(path.rebounds.length).toBeGreaterThan(0);
    expect(path.end).toBe('impact');
    expect(path.frames).toBe(fuseSeconds * 60);
    expect(engine.castSpell(a.id, 'lava-bomb', -0.3, 45, b.x, b.y, { fuseSeconds })).toBe(true);
    const bomb = engine.projectiles[0];
    tick(fuseSeconds * 60);
    expect(engine.projectiles).not.toContain(bomb);
    expect(bomb.x).toBeCloseTo(path.x);
    expect(bomb.y).toBeCloseTo(path.y);
  });

  it('previews a shield deflection without spending the shield', () => {
    const { engine, a, b, tick } = duel(['fire-ball']);
    b.flameShieldTurns = 3;
    const path = traceShot(engine, a, engine.combatById.get('fire-ball')!, 0, 100, b);
    expect(b.flameShieldSuppressed).toBeFalsy();
    expect(path.x).toBeLessThan(b.x - 38);
    expect(engine.castSpell(a.id, 'fire-ball', 0, 100, b.x, b.y)).toBe(true);
    const shot = engine.projectiles[0];
    tick(path.frames);
    expect(b.flameShieldSuppressed).toBe(true);
    expect(shot.x).toBeCloseTo(path.x);
    expect(shot.y).toBeCloseTo(path.y);
  });

  it('routes the practice path and projectile through a portal pair', () => {
    const { engine, a, b, tick } = duel();
    b.x = 800;
    for (const [id, linkedPortalId, x] of [['west', 'east', 320], ['east', 'west', 680]] as const) {
      engine.portals.push({ id, ownerId: a.id, kind: 'arcane-portal', x, y: 202,
        linkedPortalId, radius: 18, turnsRemaining: 5, color: '#abc', alive: true });
    }
    const path = traceShot(engine, a, engine.combatById.get('fire-ball')!, 0, 100, b);
    expect(path.x).toBeGreaterThan(750);
    expect(engine.castSpell(a.id, 'fire-ball', 0, 100, b.x, b.y)).toBe(true);
    const shot = engine.projectiles[0];
    tick(path.frames);
    expect(shot.x).toBeCloseTo(path.x);
    expect(shot.y).toBeCloseTo(path.y);
    expect(b.hp).toBe(b.maxHp - 50);
  });
});

describe('Water recovery with an equipped Sands of Time', () => {
  it('prefers Gate, validates the fallback before spending it, then teleports immediately', () => {
    const { engine, a, tick } = duel(['sands-of-time', 'arcane-gate'], false);
    expect(engine.waterRecoverySpell(a)).toBe('arcane-gate');
    a.cooldowns['arcane-gate'] = 3;
    a.y = engine.waterY + 1;
    tick(1);
    expect(engine.selectedSpellId).toBe('sands-of-time');
    expect(engine.canWizardCastSpell(a, 'arcane-gate').ok).toBe(false);
    expect(engine.castSpell(a.id, 'sands-of-time', 0, 0, 500, 230)).toBe(false);
    expect(a.chargesUsed['sands-of-time'] ?? 0).toBe(0);
    expect(engine.validateTargetedCast(a, 'sands-of-time', 500, 180).landing?.x).toBe(500);
    expect(engine.castSpell(a.id, 'sands-of-time', 0, 0, 500, 180)).toBe(true);
    expect(a).toMatchObject({ inWater: false, x: 500, y: 180, alive: true });
    expect(a.sandsOfTimeTarget).toBeFalsy();
    expect(a.chargesUsed['sands-of-time']).toBe(1);
    expect(a.cooldowns).toMatchObject({ 'sands-of-time': 5, 'arcane-gate': 3 });
    expect(engine.phase).toBe('turn-transition');
  });

  it('supports a bot without Gate and ignores exhausted Sands', () => {
    const { engine, a, tick } = duel(['sands-of-time'], false);
    a.controller = 'ai';
    a.y = engine.waterY + 1;
    tick(1);
    a.chargesUsed['sands-of-time'] = 4;
    expect(engine.waterRecoverySpell(a)).toBe('arcane-gate');
    a.chargesUsed['sands-of-time'] = 0;
    executeBotTurn(engine, a);
    expect(a.inWater).toBe(false);
    expect(a.chargesUsed['sands-of-time']).toBe(1);
    expect(a.spellIds).toEqual(['sands-of-time']);
  });

  it('still marks a delayed destination on land', () => {
    const { engine, a } = duel(['sands-of-time'], false);
    expect(engine.castSpell(a.id, 'sands-of-time', 0, 0, 500, 180)).toBe(true);
    expect(a.x).toBe(250);
    expect(a.sandsOfTimeTarget).toEqual({ x: 500, y: 180 });
  });
});

describe('Book of Seas in live simulation', () => {
  it('models the same forward spray in the preview and a direct hit', () => {
    const { engine, a, b, tick } = duel(['water-ball'], false);
    const cfg = engine.combatById.get('water-ball')!;
    const path = traceShot(engine, a, cfg, 0, 95, b);
    expect(path.spray).toHaveLength(18);
    expect(engine.castSpell(a.id, 'water-ball', 0, 95, b.x, b.y)).toBe(true);
    tick(path.frames);
    expect(b.hp).toBe(b.maxHp - 6);
    expect(engine.projectiles.map(({ vx, vy }) => ({ vx, vy }))).toEqual(path.spray);
    expect(engine.projectiles.every(p => p.vx > 0 && p.damage === 3 && p.isWaterDroplet)).toBe(true);
    tick(240);
    expect(engine.projectiles).toHaveLength(0);
    expect(engine.canWizardCastSpell(a, 'water-ball').ok).toBe(true);
  });

  it('distinguishes a vertical plunge from an angled skip', () => {
    for (const angle of [Math.PI / 2, 0.9]) {
      const { engine, a, b, tick } = duel(['water-ball']);
      engine.terrain.solidMask.fill(0);
      a.flying = b.flying = true;
      const path = traceShot(engine, a, engine.combatById.get('water-ball')!, angle, 80, b);
      expect(path.end).toBe('split');
      expect(engine.castSpell(a.id, 'water-ball', angle, 80, b.x, b.y)).toBe(true);
      tick(path.frames);
      expect(engine.projectiles).toHaveLength(angle === 0.9 ? 36 : 18);
      expect(engine.projectiles.every(p => p.vy <= 0)).toBe(true);
    }
  });

  it.each(['summon-kraken', 'summon-water-lord'])('uses a real Water Ball for %s', id => {
    const { engine, a, b, tick } = duel();
    const m = createMinionEntity('sea', a, id, spellById.get(id), 310, 204, '#09f');
    engine.minions.push(m);
    const ability = m.abilities.find(ab => ab.id === 'water-ball')!;
    const path = traceMinionShot(engine, m, ability, 0, 95);
    expect(engine.castMinionAbility(a.id, m.id, ability.id, 0, 95, b.x, b.y)).toBe(true);
    tick(path.frames);
    expect(engine.projectiles).toHaveLength(18);
    expect(b.hp).toBe(b.maxHp - 6);
    tick(240);
    expect(engine.phase).toBe('aiming');
    expect(engine.getActiveWizard()).toBe(a);
  });

  it('lands the entire Brine Bolt volley point blank without hitting or burying the caster', () => {
    const { engine, a, b, tick } = duel(['brine-bolt'], false);
    b.x = a.x + 40;
    const before = engine.terrain.solidMask.slice();
    expect(engine.castSpell(a.id, 'brine-bolt', 0, 100, b.x, b.y)).toBe(true);
    tick(70);
    expect(a.hp).toBe(a.maxHp);
    expect(b.hp).toBe(b.maxHp - 60);
    expect(engine.terrain.solidMask.every((v, i) => v === before[i])).toBe(true);
  });

  it('deposits salt when bolts miss and hit terrain', () => {
    const { engine, a, b, tick } = duel(['brine-bolt']);
    engine.terrain.addTerrainRect(343, 200, 6, 80, '#777777');
    expect(engine.castSpell(a.id, 'brine-bolt', 0, 100, b.x, b.y)).toBe(true);
    tick(80);
    expect(engine.terrain.isSolid(334, 202)).toBe(true);
    expect(b.hp).toBe(b.maxHp);
  });

  it('keeps a near miss harmless and a direct Deluge droplet worth exactly three', () => {
    const { engine, a, b, tick } = duel(['deluge']);
    expect(engine.castSpell(a.id, 'deluge', 0, 0, b.x, b.y)).toBe(true);
    expect(engine.projectiles).toHaveLength(30);
    engine.projectiles.splice(2);
    engine.projectiles.forEach((p, i) => Object.assign(p, { x: b.x + i * 27, y: 170, vx: 0 }));
    tick(12);
    expect(b.hp).toBe(b.maxHp - 3);
    expect(engine.terrain.isSolid(b.x + 27, 222)).toBe(true);
  });

  it('enforces first availability, repeat intervals and limited uses', () => {
    const { engine, a } = duel(['deluge', 'maelstrom', 'english-summer', 'hydration'], false);
    for (const id of ['deluge', 'maelstrom', 'hydration', 'english-summer']) {
      expect(engine.canWizardCastSpell(a, id).ok).toBe(false);
    }
    engine.turnNumber = 4;
    for (const id of ['deluge', 'maelstrom', 'hydration']) expect(engine.canWizardCastSpell(a, id).ok).toBe(true);
    expect(engine.canWizardCastSpell(a, 'english-summer').ok).toBe(false);
    engine.turnNumber = 6;
    expect(engine.canWizardCastSpell(a, 'english-summer').ok).toBe(true);
    expect(engine.combatById.get('deluge')?.cooldownTurns).toBe(4);
    a.chargesUsed['english-summer'] = 1;
    expect(engine.canWizardCastSpell(a, 'english-summer').ok).toBe(false);
  });
});

describe('Seas turn effects', () => {
  it.each([
    ['english-summer', [10, 16, 22, 30, 38], 580],
    ['maelstrom', [10, 10, 10], 360],
  ] as const)('fires %s only on the intended owner turns and stops', (id, expected, total) => {
    const { engine, a, b, tick } = duel([id]);
    expect(engine.castSpell(a.id, id, 0, 0, 850, 135)).toBe(true);
    const counts: number[] = [];
    let damage = 0;
    for (let turn = 0; turn < expected.length; turn++) {
      const shots = engine.projectiles.filter(p => p.spellId === id);
      counts.push(shots.length);
      damage += shots.reduce((sum, shot) => sum + shot.damage, 0);
      expect(engine.getActiveWizard()).toBe(a);
      for (let i = 0; engine.phase === 'resolving' && i < 600; i++) tick(1);
      if (turn > 0) {
        expect(engine.phase).toBe('aiming');
        expect(engine.getActiveWizard()).toBe(a);
        engine.endTurn();
      }
      tick(24);
      expect(engine.getActiveWizard()).toBe(b);
      expect(engine.projectiles).toHaveLength(0);
      engine.endTurn();
      tick(24);
    }
    expect(counts).toEqual(expected);
    expect(damage).toBe(total);
    expect(engine.projectiles).toHaveLength(0);
    expect(engine.hazards).toHaveLength(0);
  });

  it.each([true, false])('hits only the first contact and honors Seahorse team protection (%s)', protectedTeam => {
    const { engine, a, b, tick } = duel(['summon-water-trolls']);
    Object.assign(a, { familiarBookId: 'seas', familiarLevel: protectedTeam ? 1 : 0 });
    const troll = createMinionEntity('t', a, 'summon-water-trolls', spellById.get('summon-water-trolls'), a.x + 18, a.y, '#09f');
    engine.minions.push(troll);
    tick(1);
    expect(a.hp).toBe(a.maxHp - (protectedTeam ? 0 : 5));
    troll.x = b.x - 16;
    tick(4);
    expect(b.hp).toBe(b.maxHp - (protectedTeam ? 5 : 0));
    expect(troll.waterTrollHitIds).toHaveLength(1);
  });

  it('fully heals an injured troll on transformation and caps growth at two upgrades', () => {
    const { engine, a, tick } = duel(['hydration']);
    const troll = createMinionEntity('t', a, 'summon-water-trolls', spellById.get('summon-water-trolls'), 340, 210, '#09f');
    troll.hp = 10;
    engine.minions.push(troll);
    for (let i = 0; i < 3; i++) {
      const priorMax = troll.maxHp;
      expect(engine.castSpell(a.id, 'hydration', 0, 90, troll.x, troll.y)).toBe(true);
      tick(40);
      expect(troll.hp).toBe(troll.maxHp);
      expect(troll.hydrationStacks).toBe(Math.min(2, i + 1));
      if (i === 2) expect(troll.maxHp).toBe(priorMax);
      engine.endTurn();
      tick(25);
    }
  });
});
