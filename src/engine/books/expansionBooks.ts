import type { BookCastParams, BookCastResult, BookEngineContext } from './types';
import { createOrLinkPortal } from './coreBooks';
import { createMinionEntity } from '../minionCatalog';
import { roundFix } from '../physics';
import { findShelteringTower } from '../towerMechanics';

export function spawnStarfireDrop(
  ctx: BookEngineContext,
  ownerId: string,
  tx: number,
  ty: number,
  count: number,
  damage = 28
): void {
  for (let i = 0; i < count; i++) {
    ctx.projectiles.push({
      id: ctx.nextId(`starf-${i}`),
      ownerId,
      spellId: 'shooting-stars',
      name: 'Starfire',
      x: roundFix(Math.max(24, Math.min(ctx.terrain.width - 24, tx + (i - (count - 1) / 2) * 26 - 35))),
      y: 12 - i * 18,
      vx: 1.6,
      vy: 9.2,
      radius: 6.5,
      gravityScale: 0.32,
      windScale: 0.05,
      damage,
      healing: 0,
      blastRadius: 34,
      knockback: 7,
      element: 'arcane',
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
      color: '#818cf8',
      ageFrames: 0,
      trail: [],
      visualKind: 'star',
    });
  }
  ctx.spawnBurst(tx, ty, '#818cf8', 12);
}

export function spawnSupernovaWave(
  ctx: BookEngineContext,
  ownerId: string,
  cx: number,
  cy: number,
  stage: number
): void {
  const count = 4 + stage * 2;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const spd = 7.5 + (stage % 3) * 1.4;
    ctx.projectiles.push({
      id: ctx.nextId(`snova-${stage}-${i}`),
      ownerId,
      spellId: 'supernova',
      name: 'Supernova Flare',
      x: roundFix(cx + Math.cos(a) * 16),
      y: roundFix(Math.max(20, cy - 28 + Math.sin(a) * 16)),
      vx: roundFix(Math.cos(a) * spd),
      vy: roundFix(Math.sin(a) * spd - 1.5),
      radius: 7,
      gravityScale: 0.35,
      windScale: 0.05,
      damage: 28 + stage * 4,
      healing: 0,
      blastRadius: 42,
      knockback: 8,
      element: 'arcane',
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
      color: '#c084fc',
      ageFrames: 0,
      trail: [],
      visualKind: 'star',
    });
  }
  ctx.spawnElementalExplosion(cx, cy - 18, 48 + stage * 6, 'arcane');
}

export function firePyramidBeam(
  ctx: BookEngineContext,
  ownerId: string,
  px: number,
  py: number
): void {
  const caster = ctx.wizards.find((w) => w.id === ownerId);
  const ownerTeam = caster?.team ?? 0;
  let targetX: number | null = null;
  let targetY: number | null = null;
  let bestD = Infinity;
  for (const w of ctx.wizards) {
    if (!w.alive || w.team === ownerTeam) continue;
    const d = Math.hypot(w.x - px, w.y - py);
    if (d < bestD) {
      bestD = d;
      targetX = w.x;
      targetY = w.y;
    }
  }
  for (const m of ctx.minions) {
    if (!m.alive || m.team === ownerTeam) continue;
    const d = Math.hypot(m.x - px, m.y - py);
    if (d < bestD) {
      bestD = d;
      targetX = m.x;
      targetY = m.y;
    }
  }
  if (targetX !== null && targetY !== null && bestD <= 420) {
    ctx.pushVisualEffect({
      kind: 'beam',
      x: px,
      y: py - 24,
      x2: targetX,
      y2: targetY,
      radius: 14,
      color: '#f59e0b',
      secondaryColor: '#fef08a',
      life: 18,
      maxLife: 18,
      seed: Math.floor(ctx.vfxRandom() * 10000),
    });
    ctx.applyExplosion(targetX, targetY, 30, 25, 4.5, ownerId, 'stone', false);
  }
}

