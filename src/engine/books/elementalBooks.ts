import type { BookCastParams, BookCastResult, BookEngineContext } from './types';
import { applySanctuaryPurge, applyWaterCleanseAndShieldStrip } from '../damageMatrix';
import { createMinionEntity } from '../minionCatalog';
import type { ArenaSeason } from '../../types/match';

const SEASONS: Array<Exclude<ArenaSeason, null>> = ['spring', 'summer', 'autumn', 'winter'];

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
              ctx.damageMinion(m, 50, caster.id, 'light', 8, tx);
            } else {
              const healed = Math.min(m.maxHp - m.hp, 25);
              m.hp += healed;
              ctx.spawnFloatingText(m.x, m.y - 18, `+${healed}`, '#4ade80');
            }
          }
        }
        return 'handled-end-turn';
      }
      if (id === 'shining-power') {
        caster.shiningPowerActive = true;
        caster.flying = true;
        ctx.spawnBurst(caster.x, caster.y, '#fef08a', 22);
        ctx.spawnFloatingText(caster.x, caster.y - 28, 'Shining Power!', '#fef08a');
        return 'handled-end-turn';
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
      if (id === 'vine-bridge') {
        // Draw solid walkable vine bridge between caster feet and target click without ending turn
        const sx = caster.x;
        const sy = caster.y + 10;
        const dist = Math.max(24, Math.min(260, Math.hypot(tx - sx, ty - sy)));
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
      if (id === 'forest-seed') {
        ctx.terrain.addTerrainRect(tx, ty - 26, 22, 64, '#15803d');
        ctx.terrain.addTerrainCircle(tx, ty - 60, 26, '#22c55e');
        ctx.spawnBurst(tx, ty - 30, '#22c55e', 16);
        return 'handled-end-turn';
      }
      if (id === 'entangle') {
        for (const wiz of ctx.wizards) {
          if (wiz.alive && Math.hypot(wiz.x - tx, wiz.y - ty) <= 44) {
            wiz.frozenTurns = Math.max(wiz.frozenTurns, 1);
            ctx.spawnFloatingText(wiz.x, wiz.y - 24, 'Entangled!', '#4ade80');
          }
        }
        ctx.applyExplosion(tx, ty, 36, 18, 2, caster.id, 'nature', false);
        return 'handled-end-turn';
      }
      if (id === 'vine-whip') {
        for (const wiz of ctx.wizards) {
          if (wiz.alive && wiz.id !== caster.id && Math.hypot(wiz.x - tx, wiz.y - ty) <= 68) {
            const ang = Math.atan2(caster.y - wiz.y, caster.x - wiz.x);
            wiz.vx += Math.cos(ang) * 7.5;
            wiz.vy += Math.sin(ang) * 5.5 - 2;
            wiz.grounded = false;
            ctx.damageWizard(wiz, 35, caster.id, 'nature', false, id);
          }
        }
        ctx.spawnBurst(tx, ty, '#22c55e', 14);
        return 'handled-end-turn';
      }
      break;
    }

    case 'seas': {
      if (id === 'hydration') {
        const res = applyWaterCleanseAndShieldStrip(caster);
        const healed = Math.min(caster.maxHp - caster.hp, 25);
        caster.hp += healed;
        ctx.spawnBurst(caster.x, caster.y, '#38bdf8', 16);
        ctx.spawnFloatingText(
          caster.x,
          caster.y - 24,
          res.cleansedBleed ? `+${healed} & Cleansed!` : `+${healed} HP`,
          '#38bdf8'
        );
        return 'handled-end-turn';
      }
      break;
    }

    case 'cogs': {
      if (id === 'static-shield') {
        caster.staticShieldTurns = 4;
        caster.shield = Math.min(150, caster.shield + 40);
        ctx.spawnBurst(caster.x, caster.y, '#38bdf8', 18);
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Static Shield!', '#7dd3fc');
        return 'handled-end-turn';
      }
      if (id === 'time-dilation') {
        const bonus = 10 + (caster.familiarBookId === 'cogs' ? caster.familiarLevel * 2 : 0);
        ctx.addTurnSeconds(bonus);
        ctx.spawnFloatingText(caster.x, caster.y - 26, `+${bonus}s Time`, '#f59e0b');
        return 'handled-free-action';
      }
      if (id === 'calling-bell') {
        for (const m of ctx.minions) {
          if (m.alive && m.ownerId === caster.id) {
            m.hp = Math.min(m.maxHp, m.hp + 20);
            m.actedThisTurn = false;
            ctx.spawnFloatingText(m.x, m.y - 18, '+20 & Ready!', '#fbbf24');
          }
        }
        return 'handled-end-turn';
      }
      if (id === 'redo') {
        if (ctx.restoreLastTurnSnapshot()) {
          ctx.spawnFloatingText(caster.x, caster.y - 28, 'REDO RESTORED!', '#f59e0b');
          ctx.addLog(`${caster.name} rewound the arena with Redo!`, 'warn');
        }
        return 'handled-end-turn';
      }
      break;
    }

    case 'seasons': {
      if (id === 'the-four-seasons') {
        const idx = ctx.arenaSeason ? SEASONS.indexOf(ctx.arenaSeason) : -1;
        const nextSeason = SEASONS[(idx + 1) % SEASONS.length];
        ctx.setArenaSeason(nextSeason);
        ctx.spawnFloatingText(caster.x, caster.y - 30, `Season: ${nextSeason.toUpperCase()}`, '#4ade80');
        ctx.addLog(`The arena shifts to ${nextSeason.toUpperCase()}!`, 'info');
        return 'handled-end-turn';
      }
      if (id === 'breeze') {
        ctx.setWind((ctx.nextRandom() - 0.5) * 0.14);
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
        });
        ctx.spawnBurst(tx, ty, '#c084fc', 18);
        return 'handled-end-turn';
      }
      if (id === 'duplication') {
        const clone = createMinionEntity(
          ctx.nextId('clone'),
          caster,
          'summon-phantom',
          ctx.spellById.get('summon-phantom'),
          Math.max(24, Math.min(ctx.terrain.width - 24, caster.x + caster.facing * 36)),
          caster.y - 10,
          accent
        );
        clone.name = `${caster.name} Clone`;
        clone.maxHp = Math.round(caster.maxHp * (caster.familiarBookId === 'illusion' && caster.familiarLevel >= 5 ? 0.75 : 0.45));
        clone.hp = Math.min(clone.maxHp, Math.max(40, Math.round(caster.hp * 0.6)));
        ctx.minions.push(clone);
        ctx.spawnFloatingText(caster.x, caster.y - 28, 'Duplication!', '#c084fc');
        return 'handled-end-turn';
      }
      if (id === 'apparition') {
        caster.apparitionTurns = 2;
        ctx.spawnFloatingText(caster.x, caster.y - 26, 'Apparition!', '#e879f9');
        return 'handled-end-turn';
      }
      break;
    }
  }

  return 'fallback';
}
