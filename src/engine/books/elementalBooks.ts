import type { BookCastParams, BookCastResult, BookEngineContext } from './types';
import { applySanctuaryPurge } from '../damageMatrix';
import { createMinionEntity } from '../minionCatalog';
import { roundFix } from '../physics';
import { findShelteringTower } from '../towerMechanics';
import type { ArenaSeason } from '../../types/match';

const SEASONS: Array<Exclude<ArenaSeason, null>> = ['spring', 'summer', 'autumn', 'winter'];

export function spawnRisingStarDrop(
  ctx: BookEngineContext,
  ownerId: string,
  tx: number,
  ty: number,
  stage: number
): void {
  const isFinale = stage >= 5;
  const count = isFinale ? 1 : 2;
  for (let i = 0; i < count; i++) {
    const sx = isFinale ? tx : tx + (i === 0 ? -18 : 18);
    ctx.projectiles.push({
      id: ctx.nextId(`rstar-${stage}-${i}`),
      ownerId,
      spellId: 'rising-star',
      name: isFinale ? 'Rising Star Finale' : 'Rising Star',
      x: roundFix(Math.max(24, Math.min(ctx.terrain.width - 24, sx))),
      y: 10 - i * 24,
      vx: 0,
      vy: isFinale ? 11.2 : 9.4,
      radius: isFinale ? 11 : 6.5,
      gravityScale: 0.35,
      windScale: 0.04,
      damage: isFinale ? 125 : 45,
      healing: 0,
      blastRadius: isFinale ? 68 : 36,
      knockback: isFinale ? 12 : 6,
      element: 'light',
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
      color: '#fde047',
      ageFrames: 0,
      trail: [],
      visualKind: 'star',
    });
  }
  ctx.spawnBurst(tx, ty, '#fef08a', isFinale ? 26 : 12);
}

export function spawnEnglishSummerRain(
  ctx: BookEngineContext,
  ownerId: string,
  cx: number,
  cy: number,
  stage: number
): void {
  // Modeled distribution of the 580 possible damage across five increasing waves.
  const count = [10, 16, 22, 30, 38][stage - 1] ?? 0;
  for (let i = 0; i < count; i++) {
    const frac = i / (count - 1) - 0.5;
    const sx = Math.max(18, Math.min(ctx.terrain.width - 18, cx + frac * 130 + (ctx.nextRandom() - 0.5) * 16));
    ctx.projectiles.push({
      id: ctx.nextId(`esum-${stage}-${i}`),
      ownerId,
      spellId: 'english-summer',
      name: 'Summer Rain',
      x: roundFix(sx),
      y: roundFix(Math.max(12, cy - (i % 4) * 12)),
      vx: roundFix((ctx.nextRandom() - 0.5) * 1.2),
      vy: roundFix(6.2 + (i % 3) * 1.1),
      radius: 4,
      gravityScale: 0.45,
      windScale: 0.25,
      damage: 5,
      healing: 0,
      blastRadius: 0,
      isWaterDroplet: true,
      knockback: 1.5,
      element: 'water',
      isFreshWater: true,
      noTerrainDamage: true,
      bouncesLeft: 0,
      fuseFrames: 0,
      homingStrength: 0,
      clusterCount: 0,
      clusterChildRadius: 12,
      clusterChildDamage: 3,
      pierceShield: false,
      isMud: false,
      raisesUndead: false,
      spawnsAura: false,
      spawnsNapalm: false,
      color: '#38bdf8',
      ageFrames: 0,
      trail: [],
      visualKind: 'water',
    });
  }
}

