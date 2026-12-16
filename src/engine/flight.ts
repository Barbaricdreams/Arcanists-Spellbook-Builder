import type { MinionAbilityDef, MinionEntity, ProjectileEntity, WizardEntity } from '../types/match';
import { stepBookProjectileEffects, type AffectedShot, type FlightEffects } from './books';
import type { TowerEntity } from '../types/match';
import type { MatchEngine } from './matchEngine';
import type { SpellCombatConfig } from './spellCombat';
import { findShelteringTower } from './towerMechanics';
import { computeSpellOrigin, estimateTerrainNormal, reflectVelocity, GRAVITY, MAX_LAUNCH_SPEED, roundFix } from './physics';

export const BOLT_MUZZLE_SPEED = 14.5;
export const MAX_FLIGHT_FRAMES = 600;

type Flight = AffectedShot & Pick<ProjectileEntity,
  'stickyUnitId' | 'arrowTurnRadius' | 'arrowTargetX' | 'arrowTargetY' | 'arrowSpeed' |
  'arrowPrevDist' | 'arrowPassesLeft' | 'originMinionId'>;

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

// Use the same fan for the live droplets and the optional practice overlay.
// The 0.1 threshold treats nearly vertical entries as a plunge, not a skim.
export function waterSpray(vx: number, vy: number, surface: boolean) {
  const count = surface && Math.abs(vx) > Math.abs(vy) * 0.1 ? 36 : 18;
  const heading = Math.atan2(surface ? -Math.abs(vy) : vy, vx);
  return Array.from({ length: count }, (_, i) => {
    const a = heading + (i / (count - 1) - 0.5) * Math.PI * 0.72;
    const speed = 4.5 + (i * 7 % 11) * 0.42;
    return {
      vx: roundFix(Math.cos(a) * speed),
      vy: roundFix((surface ? -Math.abs(Math.sin(a)) : Math.sin(a)) * speed),
    };
  });
}

export type FlightPath = {
  spray?: { vx: number; vy: number }[];
  points: { x: number; y: number }[];
  x: number;
  y: number;
  end: 'impact' | 'bounce' | 'miss' | 'split' | 'limit' | 'blocked';
  rebounds: { x: number; y: number }[];
  frames: number;
  fuseOptions: { x: number; y: number; fuseSeconds: number }[];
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

type FlightWorld = Pick<MatchEngine, 'wind' | 'terrain' | 'waterY' | 'wizards' | 'minions' | 'towers' | 'portals' | 'hazards' | 'traps'>;

// Shields and traps can be spent by a passing shot. Run their normal rules on
// detached records, never consuming an actual shield or the match RNG.
function previewEffects(world: FlightWorld): FlightEffects | null {
  const affected = world.wizards.filter(w => w.alive && (w.flameShieldTurns || w.staticShieldTurns ||
    w.windShieldTurns || w.gravityWellTurns));
  if (!affected.length && !world.portals.length && !world.hazards.length && !world.traps.length) return null;
  return {
    wizards: affected.map(w => ({ ...w })),
    traps: world.traps.filter(t => t.kind === 'arcane-glyph' || t.kind === 'arcane-sigil').map(t => ({ ...t })),
    hazards: world.hazards.map(h => ({ ...h })),
    portals: world.portals,
    spawnBurst() {}, spawnFloatingText() {}, applyExplosion() {},
  };
}

export function reboundTerrain(p: Flight, terrain: FlightWorld['terrain']) {
  const { nx, ny } = estimateTerrainNormal(terrain.solidMask, terrain.width, terrain.height, p.x, p.y, 3);
  const reflected = reflectVelocity(p.vx, p.vy, nx, ny);
  p.x = roundFix(p.x + nx * 2.5);
  p.y = roundFix(p.y + ny * 2.5);
  p.vx = reflected.vx;
  p.vy = reflected.vy;
  return reflected.stuck;
}

export function reboundTower(p: Flight, tower: TowerEntity) {
  const hw = tower.width / 2 + p.radius;
  const hh = tower.height / 2 + p.radius;
  const dx = p.x - tower.x, dy = p.y - tower.y;
  const side = hw - Math.abs(dx) < hh - Math.abs(dy);
  const nx = side ? Math.sign(dx) || 1 : 0;
  const ny = side ? 0 : Math.sign(dy) || 1;
  const reflected = reflectVelocity(p.vx, p.vy, nx, ny);
  if (nx) p.x = tower.x + nx * (hw + 0.1);
  if (ny) p.y = tower.y + ny * (hh + 0.1);
  p.vx = reflected.vx;
  p.vy = reflected.vy;
  return reflected.stuck;
}

export function reboundUnit(p: Flight, hit: WizardEntity | MinionEntity) {
  const d = Math.hypot(p.x - hit.x, p.y - hit.y);
  const nx = d ? (p.x - hit.x) / d : 0;
  const ny = d ? (p.y - hit.y) / d : -1;
  const r = ('radius' in hit ? hit.radius : 16) + p.radius + 0.5;
  p.x = roundFix(hit.x + nx * r);
  p.y = roundFix(hit.y + ny * r);
  const bounce = reflectVelocity(p.vx, p.vy, nx, ny);
  p.vx = bounce.vx;
  p.vy = bounce.vy;
  if (Math.hypot(p.vx, p.vy) <= 2.8) p.stickyUnitId = hit.id;
}

// Single-shot projection against the current map and stationary units.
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
    spellId: id, element: cfg.element, damage: cfg.damage, knockback: cfg.knockback,
    blastRadius: cfg.blastRadius, pierceShield: cfg.pierceShield, passesStaticShield: cfg.passesStaticShield,
    ignoresDeflectors: cfg.ignoresDeflectors, stripsFlameShield: cfg.stripsFlameShield,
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
  return traceFlight(world, {
    ...minionLaunch(m, angle, power, count), ageFrames: 0, spellId: ability.id === 'water-ball' ? ability.id : m.spellId,
    element: ability.element, damage: ability.damage, knockback: ability.knockback,
    blastRadius: ability.blastRadius, pierceShield: false,
  }, collect);
}

