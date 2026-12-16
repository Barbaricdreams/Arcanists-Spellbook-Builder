import type { BookCastParams, BookCastResult, BookEngineContext } from './types';
import type { PortalEntity } from '../../types/match';
import { roundFix } from '../physics';
import { findShelteringTower } from '../towerMechanics';

export function createOrLinkPortal(
  ctx: BookEngineContext,
  ownerId: string,
  kind: PortalEntity['kind'],
  x: number,
  y: number,
  color: string
): PortalEntity {
  const existing = ctx.portals.filter((p) => p.alive && p.ownerId === ownerId && p.kind === kind);
  if (existing.length >= 2) {
    const oldest = existing[0];
    oldest.alive = false;
  }

  const remaining = ctx.portals.filter((p) => p.alive && p.ownerId === ownerId && p.kind === kind);
  const portal: PortalEntity = {
    id: ctx.nextId('portal'),
    ownerId,
    kind,
    x: Math.max(28, Math.min(ctx.terrain.width - 28, x)),
    y: Math.max(28, Math.min(ctx.waterY - 24, y)),
    linkedPortalId: remaining[0]?.id ?? null,
    radius: 20,
    turnsRemaining: 8,
    color,
    alive: true,
  };

  if (remaining[0]) {
    remaining[0].linkedPortalId = portal.id;
  }

  ctx.portals = ctx.portals.filter((p) => p.alive);
  ctx.portals.push(portal);
  return portal;
}

export function spawnVolcanoEruption(
  ctx: BookEngineContext,
  ownerId: string,
  vx: number,
  vy: number,
  level: number,
  famLv = 0
): number {
  const count = 3 + level * 2 + Math.floor(famLv / 2);
  const mouthY = Math.max(24, Math.min(ctx.waterY - 30, vy - (46 + level * 4)));
  for (let i = 0; i < count; i++) {
    const spread = -Math.PI * 0.84 + (i / Math.max(1, count - 1)) * Math.PI * 0.68;
    const spd = 6.2 + (i % 4) * 1.9 + level * 0.5;
    const isBomb = i % 3 === 1;
    const isNapalm = i % 3 === 2;
    ctx.projectiles.push({
      id: ctx.nextId(`volc-L${level}-${i}`),
      ownerId,
      spellId: isBomb ? 'lava-bomb' : isNapalm ? 'napalm-bomb' : 'volcano',
      name: isBomb ? 'Volcanic Bomb' : isNapalm ? 'Volcanic Napalm' : 'Volcanic Magma',
      x: vx,
      y: mouthY,
      vx: roundFix(Math.cos(spread) * spd),
      vy: roundFix(Math.sin(spread) * (spd + 3.2)),
      radius: isBomb ? 7.5 : 6.5,
      gravityScale: 0.9,
      windScale: 0.18,
      damage: (isBomb ? 35 : isNapalm ? 22 : 28) + level * 3 + famLv * 2,
      healing: 0,
      blastRadius: (isBomb ? 40 : 34) + famLv * 2,
      knockback: isBomb ? 8 : 6.5,
      element: 'flame',
      bouncesLeft: isBomb ? 3 : isNapalm ? 2 : 0,
      fuseFrames: isBomb || isNapalm ? 95 : 0,
      homingStrength: 0,
      clusterCount: 0,
      clusterChildRadius: 16,
      clusterChildDamage: 12,
      pierceShield: false,
      isMud: false,
      raisesUndead: false,
      spawnsAura: false,
      spawnsNapalm: isNapalm,
      spawnsNapalmCount: isNapalm ? 5 : 0,
      color: isBomb ? '#f97316' : '#ef4444',
      ageFrames: 0,
      trail: [],
      visualKind: isBomb ? 'bomb' : 'fireball',
    });
  }
  ctx.spawnElementalExplosion(vx, vy - 10, 56, 'flame');
  return count;
}

