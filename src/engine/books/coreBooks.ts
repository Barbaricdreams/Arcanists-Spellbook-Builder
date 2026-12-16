import type { BookCastParams, BookCastResult, BookEngineContext } from './types';
import type { PortalEntity } from '../../types/match';
import { roundFix } from '../physics';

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

export function castCoreBookSpell(
  ctx: BookEngineContext,
  params: BookCastParams
): BookCastResult {
  const { caster, spell, cfg, targetX, targetY, accent } = params;
  const id = spell.id;
  const tx = Math.max(24, Math.min(ctx.terrain.width - 24, targetX));
  const ty = Math.max(24, Math.min(ctx.waterY - 18, targetY));

  switch (spell.bookId) {
    case 'arcane': {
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
      if (id === 'arcane-glyph' || id === 'arcane-sigil') {
        ctx.traps.push({
          id: ctx.nextId('trap'),
          ownerId: caster.id,
          team: caster.team,
          kind: id,
          x: tx,
          y: ty,
          radius: 26,
          damage: id === 'arcane-sigil' ? 35 : 25,
          invisibleToEnemies: false,
          turnsRemaining: 6,
          color: accent,
          alive: true,
        });
        ctx.spawnBurst(tx, ty, accent, 14);
        ctx.spawnFloatingText(tx, ty - 22, spell.name, accent);
        return 'handled-end-turn';
      }
      break;
    }

    case 'flame': {
      if (id === 'flame-wall') {
        ctx.hazards.push({
          id: ctx.nextId('fwall'),
          ownerId: caster.id,
          kind: 'flame-wall',
          x: tx,
          y: ty,
          radius: 44,
          damage: 18,
          element: 'flame',
          turnsRemaining: 4,
          maxTurns: 4,
          color: '#f97316',
        });
        ctx.spawnBurst(tx, ty, '#f97316', 18);
        return 'handled-end-turn';
      }
      break;
    }

    case 'storm': {
      if (id === 'conductor-rod') {
        ctx.traps.push({
          id: ctx.nextId('rod'),
          ownerId: caster.id,
          team: caster.team,
          kind: 'conductor-rod',
          x: tx,
          y: ty,
          radius: 34,
          damage: 25,
          invisibleToEnemies: false,
          turnsRemaining: 6,
          color: '#38bdf8',
          alive: true,
        });
        ctx.spawnBurst(tx, ty, '#38bdf8', 14);
        return 'handled-end-turn';
      }
      if (id === 'chain-lightning') {
        const targets = ctx.wizards
          .filter((w) => w.alive && w.team !== caster.team)
          .sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty))
          .slice(0, 4);
        let prevX = caster.x;
        let prevY = caster.y - 8;
        for (const t of targets) {
          ctx.spawnBurst((prevX + t.x) / 2, (prevY + t.y) / 2, '#7dd3fc', 8);
          ctx.applyExplosion(t.x, t.y, 28, 35, 5.5, caster.id, 'storm', false);
          prevX = t.x;
          prevY = t.y;
        }
        if (targets.length === 0) {
          ctx.applyExplosion(tx, ty, 38, 35, 5.5, caster.id, 'storm', false);
        }
        return 'handled-end-turn';
      }
      if (id === 'storm-shield') {
        caster.stormShieldTurns = 3;
        caster.shield = Math.min(150, caster.shield + 40);
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Storm Shield', '#38bdf8');
        return 'handled-end-turn';
      }
      if (id === 'wind-shield') {
        caster.windShieldTurns = 3;
        caster.shield = Math.min(150, caster.shield + 40);
        if (caster.familiarBookId === 'storm' && caster.familiarLevel >= 5) {
          caster.flying = true;
        }
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Wind Shield', '#7dd3fc');
        return 'handled-end-turn';
      }
      if (id === 'whistling-winds') {
        ctx.setWind(roundFix((ctx.nextRandom() - 0.5) * 0.16));
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Winds Shifted!', '#7dd3fc');
        return 'handled-end-turn';
      }
      break;
    }

    case 'frost': {
      if (id === 'ice-shield') {
        const charges = caster.familiarBookId === 'frost' && caster.familiarLevel >= 5 ? 10 : 5;
        caster.iceShieldCharges = charges;
        caster.shield = Math.min(150, caster.shield + 40);
        ctx.spawnFloatingText(caster.x, caster.y - 26, `Ice Shield (${charges})`, '#bae6fd');
        return 'handled-end-turn';
      }
      if (id === 'frost-leap') {
        ctx.spawnBurst(caster.x, caster.y, '#bae6fd', 14);
        caster.x = tx;
        caster.y = ty;
        caster.vx = 0;
        caster.vy = 0;
        caster.grounded = false;
        ctx.applyExplosion(tx, ty, 40, 22, 5, caster.id, 'frost', false, caster.id);
        return 'handled-end-turn';
      }
      break;
    }

    case 'underdark': {
      if (id === 'soul-siphon') {
        ctx.applyExplosion(tx, ty, 44, cfg.damage || 30, 5, caster.id, 'death', false);
        const heal = Math.min(caster.maxHp - caster.hp, 25);
        caster.hp += heal;
        ctx.spawnFloatingText(caster.x, caster.y - 26, `+${heal} Siphon`, '#a855f7');
        return 'handled-end-turn';
      }
      break;
    }
  }

  return 'fallback';
}
