import type { MinionAbilityDef, MinionEntity, ProjectileEntity, WizardEntity } from '../types/match';
import type { MatchEngine } from './matchEngine';
import type { SpellCombatConfig } from './spellCombat';
import { findShelteringTower } from './towerMechanics';
import { computeSpellOrigin, GRAVITY, MAX_LAUNCH_SPEED, roundFix } from './physics';

export const BOLT_MUZZLE_SPEED = 14.5;
export const MAX_FLIGHT_FRAMES = 600;

type Flight = Pick<ProjectileEntity,
  'x' | 'y' | 'vx' | 'vy' | 'ageFrames' | 'windScale' | 'gravityScale' |
  'arrowStage' | 'arrowTurnRadius' | 'arrowTargetX' | 'arrowTargetY' | 'arrowSpeed' |
  'arrowPrevDist' | 'arrowPassesLeft' | 'radius' | 'ownerId' | 'originMinionId'>;

export function findUnitContact(p: Flight, wizards: WizardEntity[], minions: MinionEntity[]) {
  for (const w of wizards) {
    if (!w.alive || (p.ageFrames <= 12 && w.id === p.ownerId)) continue;
    if ((p.x - w.x) ** 2 + (p.y - w.y) ** 2 <= (16 + p.radius) ** 2) return w;
  }
  for (const m of minions) {
    if (!m.alive || (p.ageFrames <= 12 && (m.id === p.originMinionId || m.riderId === p.ownerId))) continue;
    if ((p.x - m.x) ** 2 + (p.y - m.y) ** 2 <= (m.radius + p.radius) ** 2) return m;
  }
}

// Gravity-free bolts above the arena cannot fall back into play.
export function escapedSky(p: Flight): boolean {
  return p.y < -80 && p.vy <= 0 && p.gravityScale === 0 && !p.arrowStage;
}

export function advanceFlight(p: Flight, wind: number): void {
  // Missed marks can lie inside the turning circle. Stop orbiting after two seconds.
  if (p.arrowStage === 'turn' && p.ageFrames >= 120) p.arrowStage = 'exhausted';
  const stage = p.arrowStage ?? 'exhausted';
  if (stage === 'launch') {
    p.vx += wind * p.windScale * 0.4;
    p.vy += GRAVITY * 0.35;
    if (p.ageFrames >= 14) {
      p.arrowStage = 'turn';
      p.arrowSpeed = Math.max(9, Math.hypot(p.vx, p.vy));
    }
    return;
  }

  if (stage === 'turn') {
    const tx = p.arrowTargetX ?? p.x;
    const ty = p.arrowTargetY ?? p.y;
    const speed = p.arrowSpeed ?? Math.max(9, Math.hypot(p.vx, p.vy));
    const turnRadius = Math.max(12, p.arrowTurnRadius ?? 185);
    const curAngle = Math.atan2(p.vy, p.vx);
    const desiredAngle = Math.atan2(ty - p.y, tx - p.x);
    let diff = desiredAngle - curAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const maxTurn = speed / turnRadius;
    const stepTurn = Math.max(-maxTurn, Math.min(maxTurn, diff));
    const nextAngle = curAngle + stepTurn;
    p.vx = roundFix(Math.cos(nextAngle) * speed);
    p.vy = roundFix(Math.sin(nextAngle) * speed);

    if (Math.abs(diff) <= maxTurn + 0.04) {
      p.arrowStage = 'lock';
      p.arrowPrevDist = Math.hypot(tx - p.x, ty - p.y);
    }
    return;
  }

  if (stage === 'lock') {
    const tx = p.arrowTargetX ?? p.x;
    const ty = p.arrowTargetY ?? p.y;
    const dist = Math.hypot(tx - p.x, ty - p.y);
    if (p.arrowPrevDist !== undefined && dist > p.arrowPrevDist + 3) {
      const passes = (p.arrowPassesLeft ?? 1) - 1;
      p.arrowPassesLeft = passes;
      if (passes > 0) {
        p.arrowStage = 'turn';
        p.arrowTurnRadius = Math.round((p.arrowTurnRadius ?? 185) * 1.35);
      } else {
        p.arrowStage = 'exhausted';
      }
    }
    p.arrowPrevDist = dist;
    return;
  }

  p.vx += wind * p.windScale;
  p.vy += GRAVITY * p.gravityScale;
}

export type FlightPath = {
  points: { x: number; y: number }[];
  x: number;
  y: number;
  end: 'impact' | 'bounce' | 'miss' | 'split' | 'limit';
};

export function boltVelocity(id: string, angle: number, remaining: number) {
  const stream = id === 'napalm';
  const a = angle + (stream ? (remaining - 6) * 0.055 : ((remaining % 3) - 1) * 0.015);
  const speed = stream ? 7.4 + (remaining % 5) * 1.15 : BOLT_MUZZLE_SPEED;
  return { vx: roundFix(Math.cos(a) * speed), vy: roundFix(Math.sin(a) * speed) };
}

export function launchVelocity(angle: number, power: number, index: number, count: number) {
  const speed = (Math.max(8, Math.min(100, power)) / 100) * MAX_LAUNCH_SPEED;
  const a = angle + (index - (count - 1) / 2) * 0.08;
  return { vx: roundFix(Math.cos(a) * speed), vy: roundFix(Math.sin(a) * speed) };
}

