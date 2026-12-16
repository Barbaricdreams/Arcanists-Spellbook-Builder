import type { BookCastParams, BookCastResult, BookEngineContext } from './types';
import { createOrLinkPortal } from './coreBooks';
import { createMinionEntity } from '../minionCatalog';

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
      if (id === 'flesh-wound') {
        for (const wiz of ctx.wizards) {
          if (wiz.alive && wiz.id !== caster.id && Math.hypot(wiz.x - tx, wiz.y - ty) <= 44) {
            ctx.damageWizard(wiz, 25, caster.id, 'blood', false, id);
          }
        }
        ctx.spawnBurst(tx, ty, '#e11d48', 16);
        return 'handled-end-turn';
      }
      if (id === 'blood-bath') {
        ctx.applyExplosion(tx, ty, 52, 35, 6, caster.id, 'blood', false);
        for (const wiz of ctx.wizards) {
          if (wiz.alive && wiz.id !== caster.id && Math.hypot(wiz.x - tx, wiz.y - ty) <= 56) {
            wiz.frozenTurns = Math.max(wiz.frozenTurns, 1);
          }
        }
        return 'handled-end-turn';
      }
      if (id === 'resurrection') {
        const fallen = ctx.minions.find((m) => !m.alive && m.ownerId === caster.id);
        if (fallen) {
          fallen.alive = true;
          fallen.hp = Math.round(fallen.maxHp * 0.75);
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
      if (id === 'blood-pact') {
        if (caster.hp > 25) {
          caster.hp -= 25;
        }
        caster.shield = Math.min(150, caster.shield + 50);
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Blood Pact (+50 Shield)', '#fb7185');
        return 'handled-end-turn';
      }
      if (id === 'retribution') {
        const missing = Math.max(0, caster.maxHp - caster.hp);
        const bonus = Math.min(60, Math.round(missing * 0.35));
        ctx.applyExplosion(tx, ty, 44, 25 + bonus, 7, caster.id, 'blood', false);
        return 'handled-end-turn';
      }
      break;
    }

    case 'wilds': {
      if (id === 'bear-form') {
        caster.bearFormTurns = 4;
        caster.shield = Math.min(150, caster.shield + 40);
        ctx.spawnBurst(caster.x, caster.y, '#84cc16', 18);
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Bear Form!', '#84cc16');
        return 'handled-end-turn';
      }
      if (id === 'bear-claw') {
        ctx.applyExplosion(tx, ty, 40, 35, 8.5, caster.id, 'nature', false, caster.id);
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
        for (const wiz of ctx.wizards) {
          if (wiz.alive && wiz.team === caster.team) {
            const h = Math.min(wiz.maxHp - wiz.hp, 35);
            wiz.hp += h;
            ctx.spawnFloatingText(wiz.x, wiz.y - 24, `+${h} Grove`, '#4ade80');
          }
        }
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
      if (id === 'abduction') {
        const target = ctx.wizards.find(
          (w) => w.alive && w.id !== caster.id && Math.hypot(w.x - tx, w.y - ty) <= 68
        );
        if (target) {
          const ang = Math.atan2(caster.y - target.y, caster.x - target.x);
          target.x = Math.max(24, Math.min(ctx.terrain.width - 24, target.x + Math.cos(ang) * 72));
          target.y = Math.max(24, Math.min(ctx.waterY - 22, target.y + Math.sin(ang) * 72 - 18));
          target.grounded = false;
          ctx.spawnBurst(target.x, target.y, '#818cf8', 14);
        }
        return 'handled-free-action';
      }
      break;
    }

    case 'sands': {
      if (id === 'monolith') {
        ctx.terrain.addTerrainRect(tx, ty - 28, 24, 86, '#eab354');
        ctx.applyExplosion(tx, ty, 32, 30, 6, caster.id, 'stone', false);
        return 'handled-end-turn';
      }
      if (id === 'pyramid') {
        ctx.terrain.addTerrainRect(tx, ty + 10, 84, 20, '#d97706');
        ctx.terrain.addTerrainRect(tx, ty - 8, 56, 18, '#eab354');
        ctx.terrain.addTerrainRect(tx, ty - 24, 28, 16, '#f59e0b');
        ctx.spawnBurst(tx, ty, '#eab354', 18);
        return 'handled-end-turn';
      }
      if (id === 'sandbag') {
        ctx.terrain.addTerrainRect(tx, ty, 44, 20, '#eab354');
        return 'handled-end-turn';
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
      if (id === 'sands-of-time') {
        ctx.addTurnSeconds(8);
        ctx.applyExplosion(tx, ty, 42, 24, 5, caster.id, 'stone', false);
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
        const heal = Math.min(caster.maxHp - caster.hp, 35);
        caster.hp += heal;
        caster.shield = Math.min(150, caster.shield + 35);
        ctx.spawnFloatingText(caster.x, caster.y - 26, `+${heal} HP & +35 Shield`, '#4ade80');
        return 'handled-end-turn';
      }
      break;
    }
  }

  // Fallback check if summon helper needed
  void createMinionEntity;
  void accent;
  return 'fallback';
}
