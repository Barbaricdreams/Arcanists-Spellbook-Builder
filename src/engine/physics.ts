export const FIXED_DT = 1 / 60;
export const GRAVITY = 0.28;
export const MAX_LAUNCH_SPEED = 16.5;
export const MAX_TURNS_DRAW = 60;
export const BASE_SPAWN_OFFSET = 18;
export const ALT_EXTEND_OFFSET = 42;
export const GROUND_DRAG = 0.78;
export const AIR_DRAG = 0.985;

/** Quantizes floating-point values for deterministic cross-platform simulation. */
export function roundFix(n: number, scale = 10000): number {
  return Math.round(n * scale) / scale;
}

/**
 * Estimates the outward unit surface normal from solid terrain pixels in a local neighborhood.
 * Falls back to straight upward `{ nx: 0, ny: -1 }` if the neighborhood is symmetric or empty.
 */
export function estimateTerrainNormal(
  solidMask: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  radius = 3
): { nx: number; ny: number } {
  const cx = Math.round(x);
  const cy = Math.round(y);
  const r2 = radius * radius;
  let nx = 0;
  let ny = 0;

  for (let dy = -radius; dy <= radius; dy++) {
    const py = cy + dy;
    if (py < 0 || py >= height) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const px = cx + dx;
      if (px < 0 || px >= width) continue;
      if (solidMask[py * width + px] === 1) {
        nx -= dx;
        ny -= dy;
      }
    }
  }

  const mag = Math.hypot(nx, ny);
  if (mag < 1e-5) {
    return { nx: 0, ny: -1 };
  }
  return {
    nx: roundFix(nx / mag),
    ny: roundFix(ny / mag),
  };
}

/**
 * Reflects a velocity vector across a unit surface normal with separate restitution and tangential friction.
 * Returns `stuck: true` when a bomb comes to rest on upward-facing ground.
 */
export function reflectVelocity(
  vx: number,
  vy: number,
  nx: number,
  ny: number,
  restitution = 0.58,
  tangentFriction = 0.78
): { vx: number; vy: number; stuck: boolean } {
  const dot = vx * nx + vy * ny;
  let rvx = vx;
  let rvy = vy;

  if (dot < 0) {
    const nvx = dot * nx;
    const nvy = dot * ny;
    const tvx = vx - nvx;
    const tvy = vy - nvy;
    rvx = tvx * tangentFriction - nvx * restitution;
    rvy = tvy * tangentFriction - nvy * restitution;
  }

  if (Math.hypot(rvx, rvy) < 0.85 && ny < -0.45) {
    return { vx: 0, vy: 0, stuck: true };
  }

  return {
    vx: roundFix(rvx),
    vy: roundFix(rvy),
    stuck: false,
  };
}

/**
 * Computes projectile spawn coordinates along the aim ray.
 * When `altExtend` is active, pushes origin outward to 42px so players can thread past thin terrain or minions.
 */
export function computeSpellOrigin(
  casterX: number,
  casterY: number,
  angleRad: number,
  altExtend: boolean,
  isSolid: (x: number, y: number) => boolean
): { x: number; y: number; extended: boolean } {
  const anchorX = casterX;
  const anchorY = casterY - 8;
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);

  if (!altExtend) {
    return {
      x: roundFix(anchorX + cosA * BASE_SPAWN_OFFSET),
      y: roundFix(anchorY + sinA * BASE_SPAWN_OFFSET),
      extended: false,
    };
  }

  const fullX = anchorX + cosA * ALT_EXTEND_OFFSET;
  const fullY = anchorY + sinA * ALT_EXTEND_OFFSET;
  if (!isSolid(fullX, fullY)) {
    return {
      x: roundFix(fullX),
      y: roundFix(fullY),
      extended: true,
    };
  }

  for (let dist = ALT_EXTEND_OFFSET - 2; dist > BASE_SPAWN_OFFSET; dist -= 2) {
    const tx = anchorX + cosA * dist;
    const ty = anchorY + sinA * dist;
    if (!isSolid(tx, ty)) {
      return {
        x: roundFix(tx),
        y: roundFix(ty),
        extended: true,
      };
    }
  }

  return {
    x: roundFix(anchorX + cosA * BASE_SPAWN_OFFSET),
    y: roundFix(anchorY + sinA * BASE_SPAWN_OFFSET),
    extended: false,
  };
}

/**
 * Advances horizontal walking with steep-slope step-up (~60°) and overhead ceiling clamping.
 */
export function stepHorizontalWalk(
  entity: { x: number; y: number; facing: 1 | -1; grounded: boolean; flying?: boolean },
  dx: number,
  width: number,
  isSolid: (x: number, y: number) => boolean
): boolean {
  if (dx === 0) return false;
  entity.facing = dx > 0 ? 1 : -1;
  const moveSpeed = entity.flying ? 3.4 : 2.1;
  const nextX = roundFix(Math.max(18, Math.min(width - 18, entity.x + dx * moveSpeed)));

  if (entity.flying) {
    if (!isSolid(nextX, entity.y) && !isSolid(nextX, entity.y - 10)) {
      entity.x = nextX;
      return true;
    }
    return false;
  }

  for (let stepUp = 0; stepUp <= 9; stepUp++) {
    const candY = entity.y - stepUp;
    const feetClear = !isSolid(nextX, candY + 10);
    const torsoClear = !isSolid(nextX, candY);
    const headClear = !isSolid(nextX, candY - 11);
    if (feetClear && torsoClear && headClear) {
      entity.x = nextX;
      entity.y = candY;
      if (stepUp === 0 && entity.grounded) {
        for (let d = 1; d <= 6; d++) {
          if (!isSolid(nextX, entity.y + 11 + d) && isSolid(nextX, entity.y + 12 + d)) {
            entity.y += d;
            break;
          }
        }
      }
      entity.y = roundFix(entity.y);
      return true;
    }
  }

  return false;
}
