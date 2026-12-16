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

export type FlightEffects = Pick<BookEngineContext,
  'portals' | 'traps' | 'wizards' | 'hazards' | 'spawnBurst' | 'spawnFloatingText' | 'applyExplosion'>;

export type AffectedShot = Pick<ProjectileEntity,
  'x' | 'y' | 'vx' | 'vy' | 'ageFrames' | 'windScale' | 'gravityScale' | 'radius' |
  'element' | 'spellId' | 'ownerId' | 'damage' | 'blastRadius' | 'knockback' | 'pierceShield' |
  'arrowStage' | 'frozenByStaticShield' | 'ignoresDeflectors' | 'passesStaticShield' |
  'portalCooldownFrames' | 'stripsFlameShield'>;

/**
 * Applies mid-flight interactions across portals, wormholes, black holes, gravity wells,
 * vortices, Static Shield freezing, Wind/Flame Shield deflection, Flame Wall, and Arcane Glyphs.
 * Returns 'intercepted' when a projectile is destroyed mid-flight.
 */
export function stepBookProjectileEffects(
  ctx: FlightEffects,
  p: AffectedShot
): 'intercepted' | void {
  if (p.portalCooldownFrames && p.portalCooldownFrames > 0) {
    p.portalCooldownFrames -= 1;
  }

  // 1. Two-way Arcane Portals teleport passing projectiles (Wormholes are unit-only)
  if (!p.portalCooldownFrames || p.portalCooldownFrames <= 0) {
    for (const portal of ctx.portals) {
      if (!portal.alive || !portal.linkedPortalId || portal.kind === 'wormhole') continue;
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

  // 1b. Arcane Glyphs / Sigils intercept incoming projectiles and detonate
  for (const trap of ctx.traps) {
    if (!trap.alive) continue;
    if (trap.kind !== 'arcane-glyph' && trap.kind !== 'arcane-sigil') continue;
    if (p.ownerId === trap.ownerId && p.ageFrames < 12) continue;
    if (Math.hypot(p.x - trap.x, p.y - trap.y) <= trap.radius + p.radius) {
      trap.alive = false;
      ctx.applyExplosion(trap.x, trap.y, 30, trap.damage, 6, trap.ownerId, 'arcane', false);
      ctx.spawnBurst(trap.x, trap.y, trap.color, 10);
      return 'intercepted';
    }
  }

  // 1c. Flame Wall intercepts aerial projectiles (blocks once until caster's next turn)
  for (const h of ctx.hazards) {
    if (h.kind !== 'flame-wall' || h.suppressedUntilOwnerTurn || h.turnsRemaining <= 0) continue;
    if (p.ownerId === h.ownerId && p.ageFrames < 10) continue;
    if (
      Math.abs(p.x - h.x) <= 18 + p.radius &&
      p.y >= h.y - 54 &&
      p.y <= h.y + 12
    ) {
      h.suppressedUntilOwnerTurn = true;
      ctx.spawnBurst(h.x, Math.min(h.y, p.y), '#fb923c', 16);
      ctx.spawnFloatingText(h.x, h.y - 44, 'Wall Blocked!', '#fb923c');
      return 'intercepted';
    }
  }

  // 2. Wizard Shields (Static Shield, Wind Shield, Flame Shield)
  for (const wiz of ctx.wizards) {
    if (!wiz.alive || wiz.id === p.ownerId) continue;
    if (wiz.staticShieldTurns > 0 && !p.passesStaticShield) {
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
    if (wiz.flameShieldTurns > 0 && !wiz.flameShieldSuppressed && !p.ignoresDeflectors) {
      if (p.stripsFlameShield && Math.hypot(p.x - wiz.x, p.y - wiz.y) <= 36 + p.radius) {
        wiz.flameShieldTurns = 0;
        wiz.flameShieldSuppressed = false;
        ctx.spawnBurst(wiz.x, wiz.y, '#f59e0b', 16);
        ctx.spawnFloatingText(wiz.x, wiz.y - 28, 'Flame Shield Stripped!', '#f59e0b');
      } else if (Math.hypot(p.x - wiz.x, p.y - wiz.y) <= 32 + p.radius) {
        wiz.flameShieldSuppressed = true;
        ctx.spawnBurst(wiz.x, wiz.y, '#fb923c', 16);
        if (p.element === 'frost') {
          ctx.spawnFloatingText(wiz.x, wiz.y - 28, 'Melted!', '#fb923c');
          return 'intercepted';
        }
        p.vx = roundFix(-p.vx * 0.95);
        p.vy = roundFix(-Math.abs(p.vy) - 3);
        p.arrowStage = undefined;
        ctx.spawnFloatingText(wiz.x, wiz.y - 28, 'Flame Deflect!', '#fb923c');
      }
    }
    // Wind Shield reflects incoming projectiles away
    if (wiz.windShieldTurns > 0 && !p.ignoresDeflectors && Math.hypot(p.x - wiz.x, p.y - wiz.y) <= 32 + p.radius) {
      p.vx = roundFix(-p.vx * 0.92);
      p.vy = roundFix(-Math.abs(p.vy) - 2.5);
      p.arrowStage = undefined;
      ctx.spawnFloatingText(wiz.x, wiz.y - 28, 'Deflected!', '#7dd3fc');
    }
    if (wiz.gravityWellTurns && wiz.gravityWellTurns > 0) {
      const gx = wiz.x - p.x;
      const gy = wiz.y - p.y;
      const gd = Math.hypot(gx, gy);
      if (gd > 8 && gd <= 135) {
        p.vx = roundFix(p.vx + (gx / gd) * 0.42);
        p.vy = roundFix(p.vy + (gy / gd) * 0.42);
      }
    }
  }

  // 3. Black Hole / Gravity Well, Vortex, Storm Cloud & Blizzard Cloud mid-flight deflection
  for (const h of ctx.hazards) {
    if (h.kind === 'black-hole') {
      const dx = h.x - p.x;
      const dy = h.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d <= 16) {
        ctx.spawnBurst(h.x, h.y, '#818cf8', 10);
        return 'intercepted';
      }
      if (d > 4 && d <= h.radius * 1.45) {
        const pull = Math.min(1.6, 2200 / (d * d + 180));
        p.vx = roundFix(p.vx + (dx / d) * pull);
        p.vy = roundFix(p.vy + (dy / d) * pull);
      }
    } else if (h.kind === 'vortex' && !p.ignoresDeflectors) {
      const dx = h.x - p.x;
      const dy = h.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 4 && d <= h.radius) {
        if (h.vortexDirection === -1) {
          p.vx = roundFix(p.vx - (dx / d) * 0.95);
          p.vy = roundFix(p.vy - (dy / d) * 0.95);
        } else {
          const tx = -dy / d;
          const ty = dx / d;
          p.vx = roundFix(p.vx + (dx / d) * 0.45 + tx * 0.65);
          p.vy = roundFix(p.vy + (dy / d) * 0.45 + ty * 0.65);
        }
        p.arrowStage = undefined;
      }
    } else if (h.kind === 'static-field' && !p.passesStaticShield && p.ageFrames > 3) {
      if (Math.hypot(p.x - h.x, p.y - h.y) <= h.radius + p.radius) {
        p.vx = 0;
        p.vy = 0;
        p.gravityScale = 0;
        p.windScale = 0;
        p.frozenByStaticShield = true;
        ctx.spawnFloatingText(h.x, h.y - 24, 'Stasis!', '#7dd3fc');
        return;
      }
    } else if (h.kind === 'magical-barrier' && !p.ignoresDeflectors && (h.barrierHitsLeft ?? 1) > 0 && p.spellId !== 'rain-of-clams') {
      if (p.ownerId === h.ownerId && p.ageFrames < 10) continue;
      if (Math.hypot(p.x - h.x, p.y - h.y) <= h.radius + p.radius) {
        h.barrierHitsLeft = Math.max(0, (h.barrierHitsLeft ?? 50) - 1);
        ctx.applyExplosion(p.x, p.y, p.blastRadius, p.damage, p.knockback, p.ownerId, p.element, p.pierceShield, undefined, undefined, p.spellId);
        ctx.spawnBurst(p.x, p.y, '#c084fc', 14);
        ctx.spawnFloatingText(h.x, h.y - 28, 'Barrier Blocked!', '#c084fc');
        return 'intercepted';
      }
    } else if (h.kind === 'grove-renewal' && Math.hypot(p.x - h.x, p.y - h.y) <= h.radius + p.radius) {
      ctx.spawnBurst(p.x, p.y, '#4ade80', 12);
      ctx.spawnFloatingText(h.x, h.y - 24, 'Grove Shielded!', '#4ade80');
      return 'intercepted';
    } else if ((h.kind === 'storm-cloud' || h.kind === 'blizzard-cloud') && !p.ignoresDeflectors && p.ageFrames > 4) {
      if (Math.hypot(p.x - h.x, p.y - h.y) <= h.radius) {
        const dir = p.vx >= 0 ? -1 : 1;
        p.vx = roundFix(p.vx + dir * 0.55);
        p.vy = roundFix(p.vy - 0.18);
        p.arrowStage = undefined;
      }
    } else if (h.kind === 'natures-wrath' && !p.ignoresDeflectors && p.ageFrames > 3) {
      if (Math.abs(p.x - h.x) <= h.radius && p.y <= h.y + 30) {
        const spd = Math.hypot(p.vx, p.vy);
        if (spd >= 10 && spd < 19) {
          p.vx = roundFix(p.vx * 1.15);
          p.vy = roundFix(p.vy * 1.15);
          p.damage = Math.round(p.damage * 1.05);
        } else if (spd < 10) {
          p.vx = roundFix(p.vx + (p.x >= h.x ? 1.1 : -1.1));
          p.vy = roundFix(p.vy - 0.5);
          p.arrowStage = undefined;
        }
      }
    }
  }
}

/**
 * Checks per-tick entity triggers: Sand Traps (invisible enemy stun + turn end),
 * Arcane Glyphs/Sigils, Presents, Napalm contact, Flame Wall contact, and Sanctuary purge.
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
        ctx.applyExplosion(trap.x, trap.y, 38, trap.damage, 7, trap.ownerId, 'arcane', false);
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

      if (trap.kind === 'thorn-mine') {
        if (wiz.team === trap.team) continue;
        trap.alive = false;
        ctx.applyExplosion(trap.x, trap.y, 38, trap.damage, 6.5, trap.ownerId, 'nature', false);
        ctx.spawnBurst(trap.x, trap.y, '#22c55e', 14);
        break;
      }
    }
    if (!trap.alive || trap.kind !== 'thorn-mine') continue;
    for (const m of ctx.minions) {
      if (!m.alive || m.team === trap.team) continue;
      if (Math.hypot(m.x - trap.x, m.y - trap.y) <= trap.radius + m.radius) {
        trap.alive = false;
        ctx.applyExplosion(trap.x, trap.y, 36, trap.damage, 6, trap.ownerId, 'nature', false);
        ctx.spawnBurst(trap.x, trap.y, '#22c55e', 12);
        break;
      }
    }
  }

  // Napalm contact (5 Flame damage, consumed) & Flame Wall base contact (50 Flame damage)
  for (const h of ctx.hazards) {
    if (h.turnsRemaining <= 0) continue;

    if (h.kind === 'napalm' && !h.napalmConsumed) {
      for (const wiz of ctx.wizards) {
        if (!wiz.alive) continue;
        if (Math.hypot(wiz.x - h.x, wiz.y - h.y) <= h.radius + 12) {
          h.napalmConsumed = true;
          h.turnsRemaining = 0;
          ctx.damageWizard(wiz, h.damage || 5, h.ownerId, 'flame', false);
          ctx.spawnBurst(h.x, h.y, '#fb923c', 10);
          break;
        }
      }
      if (!h.napalmConsumed) {
        for (const m of ctx.minions) {
          if (!m.alive || m.immunities.includes('flame')) continue;
          if (Math.hypot(m.x - h.x, m.y - h.y) <= h.radius + m.radius) {
            h.napalmConsumed = true;
            h.turnsRemaining = 0;
            ctx.damageMinion(m, h.damage || 5, h.ownerId, 'flame', 2, h.x);
            ctx.spawnBurst(h.x, h.y, '#fb923c', 8);
            break;
          }
        }
      }
    } else if (h.kind === 'flame-wall' && !h.suppressedUntilOwnerTurn) {
      for (const wiz of ctx.wizards) {
        if (!wiz.alive) continue;
        if (Math.hypot(wiz.x - h.x, wiz.y - h.y) <= 22) {
          h.suppressedUntilOwnerTurn = true;
          ctx.damageWizard(wiz, h.damage || 50, h.ownerId, 'flame', false);
          ctx.spawnBurst(h.x, h.y - 16, '#fb923c', 18);
          break;
        }
      }
      if (!h.suppressedUntilOwnerTurn) {
        for (const m of ctx.minions) {
          if (!m.alive || m.immunities.includes('flame')) continue;
          if (Math.hypot(m.x - h.x, m.y - h.y) <= 18 + m.radius) {
            h.suppressedUntilOwnerTurn = true;
            ctx.damageMinion(m, h.damage || 50, h.ownerId, 'flame', 6, h.x);
            ctx.spawnBurst(h.x, h.y - 16, '#fb923c', 16);
            break;
          }
        }
      }
    }

    if (h.kind === 'static-orb') {
      for (const wiz of ctx.wizards) {
        if (!wiz.alive || wiz.team === ctx.wizards.find((o) => o.id === h.ownerId)?.team) continue;
        if (Math.hypot(wiz.x - h.x, wiz.y - h.y) <= h.radius) {
          h.turnsRemaining = 0;
          ctx.damageWizard(wiz, 25, h.ownerId, 'storm', false);
          ctx.spawnBurst(h.x, h.y, '#38bdf8', 14);
          break;
        }
      }
    }

    if (h.kind === 'natures-wrath') {
      for (const wiz of ctx.wizards) {
        if (wiz.alive && Math.abs(wiz.x - h.x) <= h.radius && wiz.y <= h.y + 30) {
          wiz.vy = Math.max(wiz.vy, 1.5);
        }
      }
      for (const m of ctx.minions) {
        if (m.alive && Math.abs(m.x - h.x) <= h.radius && m.y <= h.y + 30) {
          m.vy = Math.max(m.vy, 1.5);
        }
      }
    }

    if (h.kind !== 'sanctuary') continue;
    for (const wiz of ctx.wizards) {
      if (wiz.alive && Math.hypot(wiz.x - h.x, wiz.y - h.y) <= h.radius) {
        if (applySanctuaryPurge(wiz)) {
          ctx.spawnFloatingText(wiz.x, wiz.y - 26, 'Sanctuary Purge', '#fef08a');
        }
      }
    }
  }

  // Nature Sanctuary tower dispel aura (84px)
  for (const twr of ctx.towers) {
    if (!twr.alive || !twr.dispelAura) continue;
    for (const wiz of ctx.wizards) {
      if (wiz.alive && Math.hypot(wiz.x - twr.x, wiz.y - twr.y) <= 84) {
        if (applySanctuaryPurge(wiz)) {
          ctx.spawnFloatingText(wiz.x, wiz.y - 26, 'Sanctuary Dispel', '#4ade80');
        }
      }
    }
    for (const m of ctx.minions) {
      if (m.alive && m.entangled && Math.hypot(m.x - twr.x, m.y - twr.y) <= 84) {
        m.entangled = false;
      }
    }
    for (const trap of ctx.traps) {
      if (
        trap.alive &&
        trap.ownerId !== twr.ownerId &&
        (trap.kind === 'thorn-mine' || trap.kind === 'arcane-glyph' || trap.kind === 'arcane-sigil') &&
        Math.hypot(trap.x - twr.x, trap.y - twr.y) <= 84
      ) {
        trap.alive = false;
      }
    }
    for (const h of ctx.hazards) {
      if (h.kind === 'aura' && h.turnsRemaining > 0 && Math.hypot(h.x - twr.x, h.y - twr.y) <= 84) {
        h.turnsRemaining = 0;
      }
    }
  }

  // Water Troll per-turn contact damage (5 -> 15 -> 30 with Hydration stacks)
  for (const m of ctx.minions) {
    if (!m.alive || m.spellId !== 'summon-water-trolls') continue;
    const hitIds = (m.waterTrollHitIds ??= []);
    if (hitIds.length) continue;
    const owner = ctx.wizards.find(w => w.id === m.ownerId);
    const safeTeam = owner?.familiarBookId === 'seas' && owner.familiarLevel > 0;
    const contactDmg = (m.hydrationStacks ?? 0) >= 2 ? 30 : (m.hydrationStacks ?? 0) >= 1 ? 15 : 5;
    for (const wiz of ctx.wizards) {
      if (!wiz.alive || (safeTeam && wiz.team === m.team)) continue;
      if (Math.hypot(wiz.x - m.x, wiz.y - m.y) <= m.radius + 14) {
        hitIds.push(wiz.id);
        ctx.damageWizard(wiz, contactDmg, m.ownerId, 'water', false);
        break;
      }
    }
    if (hitIds.length) continue;
    for (const other of ctx.minions) {
      if (!other.alive || other.id === m.id || (safeTeam && other.team === m.team)) continue;
      if (Math.hypot(other.x - m.x, other.y - m.y) <= m.radius + other.radius) {
        hitIds.push(other.id);
        ctx.damageMinion(other, contactDmg, m.ownerId, 'water', 2, m.x);
        break;
      }
    }
  }

  // Storm Shield contact zap (5 rapid hits of 5 Storm = 25 dmg once per turn per target)
  for (const owner of ctx.wizards) {
    if (!owner.alive || owner.stormShieldTurns <= 0) continue;
    const zapped = (owner.stormShieldZappedIds ??= []);
    for (const wiz of ctx.wizards) {
      if (!wiz.alive || wiz.team === owner.team || zapped.includes(wiz.id)) continue;
      if (Math.hypot(wiz.x - owner.x, wiz.y - owner.y) <= 36) {
        zapped.push(wiz.id);
        for (let hit = 0; hit < 5; hit++) {
          ctx.damageWizard(wiz, 5, owner.id, 'storm', false);
        }
        ctx.pushVisualEffect({
          kind: 'lightning',
          x: owner.x,
          y: owner.y - 6,
          x2: wiz.x,
          y2: wiz.y - 6,
          radius: 18,
          color: '#38bdf8',
          secondaryColor: '#ffffff',
          life: 14,
          maxLife: 14,
          seed: Math.floor(ctx.vfxRandom() * 10000),
        });
        ctx.spawnFloatingText(wiz.x, wiz.y - 30, 'Storm Zap!', '#38bdf8');
      }
    }
    for (const m of ctx.minions) {
      if (!m.alive || m.team === owner.team || zapped.includes(m.id)) continue;
      if (Math.hypot(m.x - owner.x, m.y - owner.y) <= 30 + m.radius) {
        zapped.push(m.id);
        for (let hit = 0; hit < 5; hit++) {
          ctx.damageMinion(m, 5, owner.id, 'storm', 1.5, owner.x);
        }
      }
    }
  }

  // Autumn Leaves contact (damages enemies, spares allies)
  for (const h of ctx.hazards) {
    if (h.kind !== 'autumn-leaves' || h.turnsRemaining <= 0 || h.suppressedUntilOwnerTurn) continue;
    const ownerTeam = ctx.wizards.find((w) => w.id === h.ownerId)?.team ?? -1;
    for (const wiz of ctx.wizards) {
      if (!wiz.alive || wiz.team === ownerTeam) continue;
      if (Math.hypot(wiz.x - h.x, wiz.y - h.y) <= h.radius + 10) {
        h.suppressedUntilOwnerTurn = true;
        ctx.damageWizard(wiz, h.damage || 20, h.ownerId, 'nature', false, 'autumn-leaves');
        ctx.spawnBurst(h.x, h.y, '#fb923c', 12);
        break;
      }
    }
  }

  // Dryad passive dispel aura (74px)
  for (const m of ctx.minions) {
    if (!m.alive || !m.dispelAura) continue;
    for (const wiz of ctx.wizards) {
      if (wiz.alive && Math.hypot(wiz.x - m.x, wiz.y - m.y) <= 74) {
        if (applySanctuaryPurge(wiz)) {
          ctx.spawnFloatingText(wiz.x, wiz.y - 26, 'Dryad Dispel!', '#4ade80');
        }
      }
    }
    for (const trap of ctx.traps) {
      if (
        trap.alive &&
        trap.ownerId !== m.ownerId &&
        (trap.kind === 'thorn-mine' || trap.kind === 'arcane-glyph' || trap.kind === 'arcane-sigil') &&
        Math.hypot(trap.x - m.x, trap.y - m.y) <= 74
      ) {
        trap.alive = false;
      }
    }
    for (const h of ctx.hazards) {
      if (h.kind === 'aura' && h.turnsRemaining > 0 && Math.hypot(h.x - m.x, h.y - m.y) <= 74) {
        h.turnsRemaining = 0;
      }
    }
  }

  // Blood Infection contagion on contact (<= 30px)
  for (const src of ctx.wizards) {
    if (!src.alive || !src.infectedTurns || src.infectedTurns <= 0) continue;
    for (const dst of ctx.wizards) {
      if (!dst.alive || dst.id === src.id || (dst.infectedTurns ?? 0) > 0) continue;
      if (Math.hypot(dst.x - src.x, dst.y - src.y) <= 30) {
        dst.infectedTurns = 5;
        dst.infectedOwnerId = src.infectedOwnerId ?? src.id;
        ctx.spawnFloatingText(dst.x, dst.y - 26, 'Infected!', '#e11d48');
      }
    }
    for (const dstM of ctx.minions) {
      if (!dstM.alive || dstM.classification !== 'living' || (dstM.infectedTurns ?? 0) > 0) continue;
      if (Math.hypot(dstM.x - src.x, dstM.y - src.y) <= 24 + dstM.radius) {
        dstM.infectedTurns = 5;
        dstM.infectedOwnerId = src.infectedOwnerId ?? src.id;
        ctx.spawnFloatingText(dstM.x, dstM.y - 20, 'Infected!', '#e11d48');
      }
    }
  }

  // Wormhole unit teleportation + Gravity debuff
  for (const portal of ctx.portals) {
    if (!portal.alive || portal.kind !== 'wormhole' || !portal.linkedPortalId) continue;
    const dest = ctx.portals.find((q) => q.alive && q.id === portal.linkedPortalId);
    if (!dest) continue;
    for (const wiz of ctx.wizards) {
      if (!wiz.alive) continue;
      if (Math.hypot(wiz.x - portal.x, wiz.y - portal.y) <= portal.radius + 8) {
        wiz.x = roundFix(Math.max(24, Math.min(ctx.terrain.width - 24, dest.x + (wiz.facing || 1) * (dest.radius + 14))));
        wiz.y = roundFix(Math.min(ctx.waterY - 22, dest.y));
        wiz.gravityDebuffTurns = Math.max(wiz.gravityDebuffTurns ?? 0, 1);
        ctx.spawnBurst(dest.x, dest.y, '#818cf8', 16);
        ctx.spawnFloatingText(wiz.x, wiz.y - 26, 'Wormhole Warped!', '#818cf8');
      }
    }
  }

  // Prickly Barrier contact (25 Nature dmg to enemies)
  for (const h of ctx.hazards) {
    if (h.kind !== 'prickly-barrier' || h.turnsRemaining <= 0 || h.suppressedUntilOwnerTurn) continue;
    const ownerTeam = ctx.wizards.find((w) => w.id === h.ownerId)?.team ?? -1;
    for (const wiz of ctx.wizards) {
      if (!wiz.alive || wiz.team === ownerTeam) continue;
      if (Math.hypot(wiz.x - h.x, wiz.y - h.y) <= h.radius + 12) {
        h.suppressedUntilOwnerTurn = true;
        ctx.damageWizard(wiz, h.damage || 25, h.ownerId, 'nature', false, 'prickly-barrier');
        break;
      }
    }
  }

  // Sand Mite burrow on contact
  for (const m of ctx.minions) {
    if (!m.alive || m.spellId !== 'summon-sand-mite') continue;
    for (const wiz of ctx.wizards) {
      if (!wiz.alive || wiz.team === m.team) continue;
      if (Math.hypot(wiz.x - m.x, wiz.y - m.y) <= 24 + m.radius) {
        m.hp = 0;
        m.alive = false;
        wiz.sandMiteHostDmg = Math.min(25, 5 + (m.unhostedTurns ?? 0) * 5);
        wiz.sandMiteOwnerId = m.ownerId;
        ctx.spawnFloatingText(wiz.x, wiz.y - 26, `Burrowed (${wiz.sandMiteHostDmg}/t)!`, '#eab354');
        break;
      }
    }
  }
}