export function spawnMaelstromEruption(
  ctx: BookEngineContext,
  ownerId: string,
  tx: number,
  ty: number
): void {
  const baseY = Math.min(ctx.waterY - 6, ty + 14);
  for (let i = 0; i < 10; i++) {
    const spread = (i / 9 - 0.5) * 0.95;
    const a = -Math.PI / 2 + spread;
    const spd = 7.2 + (i % 3) * 1.3;
    ctx.projectiles.push({
      id: ctx.nextId(`mael-${i}`),
      ownerId,
      spellId: 'maelstrom',
      name: 'Maelstrom Surge',
      x: roundFix(tx + (i - 4.5) * 5),
      y: roundFix(baseY - 6),
      vx: roundFix(Math.cos(a) * spd),
      vy: roundFix(Math.sin(a) * spd),
      radius: 5.5,
      gravityScale: 0.68,
      windScale: 0.15,
      damage: 12,
      healing: 0,
      blastRadius: 30,
      knockback: 10,
      element: 'normal',
      bouncesLeft: 1,
      fuseFrames: 0,
      homingStrength: 0,
      clusterCount: 0,
      clusterChildRadius: 14,
      clusterChildDamage: 8,
      pierceShield: false,
      isMud: false,
      raisesUndead: false,
      spawnsAura: false,
      spawnsNapalm: false,
      pullInward: true,
      color: '#0ea5e9',
      ageFrames: 0,
      trail: [],
      visualKind: 'water',
    });
  }
  for (const wiz of ctx.wizards) {
    if (wiz.alive && Math.hypot(wiz.x - tx, wiz.y - baseY) <= 68) {
      wiz.vy = roundFix(wiz.vy - 8.2);
      wiz.grounded = false;
    }
  }
  ctx.spawnBurst(tx, baseY - 12, '#38bdf8', 22);
}

export function triggerMorningSunBeam(
  ctx: BookEngineContext,
  ownerId: string,
  tx: number,
  ty: number
): void {
  const caster = ctx.wizards.find((w) => w.id === ownerId);
  const ownerTeam = caster?.team ?? 0;
  ctx.pushVisualEffect({
    kind: 'beam',
    x: tx,
    y: 0,
    x2: tx,
    y2: ty,
    radius: 30,
    color: '#fde047',
    secondaryColor: '#ffffff',
    life: 24,
    maxLife: 24,
    seed: Math.floor(ctx.vfxRandom() * 10000),
  });
  ctx.terrain.carveCircle(tx, ty, 20);
  for (const wiz of ctx.wizards) {
    if (!wiz.alive || wiz.team === ownerTeam) continue;
    if (Math.abs(wiz.x - tx) <= 36 && wiz.y <= ty + 28) {
      ctx.damageWizard(wiz, 35, ownerId, 'light', false, 'morning-sun');
    }
  }
  for (const m of ctx.minions) {
    if (!m.alive || m.team === ownerTeam) continue;
    if (Math.abs(m.x - tx) <= 32 + m.radius && m.y <= ty + 28) {
      ctx.damageMinion(m, 35, ownerId, 'light', 6, tx);
    }
  }
  ctx.spawnBurst(tx, ty, '#fef08a', 18);
}

