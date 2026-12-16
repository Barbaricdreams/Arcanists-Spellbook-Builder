import type { BookCastParams, BookCastResult, BookEngineContext } from './types';
import { castCoreBookSpell } from './coreBooks';
import { castElementalBookSpell } from './elementalBooks';
import { castExpansionBookSpell } from './expansionBooks';
import { applySanctuaryPurge } from '../damageMatrix';
import type { ProjectileEntity } from '../../types/match';
import { roundFix } from '../physics';

export type { BookCastParams, BookCastResult, BookEngineContext } from './types';

export function dispatchBookCast(
  ctx: BookEngineContext,
  params: BookCastParams
): BookCastResult {
  const core = castCoreBookSpell(ctx, params);
  if (core !== 'fallback') return core;

  const elem = castElementalBookSpell(ctx, params);
  if (elem !== 'fallback') return elem;

  return castExpansionBookSpell(ctx, params);
}

/**
 * Applies mid-flight interactions across portals, wormholes, black holes, gravity wells,
 * vortices, Static Shield freezing, Wind Shield reflection, and Frost water-freezing.
 */
export function stepBookProjectileEffects(
  ctx: BookEngineContext,
  p: ProjectileEntity
): void {
  if (p.portalCooldownFrames && p.portalCooldownFrames > 0) {
    p.portalCooldownFrames -= 1;
  }

  // 1. Two-way Arcane Portals & Wormholes teleport passing projectiles
  if (!p.portalCooldownFrames || p.portalCooldownFrames <= 0) {
    for (const portal of ctx.portals) {
      if (!portal.alive || !portal.linkedPortalId) continue;
      if (Math.hypot(p.x - portal.x, p.y - portal.y) <= portal.radius + p.radius) {
        const dest = ctx.portals.find((q) => q.alive && q.id === portal.linkedPortalId);
        if (dest) {
          p.x = roundFix(dest.x + Math.sign(p.vx || 1) * 14);
          p.y = roundFix(dest.y);
          p.portalCooldownFrames = 20;
          ctx.spawnBurst(portal.x, portal.y, portal.color, 10);
          ctx.spawnBurst(dest.x, dest.y, dest.color, 10);
          break;
        }
      }
    }
  }

  // 2. Static Shield (Book of Cogs) freezes passing enemy projectiles mid-air
  for (const wiz of ctx.wizards) {
    if (!wiz.alive || wiz.id === p.ownerId) continue;
    if (wiz.staticShieldTurns > 0) {
      const d = Math.hypot(p.x - wiz.x, p.y - wiz.y);
      if (d <= 36 + p.radius) {
        p.vx = 0;
        p.vy = 0;
        p.gravityScale = 0;
        p.windScale = 0;
        p.frozenByStaticShield = true;
        ctx.spawnFloatingText(wiz.x, wiz.y - 30, 'Frozen!', '#7dd3fc');
        ctx.spawnBurst(p.x, p.y, '#7dd3fc', 10);
        return;
      }
    }
    // Wind Shield reflects incoming projectiles away
    if (wiz.windShieldTurns > 0 && Math.hypot(p.x - wiz.x, p.y - wiz.y) <= 28 + p.radius) {
      p.vx = roundFix(-p.vx * 0.9);
      p.vy = roundFix(-Math.abs(p.vy) - 2);
      ctx.spawnFloatingText(wiz.x, wiz.y - 28, 'Deflected!', '#7dd3fc');
    }
  }

  // 3. Black Hole / Gravity Well & Vortex mid-flight trajectory bending
  for (const h of ctx.hazards) {
    if (h.kind === 'black-hole') {
      const dx = h.x - p.x;
      const dy = h.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 4 && d <= h.radius * 1.45) {
        const pull = Math.min(1.6, 2200 / (d * d + 180));
        p.vx = roundFix(p.vx + (dx / d) * pull);
        p.vy = roundFix(p.vy + (dy / d) * pull);
      }
    } else if (h.kind === 'vortex') {
      const dx = h.x - p.x;
      const dy = h.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 4 && d <= h.radius) {
        // Swirl tangential deflection
        const tx = -dy / d;
        const ty = dx / d;
        p.vx = roundFix(p.vx + tx * 0.75);
        p.vy = roundFix(p.vy + ty * 0.75);
      }
    }
  }
}

/**
 * Checks per-tick entity triggers: Sand Traps (invisible enemy stun + turn end),
 * Arcane Glyphs/Sigils, Presents, and Sanctuary buff purging.
 */
export function stepBookEntityTriggers(ctx: BookEngineContext, activeWizardId: string): void {
  for (const trap of ctx.traps) {
    if (!trap.alive) continue;

    for (const wiz of ctx.wizards) {
      if (!wiz.alive) continue;
      if (Math.hypot(wiz.x - trap.x, wiz.y - trap.y) > trap.radius + 10) continue;

      if (trap.kind === 'sand-trap') {
        if (wiz.team === trap.team) continue;
        trap.alive = false;
        ctx.damageWizard(wiz, trap.damage, trap.ownerId, 'stone', false);
        ctx.spawnFloatingText(wiz.x, wiz.y - 28, 'Sand Trap!', '#eab354');
        if (wiz.id === activeWizardId) {
          ctx.endTurn();
        }
        break;
      }

      if (trap.kind === 'arcane-glyph' || trap.kind === 'arcane-sigil') {
        if (wiz.team === trap.team) continue;
        trap.alive = false;
        ctx.applyExplosion(trap.x, trap.y, 44, trap.damage, 7, trap.ownerId, 'arcane', false);
        break;
      }

      if (trap.kind === 'present') {
        trap.alive = false;
        const heal = Math.min(wiz.maxHp - wiz.hp, 30);
        wiz.hp += heal;
        wiz.shield = Math.min(150, wiz.shield + 20);
        ctx.spawnFloatingText(wiz.x, wiz.y - 26, `Present! +${heal} HP`, '#4ade80');
        break;
      }
    }
  }

  // Sanctuary bubble continuously strips non-exempt personal buffs
  for (const h of ctx.hazards) {
    if (h.kind !== 'sanctuary') continue;
    for (const wiz of ctx.wizards) {
      if (wiz.alive && Math.hypot(wiz.x - h.x, wiz.y - h.y) <= h.radius) {
        if (applySanctuaryPurge(wiz)) {
          ctx.spawnFloatingText(wiz.x, wiz.y - 26, 'Sanctuary Purge', '#fef08a');
        }
      }
    }
  }
}