export function triggerStormCloudBolts(
  ctx: BookEngineContext,
  ownerId: string,
  cx: number,
  cy: number,
  famLv = 0
): void {
  const boltCount = 4 + Math.floor(famLv / 2);
  for (let i = 0; i < boltCount; i++) {
    const sx = Math.max(32, Math.min(ctx.terrain.width - 32, cx + (i - (boltCount - 1) / 2) * 38));
    const sy = Math.min(ctx.waterY - 12, ctx.terrain.findGroundY(sx, Math.max(20, cy + 20)) ?? cy + 160);
    ctx.pushVisualEffect({
      kind: 'lightning',
      x: cx + (i - (boltCount - 1) / 2) * 16,
      y: cy,
      x2: sx,
      y2: sy,
      radius: 34,
      color: '#7dd3fc',
      secondaryColor: '#ffffff',
      life: 20,
      maxLife: 20,
      seed: Math.floor(ctx.vfxRandom() * 10000) + i * 29,
    });
    ctx.applyExplosion(sx, sy, 38, 25 + famLv * 2, 6.5, ownerId, 'storm', false);
  }
}

export function spawnSnowShower(
  ctx: BookEngineContext,
  ownerId: string,
  cx: number,
  cy: number,
  count: number,
  spreadWidth = 96
): void {
  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
    const sx = Math.max(18, Math.min(ctx.terrain.width - 18, cx + frac * spreadWidth + (ctx.nextRandom() - 0.5) * 18));
    ctx.projectiles.push({
      id: ctx.nextId(`snow-${i}`),
      ownerId,
      spellId: 'snow-ball',
      name: 'Snow Flurry',
      x: roundFix(sx),
      y: roundFix(Math.max(12, cy - (i % 4) * 10)),
      vx: roundFix((ctx.nextRandom() - 0.5) * 1.4),
      vy: roundFix(4.5 + (i % 3) * 1.1),
      radius: 4.5,
      gravityScale: 0.35,
      windScale: 0.28,
      damage: 5,
      healing: 0,
      blastRadius: 14,
      knockback: 1,
      element: 'frost',
      bouncesLeft: 0,
      fuseFrames: 0,
      homingStrength: 0,
      clusterCount: 0,
      clusterChildRadius: 12,
      clusterChildDamage: 5,
      pierceShield: false,
      isMud: false,
      raisesUndead: false,
      spawnsAura: false,
      spawnsNapalm: false,
      noTerrainDamage: true,
      isSnow: true,
      color: '#e0f2fe',
      ageFrames: 0,
      trail: [],
      visualKind: 'snow',
    });
  }
}