export function castElementalBookSpell(
  ctx: BookEngineContext,
  params: BookCastParams
): BookCastResult {
  const { caster, spell, targetX, targetY, accent } = params;
  const id = spell.id;
  const tx = Math.max(24, Math.min(ctx.terrain.width - 24, targetX));
  const ty = Math.max(24, Math.min(ctx.waterY - 18, targetY));

  switch (spell.bookId) {
    case 'overlight': {
      if (id === 'sphere-of-healing') {
        ctx.pushVisualEffect({
          kind: 'nova',
          x: tx,
          y: ty,
          radius: 48,
          color: '#fef08a',
          secondaryColor: '#4ade80',
          life: 20,
          maxLife: 20,
          seed: Math.floor(ctx.vfxRandom() * 10000),
        });
        ctx.spawnBurst(tx, ty, '#fef08a', 20);
        for (const wiz of ctx.wizards) {
          if (!wiz.alive) continue;
          if (Math.hypot(wiz.x - tx, wiz.y - ty) <= 46) {
            if (wiz.lichForm) {
              ctx.damageWizard(wiz, 50, caster.id, 'light', false, id);
            } else {
              const healed = Math.min(wiz.maxHp - wiz.hp, 25);
              wiz.hp += healed;
              ctx.spawnFloatingText(wiz.x, wiz.y - 24, `+${healed} Heal`, '#4ade80');
            }
          }
        }
        for (const m of ctx.minions) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - tx, m.y - ty) <= 46) {
            if (m.classification === 'undead') {
              ctx.damageMinion(m, 50, caster.id, 'light', 9.5, tx);
            } else {
              const healed = Math.min(m.maxHp - m.hp, 25);
              m.hp += healed;
              ctx.spawnFloatingText(m.x, m.y - 18, `+${healed}`, '#4ade80');
            }
          }
        }
        return 'handled-end-turn';
      }
      if (id === 'forest-seed') {
        ctx.terrain.addTerrainRect(tx, ty - 26, 20, 64, '#854d0e');
        ctx.terrain.addTerrainCircle(tx, ty - 58, 26, '#facc15');
        ctx.spawnBurst(tx, ty - 30, '#fef08a', 18);
        ctx.spawnFloatingText(tx, ty - 56, 'Sacred Tree!', '#fef08a');
        return 'handled-end-turn';
      }
      if (id === 'radiant-ward') {
        caster.shield = Math.min(150, caster.shield + 30);
        ctx.pushVisualEffect({
          kind: 'nova',
          x: caster.x,
          y: caster.y,
          radius: 72,
          color: '#fef08a',
          secondaryColor: '#ffffff',
          life: 20,
          maxLife: 20,
          seed: Math.floor(ctx.vfxRandom() * 10000),
        });
        for (const wiz of ctx.wizards) {
          if (wiz.alive && wiz.id !== caster.id && wiz.team !== caster.team && Math.hypot(wiz.x - caster.x, wiz.y - caster.y) <= 74) {
            ctx.damageWizard(wiz, 35, caster.id, 'light', false, id);
          }
        }
        for (const m of ctx.minions) {
          if (m.alive && m.team !== caster.team && Math.hypot(m.x - caster.x, m.y - caster.y) <= 74) {
            ctx.damageMinion(m, 35, caster.id, 'light', 7, caster.x);
          }
        }
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Radiant Ward (+30)', '#fef08a');
        return 'handled-end-turn';
      }
      if (id === 'shining-power') {
        caster.shiningPowerActive = true;
        caster.flying = true;
        caster.entangled = false;
        ctx.spawnBurst(caster.x, caster.y, '#fef08a', 24);
        ctx.spawnFloatingText(caster.x, caster.y - 28, 'Shining Power!', '#fef08a');
        return 'handled-end-turn';
      }
      if (id === 'sky-ray') {
        ctx.pushVisualEffect({
          kind: 'beam',
          x: tx,
          y: 0,
          x2: tx,
          y2: ty,
          radius: 26,
          color: '#fef08a',
          secondaryColor: '#ffffff',
          life: 22,
          maxLife: 22,
          seed: Math.floor(ctx.vfxRandom() * 10000),
        });
        ctx.applyExplosion(tx, ty, 40, 50, 6, caster.id, 'light', true);
        ctx.spawnElementalExplosion(tx, ty, 42, 'light');
        return 'handled-end-turn';
      }
      if (id === 'rising-star') {
        ctx.hazards.push({
          id: ctx.nextId('rstar-haz'),
          ownerId: caster.id,
          kind: 'rising-star',
          x: tx,
          y: ty,
          radius: 56,
          damage: 45,
          element: 'light',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#fef08a',
          eruptionLevel: 1,
        });
        spawnRisingStarDrop(ctx, caster.id, tx, ty, 1);
        return 'handled-resolving';
      }
      if (id === 'sanctuary') {
        ctx.hazards.push({
          id: ctx.nextId('sanc'),
          ownerId: caster.id,
          kind: 'sanctuary',
          x: tx,
          y: ty,
          radius: 74,
          damage: 0,
          element: 'light',
          turnsRemaining: 4,
          maxTurns: 4,
          color: '#fef08a',
        });
        for (const wiz of ctx.wizards) {
          if (wiz.alive && Math.hypot(wiz.x - tx, wiz.y - ty) <= 74) {
            if (applySanctuaryPurge(wiz)) {
              ctx.spawnFloatingText(wiz.x, wiz.y - 26, 'Purged!', '#fef08a');
            }
          }
        }
        ctx.spawnBurst(tx, ty, '#fef08a', 20);
        return 'handled-end-turn';
      }
      break;
    }

    case 'nature': {
      const natureLv = caster.familiarBookId === 'nature' ? caster.familiarLevel : 0;
      if (id === 'vine-bridge') {
        // Draw solid walkable vine bridge between caster feet and target click without ending turn
        const sx = caster.x;
        const sy = caster.y + 10;
        const maxBridge = 220 + natureLv * 32;
        const dist = Math.max(24, Math.min(maxBridge, Math.hypot(tx - sx, ty - sy)));
        const angle = Math.atan2(ty - sy, tx - sx);
        const steps = Math.max(4, Math.ceil(dist / 12));
        for (let i = 1; i <= steps; i++) {
          const px = sx + Math.cos(angle) * ((dist * i) / steps);
          const py = sy + Math.sin(angle) * ((dist * i) / steps);
          ctx.terrain.addTerrainCircle(px, py, 7, '#22c55e');
        }
        ctx.spawnBurst(tx, ty, '#22c55e', 14);
        ctx.spawnFloatingText(tx, ty - 18, 'Vine Bridge!', '#4ade80');
        return 'handled-free-action';
      }
      if (id === 'vine-whip') {
        const a = params.angleRad;
        const endX = roundFix(caster.x + Math.cos(a) * 114);
        const endY = roundFix(caster.y - 6 + Math.sin(a) * 114);
        ctx.pushVisualEffect({
          kind: 'beam',
          x: caster.x,
          y: caster.y - 8,
          x2: endX,
          y2: endY,
          radius: 14,
          color: '#22c55e',
          secondaryColor: '#bbf7d0',
          life: 18,
          maxLife: 18,
          seed: Math.floor(ctx.vfxRandom() * 10000),
        });
        for (const reach of [34, 60, 86]) {
          const lx = roundFix(caster.x + Math.cos(a) * reach);
          const ly = roundFix(caster.y - 6 + Math.sin(a) * reach);
          ctx.applyExplosion(lx, ly, 26, 12, 3.5, caster.id, 'nature', false, caster.id);
        }
        ctx.applyExplosion(endX, endY, 38, 30, 9.5, caster.id, 'nature', false, caster.id);
        ctx.spawnBurst(endX, endY, '#4ade80', 16);
        return 'handled-end-turn';
      }
      if (id === 'flurry') {
        const origins = ctx.minions.filter(
          (m) => m.alive && m.ownerId === caster.id && m.spellId === 'summon-elves'
        );
        const perElf = 3 + 2 * natureLv;
        const totalArrows = origins.length > 0 ? origins.length * perElf : perElf;
        for (let i = 0; i < totalArrows; i++) {
          const src = origins.length > 0 ? origins[i % origins.length] : null;
          const sx = src ? src.x : caster.x + (i % 3 - 1) * 16;
          const sy = src ? src.y - 12 : Math.max(20, caster.y - 26 - Math.floor(i / 3) * 12);
          const spread = ((i % perElf) - (perElf - 1) / 2) * 0.045;
          const ang = Math.atan2(ty - sy, tx - sx) + spread;
          ctx.projectiles.push({
            id: ctx.nextId(`flurry-${i}`),
            ownerId: caster.id,
            spellId: id,
            name: spell.name,
            x: roundFix(sx),
            y: roundFix(sy),
            vx: roundFix(Math.cos(ang) * 10.5),
            vy: roundFix(Math.sin(ang) * 10.5),
            radius: 4.5,
            gravityScale: 0.35,
            windScale: 0.1,
            damage: 20,
            healing: 0,
            blastRadius: 26,
            knockback: 4.5,
            element: 'nature',
            bouncesLeft: 0,
            fuseFrames: 0,
            homingStrength: 0.22,
            clusterCount: 0,
            clusterChildRadius: 14,
            clusterChildDamage: 10,
            pierceShield: false,
            isMud: false,
            raisesUndead: false,
            spawnsAura: false,
            spawnsNapalm: false,
            color: '#4ade80',
            ageFrames: 0,
            trail: [],
            arrowStage: 'lock',
            arrowTargetX: tx,
            arrowTargetY: ty,
            arrowTurnRadius: 84,
            arrowPassesLeft: 2,
            arrowSpeed: 10.5,
            visualKind: 'arrow',
          });
        }
        return 'handled-resolving';
      }
      if (id === 'natures-wrath') {
        ctx.hazards.push({
          id: ctx.nextId('nwrath'),
          ownerId: caster.id,
          kind: 'natures-wrath',
          x: tx,
          y: ty,
          radius: 68,
          damage: 15,
          element: 'nature',
          turnsRemaining: 4,
          maxTurns: 4,
          color: '#22c55e',
        });
        for (const trap of ctx.traps) {
          if (trap.alive && trap.kind === 'thorn-mine') {
            trap.alive = false;
            ctx.applyExplosion(trap.x, trap.y, 44, trap.damage, 6, caster.id, 'nature', false);
            ctx.spawnBurst(trap.x, trap.y, '#22c55e', 14);
          }
        }
        ctx.spawnBurst(tx, ty - 24, '#4ade80', 22);
        ctx.spawnFloatingText(tx, ty - 42, "Nature's Wrath!", '#4ade80');
        return 'handled-end-turn';
      }
      if (id === 'vine-bloom') {
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const bx = roundFix(caster.x + Math.cos(a) * 38);
          const by = roundFix(caster.y - 6 + Math.sin(a) * 38);
          ctx.terrain.addTerrainCircle(bx, by, 14, '#16a34a');
          ctx.traps.push({
            id: ctx.nextId(`vbloom-mine-${i}`),
            ownerId: caster.id,
            team: caster.team,
            kind: 'thorn-mine',
            x: bx,
            y: by - 12,
            radius: 14,
            damage: 25,
            invisibleToEnemies: false,
            turnsRemaining: 8,
            color: '#22c55e',
            alive: true,
          });
        }
        ctx.applyExplosion(caster.x, caster.y, 58, 45, 8.5, caster.id, 'nature', false, caster.id);
        ctx.spawnElementalExplosion(caster.x, caster.y, 54, 'nature');
        return 'handled-end-turn';
      }
      if (id === 'forestation') {
        for (const ox of [-84, -42, 0, 42, 84]) {
          const rx = Math.max(24, Math.min(ctx.terrain.width - 24, tx + ox));
          ctx.terrain.addTerrainRect(rx, ty - 24, 18, 56, '#15803d');
          ctx.terrain.addTerrainCircle(rx, ty - 54, 22, '#22c55e');
        }
        ctx.spawnBurst(tx, ty - 24, '#4ade80', 26);
        return 'handled-end-turn';
      }
      break;
    }

    case 'seas': {
      if (id === 'deluge') {
        for (let i = 0; i < 30; i++) {
          const frac = i / 29 - 0.5;
          const sx = Math.max(18, Math.min(ctx.terrain.width - 18, tx + frac * 116 + (ctx.nextRandom() - 0.5) * 14));
          ctx.projectiles.push({
            id: ctx.nextId(`deluge-${i}`),
            ownerId: caster.id,
            spellId: id,
            name: spell.name,
            x: roundFix(sx),
            y: roundFix(10 - (i % 6) * 20),
            vx: roundFix((ctx.nextRandom() - 0.5) * 1.4),
            vy: roundFix(7.8 + (i % 4) * 1.05),
            radius: 4,
            gravityScale: 0.45,
            windScale: 0.22,
            damage: 3,
            healing: 0,
            blastRadius: 0,
            isWaterDroplet: true,
            knockback: 1.5,
            element: 'water',
            isFreshWater: true,
            noTerrainDamage: true,
            bouncesLeft: 0,
            fuseFrames: 0,
            homingStrength: 0,
            clusterCount: 0,
            clusterChildRadius: 12,
            clusterChildDamage: 3,
            pierceShield: false,
            isMud: false,
            raisesUndead: false,
            spawnsAura: false,
            spawnsNapalm: false,
            color: '#38bdf8',
            ageFrames: 0,
            trail: [],
            visualKind: 'water',
          });
        }
        return 'handled-resolving';
      }
      if (id === 'maelstrom') {
        ctx.hazards.push({
          id: ctx.nextId('mael-haz'),
          ownerId: caster.id,
          kind: 'maelstrom',
          x: tx,
          y: Math.min(ctx.waterY - 6, ty),
          radius: 74,
          damage: 25,
          element: 'normal',
          turnsRemaining: 3,
          maxTurns: 3,
          color: '#0ea5e9',
          eruptionLevel: 1,
        });
        spawnMaelstromEruption(ctx, caster.id, tx, ty);
        return 'handled-resolving';
      }
      if (id === 'english-summer') {
        const cy = Math.max(55, Math.min(ctx.waterY - 140, ty - 110));
        ctx.hazards.push({
          id: ctx.nextId('esum-haz'),
          ownerId: caster.id,
          kind: 'rain-cloud',
          x: tx,
          y: cy,
          radius: 90,
          damage: 15,
          element: 'water',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#38bdf8',
          eruptionLevel: 1,
        });
        spawnEnglishSummerRain(ctx, caster.id, tx, cy + 14, 1);
        return 'handled-resolving';
      }
      if (id === 'oceans-fury') {
        ctx.raiseWater(64);
        ctx.spawnWaterSplash(ctx.terrain.width * 0.25, ctx.waterY, '#38bdf8');
        ctx.spawnWaterSplash(ctx.terrain.width * 0.5, ctx.waterY, '#38bdf8');
        ctx.spawnWaterSplash(ctx.terrain.width * 0.75, ctx.waterY, '#38bdf8');
        for (let i = 0; i < 8; i++) {
          const sy = Math.max(60, ctx.waterY - 30 - i * 24);
          ctx.projectiles.push({
            id: ctx.nextId(`ofury-l-${i}`),
            ownerId: caster.id,
            spellId: id,
            name: 'Salt Wave',
            x: 14,
            y: roundFix(sy),
            vx: roundFix(10.5 + (i % 3) * 1.4),
            vy: roundFix(-2.6 - (i % 3) * 0.8),
            radius: 7.5,
            gravityScale: 0.42,
            windScale: 0.05,
            damage: 25,
            healing: 0,
            blastRadius: 36,
            knockback: 12,
            element: 'normal',
            bouncesLeft: 1,
            fuseFrames: 0,
            homingStrength: 0,
            clusterCount: 0,
            clusterChildRadius: 16,
            clusterChildDamage: 10,
            pierceShield: false,
            isMud: false,
            raisesUndead: false,
            spawnsAura: false,
            spawnsNapalm: false,
            color: '#0284c7',
            ageFrames: 0,
            trail: [],
            visualKind: 'water',
          });
          ctx.projectiles.push({
            id: ctx.nextId(`ofury-r-${i}`),
            ownerId: caster.id,
            spellId: id,
            name: 'Salt Wave',
            x: ctx.terrain.width - 14,
            y: roundFix(sy),
            vx: roundFix(-(10.5 + (i % 3) * 1.4)),
            vy: roundFix(-2.6 - (i % 3) * 0.8),
            radius: 7.5,
            gravityScale: 0.42,
            windScale: 0.05,
            damage: 25,
            healing: 0,
            blastRadius: 36,
            knockback: 12,
            element: 'normal',
            bouncesLeft: 1,
            fuseFrames: 0,
            homingStrength: 0,
            clusterCount: 0,
            clusterChildRadius: 16,
            clusterChildDamage: 10,
            pierceShield: false,
            isMud: false,
            raisesUndead: false,
            spawnsAura: false,
            spawnsNapalm: false,
            color: '#0284c7',
            ageFrames: 0,
            trail: [],
            visualKind: 'water',
          });
        }
        ctx.spawnFloatingText(caster.x, caster.y - 32, "OCEAN'S FURY! Flood +64px", '#38bdf8');
        return 'handled-resolving';
      }
      break;
    }

    case 'cogs': {
      const cogsLv = caster.familiarBookId === 'cogs' ? caster.familiarLevel : 0;
      if (id === 'cog-fall') {
        ctx.projectiles.push({
          id: ctx.nextId('cogfall'),
          ownerId: caster.id,
          spellId: id,
          name: spell.name,
          x: tx,
          y: 18,
          vx: (caster.facing || 1) * 2.5,
          vy: 5.5,
          radius: 13,
          gravityScale: 0.95,
          windScale: 0.05,
          damage: 50,
          healing: 0,
          blastRadius: 44,
          knockback: 8.5,
          element: 'normal',
          bouncesLeft: 4,
          bounceExplodes: true,
          solidifiesOnStop: true,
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
          color: '#f59e0b',
          ageFrames: 0,
          trail: [],
          visualKind: 'gear',
        });
        return 'handled-resolving';
      }
      if (id === 'static-shield') {
        caster.staticShieldTurns = 3;
        ctx.spawnBurst(caster.x, caster.y, '#38bdf8', 18);
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Static Shield (3t)!', '#7dd3fc');
        return 'handled-end-turn';
      }
      if (id === 'time-dilation') {
        const bonus = 5 * Math.max(1, cogsLv);
        ctx.addTurnSeconds(bonus);
        ctx.spawnFloatingText(caster.x, caster.y - 26, `+${bonus}s Time`, '#f59e0b');
        return 'handled-free-action';
      }
      if (id === 'redo') {
        if (ctx.restoreLastTurnSnapshot()) {
          for (const w of ctx.wizards) {
            w.chargesUsed = { redo: 1 };
            w.cooldowns = {};
          }
          ctx.spawnFloatingText(caster.x, caster.y - 28, 'REDO RESTORED!', '#f59e0b');
          ctx.addLog(`${caster.name} rewound the arena & spellbooks with Redo!`, 'warn');
        }
        return 'handled-end-turn';
      }
      break;
    }

    case 'seasons': {
      const seaLv = caster.familiarBookId === 'seasons' ? caster.familiarLevel : 0;
      if (id === 'life-dew') {
        const bees = ctx.minions.filter(
          (m) => m.alive && m.ownerId === caster.id && m.spellId === 'summon-monarchs' && Math.hypot(m.x - tx, m.y - ty) <= 92
        );
        let consumed = 0;
        for (const bee of bees.slice(0, 2)) {
          bee.hp = 0;
          bee.alive = false;
          consumed += 1;
        }
        const pot = Math.min(40 + consumed * 15, 25 + seaLv * 3 + consumed * 15);
        for (const wiz of ctx.wizards) {
          if (!wiz.alive || Math.hypot(wiz.x - tx, wiz.y - ty) > 48) continue;
          if (wiz.team === caster.team) {
            const h = Math.min(wiz.maxHp - wiz.hp, pot);
            wiz.hp += h;
            ctx.spawnFloatingText(wiz.x, wiz.y - 24, `+${h} Dew`, '#4ade80');
          } else {
            ctx.damageWizard(wiz, pot, caster.id, 'nature', false, id);
          }
        }
        for (const m of ctx.minions) {
          if (!m.alive || Math.hypot(m.x - tx, m.y - ty) > 48) continue;
          if (m.team === caster.team) {
            const h = Math.min(m.maxHp - m.hp, pot);
            m.hp += h;
          } else {
            ctx.damageMinion(m, pot, caster.id, 'nature', 4, tx);
          }
        }
        ctx.spawnBurst(tx, ty, '#4ade80', 18);
        return 'handled-end-turn';
      }
      if (id === 'morning-sun') {
        ctx.hazards.push({
          id: ctx.nextId('msun'),
          ownerId: caster.id,
          kind: 'morning-sun',
          x: tx,
          y: ty,
          radius: 44,
          damage: 35,
          element: 'light',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#fde047',
          eruptionLevel: 1,
        });
        triggerMorningSunBeam(ctx, caster.id, tx, ty);
        return 'handled-end-turn';
      }
      if (id === 'autumn-leaves') {
        ctx.hazards.push({
          id: ctx.nextId('leaves'),
          ownerId: caster.id,
          kind: 'autumn-leaves',
          x: tx,
          y: ty,
          radius: 48,
          damage: 20 + seaLv * 2,
          element: 'nature',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#f97316',
        });
        ctx.spawnBurst(tx, ty - 16, '#fb923c', 20);
        return 'handled-end-turn';
      }
      if (id === 'butterfly-jar') {
        ctx.traps.push({
          id: ctx.nextId('bjar'),
          ownerId: caster.id,
          team: caster.team,
          kind: 'butterfly-jar',
          x: tx,
          y: ty,
          radius: 26,
          damage: 0,
          invisibleToEnemies: false,
          turnsRemaining: 5,
          color: '#7dd3fc',
          alive: true,
        });
        for (const m of ctx.minions) {
          if (m.alive && m.maxHp <= 75 && Math.hypot(m.x - tx, m.y - ty) <= 44) {
            m.trappedInJar = true;
            m.vx = 0;
            m.vy = 0;
            ctx.spawnFloatingText(m.x, m.y - 22, 'Jarred!', '#7dd3fc');
            break;
          }
        }
        ctx.spawnBurst(tx, ty, '#bae6fd', 14);
        return 'handled-end-turn';
      }
      if (id === 'the-four-seasons') {
        const idx = ctx.arenaSeason ? SEASONS.indexOf(ctx.arenaSeason) : -1;
        const nextSeason = SEASONS[(idx + 1) % SEASONS.length];
        ctx.setArenaSeason(nextSeason);
        ctx.addTurnSeconds(3);
        ctx.applyExplosion(tx, ty, 44, 30, 6, caster.id, 'nature', false);
        ctx.spawnFloatingText(caster.x, caster.y - 30, `Season: ${nextSeason.toUpperCase()} (+3s)`, '#4ade80');
        ctx.addLog(`The arena shifts to ${nextSeason.toUpperCase()}!`, 'info');
        return 'handled-end-turn';
      }
      if (id === 'breeze') {
        const dir = caster.facing || 1;
        ctx.setWind(dir * 0.14);
        for (const wiz of ctx.wizards) {
          if (!wiz.alive || wiz.id === caster.id || findShelteringTower(wiz, ctx.towers)) continue;
          wiz.vx = roundFix(wiz.vx + dir * 7.5);
          wiz.vy = roundFix(wiz.vy - 3.5);
          wiz.grounded = false;
          if (wiz.flying && !wiz.shiningPowerActive) {
            wiz.flying = false;
            ctx.spawnFloatingText(wiz.x, wiz.y - 28, 'Wind Grounded!', '#86efac');
          }
        }
        for (const h of ctx.hazards) {
          if (h.kind === 'autumn-leaves') {
            h.x = Math.max(24, Math.min(ctx.terrain.width - 24, h.x + dir * 65));
          }
        }
        ctx.spawnFloatingText(caster.x, caster.y - 24, 'Breeze!', '#86efac');
        return 'handled-end-turn';
      }
      break;
    }

    case 'illusion': {
      if (id === 'vortex') {
        ctx.hazards.push({
          id: ctx.nextId('vortex'),
          ownerId: caster.id,
          kind: 'vortex',
          x: tx,
          y: ty,
          radius: 95,
          damage: 0,
          element: 'arcane',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#c084fc',
          vortexDirection: caster.facing,
        });
        ctx.spawnBurst(tx, ty, '#c084fc', 18);
        return 'handled-end-turn';
      }
      if (id === 'magical-barrier') {
        ctx.hazards.push({
          id: ctx.nextId('mbar'),
          ownerId: caster.id,
          kind: 'magical-barrier',
          x: tx,
          y: ty,
          radius: 52,
          damage: 0,
          element: 'arcane',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#a855f7',
          barrierHitsLeft: 50,
        });
        ctx.spawnBurst(tx, ty, '#c084fc', 18);
        return 'handled-end-turn';
      }
      if (id === 'glide') {
        if (caster.flying) {
          ctx.spawnFloatingText(caster.x, caster.y - 26, 'Cannot Glide while Flying!', '#fb7185');
          return 'handled-free-action';
        }
        caster.glideTurns = 1;
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Glide Active!', '#c084fc');
        ctx.spawnBurst(caster.x, caster.y, '#c084fc', 12);
        return 'handled-free-action';
      }
      if (id === 'duplication') {
        const isLv5 = caster.familiarBookId === 'illusion' && caster.familiarLevel >= 5;
        const targetMin = ctx.minions.find(
          (m) => m.alive && Math.hypot(m.x - tx, m.y - ty) <= 60
        );
        const cloneSpellId = targetMin?.spellId ?? 'summon-phantom';
        const clone = createMinionEntity(
          ctx.nextId('clone'),
          caster,
          cloneSpellId,
          ctx.spellById.get(cloneSpellId),
          Math.max(24, Math.min(ctx.terrain.width - 24, caster.x + caster.facing * 36)),
          caster.y - 10,
          accent
        );
        const srcHp = targetMin ? targetMin.hp : caster.hp;
        const ratio = isLv5 ? 0.75 : 0.5;
        clone.name = targetMin ? `${targetMin.name} Clone` : `${caster.name} Clone`;
        clone.hasDecayAura = false;
        clone.maxHp = Math.max(25, Math.round((targetMin ? targetMin.maxHp : caster.maxHp) * ratio));
        clone.hp = Math.min(clone.maxHp, Math.max(20, Math.round(srcHp * ratio)));
        clone.turnsRemaining = isLv5 ? 99 : 4;
        ctx.minions.push(clone);
        ctx.spawnFloatingText(caster.x, caster.y - 28, 'Duplication!', '#c084fc');
        return 'handled-end-turn';
      }
      if (id === 'apparition') {
        caster.apparitionTurns = 5;
        caster.flying = true;
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Apparition (5t)!', '#e879f9');
        ctx.spawnBurst(caster.x, caster.y, '#e879f9', 18);
        return 'handled-end-turn';
      }
      break;
    }
  }

  return 'fallback';
}