export function spawnSandstormWave(
  ctx: BookEngineContext,
  ownerId: string,
  facing: 1 | -1,
  damage = 15
): void {
  const startX = facing > 0 ? 16 : ctx.terrain.width - 16;
  for (let i = 0; i < 16; i++) {
    const sy = Math.max(30, ctx.waterY - 24 - (i % 8) * 30);
    ctx.projectiles.push({
      id: ctx.nextId(`sandw-${i}`),
      ownerId,
      spellId: 'sandstorm',
      name: 'Sandstorm Grain',
      x: startX,
      y: roundFix(sy),
      vx: roundFix(facing * (11 + (i % 4) * 1.4)),
      vy: roundFix(-1.8 - (i % 3) * 0.7),
      radius: 5,
      gravityScale: 0.25,
      windScale: 0.1,
      damage,
      healing: 0,
      blastRadius: 28,
      knockback: 7,
      element: 'stone',
      bouncesLeft: 0,
      fuseFrames: 0,
      homingStrength: 0,
      clusterCount: 0,
      clusterChildRadius: 12,
      clusterChildDamage: 6,
      pierceShield: false,
      isMud: false,
      raisesUndead: false,
      spawnsAura: false,
      spawnsNapalm: false,
      addsTerrainRadius: 6,
      addsTerrainColor: '#eab354',
      color: '#eab354',
      ageFrames: 0,
      trail: [],
      visualKind: 'sand',
    });
  }
}