type FlightWorld = Pick<MatchEngine, 'wind' | 'terrain' | 'waterY' | 'wizards' | 'minions' | 'towers'>;

// Predict first contact against the current world, without mutating it, firing triggers,
// consuming RNG or predicting other units' movements.
export function traceShot(
  world: FlightWorld,
  wizard: WizardEntity, cfg: SpellCombatConfig, angle: number, power: number,
  target: { x: number; y: number }, altExtend = false, fuseSeconds = 5,
  index = 0, collectPoints = true
): FlightPath {
  const { terrain, towers } = world;
  const origin = computeSpellOrigin(wizard.x, wizard.y, angle, altExtend, (x, y) => terrain.isSolid(x, y));
  const bolt = cfg.archetype === 'projectile-bolt';
  const arrow = cfg.archetype === 'projectile-arrow';
  const id = cfg.spell.id;
  const velocity = bolt ? boltVelocity(id, angle, cfg.projectileCount - index)
    : launchVelocity(angle, power, index, cfg.projectileCount);
  const p: Flight = {
    x: origin.x, y: origin.y, ...velocity,
    ageFrames: 0, ownerId: wizard.id, gravityScale: cfg.gravityScale, windScale: cfg.windScale,
    radius: bolt ? (id === 'napalm' ? 5 : 4) : id === 'mega-boulder' ? 11 : arrow ? 5 : 6,
    arrowStage: arrow ? 'launch' : undefined, arrowTurnRadius: cfg.arrowTurnRadius,
    arrowTargetX: target.x, arrowTargetY: target.y, arrowPassesLeft: 3,
  };
  const fuse = cfg.archetype === 'projectile-bomb' ? fuseSeconds * 60 : cfg.fuseFrames;
  return traceFlight(world, p, collectPoints, findShelteringTower(wizard, towers), fuse, cfg);
}

export function minionLaunch(m: MinionEntity, angle: number, power: number, boltCount?: number) {
  const bolt = boltCount !== undefined;
  return {
    x: roundFix(m.x + Math.cos(angle) * (m.radius + 8)),
    y: roundFix(m.y + Math.sin(angle) * (m.radius + 8)),
    ...(bolt ? boltVelocity(m.spellId, angle, boltCount) : launchVelocity(angle, Math.max(18, power), 0, 1)),
    radius: bolt ? 4 : 5,
    gravityScale: bolt ? 0 : 0.9,
    windScale: bolt ? 0 : 0.35,
    originMinionId: m.id,
    ownerId: m.ownerId,
  };
}

export function traceMinionShot(
  world: FlightWorld, m: MinionEntity, ability: MinionAbilityDef, angle: number, power: number, collect = true
) {
  const count = ability.kind === 'bolt' ? ability.projectileCount ?? 5 : undefined;
  return traceFlight(world, { ...minionLaunch(m, angle, power, count), ageFrames: 0 }, collect);
}

function traceFlight(
  world: FlightWorld, p: Flight, collectPoints: boolean,
  exiting: ReturnType<typeof findShelteringTower> = null, fuse = 0, cfg?: SpellCombatConfig
): FlightPath {
  const { terrain, waterY, towers, wizards, minions, wind } = world;
  const points: FlightPath['points'] = [];
  const stop = (end: FlightPath['end']): FlightPath => ({ x: p.x, y: p.y, points, end });
  for (p.ageFrames = 1; p.ageFrames <= 240; p.ageFrames++) {
    const vy = p.vy;
    advanceFlight(p, wind);
    if (cfg?.detonateAtApex && vy < 0 && p.vy >= 0 && p.ageFrames > 6) return stop('split');
    const steps = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) / 4));
    for (let i = 0; i < steps; i++) {
      p.x = roundFix(p.x + p.vx / steps);
      p.y = roundFix(p.y + p.vy / steps);
      if (cfg?.isWaterBall && p.y >= waterY - 2) return stop('split');
      if (p.x < 0 || p.x >= terrain.width || p.y >= waterY || escapedSky(p)) return stop('miss');
      if (fuse && p.ageFrames >= fuse) return stop('impact');
      if (cfg?.special === 'whisper' && p.ageFrames < 10) continue;
      for (const t of towers) {
        if (!t.alive) continue;
        const dx = Math.abs(p.x - t.x) - t.width / 2 - p.radius;
        const dy = Math.abs(p.y - t.y) - t.height / 2 - p.radius;
        if (t === exiting) {
          if (dx > 2 || dy > 2) exiting = null;
        } else if (dx <= 0 && dy <= 0) return stop(fuse ? 'bounce' : 'impact');
      }
      if (findUnitContact(p, wizards, minions)) return stop(fuse ? 'bounce' : 'impact');
      if (terrain.isSolid(p.x, p.y)) return stop(fuse || (cfg?.bounces ?? 0) > 0 ? 'bounce' : 'impact');
    }
    if (collectPoints && p.ageFrames % 2 === 0) points.push({ x: p.x, y: p.y });
  }
  return stop('limit');
}