function traceFlight(
  world: FlightWorld, p: Flight, collectPoints: boolean,
  exiting: ReturnType<typeof findShelteringTower> = null, fuse = 0, cfg?: SpellCombatConfig
): FlightPath {
  const { terrain, waterY, towers, wizards, minions, wind } = world;
  const points: FlightPath['points'] = [];
  const rebounds: FlightPath['rebounds'] = [];
  const fuseOptions: FlightPath['fuseOptions'] = [];
  const effects = previewEffects(world);
  const timed = fuse > 0 && !cfg?.bounceExplodes;
  const stop = (end: FlightPath['end']): FlightPath => ({
    x: p.x, y: p.y, points, end, rebounds, fuseOptions, frames: p.ageFrames,
    spray: collectPoints && p.spellId === 'water-ball' && (end === 'impact' || end === 'split')
      ? waterSpray(p.vx, p.vy, end === 'split') : undefined,
  });
  const markBounce = () => {
    const last = rebounds[rebounds.length - 1];
    if (collectPoints && (!last || Math.hypot(last.x - p.x, last.y - p.y) > 12)) {
      rebounds.push({ x: p.x, y: p.y });
    }
  };
  frames: for (p.ageFrames = 1; p.ageFrames <= MAX_FLIGHT_FRAMES; p.ageFrames++) {
    const vy = p.vy;
    advanceFlight(p, wind);
    if (cfg?.detonateAtApex && vy < 0 && p.vy >= 0 && p.ageFrames > 6) return stop('split');
    if (effects && (stepBookProjectileEffects(effects, p) === 'intercepted' || p.frozenByStaticShield)) {
      return stop('blocked');
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) / 4));
    for (let i = 0; i < steps; i++) {
      p.x = roundFix(p.x + p.vx / steps);
      p.y = roundFix(p.y + p.vy / steps);
      if (p.spellId === 'water-ball' && p.y >= waterY - 2) return stop('split');
      if (p.x < 0 || p.x >= terrain.width || p.y >= waterY || escapedSky(p)) return stop('miss');
      // Test each available fuse on one flight, at the same substep as live detonation.
      if (timed && i === 0 && p.ageFrames % 60 === 0) {
        fuseOptions.push({ x: p.x, y: p.y, fuseSeconds: p.ageFrames / 60 });
      }
      if (fuse && p.ageFrames >= fuse) return stop('impact');
      if (cfg?.special === 'whisper' && p.ageFrames < 10) continue;
      for (const t of towers) {
        if (!t.alive) continue;
        const dx = Math.abs(p.x - t.x) - t.width / 2 - p.radius;
        const dy = Math.abs(p.y - t.y) - t.height / 2 - p.radius;
        if (t === exiting) {
          if (dx > 2 || dy > 2) exiting = null;
        } else if (dx <= 0 && dy <= 0) {
          if (!timed) return stop('impact');
          reboundTower(p, t);
          markBounce();
          continue frames;
        }
      }
      const hit = findUnitContact(p, wizards, minions);
      if (hit) {
        if (!timed) return stop('impact');
        reboundUnit(p, hit);
        if (p.stickyUnitId) {
          p.x = hit.x + 8;
          p.y = hit.y - 4;
          for (let sec = Math.ceil(p.ageFrames / 60); sec <= fuse / 60; sec++) {
            fuseOptions.push({ x: p.x, y: p.y, fuseSeconds: sec });
          }
          p.ageFrames = fuse;
          return stop('impact');
        }
        markBounce();
        continue frames;
      }
      if (terrain.isSolid(p.x, p.y)) {
        if (!timed) return stop((cfg?.bounces ?? 0) > 0 ? 'bounce' : 'impact');
        reboundTerrain(p, terrain);
        markBounce();
        continue frames;
      }
    }
    if (collectPoints && p.ageFrames % 2 === 0) {
      const last = points[points.length - 1];
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) >= 6) points.push({ x: p.x, y: p.y });
    }
  }
  return stop('limit');
}
