import type { MinionAbilityDef, MinionEntity, TurnActionPacket, WizardEntity } from '../types/match';
import type { MatchEngine } from './matchEngine';
import type { SpellCombatConfig } from './spellCombat';
import { mulberry32 } from './prng';
import { findShelteringTower } from './towerMechanics';

function hashBotId(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createBotRng(engine: MatchEngine, bot: WizardEntity): () => number {
  const seed =
    (engine.settings.seed ^
      Math.imul(engine.turnNumber + 1, 0x9e3779b1) ^
      hashBotId(bot.id) ^
      Math.imul(bot.spellsCast + 1, 0x85ebca6b)) >>>
    0;
  return mulberry32(seed);
}

/**
 * Tactical AI v2 — fully deterministic (only the engine's seeded RNG is used).
 *
 * A turn is planned as an ordered list of steps:
 *   Upgrade Familiar → Minion micro (move / ability) → Wizard cast (or pass).
 * Wizard shots are chosen by forward physics rollouts scored on damage, kills,
 * ring-out (cliff / water) potential, friendly fire and tower shelter.
 */

export interface BotDecision {
  action: 'upgrade-familiar' | 'cast' | 'pass';
  spellId?: string;
  angleRad?: number;
  power?: number;
  targetX?: number;
  targetY?: number;
}

export type BotStep =
  | { kind: 'upgrade-familiar' }
  | { kind: 'minion-move'; minionId: string; dir: 1 | -1; jump: 'none' | 'high' | 'long'; repeat: number }
  | {
      kind: 'minion-ability';
      minionId: string;
      abilityId: string;
      angleRad: number;
      power: number;
      targetX: number;
      targetY: number;
    }
  | {
      kind: 'cast';
      spellId: string;
      angleRad: number;
      power: number;
      targetX: number;
      targetY: number;
    }
  | { kind: 'end' };

const TOWER_BREAKERS = new Set(['pebble-shot', 'scatter-rock', 'meteor', 'fissure', 'quake']);
const MAX_MINION_ACTIONS = 3;

interface ShotResult {
  score: number;
  ix: number;
  iy: number;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

function enemiesOf(engine: MatchEngine, bot: WizardEntity): WizardEntity[] {
  return engine.wizards.filter((w) => w.alive && w.team !== bot.team);
}

/** +1 / -1 = open void lies to the right / left of this unit; 0 = grounded both sides or neither. */
function voidDirection(engine: MatchEngine, x: number, y: number): number {
  const probe = (px: number): boolean => {
    if (px < 0 || px > engine.terrain.width) return false;
    const g = engine.terrain.findGroundY(px, Math.max(0, y - 30));
    return g !== null && g < engine.waterY - 30;
  };
  const left = probe(x - 90) || probe(x - 150);
  const right = probe(x + 90) || probe(x + 150);
  if (left && !right) return 1;
  if (right && !left) return -1;
  return 0;
}

function isRingOutRisk(engine: MatchEngine, w: { x: number; y: number }): boolean {
  if (w.y > engine.waterY - 70) return true;
  const below = engine.terrain.findGroundY(w.x, w.y);
  return below === null || below > w.y + 140;
}

function blastScore(
  engine: MatchEngine,
  bot: WizardEntity,
  ix: number,
  iy: number,
  damage: number,
  radius: number,
  knockback: number,
  towerBreaker = false
): number {
  const R = Math.max(14, radius) + 10;
  let score = 0;
  for (const w of engine.wizards) {
    if (!w.alive) continue;
    const d = Math.hypot(w.x - ix, w.y - iy);
    if (d >= R) continue;
    const factor = 1 - (d / R) * 0.6;
    const isEnemy = w.team !== bot.team;
    if (isEnemy) {
      const sheltered = findShelteringTower(w, engine.towers);
      let v = damage * factor * (sheltered ? (towerBreaker ? 1.8 : 0.2) : 1);
      if (!sheltered && w.hp + w.shield <= damage * factor * 1.4) v += 45;
      if (!sheltered && knockback > 0 && isRingOutRisk(engine, w)) {
        const vd = voidDirection(engine, w.x, w.y);
        const push = Math.sign(w.x - ix);
        if (vd === 0 || push === vd) v += 40 * factor * Math.min(2, knockback / 8);
      }
      score += v;
    } else {
      score -= damage * factor * (w.id === bot.id ? 2 : 1.4);
    }
  }
  for (const m of engine.minions) {
    if (!m.alive) continue;
    const d = Math.hypot(m.x - ix, m.y - iy);
    if (d >= R) continue;
    const factor = 1 - (d / R) * 0.6;
    score += (m.team !== bot.team ? 0.6 : -0.8) * damage * factor;
  }
  return score;
}

// ---------------------------------------------------------------------------
// Physics rollouts
// ---------------------------------------------------------------------------

interface RolloutOpts {
  gravityScale: number;
  windScale: number;
  bounces: number;
  fuseFrames: number;
  homing: boolean;
  speedMul: number;
}

function rollout(
  engine: MatchEngine,
  bot: WizardEntity,
  ox: number,
  oy: number,
  ang: number,
  pwr: number,
  opts: RolloutOpts
): { ix: number; iy: number } {
  const speed = (pwr / 100) * 16.5 * opts.speedMul;
  let px = ox + Math.cos(ang) * 18;
  let py = oy - 8 + Math.sin(ang) * 18;
  let pvx = Math.cos(ang) * speed;
  let pvy = Math.sin(ang) * speed;
  let bouncesLeft = opts.bounces;
  const enemies = enemiesOf(engine, bot);
  const maxF = opts.fuseFrames > 0 ? Math.min(opts.fuseFrames, 320) : 170;

  for (let f = 0; f < maxF; f++) {
    pvx += engine.wind * opts.windScale;
    pvy += 0.28 * opts.gravityScale;

    // Stage 2 of homing arrows: once past apex, curve toward the nearest enemy.
    if (opts.homing && pvy > 0 && enemies.length > 0) {
      let tgt = enemies[0];
      let bd = Infinity;
      for (const e of enemies) {
        const d = Math.hypot(e.x - px, e.y - py);
        if (d < bd) {
          bd = d;
          tgt = e;
        }
      }
      if (bd < 300) {
        const sp = Math.hypot(pvx, pvy) || 1;
        const dx = tgt.x - px;
        const dy = tgt.y - py;
        const dl = Math.hypot(dx, dy) || 1;
        pvx = pvx * 0.7 + (dx / dl) * sp * 0.3;
        pvy = pvy * 0.7 + (dy / dl) * sp * 0.3;
      }
    }

    const nx = px + pvx;
    const ny = py + pvy;
    for (const e of enemies) {
      if (Math.hypot(nx - e.x, ny - e.y) < 16) return { ix: nx, iy: ny };
    }
    if (engine.terrain.isSolid(nx, ny)) {
      if (bouncesLeft > 0) {
        bouncesLeft -= 1;
        // Reflect on the dominant axis (bouncing bombs).
        if (!engine.terrain.isSolid(px + pvx, py)) pvy = -pvy * 0.55;
        else if (!engine.terrain.isSolid(px, py + pvy)) pvx = -pvx * 0.55;
        else {
          pvx = -pvx * 0.55;
          pvy = -pvy * 0.55;
        }
        continue;
      }
      return { ix: px, iy: py };
    }
    if (ny > engine.waterY || nx < -40 || nx > engine.terrain.width + 40) {
      return { ix: nx, iy: Math.min(ny, engine.waterY) };
    }
    px = nx;
    py = ny;
  }
  return { ix: px, iy: py };
}

function shotAngles(dir: 1 | -1): number[] {
  const out: number[] = [];
  for (let i = 0; i < 22; i++) {
    const a = -0.12 - (i * 1.4) / 21;
    out.push(dir > 0 ? a : -Math.PI - a);
  }
  return out;
}

const SHOT_POWERS = [30, 40, 50, 60, 70, 80, 90, 100];

function bestProjectileShot(
  engine: MatchEngine,
  bot: WizardEntity,
  cfg: SpellCombatConfig,
  dir: 1 | -1,
  towerBreaker = false
): (ShotResult & { angleRad: number; power: number }) | null {
  const opts: RolloutOpts = {
    gravityScale: cfg.gravityScale,
    windScale: cfg.windScale,
    bounces: cfg.bounces,
    fuseFrames: cfg.archetype === 'projectile-bomb' ? cfg.fuseFrames : 0,
    homing: cfg.archetype === 'projectile-arrow' && (cfg.homingStrength > 0 || cfg.arrowTurnRadius > 0),
    speedMul: 1,
  };
  let best: (ShotResult & { angleRad: number; power: number }) | null = null;
  for (const ang of shotAngles(dir)) {
    for (const pwr of SHOT_POWERS) {
      const { ix, iy } = rollout(engine, bot, bot.x, bot.y, ang, pwr, opts);
      const s =
        blastScore(
          engine,
          bot,
          ix,
          iy,
          cfg.damage * Math.max(1, cfg.projectileCount * 0.5),
          cfg.blastRadius,
          cfg.knockback,
          towerBreaker
        ) - (cfg.hpCost > 0 ? cfg.hpCost * 0.5 : 0);
      if (!best || s > best.score) best = { score: s, ix, iy, angleRad: ang, power: pwr };
    }
  }
  return best;
}

function scatter(rng: () => number, bot: WizardEntity): { a: number; p: number } {
  const angleScatter = bot.aiDifficulty === 'easy' ? 0.18 : bot.aiDifficulty === 'normal' ? 0.08 : 0.02;
  const powerScatter = bot.aiDifficulty === 'easy' ? 14 : bot.aiDifficulty === 'normal' ? 6 : 1.5;
  return {
    a: (rng() - 0.5) * angleScatter,
    p: (rng() - 0.5) * powerScatter,
  };
}

// ---------------------------------------------------------------------------
// Turn 0 (FTT / NTPS) placement
// ---------------------------------------------------------------------------

function planSpawnGate(engine: MatchEngine, bot: WizardEntity): BotDecision {
  const W = engine.terrain.width;
  let minX = 60;
  let maxX = W - 60;
  if (engine.settings.ntps) {
    const idx = engine.wizards.findIndex((w) => w.id === bot.id);
    if (idx < engine.wizards.length / 2) maxX = W / 2 - 40;
    else minX = W / 2 + 40;
  }
  let best: { x: number; y: number; score: number } | null = null;
  for (let i = 0; i < 18; i++) {
    const x = minX + ((maxX - minX) * i) / 17;
    const g = engine.terrain.findGroundY(x, 20);
    if (g === null || g > engine.waterY - 80) continue;
    // High ground away from water, away from the edge of void.
    const score = engine.waterY - g - Math.abs(voidDirection(engine, x, g)) * 40;
    if (!best || score > best.score) best = { x, y: g, score };
  }
  const x = best?.x ?? (minX + maxX) / 2;
  const y = (best?.y ?? bot.y) - 18;
  return { action: 'cast', spellId: 'arcane-gate', angleRad: 0, power: 50, targetX: x, targetY: y };
}

// ---------------------------------------------------------------------------
// Wizard decision
// ---------------------------------------------------------------------------

function pickSafePlateau(engine: MatchEngine, bot: WizardEntity): { x: number; y: number } | null {
  const W = engine.terrain.width;
  let best: { x: number; y: number; score: number } | null = null;
  for (let i = 0; i < 16; i++) {
    const x = 60 + ((W - 120) * i) / 15;
    const g = engine.terrain.findGroundY(x, 20);
    if (g === null || g > engine.waterY - 70) continue;
    const enemyDist = Math.min(...enemiesOf(engine, bot).map((e) => Math.hypot(e.x - x, e.y - g)), 9999);
    const score = engine.waterY - g + Math.min(enemyDist, 500) * 0.3 - Math.abs(voidDirection(engine, x, g)) * 40;
    if (!best || score > best.score) best = { x, y: g, score };
  }
  return best;
}

export function computeBotDecision(engine: MatchEngine, bot: WizardEntity): BotDecision {
  const rng = createBotRng(engine, bot);
  const enemies = enemiesOf(engine, bot);
  const availableIds = [...bot.spellIds, ...bot.familiarSpells].filter(
    (id) => engine.canWizardCastSpell(bot, id).ok
  );

  if (availableIds.length === 0) return { action: 'pass' };

  // Turn 0: FTT / NTPS spawn selection.
  if (engine.turnNumber === 0 && availableIds.includes('arcane-gate')) {
    return planSpawnGate(engine, bot);
  }

  if (enemies.length === 0) {
    return {
      action: 'cast',
      spellId: availableIds[0],
      angleRad: -Math.PI / 4,
      power: 50,
      targetX: bot.x,
      targetY: bot.y,
    };
  }

  let target = enemies[0];
  let bestDist = Infinity;
  for (const e of enemies) {
    const d = Math.hypot(e.x - bot.x, e.y - bot.y);
    if (d < bestDist) {
      bestDist = d;
      target = e;
    }
  }

  // 1. Escape rising water / low ground by Gate-ing to a safe plateau.
  const inDanger = bot.y > engine.waterY - 45 || (isRingOutRisk(engine, bot) && bot.hp < bot.maxHp * 0.5);
  if (inDanger && availableIds.includes('arcane-gate')) {
    const spot = pickSafePlateau(engine, bot);
    if (spot) {
      return { action: 'cast', spellId: 'arcane-gate', angleRad: 0, power: 50, targetX: spot.x, targetY: spot.y - 18 };
    }
  }

  // 2. Familiar upgrade.
  if (
    bot.familiarBookId &&
    bot.familiarLevel < 3 &&
    bot.hp > 140 &&
    bot.aiDifficulty !== 'easy' &&
    rng() < 0.4
  ) {
    return { action: 'upgrade-familiar' };
  }

  // 3. Defensive spell when hurt.
  if (bot.hp < bot.maxHp * 0.55 && bot.shield < 25) {
    const defSpell = availableIds.find((id) => {
      const cfg = engine.combatById.get(id);
      return cfg && (cfg.archetype === 'personal-shield' || cfg.archetype === 'tower');
    });
    if (defSpell && rng() < 0.6) {
      return { action: 'cast', spellId: defSpell, angleRad: 0, power: 50, targetX: bot.x, targetY: bot.y };
    }
  }

  // 4. Flash away when an enemy is in melee range.
  if (bestDist < 85) {
    const flash = availableIds.find((id) => engine.combatById.get(id)?.archetype === 'personal-flash');
    if (flash) {
      return { action: 'cast', spellId: flash, angleRad: 0, power: 50, targetX: target.x, targetY: target.y };
    }
  }

  // 5. Score every offensive option by forward rollout.
  const dir: 1 | -1 = target.x >= bot.x ? 1 : -1;
  let best: { score: number; decision: BotDecision } | null = null;
  const consider = (score: number, decision: BotDecision): void => {
    if (!best || score > best.score) best = { score, decision };
  };

  const projectileIds = availableIds
    .filter((id) => {
      const cfg = engine.combatById.get(id);
      return (
        cfg &&
        cfg.isOffensive &&
        (cfg.archetype === 'projectile-ball' ||
          cfg.archetype === 'projectile-arrow' ||
          cfg.archetype === 'projectile-bomb' ||
          cfg.archetype === 'projectile-bolt') &&
        cfg.damage > 0
      );
    })
    .sort((a, b) => engine.combatById.get(b)!.damage - engine.combatById.get(a)!.damage)
    .slice(0, 6);

  for (const id of projectileIds) {
    const cfg = engine.combatById.get(id)!;
    const shot = bestProjectileShot(engine, bot, cfg, dir, TOWER_BREAKERS.has(id));
    if (!shot) continue;
    const sc = scatter(rng, bot);
    consider(shot.score, {
      action: 'cast',
      spellId: id,
      angleRad: shot.angleRad + sc.a,
      power: Math.max(25, Math.min(100, shot.power + sc.p)),
      targetX: target.x,
      targetY: target.y,
    });
  }

  const sheltered = enemies.find((e) => findShelteringTower(e, engine.towers));
  for (const id of availableIds) {
    const cfg = engine.combatById.get(id);
    if (!cfg) continue;
    if (cfg.archetype === 'targeted-strike' && cfg.damage > 0) {
      const jitter = bot.aiDifficulty === 'easy' ? 42 : bot.aiDifficulty === 'normal' ? 18 : 4;
      const tx = target.x + (rng() - 0.5) * jitter;
      const base = blastScore(engine, bot, tx, target.y, cfg.damage, cfg.blastRadius, cfg.knockback);
      consider(base * 0.95, {
        action: 'cast',
        spellId: id,
        angleRad: -Math.PI / 2,
        power: 80,
        targetX: tx,
        targetY: target.y,
      });
    }
    if (sheltered && (cfg.special === 'quake' || id === 'fissure')) {
      consider(60 + cfg.damage, {
        action: 'cast',
        spellId: id,
        angleRad: sheltered.x >= bot.x ? -0.7 : -Math.PI + 0.7,
        power: 70,
        targetX: sheltered.x,
        targetY: sheltered.y,
      });
    }
  }

  const chosen = best as { score: number; decision: BotDecision } | null;
  if (chosen && chosen.score > 0) return chosen.decision;

  // Nothing scores — try summons / buffs / anything useful before bailing out.
  const utility = availableIds.find((id) => {
    const a = engine.combatById.get(id)?.archetype;
    return a === 'minion' || a === 'personal-buff' || a === 'tower' || a === 'personal-shield';
  });
  if (utility) {
    return { action: 'cast', spellId: utility, angleRad: dir > 0 ? -0.5 : -Math.PI + 0.5, power: 65, targetX: target.x, targetY: target.y };
  }
  if (chosen) return chosen.decision;
  const fallback = availableIds.find((id) => id !== 'arcane-gate') ?? availableIds[0];
  return {
    action: 'cast',
    spellId: fallback,
    angleRad: dir > 0 ? -0.5 : -Math.PI + 0.5,
    power: 65,
    targetX: target.x,
    targetY: target.y,
  };
}

// ---------------------------------------------------------------------------
// Minion micro
// ---------------------------------------------------------------------------

function planMinionAction(engine: MatchEngine, bot: WizardEntity, m: MinionEntity): BotStep | null {
  const enemies = enemiesOf(engine, bot);
  if (enemies.length === 0) return null;
  let bestStep: BotStep | null = null;
  let bestScore = 8;

  let nearestEnemy = enemies[0];
  let nearest = Infinity;
  for (const e of enemies) {
    const d = Math.hypot(e.x - m.x, e.y - m.y);
    if (d < nearest) {
      nearest = d;
      nearestEnemy = e;
    }
  }

  for (const ab of m.abilities as MinionAbilityDef[]) {
    if (ab.minFamiliarLevel && bot.familiarLevel < ab.minFamiliarLevel) continue;
    if (ab.kind === 'self-destruct') {
      const sc = blastScore(engine, bot, m.x, m.y, ab.damage, ab.blastRadius, ab.knockback) - 6;
      if (sc > bestScore) {
        bestScore = sc;
        bestStep = {
          kind: 'minion-ability',
          minionId: m.id,
          abilityId: ab.id,
          angleRad: 0,
          power: 50,
          targetX: m.x,
          targetY: m.y,
        };
      }
    } else if (ab.kind === 'melee') {
      if (nearest < 34 + (ab.blastRadius || 0) * 0.4) {
        const sc = ab.damage * 1.1;
        if (sc > bestScore) {
          bestScore = sc;
          bestStep = {
            kind: 'minion-ability',
            minionId: m.id,
            abilityId: ab.id,
            angleRad: nearestEnemy.x >= m.x ? 0 : Math.PI,
            power: 50,
            targetX: nearestEnemy.x,
            targetY: nearestEnemy.y,
          };
        }
      }
    } else if (ab.kind === 'projectile' || ab.kind === 'bolt') {
      const dir: 1 | -1 = nearestEnemy.x >= m.x ? 1 : -1;
      let bestShot: { s: number; a: number; p: number } | null = null;
      for (const ang of shotAngles(dir)) {
        for (const pwr of SHOT_POWERS) {
          const { ix, iy } = rollout(engine, bot, m.x, m.y, ang, pwr, {
            gravityScale: 1,
            windScale: 1,
            bounces: 0,
            fuseFrames: 0,
            homing: false,
            speedMul: 1,
          });
          const s = blastScore(engine, bot, ix, iy, ab.damage, ab.blastRadius, ab.knockback);
          if (!bestShot || s > bestShot.s) bestShot = { s, a: ang, p: pwr };
        }
      }
      if (bestShot && bestShot.s > bestScore) {
        bestScore = bestShot.s;
        bestStep = {
          kind: 'minion-ability',
          minionId: m.id,
          abilityId: ab.id,
          angleRad: bestShot.a,
          power: bestShot.p,
          targetX: nearestEnemy.x,
          targetY: nearestEnemy.y,
        };
      }
    } else if (ab.kind === 'heal' && bot.hp < bot.maxHp * 0.7) {
      if (Math.hypot(bot.x - m.x, bot.y - m.y) < Math.max(40, ab.blastRadius)) {
        const sc = (ab.healing ?? 15) * 1.5;
        if (sc > bestScore) {
          bestScore = sc;
          bestStep = {
            kind: 'minion-ability',
            minionId: m.id,
            abilityId: ab.id,
            angleRad: 0,
            power: 50,
            targetX: bot.x,
            targetY: bot.y,
          };
        }
      }
    }
  }
  if (bestStep) return bestStep;

  // Otherwise advance toward the closest enemy, but never walk off a ledge.
  if (nearest < 40 || m.flying) return null;
  const dir: 1 | -1 = nearestEnemy.x >= m.x ? 1 : -1;
  const aheadGround = engine.terrain.findGroundY(m.x + dir * 40, Math.max(0, m.y - 24));
  if (aheadGround === null || aheadGround > engine.waterY - 40) return null;
  return {
    kind: 'minion-move',
    minionId: m.id,
    dir,
    jump: aheadGround < m.y - 20 ? 'high' : 'none',
    repeat: 10,
  };
}

// ---------------------------------------------------------------------------
// Turn planner & executor
// ---------------------------------------------------------------------------

export function planBotTurn(engine: MatchEngine, bot: WizardEntity): BotStep[] {
  const rng = createBotRng(engine, bot);
  const steps: BotStep[] = [];

  // Minion micro first (so the wizard cast sees the new board). Skipped on Turn 0.
  if (engine.turnNumber >= 1) {
    const minions = engine.minions.filter(
      (m) => m.alive && m.ownerId === bot.id && !m.actedThisTurn && !m.spawnedThisTurn
    );
    let acted = 0;
    for (const m of minions) {
      if (acted >= MAX_MINION_ACTIONS) break;
      if (bot.aiDifficulty === 'easy' && rng() < 0.5) continue;
      const step = planMinionAction(engine, bot, m);
      if (step) {
        steps.push(step);
        acted += 1;
      }
    }
  }

  const decision = computeBotDecision(engine, bot);
  if (decision.action === 'upgrade-familiar') {
    steps.unshift({ kind: 'upgrade-familiar' });
    return steps;
  }
  if (decision.action === 'pass') {
    steps.push({ kind: 'end' });
    return steps;
  }
  steps.push({
    kind: 'cast',
    spellId: decision.spellId ?? 'arcane-gate',
    angleRad: decision.angleRad ?? -0.6,
    power: decision.power ?? 70,
    targetX: decision.targetX ?? bot.x,
    targetY: decision.targetY ?? bot.y,
  });
  return steps;
}

/**
 * Executes the planned turn through the engine's public action API.
 * `emit` receives each action as a TurnActionPacket (for online broadcast).
 */
export function executeBotTurn(
  engine: MatchEngine,
  bot: WizardEntity,
  emit?: (packet: TurnActionPacket) => void
): void {
  for (let round = 0; round < 3; round++) {
    if (engine.phase !== 'aiming' || engine.getActiveWizard()?.id !== bot.id) return;
    const plan = planBotTurn(engine, bot);
    for (const step of plan) {
      if (engine.phase !== 'aiming') return;
      switch (step.kind) {
        case 'upgrade-familiar':
          engine.upgradeFamiliar(bot.id);
          emit?.({ type: 'UPGRADE_FAMILIAR', wizardId: bot.id });
          break;
        case 'minion-move': {
          engine.selectUnit(step.minionId);
          emit?.({ type: 'SELECT_UNIT', wizardId: bot.id, unitId: step.minionId });
          for (let i = 0; i < step.repeat; i++) {
            engine.moveSelectedUnit(step.dir, i === 0 ? step.jump : 'none');
          }
          const mm = engine.minions.find((x) => x.id === step.minionId);
          if (mm) {
            emit?.({
              type: 'MOVE_MINION',
              wizardId: bot.id,
              minionId: mm.id,
              x: mm.x,
              y: mm.y,
              vx: mm.vx,
              vy: mm.vy,
              facing: mm.facing,
              grounded: mm.grounded,
            });
          }
          engine.selectUnit(bot.id);
          emit?.({ type: 'SELECT_UNIT', wizardId: bot.id, unitId: bot.id });
          break;
        }
        case 'minion-ability':
          engine.castMinionAbility(
            bot.id,
            step.minionId,
            step.abilityId,
            step.angleRad,
            step.power,
            step.targetX,
            step.targetY
          );
          emit?.({
            type: 'MINION_ABILITY',
            wizardId: bot.id,
            minionId: step.minionId,
            abilityId: step.abilityId,
            angleRad: step.angleRad,
            power: step.power,
            targetX: step.targetX,
            targetY: step.targetY,
          });
          break;
        case 'cast':
          engine.castSpell(bot.id, step.spellId, step.angleRad, step.power, step.targetX, step.targetY);
          emit?.({
            type: 'CAST_SPELL',
            wizardId: bot.id,
            spellId: step.spellId,
            angleRad: step.angleRad,
            power: step.power,
            targetX: step.targetX,
            targetY: step.targetY,
          });
          break;
        case 'end':
          engine.endTurn();
          emit?.({ type: 'END_TURN', wizardId: bot.id });
          return;
      }
    }
  }
  // Safety net: never leave a bot stuck in its turn.
  if (engine.phase === 'aiming' && engine.getActiveWizard()?.id === bot.id) {
    engine.endTurn();
    emit?.({ type: 'END_TURN', wizardId: bot.id });
  }
}
