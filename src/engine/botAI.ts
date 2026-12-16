import type { WizardEntity } from '../types/match';
import type { MatchEngine } from './matchEngine';

export interface BotDecision {
  action: 'upgrade-familiar' | 'cast';
  spellId?: string;
  angleRad?: number;
  power?: number;
  targetX?: number;
  targetY?: number;
}

export function computeBotDecision(engine: MatchEngine, bot: WizardEntity): BotDecision {
  const enemies = engine.wizards.filter((w) => w.alive && w.team !== bot.team);
  if (enemies.length === 0) {
    return { action: 'cast', spellId: 'arcane-gate', angleRad: -Math.PI / 4, power: 50, targetX: bot.x, targetY: bot.y };
  }

  // Pick nearest enemy
  let target = enemies[0];
  let bestDist = Infinity;
  for (const e of enemies) {
    const d = Math.hypot(e.x - bot.x, e.y - bot.y);
    if (d < bestDist) {
      bestDist = d;
      target = e;
    }
  }

  const availableIds = [...bot.spellIds, ...bot.familiarSpells].filter(
    (id) => engine.canWizardCastSpell(bot, id).ok
  );

  // 1. Escape if dangerously close to rising water
  if (bot.y > engine.waterY - 45 && availableIds.includes('arcane-gate')) {
    const safeX = engine.terrain.width * (bot.x < engine.terrain.width * 0.5 ? 0.35 : 0.65);
    const groundY = engine.terrain.findGroundY(safeX, 30);
    if (groundY && groundY < engine.waterY - 70) {
      return {
        action: 'cast',
        spellId: 'arcane-gate',
        angleRad: 0,
        power: 50,
        targetX: safeX,
        targetY: groundY - 18,
      };
    }
  }

  // 2. Upgrade Familiar if safe and high HP
  if (
    bot.familiarBookId &&
    bot.familiarLevel < 3 &&
    bot.hp > 140 &&
    bot.aiDifficulty !== 'easy' &&
    Math.random() < 0.35
  ) {
    return { action: 'upgrade-familiar' };
  }

  // 3. Shield or heal if low HP
  if (bot.hp < bot.maxHp * 0.55 && bot.shield < 25) {
    const defSpell = availableIds.find((id) => {
      const cfg = engine.combatById.get(id);
      return cfg && (cfg.archetype === 'personal-shield' || cfg.archetype === 'tower');
    });
    if (defSpell && Math.random() < 0.55) {
      return {
        action: 'cast',
        spellId: defSpell,
        angleRad: 0,
        power: 50,
        targetX: bot.x,
        targetY: bot.y,
      };
    }
  }

  // 4. Close-range flash if enemy is right next to bot
  if (bestDist < 85) {
    const flash = availableIds.find(
      (id) => engine.combatById.get(id)?.archetype === 'personal-flash'
    );
    if (flash) {
      return {
        action: 'cast',
        spellId: flash,
        angleRad: 0,
        power: 50,
        targetX: target.x,
        targetY: target.y,
      };
    }
  }

  // 5. Try ballistic projectile simulation to find best hit angle & power
  const projectileSpell =
    availableIds.find((id) => {
      const cfg = engine.combatById.get(id);
      return (
        cfg &&
        (cfg.archetype === 'projectile-ball' ||
          cfg.archetype === 'projectile-arrow' ||
          cfg.archetype === 'projectile-bomb' ||
          cfg.archetype === 'projectile-bolt') &&
        cfg.damage > 0
      );
    }) ?? null;

  const strikeSpell =
    availableIds.find((id) => engine.combatById.get(id)?.archetype === 'targeted-strike') ?? null;

  // Prefer targeted strike sometimes or if blocked
  if (strikeSpell && (Math.random() < 0.3 || !projectileSpell)) {
    const jitter = bot.aiDifficulty === 'easy' ? 42 : bot.aiDifficulty === 'normal' ? 18 : 6;
    return {
      action: 'cast',
      spellId: strikeSpell,
      angleRad: -Math.PI / 2,
      power: 80,
      targetX: target.x + (Math.random() - 0.5) * jitter,
      targetY: target.y,
    };
  }

  if (projectileSpell) {
    const cfg = engine.combatById.get(projectileSpell)!;
    const dir = target.x >= bot.x ? 1 : -1;
    let bestShot = {
      angleRad: dir > 0 ? -Math.PI * 0.25 : -Math.PI * 0.75,
      power: 72,
      closest: Infinity,
    };

    const candidateAngles =
      dir > 0
        ? [-0.25, -0.45, -0.65, -0.85, -1.05, -1.2]
        : [-Math.PI + 0.25, -Math.PI + 0.45, -Math.PI + 0.65, -Math.PI + 0.85, -Math.PI + 1.05, -Math.PI + 1.2];
    const candidatePowers = [45, 60, 75, 90, 100];

    for (const ang of candidateAngles) {
      for (const pwr of candidatePowers) {
        const speed = (pwr / 100) * 16.5;
        let px = bot.x + Math.cos(ang) * 18;
        let py = bot.y - 8 + Math.sin(ang) * 18;
        let pvx = Math.cos(ang) * speed;
        let pvy = Math.sin(ang) * speed;

        for (let f = 0; f < 95; f++) {
          pvx += engine.wind * cfg.windScale;
          pvy += 0.28 * cfg.gravityScale;
          px += pvx;
          py += pvy;
          const d = Math.hypot(px - target.x, py - target.y);
          if (d < bestShot.closest) {
            bestShot = { angleRad: ang, power: pwr, closest: d };
          }
          if (d < 20 || engine.terrain.isSolid(px, py) || py > engine.waterY) break;
        }
      }
    }

    const angleScatter =
      bot.aiDifficulty === 'easy' ? 0.18 : bot.aiDifficulty === 'normal' ? 0.08 : 0.025;
    const powerScatter =
      bot.aiDifficulty === 'easy' ? 14 : bot.aiDifficulty === 'normal' ? 6 : 2;

    return {
      action: 'cast',
      spellId: projectileSpell,
      angleRad: bestShot.angleRad + (Math.random() - 0.5) * angleScatter,
      power: Math.max(25, Math.min(100, bestShot.power + (Math.random() - 0.5) * powerScatter)),
      targetX: target.x,
      targetY: target.y,
    };
  }

  // Fallback minion/summon/any spell
  const fallback = availableIds[0] ?? 'arcane-gate';
  return {
    action: 'cast',
    spellId: fallback,
    angleRad: target.x >= bot.x ? -0.5 : -Math.PI + 0.5,
    power: 65,
    targetX: target.x,
    targetY: target.y,
  };
}