export function castExpansionBookSpell(
  ctx: BookEngineContext,
  params: BookCastParams
): BookCastResult {
  const { caster, spell, targetX, targetY, accent } = params;
  const id = spell.id;
  const tx = Math.max(24, Math.min(ctx.terrain.width - 24, targetX));
  const ty = Math.max(24, Math.min(ctx.waterY - 18, targetY));

  switch (spell.bookId) {
    case 'blood': {
      const bloodLv = caster.familiarBookId === 'blood' ? caster.familiarLevel : 0;
      if (id === 'resurrection') {
        const fallen = [...ctx.minions].reverse().find((m) => !m.alive && m.ownerId === caster.id);
        if (fallen) {
          const pct = Math.min(1, 0.5 + bloodLv * 0.08);
          fallen.alive = true;
          fallen.undead = false;
          fallen.classification = 'living';
          fallen.trappedInJar = false;
          fallen.cursedByOwnerId = null;
          fallen.hp = Math.max(1, Math.round(fallen.maxHp * pct));
          fallen.x = Math.max(24, Math.min(ctx.terrain.width - 24, caster.x + caster.facing * 32));
          fallen.y = caster.y - 8;
          ctx.spawnFloatingText(fallen.x, fallen.y - 24, `Resurrected ${fallen.name}!`, '#fb7185');
        } else {
          const heal = Math.min(caster.maxHp - caster.hp, 45);
          caster.hp += heal;
          ctx.spawnFloatingText(caster.x, caster.y - 24, `+${heal} HP`, '#fb7185');
        }
        return 'handled-end-turn';
      }
      if (id === 'blood-mist') {
        ctx.hazards.push({
          id: ctx.nextId('bmist'),
          ownerId: caster.id,
          kind: 'blood-mist',
          x: tx,
          y: ty,
          radius: 64,
          damage: 10,
          element: 'blood',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#e11d48',
        });
        ctx.spawnBurst(tx, ty, '#e11d48', 18);
        return 'handled-end-turn';
      }
      if (id === 'blood-pact') {
        const other = ctx.wizards
          .filter((w) => w.alive && w.id !== caster.id)
          .sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty))[0];
        if (other && Math.hypot(other.x - tx, other.y - ty) <= 84) {
          const avgHp = Math.max(1, Math.round((caster.hp + other.hp) / 2));
          caster.hp = Math.min(caster.maxHp, avgHp);
          other.hp = Math.min(other.maxHp, avgHp);
          if (other.team === caster.team) {
            caster.bloodPactPartnerId = other.id;
            other.bloodPactPartnerId = caster.id;
            ctx.spawnFloatingText(other.x, other.y - 26, 'Blood Linked!', '#fb7185');
          } else {
            ctx.spawnFloatingText(other.x, other.y - 26, `Equalized (${avgHp})!`, '#fb7185');
          }
          ctx.spawnFloatingText(caster.x, caster.y - 26, `Blood Pact (${avgHp})`, '#fb7185');
        }
        return 'handled-end-turn';
      }
      if (id === 'retribution') {
        caster.retributionTurns = 5;
        ctx.spawnBurst(caster.x, caster.y, '#fb7185', 16);
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Retribution (5t)', '#fb7185');
        return 'handled-end-turn';
      }
      if (id === 'barrage-of-bones') {
        for (let i = 0; i < 8; i++) {
          const rx = tx + (i - 3.5) * 24;
          ctx.projectiles.push({
            id: ctx.nextId(`bone-${i}`),
            ownerId: caster.id,
            spellId: id,
            name: spell.name,
            x: rx,
            y: 12 - i * 16,
            vx: (ctx.nextRandom() - 0.5) * 3.2,
            vy: 9.5,
            radius: 5.5,
            gravityScale: 0.48,
            windScale: 0.05,
            damage: 20,
            healing: 0,
            blastRadius: 28,
            knockback: 5,
            element: 'blood',
            bouncesLeft: 2,
            bounceExplodes: true,
            fuseFrames: 0,
            homingStrength: 0,
            clusterCount: 0,
            clusterChildRadius: 14,
            clusterChildDamage: 10,
            pierceShield: false,
            isMud: false,
            raisesUndead: false,
            spawnsAura: false,
            spawnsNapalm: false,
            color: '#f8fafc',
            ageFrames: 0,
            trail: [],
            appliesBleed: true,
            visualKind: 'skull',
          });
        }
        return 'handled-resolving';
      }
      break;
    }

    case 'wilds': {
      if (id === 'harmony') {
        caster.harmonyTurns = 1;
        ctx.spawnBurst(caster.x, caster.y, '#84cc16', 14);
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Harmony!', '#84cc16');
        return 'handled-free-action';
      }
      if (id === 'prickly-barrier') {
        ctx.hazards.push({
          id: ctx.nextId('prickly'),
          ownerId: caster.id,
          kind: 'prickly-barrier',
          x: tx,
          y: ty,
          radius: 42,
          damage: 25,
          element: 'nature',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#16a34a',
        });
        ctx.spawnBurst(tx, ty, '#22c55e', 16);
        return 'handled-end-turn';
      }
      if (id === 'faerie-jump') {
        const a = params.angleRad;
        caster.vx = roundFix(Math.cos(a) * 9.5);
        caster.vy = roundFix(Math.sin(a) * 9.5 - 3.0);
        caster.grounded = false;
        ctx.spawnBurst(caster.x, caster.y, '#a3e635', 14);
        ctx.spawnFloatingText(caster.x, caster.y - 22, 'Faerie Jump!', '#a3e635');
        return 'handled-free-action';
      }
      if (id === 'bear-form') {
        caster.bearFormTurns = 5;
        ctx.spawnBurst(caster.x, caster.y, '#84cc16', 18);
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Bear Form (5t)!', '#84cc16');
        return 'handled-end-turn';
      }
      if (id === 'bear-claw') {
        const provokeBonus =
          caster.bearFormTurns > 0
            ? Math.min(35, Math.floor((caster.maxHp - caster.hp) * 0.25))
            : 0;
        ctx.applyExplosion(tx, ty, 44, 50 + provokeBonus, 9, caster.id, 'nature', false, caster.id);
        ctx.spawnElementalExplosion(tx, ty, 42, 'nature');
        return 'handled-end-turn';
      }
      if (id === 'healing-spores') {
        for (const wiz of ctx.wizards) {
          if (wiz.alive && Math.hypot(wiz.x - tx, wiz.y - ty) <= 44) {
            const h = Math.min(wiz.maxHp - wiz.hp, 15);
            wiz.hp += h;
            ctx.spawnFloatingText(wiz.x, wiz.y - 22, `+${h}`, '#4ade80');
          }
        }
        for (const m of ctx.minions) {
          if (m.alive && Math.hypot(m.x - tx, m.y - ty) <= 44) {
            const h = Math.min(m.maxHp - m.hp, 30);
            m.hp += h;
            ctx.spawnFloatingText(m.x, m.y - 18, `+${h}`, '#4ade80');
          }
        }
        return 'handled-free-action';
      }
      if (id === 'grove-renewal') {
        ctx.hazards.push({
          id: ctx.nextId('grove'),
          ownerId: caster.id,
          kind: 'grove-renewal',
          x: tx,
          y: ty,
          radius: 58,
          damage: 0,
          element: 'nature',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#4ade80',
        });
        ctx.spawnBurst(tx, ty, '#4ade80', 22);
        ctx.spawnFloatingText(tx, ty - 28, 'Grove Renewal!', '#4ade80');
        return 'handled-end-turn';
      }
      break;
    }

    case 'cosmos': {
      if (id === 'wormhole') {
        const portal = createOrLinkPortal(ctx, caster.id, 'wormhole', tx, ty, '#818cf8');
        ctx.spawnBurst(portal.x, portal.y, '#818cf8', 18);
        ctx.spawnFloatingText(
          portal.x,
          portal.y - 24,
          portal.linkedPortalId ? 'Wormhole Linked!' : 'Wormhole Opened!',
          '#818cf8'
        );
        return 'handled-end-turn';
      }
      if (id === 'fusion') {
        caster.fusionTurns = 5;
        ctx.spawnBurst(caster.x, caster.y, '#818cf8', 16);
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Fusion (5t)!', '#818cf8');
        return 'handled-end-turn';
      }
      if (id === 'abduction') {
        const shelter = findShelteringTower(caster, ctx.towers);
        const inMacair = shelter?.spellId === 'macair';
        const reach = inMacair ? 105 : 70;
        const target = ctx.wizards.find(
          (w) => w.alive && w.id !== caster.id && Math.hypot(w.x - tx, w.y - ty) <= reach
        );
        if (target) {
          const ang = Math.atan2(caster.y - target.y, caster.x - target.x);
          const pullDist = inMacair ? 110 : 74;
          target.x = Math.max(24, Math.min(ctx.terrain.width - 24, target.x + Math.cos(ang) * pullDist));
          target.y = Math.max(24, Math.min(ctx.waterY - 22, target.y + Math.sin(ang) * pullDist - 18));
          target.grounded = false;
          target.gravityDebuffTurns = Math.max(target.gravityDebuffTurns ?? 0, inMacair ? 2 : 1);
          ctx.spawnBurst(target.x, target.y, '#818cf8', 14);
        }
        return 'handled-free-action';
      }
      if (id === 'shooting-stars') {
        ctx.hazards.push({
          id: ctx.nextId('sstars'),
          ownerId: caster.id,
          kind: 'shooting-stars',
          x: tx,
          y: ty,
          radius: 52,
          damage: 28,
          element: 'arcane',
          turnsRemaining: 3,
          maxTurns: 3,
          color: '#818cf8',
          eruptionLevel: 1,
        });
        spawnStarfireDrop(ctx, caster.id, tx, ty, 3, 28);
        return 'handled-resolving';
      }
      if (id === 'supernova') {
        ctx.hazards.push({
          id: ctx.nextId('snova-h'),
          ownerId: caster.id,
          kind: 'supernova',
          x: tx,
          y: ty,
          radius: 64,
          damage: 32,
          element: 'arcane',
          turnsRemaining: 5,
          maxTurns: 5,
          color: '#c084fc',
          eruptionLevel: 1,
        });
        spawnSupernovaWave(ctx, caster.id, tx, ty, 1);
        return 'handled-resolving';
      }
      break;
    }

    case 'sands': {
      const sandLv = caster.familiarBookId === 'sands' ? caster.familiarLevel : 0;
      if (id === 'sandbag') {
        const shelter = findShelteringTower(caster, ctx.towers);
        if (shelter) {
          shelter.alive = false;
          shelter.hp = 0;
          caster.sandbagBonusHp = 75;
        } else {
          caster.sandbagBonusHp = 50;
        }
        caster.cooldowns['sand-castle'] = 0;
        ctx.spawnBurst(caster.x, caster.y, '#eab354', 14);
        ctx.spawnFloatingText(caster.x, caster.y - 26, `Sandbag (+${caster.sandbagBonusHp} HP)`, '#eab354');
        return 'handled-free-action';
      }
      if (id === 'sandy-shores') {
        ctx.terrain.addTerrainRect(tx, ty + 8, 96 + sandLv * 10, 22, '#eab354');
        ctx.terrain.addTerrainCircle(tx - 24, ty - 4, 20, '#f59e0b');
        ctx.terrain.addTerrainCircle(tx + 24, ty - 4, 20, '#f59e0b');
        ctx.applyExplosion(tx, ty, 34, 30, 5, caster.id, 'stone', false);
        return 'handled-end-turn';
      }
      if (id === 'burning-sands') {
        let solidCount = 0;
        for (let y = 20; y < ctx.waterY; y += 10) {
          if (ctx.terrain.isSolid(tx, y)) {
            solidCount += 1;
            ctx.terrain.carveCircle(tx, y, 12);
          }
        }
        const colDmg = Math.min(65, 30 + Math.floor(solidCount * 1.4));
        ctx.pushVisualEffect({
          kind: 'beam',
          x: tx,
          y: 0,
          x2: tx,
          y2: ctx.waterY,
          radius: 26,
          color: '#f59e0b',
          secondaryColor: '#ef4444',
          life: 24,
          maxLife: 24,
          seed: Math.floor(ctx.vfxRandom() * 10000),
        });
        for (const wiz of ctx.wizards) {
          if (wiz.alive && Math.abs(wiz.x - tx) <= 34) {
            ctx.damageWizard(wiz, colDmg, caster.id, 'flame', false, id);
          }
        }
        for (const m of ctx.minions) {
          if (m.alive && Math.abs(m.x - tx) <= 30 + m.radius) {
            ctx.damageMinion(m, colDmg, caster.id, 'flame', 6, tx);
          }
        }
        return 'handled-end-turn';
      }
      if (id === 'monolith') {
        ctx.terrain.addTerrainRect(tx, ty - 28, 24, 86, '#eab354');
        ctx.applyExplosion(tx, ty, 32, 30, 6, caster.id, 'stone', false);
        return 'handled-end-turn';
      }
      if (id === 'pyramid') {
        for (const h of ctx.hazards) {
          if (h.ownerId === caster.id && h.kind === 'pyramid') h.turnsRemaining = 0;
        }
        ctx.terrain.addTerrainRect(tx, ty + 10, 76, 18, '#d97706');
        ctx.terrain.addTerrainRect(tx, ty - 6, 48, 16, '#eab354');
        ctx.terrain.addTerrainRect(tx, ty - 20, 24, 14, '#f59e0b');
        ctx.hazards.push({
          id: ctx.nextId('pyr'),
          ownerId: caster.id,
          kind: 'pyramid',
          x: tx,
          y: ty,
          radius: 42,
          damage: 25,
          element: 'stone',
          turnsRemaining: 6,
          maxTurns: 6,
          color: '#f59e0b',
        });
        firePyramidBeam(ctx, caster.id, tx, ty);
        return 'handled-end-turn';
      }
      if (id === 'sands-of-time') {
        caster.sandsOfTimeTarget = { x: tx, y: ty };
        ctx.spawnBurst(tx, ty, '#fbbf24', 18);
        ctx.spawnFloatingText(tx, ty - 22, 'Sands Marked!', '#fbbf24');
        return 'handled-end-turn';
      }
      if (id === 'sandstorm') {
        ctx.hazards.push({
          id: ctx.nextId('sstorm'),
          ownerId: caster.id,
          kind: 'sandstorm-wave',
          x: caster.x,
          y: caster.y,
          radius: 40,
          damage: 25,
          element: 'stone',
          turnsRemaining: 1,
          maxTurns: 1,
          color: '#eab354',
          vortexDirection: caster.facing,
        });
        spawnSandstormWave(ctx, caster.id, caster.facing, 15);
        return 'handled-resolving';
      }
      if (id === 'sand-trap') {
        ctx.traps.push({
          id: ctx.nextId('sandtrap'),
          ownerId: caster.id,
          team: caster.team,
          kind: 'sand-trap',
          x: tx,
          y: ty,
          radius: 26,
          damage: 15,
          invisibleToEnemies: true,
          turnsRemaining: 8,
          color: '#eab354',
          alive: true,
        });
        ctx.spawnBurst(tx, ty, '#eab354', 10);
        return 'handled-end-turn';
      }
      if (id === 'entomb') {
        ctx.terrain.addTerrainRect(tx - 24, ty, 14, 52, '#d97706');
        ctx.terrain.addTerrainRect(tx + 24, ty, 14, 52, '#d97706');
        ctx.terrain.addTerrainRect(tx, ty - 26, 62, 14, '#d97706');
        return 'handled-end-turn';
      }
      break;
    }

    case 'holiday': {
      if (id === 'christmas-tree') {
        ctx.terrain.addTerrainRect(tx, ty + 14, 14, 26, '#78350f');
        ctx.terrain.addTerrainRect(tx, ty - 4, 48, 16, '#15803d');
        ctx.terrain.addTerrainCircle(tx, ty - 20, 18, '#16a34a');
        ctx.spawnBurst(tx, ty - 20, '#fde047', 16);
        ctx.spawnFloatingText(tx, ty - 40, 'Christmas Tree!', '#4ade80');
        return 'handled-end-turn';
      }
      if (id === 'firework-show') {
        for (let i = 0; i < 6; i++) {
          ctx.projectiles.push({
            id: ctx.nextId(`fw-${i}`),
            ownerId: caster.id,
            spellId: id,
            name: spell.name,
            x: roundFix(Math.max(24, Math.min(ctx.terrain.width - 24, tx + (i - 2.5) * 24))),
            y: 10 - i * 16,
            vx: roundFix((ctx.nextRandom() - 0.5) * 2.0),
            vy: 9.2,
            radius: 7,
            gravityScale: 0.35,
            windScale: 0.05,
            damage: 30,
            healing: 0,
            blastRadius: 36,
            knockback: 7,
            element: 'flame',
            bouncesLeft: 0,
            fuseFrames: 0,
            homingStrength: 0,
            clusterCount: 5,
            clusterSpellKind: 'firework',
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
            visualKind: 'rocket',
          });
        }
        return 'handled-resolving';
      }
      if (id === 'thanksgiving-dinner') {
        ctx.spawnBurst(tx, ty, '#fbbf24', 22);
        for (const wiz of ctx.wizards) {
          if (!wiz.alive) continue;
          if (Math.hypot(wiz.x - tx, wiz.y - ty) <= 54) {
            if (wiz.lichForm) {
              ctx.damageWizard(wiz, 100, caster.id, 'light', false, id);
            } else {
              const healed = Math.min(wiz.maxHp - wiz.hp, 50);
              wiz.hp += healed;
              ctx.spawnFloatingText(wiz.x, wiz.y - 24, `+${healed} Feast!`, '#4ade80');
            }
          }
        }
        for (const m of ctx.minions) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - tx, m.y - ty) <= 54) {
            if (m.classification === 'undead') {
              ctx.damageMinion(m, 100, caster.id, 'light', 10, tx);
            } else {
              const healed = Math.min(m.maxHp - m.hp, 50);
              m.hp += healed;
              ctx.spawnFloatingText(m.x, m.y - 18, `+${healed}`, '#4ade80');
            }
          }
        }
        return 'handled-end-turn';
      }
      if (id === 'presents') {
        ctx.traps.push({
          id: ctx.nextId('present'),
          ownerId: caster.id,
          team: caster.team,
          kind: 'present',
          x: tx,
          y: ty,
          radius: 26,
          damage: 0,
          invisibleToEnemies: false,
          turnsRemaining: 8,
          color: '#f43f5e',
          alive: true,
        });
        ctx.spawnBurst(tx, ty, '#f43f5e', 14);
        return 'handled-end-turn';
      }
      if (id === 'santas-magic') {
        ctx.spawnBurst(caster.x, caster.y, '#ef4444', 16);
        caster.x = tx;
        caster.y = ty;
        caster.vx = 0;
        caster.vy = 0;
        caster.grounded = false;
        ctx.spawnBurst(tx, ty, '#4ade80', 18);
        return 'handled-end-turn';
      }
      if (id === 'gift-of-giving') {
        const heal = Math.min(caster.maxHp - caster.hp, 20);
        caster.hp += heal;
        caster.shield = Math.min(150, caster.shield + 20);
        for (const k of Object.keys(caster.cooldowns)) {
          if (k !== 'gift-of-giving' && caster.cooldowns[k] > 0) {
            caster.cooldowns[k] = 0;
            break;
          }
        }
        ctx.spawnFloatingText(caster.x, caster.y - 26, `Gift! +${heal} HP & +20 Shield`, '#4ade80');
        return 'handled-free-action';
      }
      break;
    }
  }

  // Fallback check if summon helper needed
  void createMinionEntity;
  void accent;
  return 'fallback';
}