export function castCoreBookSpell(
  ctx: BookEngineContext,
  params: BookCastParams
): BookCastResult {
  const { caster, spell, cfg, targetX, targetY, accent } = params;
  const id = spell.id;
  const tx = Math.max(24, Math.min(ctx.terrain.width - 24, targetX));
  const ty = Math.max(24, Math.min(ctx.waterY - 18, targetY));
  const famLv = caster.familiarLevel ?? 0;

  switch (spell.bookId) {
    case 'arcane': {
      const energised = caster.energiserPermanent || caster.energiserTurns > 0 ? 5 : 0;
      if (id === 'arcane-portal') {
        const portal = createOrLinkPortal(ctx, caster.id, 'arcane-portal', tx, ty, accent);
        ctx.spawnBurst(portal.x, portal.y, '#c084fc', 18);
        ctx.spawnFloatingText(
          portal.x,
          portal.y - 24,
          portal.linkedPortalId ? 'Portal Linked!' : 'Portal Opened!',
          '#c084fc'
        );
        return 'handled-end-turn';
      }
      if (id === 'arcane-glyph') {
        // Spawns a protective ring of 10 hovering arcane glyphs around the caster
        const count = 10;
        const ringR = 38;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          const gx = Math.max(18, Math.min(ctx.terrain.width - 18, caster.x + Math.cos(a) * ringR));
          const gy = Math.max(18, Math.min(ctx.waterY - 14, caster.y - 4 + Math.sin(a) * ringR));
          ctx.traps.push({
            id: ctx.nextId(`glyph-${i}`),
            ownerId: caster.id,
            team: caster.team,
            kind: 'arcane-glyph',
            x: roundFix(gx),
            y: roundFix(gy),
            radius: 14,
            damage: 10 + energised,
            invisibleToEnemies: false,
            turnsRemaining: 5,
            color: accent,
            alive: true,
          });
        }
        ctx.spawnBurst(caster.x, caster.y, '#c084fc', 18);
        ctx.spawnFloatingText(caster.x, caster.y - 28, '10 Arcane Glyphs!', '#c084fc');
        return 'handled-end-turn';
      }
      if (id === 'arcane-sigil') {
        // Triangular cluster of 3 sigils around target
        const triAngles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
        for (let i = 0; i < 3; i++) {
          const gx = Math.max(18, Math.min(ctx.terrain.width - 18, tx + Math.cos(triAngles[i]) * 22));
          const gy = Math.max(18, Math.min(ctx.waterY - 14, ty + Math.sin(triAngles[i]) * 22));
          ctx.traps.push({
            id: ctx.nextId(`sigil-${i}`),
            ownerId: caster.id,
            team: caster.team,
            kind: 'arcane-sigil',
            x: roundFix(gx),
            y: roundFix(gy),
            radius: 18,
            damage: 20 + energised,
            invisibleToEnemies: false,
            turnsRemaining: 6,
            color: accent,
            alive: true,
          });
        }
        ctx.spawnBurst(tx, ty, accent, 16);
        ctx.spawnFloatingText(tx, ty - 24, 'Arcane Sigils!', accent);
        return 'handled-end-turn';
      }
      if (id === 'imp-destruction') {
        const imps = ctx.minions.filter((m) => m.alive && m.ownerId === caster.id && m.isImp);
        if (imps.length === 0) {
          ctx.applyExplosion(caster.x, caster.y, 72, 15 + energised, 8, caster.id, 'arcane', false, caster.id);
          ctx.spawnElementalExplosion(caster.x, caster.y, 64, 'arcane');
          return 'handled-end-turn';
        }
        for (const imp of imps) {
          imp.alive = false;
          ctx.applyExplosion(imp.x, imp.y, 48, 12 + energised, 7, caster.id, 'arcane', false, caster.id, imp.id);
          ctx.spawnElementalExplosion(imp.x, imp.y, 44, 'arcane');
          const arrowCount = Math.max(1, Math.min(8, Math.ceil(imp.hp / 25)));
          for (let k = 0; k < arrowCount; k++) {
            const spread = arrowCount === 1 ? 0 : (k / (arrowCount - 1) - 0.5) * 0.9;
            const a = -Math.PI / 2 + spread;
            ctx.projectiles.push({
              id: ctx.nextId(`imp-arr-${k}`),
              ownerId: caster.id,
              spellId: 'arcane-arrow',
              name: 'Imp Arrow',
              x: imp.x,
              y: imp.y - 10,
              vx: roundFix(Math.cos(a) * 8.2),
              vy: roundFix(Math.sin(a) * 8.2),
              radius: 4.5,
              gravityScale: 0.45,
              windScale: 0.08,
              damage: 10 + energised,
              healing: 0,
              blastRadius: 24,
              knockback: 4,
              element: 'arcane',
              bouncesLeft: 0,
              fuseFrames: 0,
              homingStrength: 0.28,
              clusterCount: 0,
              clusterChildRadius: 16,
              clusterChildDamage: 10,
              pierceShield: false,
              isMud: false,
              raisesUndead: false,
              spawnsAura: false,
              spawnsNapalm: false,
              color: '#c084fc',
              ageFrames: 0,
              trail: [],
              arrowStage: 'launch',
              arrowTargetX: tx,
              arrowTargetY: ty,
              arrowTurnRadius: 32,
              arrowPassesLeft: 2,
              arrowSpeed: 10.5,
              visualKind: 'arrow',
            });
          }
        }
        return 'handled-resolving';
      }
      break;
    }

    case 'flame': {
      const flameMult = caster.familiarBookId === 'flame' ? 1 + famLv * 0.1 : 1;
      if (id === 'flame-wall') {
        const groundY = ctx.terrain.findGroundY(tx, Math.max(20, ty - 28)) ?? ty;
        ctx.hazards.push({
          id: ctx.nextId('fwall'),
          ownerId: caster.id,
          kind: 'flame-wall',
          x: tx,
          y: Math.min(ctx.waterY - 10, groundY),
          radius: 40,
          damage: Math.round(50 * flameMult),
          element: 'flame',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#f97316',
          suppressedUntilOwnerTurn: false,
        });
        ctx.spawnElementalExplosion(tx, Math.min(ctx.waterY - 14, groundY) - 18, 40, 'flame');
        ctx.spawnFloatingText(tx, Math.min(ctx.waterY - 14, groundY) - 48, 'Flame Wall!', '#fb923c');
        return 'handled-end-turn';
      }
      if (id === 'rain-of-fire') {
        const dir = ctx.nextRandom() > 0.5 ? 1 : -1;
        const count = 5 + (caster.familiarBookId === 'flame' ? Math.floor(famLv / 2) : 0);
        for (let i = 0; i < count; i++) {
          const offsetX = (i - (count - 1) / 2) * 26;
          ctx.projectiles.push({
            id: ctx.nextId(`rof-${i}`),
            ownerId: caster.id,
            spellId: id,
            name: spell.name,
            x: tx + offsetX - dir * 75,
            y: 10 - i * 18,
            vx: roundFix(dir * 2.6),
            vy: 9.2,
            radius: 6.5,
            gravityScale: 0.35,
            windScale: 0.08,
            damage: Math.round(25 * flameMult),
            healing: 0,
            blastRadius: 34 + (caster.familiarBookId === 'flame' ? famLv * 2 : 0),
            knockback: 6,
            element: 'flame',
            bouncesLeft: 0,
            fuseFrames: 0,
            homingStrength: 0,
            clusterCount: 0,
            clusterChildRadius: 16,
            clusterChildDamage: 12,
            pierceShield: false,
            isMud: false,
            raisesUndead: false,
            spawnsAura: false,
            spawnsNapalm: false,
            color: '#f97316',
            ageFrames: 0,
            trail: [],
            visualKind: 'fireball',
          });
        }
        return 'handled-resolving';
      }
      if (id === 'rain-of-arrows') {
        const count = 5 + (caster.familiarBookId === 'flame' ? Math.floor(famLv / 2) : 0);
        const dir = ctx.nextRandom() > 0.5 ? 1 : -1;
        for (let i = 0; i < count; i++) {
          const startX = tx - dir * (65 + (i % 3) * 18);
          const dx = tx - startX;
          const dy = Math.max(120, ty - 14);
          const ang = Math.atan2(dy, dx);
          ctx.projectiles.push({
            id: ctx.nextId(`roa-${i}`),
            ownerId: caster.id,
            spellId: id,
            name: spell.name,
            x: startX,
            y: 12 - i * 16,
            vx: roundFix(Math.cos(ang) * 11),
            vy: roundFix(Math.sin(ang) * 11),
            radius: 4.5,
            gravityScale: 0.2,
            windScale: 0.04,
            damage: Math.round(15 * flameMult),
            healing: 0,
            blastRadius: 26 + (caster.familiarBookId === 'flame' ? famLv * 2 : 0),
            knockback: 4.5,
            element: 'flame',
            bouncesLeft: 0,
            fuseFrames: 0,
            homingStrength: 0.3,
            clusterCount: 0,
            clusterChildRadius: 14,
            clusterChildDamage: 10,
            pierceShield: false,
            isMud: false,
            raisesUndead: false,
            spawnsAura: false,
            spawnsNapalm: false,
            color: '#fb923c',
            ageFrames: 0,
            trail: [],
            arrowStage: 'lock',
            arrowTargetX: tx,
            arrowTargetY: ty,
            arrowTurnRadius: 24,
            arrowPassesLeft: 1,
            arrowSpeed: 12,
            visualKind: 'arrow',
          });
        }
        return 'handled-resolving';
      }
      if (id === 'fire-wave') {
        ctx.applyExplosion(
          caster.x,
          caster.y,
          108,
          Math.round(25 * flameMult),
          13.5,
          caster.id,
          'flame',
          false,
          caster.id
        );
        ctx.spawnElementalExplosion(caster.x, caster.y, 96, 'flame');
        return 'handled-end-turn';
      }
      if (id === 'meteor-shower') {
        const enemies = ctx.wizards.filter((w) => w.alive && w.team !== caster.team);
        const targets = enemies.length > 0 ? enemies : [caster];
        for (const t of targets) {
          for (let i = 0; i < 3; i++) {
            ctx.projectiles.push({
              id: ctx.nextId(`mshw-${t.id}-${i}`),
              ownerId: caster.id,
              spellId: id,
              name: spell.name,
              x: t.x + (i - 1) * 26 - 40,
              y: 8 - i * 24,
              vx: 1.8,
              vy: 9.8,
              radius: 7.5,
              gravityScale: 0.42,
              windScale: 0.05,
              damage: Math.round(25 * flameMult),
              healing: 0,
              blastRadius: 42,
              knockback: 7,
              element: 'flame',
              bouncesLeft: 0,
              fuseFrames: 0,
              homingStrength: 0,
              clusterCount: 0,
              clusterChildRadius: 14,
              clusterChildDamage: 10,
              pierceShield: false,
              isMud: false,
              raisesUndead: false,
              spawnsAura: false,
              spawnsNapalm: true,
              spawnsNapalmCount: 4,
              color: '#f97316',
              ageFrames: 0,
              trail: [],
              visualKind: 'fireball',
            });
          }
        }
        return 'handled-resolving';
      }
      if (id === 'volcano') {
        const surfaceY = ctx.terrain.findGroundY(tx, Math.max(20, ty - 44)) ?? ty;
        const vy = Math.min(ctx.waterY - 12, surfaceY);
        ctx.terrain.addTerrainCircle(tx, vy + 8, 22, '#3b1d17');
        ctx.hazards.push({
          id: ctx.nextId('volcano'),
          ownerId: caster.id,
          kind: 'volcano',
          x: tx,
          y: vy,
          radius: 46,
          damage: 25,
          element: 'flame',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#dc2626',
          eruptionLevel: 1,
        });
        spawnVolcanoEruption(
          ctx,
          caster.id,
          tx,
          vy,
          1,
          caster.familiarBookId === 'flame' ? famLv : 0
        );
        ctx.addLog(`${caster.name} raised a Volcano (erupts for 5 turns)!`, 'warn');
        return 'handled-resolving';
      }
      break;
    }

    case 'storm': {
      const famLv = caster.familiarBookId === 'storm' ? caster.familiarLevel : 0;
      if (id === 'chain-lightning') {
        const speed = 13.5;
        const a = params.angleRad;
        const shelter = findShelteringTower(caster, ctx.towers);
        ctx.projectiles.push({
          id: ctx.nextId('chain-ltg'),
          ownerId: caster.id,
          spellId: id,
          name: spell.name,
          x: roundFix(caster.x + Math.cos(a) * 20),
          y: roundFix(caster.y - 6 + Math.sin(a) * 20),
          vx: roundFix(Math.cos(a) * speed),
          vy: roundFix(Math.sin(a) * speed),
          radius: 5.5,
          gravityScale: 0.14,
          windScale: 0.05,
          damage: 25 + famLv * 3,
          healing: 0,
          blastRadius: 34,
          knockback: 6,
          element: 'storm',
          bouncesLeft: 8,
          bounceExplodes: true,
          fuseFrames: 140,
          exitingTowerId: shelter?.id,
          homingStrength: 0,
          clusterCount: 0,
          clusterChildRadius: 16,
          clusterChildDamage: 12,
          pierceShield: false,
          isMud: false,
          raisesUndead: false,
          spawnsAura: false,
          spawnsNapalm: false,
          color: '#38bdf8',
          ageFrames: 0,
          trail: [],
          visualKind: 'lightning',
        });
        return 'handled-resolving';
      }
      if (id === 'hurricane') {
        // Pure displacement + clears nearby napalm patches
        for (const h of ctx.hazards) {
          if (h.kind === 'napalm' && Math.hypot(h.x - tx, h.y - ty) <= 165) {
            h.turnsRemaining = 0;
            h.napalmConsumed = true;
          }
        }
        for (const wiz of ctx.wizards) {
          if (!wiz.alive) continue;
          const d = Math.hypot(wiz.x - tx, wiz.y - ty);
          if (d <= 155) {
            const pushDir = wiz.x >= tx ? 1 : -1;
            const scale = Math.max(0.5, 1 - d / 170);
            wiz.vx = roundFix(wiz.vx + pushDir * 13 * scale);
            wiz.vy = roundFix(wiz.vy - 8.8 * scale);
            wiz.grounded = false;
          }
        }
        for (const m of ctx.minions) {
          if (!m.alive) continue;
          const d = Math.hypot(m.x - tx, m.y - ty);
          if (d <= 155) {
            const pushDir = m.x >= tx ? 1 : -1;
            const scale = Math.max(0.5, 1 - d / 170);
            m.vx = roundFix(m.vx + pushDir * 12 * scale);
            m.vy = roundFix(m.vy - 8.2 * scale);
            m.grounded = false;
          }
        }
        ctx.pushVisualEffect({
          kind: 'shockwave',
          x: tx,
          y: ty,
          radius: 140,
          color: '#7dd3fc',
          secondaryColor: '#ffffff',
          life: 24,
          maxLife: 24,
          seed: Math.floor(ctx.vfxRandom() * 10000),
        });
        ctx.spawnBurst(tx, ty, '#e0f2fe', 26);
        return 'handled-end-turn';
      }
      if (id === 'storm') {
        const cy = Math.max(55, Math.min(ctx.waterY - 140, ty - 110));
        ctx.hazards.push({
          id: ctx.nextId('stormcld'),
          ownerId: caster.id,
          kind: 'storm-cloud',
          x: tx,
          y: cy,
          radius: 88,
          damage: 25,
          element: 'storm',
          turnsRemaining: 3,
          maxTurns: 3,
          color: '#38bdf8',
        });
        triggerStormCloudBolts(ctx, caster.id, tx, cy, famLv);
        return 'handled-end-turn';
      }
      if (id === 'storm-shield') {
        caster.stormShieldTurns = 5;
        caster.stormShieldZappedIds = [];
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Storm Shield (5t)', '#38bdf8');
        ctx.spawnBurst(caster.x, caster.y, '#38bdf8', 16);
        return 'handled-end-turn';
      }
      if (id === 'wind-shield') {
        caster.windShieldTurns = 3;
        if (famLv >= 5) {
          caster.flying = true;
          caster.flightExpiresAtTurnEnd = false;
        }
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Wind Shield (3t)', '#7dd3fc');
        ctx.spawnBurst(caster.x, caster.y, '#7dd3fc', 16);
        return 'handled-end-turn';
      }
      if (id === 'whistling-winds') {
        caster.flying = true;
        caster.flightExpiresAtTurnEnd = true;
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Whistling Winds!', '#7dd3fc');
        ctx.spawnBurst(caster.x, caster.y, '#e0f2fe', 14);
        return 'handled-free-action';
      }
      break;
    }

    case 'frost': {
      const frostLv = caster.familiarBookId === 'frost' ? caster.familiarLevel : 0;
      if (id === 'ice-shield') {
        const charges = 4 + frostLv;
        caster.iceShieldCharges = charges;
        // Construct protective thin curved ice arch without ending turn
        for (let a = -2.4; a <= -0.7; a += 0.35) {
          ctx.terrain.addTerrainCircle(
            caster.x + Math.cos(a) * 30,
            caster.y + Math.sin(a) * 30,
            6,
            '#bae6fd'
          );
        }
        ctx.spawnBurst(caster.x, caster.y, '#bae6fd', 18);
        ctx.spawnFloatingText(caster.x, caster.y - 28, `Ice Shield (${charges})`, '#bae6fd');
        return 'handled-free-action';
      }
      if (id === 'frost-leap') {
        const maxSpd = 10 + frostLv * 1.4;
        const spd = Math.max(3, (Math.max(10, Math.min(100, params.power)) / 100) * maxSpd);
        caster.vx = roundFix(Math.cos(params.angleRad) * spd);
        caster.vy = roundFix(Math.sin(params.angleRad) * spd - 2);
        caster.grounded = false;
        ctx.spawnBurst(caster.x, caster.y, '#bae6fd', 18);
        ctx.spawnFloatingText(caster.x, caster.y - 24, 'Frost Leap!', '#bae6fd');
        return 'handled-free-action';
      }
      if (id === 'blizzard') {
        const cy = Math.max(55, Math.min(ctx.waterY - 140, ty - 110));
        ctx.hazards.push({
          id: ctx.nextId('bliz'),
          ownerId: caster.id,
          kind: 'blizzard-cloud',
          x: tx,
          y: cy,
          radius: 92,
          damage: 20,
          element: 'frost',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#bae6fd',
        });
        spawnSnowShower(ctx, caster.id, tx, cy + 16, 14, 140);
        return 'handled-resolving';
      }
      break;
    }

    case 'underdark': {
      if (id === 'soul-siphon') {
        ctx.applyExplosion(tx, ty, 44, cfg.damage || 30, 5, caster.id, 'death', false);
        const heal = Math.min(caster.maxHp - caster.hp, 25);
        caster.hp += heal;
        for (const m of ctx.minions) {
          if (m.alive && m.undead && m.ownerId === caster.id && Math.hypot(m.x - tx, m.y - ty) <= 84) {
            const mh = Math.min(m.maxHp - m.hp, 25);
            m.hp += mh;
            if (mh > 0) ctx.spawnFloatingText(m.x, m.y - 18, `+${mh}`, '#c084fc');
          }
        }
        if (caster.familiarBookId === 'underdark' && caster.familiarLevel > 0 && caster.soulJarX === null) {
          caster.soulJarX = caster.x;
          caster.soulJarY = caster.y;
        }
        ctx.spawnFloatingText(caster.x, caster.y - 26, `+${heal} Siphon`, '#a855f7');
        return 'handled-end-turn';
      }
      if (id === 'curse-of-death') {
        let count = 0;
        for (const m of ctx.minions) {
          if (m.alive && m.classification === 'living' && Math.hypot(m.x - tx, m.y - ty) <= 74) {
            m.cursedByOwnerId = caster.id;
            m.curseTurns = 5;
            count += 1;
            ctx.spawnFloatingText(m.x, m.y - 22, 'Cursed (5t)', '#c084fc');
          }
        }
        ctx.spawnBurst(tx, ty, '#a855f7', count > 0 ? 18 : 10);
        if (count === 0) {
          ctx.spawnFloatingText(tx, ty - 20, 'Curse Missed', '#a855f7');
        }
        return 'handled-end-turn';
      }
      if (id === 'rain-of-chaos') {
        for (let i = 0; i < 7; i++) {
          const rx = tx + (i - 3) * 28;
          ctx.projectiles.push({
            id: ctx.nextId(`chaos-${i}`),
            ownerId: caster.id,
            spellId: id,
            name: spell.name,
            x: rx,
            y: 10 - i * 16,
            vx: roundFix((ctx.nextRandom() - 0.5) * 4.4),
            vy: 8.8,
            radius: 7,
            gravityScale: 0.48,
            windScale: 0.1,
            damage: 25,
            healing: 0,
            blastRadius: 34,
            knockback: 7,
            element: 'death',
            bouncesLeft: 3,
            bounceExplodes: true,
            fuseFrames: 0,
            homingStrength: 0,
            clusterCount: 0,
            clusterChildRadius: 16,
            clusterChildDamage: 12,
            pierceShield: false,
            isMud: false,
            raisesUndead: true,
            spawnsAura: false,
            spawnsNapalm: false,
            color: '#a855f7',
            ageFrames: 0,
            trail: [],
            visualKind: 'skull',
          });
        }
        return 'handled-resolving';
      }
      break;
    }
  }

  return 'fallback';
}
