import type {
  DamageElement,
  HazardEntity,
  MapStyleId,
  MinionEntity,
  ParticleEffect,
  PortalEntity,
  ProjectileEntity,
  TowerEntity,
  TrapEntity,
  VisualEffect,
  WizardEntity,
} from '../types/match';
import type { MapPalette } from './mapGenerators';
import type { SpellArchetype } from './spellCombat';
import { GRAVITY } from './physics';

export interface ElementVfxPalette {
  core: string;
  mid: string;
  outer: string;
  smoke: string;
}

export const ELEMENT_VFX: Record<DamageElement, ElementVfxPalette> = {
  flame: { core: '#fff7ed', mid: '#fb923c', outer: '#dc2626', smoke: '#29201c' },
  water: { core: '#f0f9ff', mid: '#38bdf8', outer: '#0284c7', smoke: '#0c4a6e' },
  frost: { core: '#f8fafc', mid: '#bae6fd', outer: '#38bdf8', smoke: '#1e3a5f' },
  storm: { core: '#ffffff', mid: '#7dd3fc', outer: '#2563eb', smoke: '#1e293b' },
  arcane: { core: '#fdf4ff', mid: '#e879f9', outer: '#9333ea', smoke: '#2e1065' },
  stone: { core: '#fef3c7', mid: '#b48a5a', outer: '#6b4f31', smoke: '#2e261f' },
  light: { core: '#ffffff', mid: '#fef08a', outer: '#eab308', smoke: '#422006' },
  death: { core: '#f3e8ff', mid: '#a855f7', outer: '#4c1d95', smoke: '#1a0b2e' },
  nature: { core: '#ecfdf5', mid: '#4ade80', outer: '#15803d', smoke: '#142919' },
  blood: { core: '#ffe4e6', mid: '#fb7185', outer: '#be123c', smoke: '#2b0912' },
  normal: { core: '#ffffff', mid: '#cbd5e1', outer: '#64748b', smoke: '#1e293b' },
};

function vfxHash(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// 1. Spell Projectiles (Trails, Arrows, Bombs, Bolts, Elemental Orbs)
// ---------------------------------------------------------------------------

export function drawSpellProjectile(
  ctx: CanvasRenderingContext2D,
  p: ProjectileEntity,
  timeSec: number
): void {
  const pal = ELEMENT_VFX[p.element] ?? ELEMENT_VFX.normal;
  const angle = Math.atan2(p.vy, p.vx);

  ctx.save();

  // Tapered luminous ribbon trail
  if (p.trail.length > 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const len = p.trail.length;
    for (let i = 1; i < len; i++) {
      const t = i / len;
      ctx.strokeStyle = pal.outer;
      ctx.globalAlpha = t * 0.42;
      ctx.lineWidth = Math.max(1.5, p.radius * 1.65 * t);
      ctx.beginPath();
      ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
      ctx.lineTo(p.trail[i].x, p.trail[i].y);
      ctx.stroke();

      ctx.strokeStyle = pal.core;
      ctx.globalAlpha = t * 0.65;
      ctx.lineWidth = Math.max(0.8, p.radius * 0.55 * t);
      ctx.beginPath();
      ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
      ctx.lineTo(p.trail[i].x, p.trail[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.translate(p.x, p.y);

  // Soft outer glow halo
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const haloR = Math.max(10, p.radius * 2.8);
  const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, haloR);
  halo.addColorStop(0, pal.mid);
  halo.addColorStop(0.5, `${pal.outer}66`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, haloR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (p.arrowStage) {
    // Homing / Standard Arrow: sleek shaft + barbed head + energy fletching
    ctx.rotate(angle);
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();

    ctx.strokeStyle = pal.mid;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();

    // Fletching
    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(-19, -5);
    ctx.lineTo(-11, -2);
    ctx.lineTo(-11, 2);
    ctx.lineTo(-19, 5);
    ctx.closePath();
    ctx.fill();

    // Barbed tip
    ctx.fillStyle = pal.core;
    ctx.strokeStyle = pal.outer;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(5, -5);
    ctx.lineTo(7, 0);
    ctx.lineTo(5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.bouncesLeft > 0 || p.fuseFrames > 0) {
    // Shaded Bomb sphere with curved fuse, sizzling spark & numeric countdown
    const r = Math.max(6, p.radius + 1.5);
    const bodyGrad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, 1, 0, 0, r);
    bodyGrad.addColorStop(0, pal.mid);
    bodyGrad.addColorStop(0.55, pal.outer);
    bodyGrad.addColorStop(1, '#111827');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Metallic fuse cap & curved fuse
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-3, -r - 2, 6, 3);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -r - 2);
    ctx.quadraticCurveTo(5, -r - 8, 9, -r - 5);
    ctx.stroke();

    // Sizzling fuse spark
    ctx.fillStyle = '#fef08a';
    drawFourPointStar(ctx, 9, -r - 5, 4 + Math.sin(timeSec * 24) * 1.5, 1.4);
    ctx.fill();

    if (p.fuseFrames > 0) {
      const remSec = Math.max(1, Math.ceil((p.fuseFrames - p.ageFrames) / 60));
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${remSec}`, 0, 1);
    }
  } else if (p.isBolt) {
    // High-velocity dart / pebble shard
    ctx.rotate(angle);
    ctx.fillStyle = pal.core;
    ctx.strokeStyle = pal.outer;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.radius * 2.2, 0);
    ctx.lineTo(-p.radius, -p.radius * 0.75);
    ctx.lineTo(-p.radius * 0.4, 0);
    ctx.lineTo(-p.radius, p.radius * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.element === 'stone') {
    // Rotating faceted boulder
    ctx.rotate(timeSec * 6 + p.ageFrames * 0.08);
    const r = Math.max(6, p.radius + 1);
    ctx.fillStyle = pal.outer;
    ctx.strokeStyle = '#1c140d';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const rr = r * (i % 2 === 0 ? 1.08 : 0.84);
      const vx = Math.cos(a) * rr;
      const vy = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Lit top facet
    ctx.fillStyle = pal.mid;
    ctx.beginPath();
    ctx.arc(-r * 0.25, -r * 0.25, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.element === 'storm') {
    // Plasma sphere with crackling arcs
    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.mid;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const a = timeSec * 12 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a + 0.3) * p.radius * 1.4, Math.sin(a + 0.3) * p.radius * 1.4);
      ctx.lineTo(Math.cos(a) * p.radius * 2.1, Math.sin(a) * p.radius * 2.1);
      ctx.stroke();
    }
  } else if (p.element === 'arcane') {
    // Runic orbiting ring + star core
    ctx.save();
    ctx.rotate(timeSec * 5);
    ctx.strokeStyle = pal.mid;
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = pal.core;
    drawFourPointStar(ctx, 0, 0, p.radius * 1.35, p.radius * 0.5);
    ctx.fill();
  } else {
    // Luminous elemental orb (flame fireball, glossy water, crystal frost, golden light, skull death)
    const r = Math.max(4.5, p.radius);
    if (p.element === 'flame') {
      ctx.save();
      ctx.rotate(angle + Math.PI);
      ctx.fillStyle = pal.outer;
      ctx.beginPath();
      ctx.moveTo(r * 2.1, 0);
      ctx.quadraticCurveTo(r * 0.4, -r * 1.2, -r, 0);
      ctx.quadraticCurveTo(r * 0.4, r * 1.2, r * 2.1, 0);
      ctx.fill();
      ctx.restore();
    }
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0.5, 0, 0, r);
    grad.addColorStop(0, pal.core);
    grad.addColorStop(0.55, pal.mid);
    grad.addColorStop(1, pal.outer);
    ctx.fillStyle = grad;
    ctx.strokeStyle = pal.core;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (p.element === 'light' || p.element === 'frost') {
      ctx.fillStyle = pal.core;
      drawFourPointStar(ctx, 0, 0, r * 1.6, r * 0.35);
      ctx.fill();
    }
  }

  // Static Shield Stasis Cage
  if (p.frozenByStaticShield) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + timeSec * 2;
      const hx = Math.cos(a) * (p.radius + 7);
      const hy = Math.sin(a) * (p.radius + 7);
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// 2. Transient Visual Effects (Shockwaves, Beams, Lightning, Portal Flashes)
// ---------------------------------------------------------------------------

export function drawVisualEffects(ctx: CanvasRenderingContext2D, effects: VisualEffect[]): void {
  for (const fx of effects) {
    const progress = 1 - fx.life / fx.maxLife;
    const alpha = Math.max(0, fx.life / fx.maxLife);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (fx.kind === 'shockwave') {
      const curR = Math.max(8, fx.radius * (0.25 + progress * 0.95));
      // White-hot fireball core bloom on early frames
      if (alpha > 0.28) {
        const flashA = Math.min(1, (alpha - 0.28) / 0.72);
        const flashGrad = ctx.createRadialGradient(fx.x, fx.y, 1, fx.x, fx.y, curR * 0.95);
        flashGrad.addColorStop(0, `rgba(255, 255, 255, ${flashA.toFixed(2)})`);
        flashGrad.addColorStop(0.28, fx.secondaryColor ?? '#ffffff');
        flashGrad.addColorStop(0.62, fx.color);
        flashGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = Math.min(1, flashA * 1.15);
        ctx.fillStyle = flashGrad;
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, curR * 0.95, 0, Math.PI * 2);
        ctx.fill();

        // Crisp radial starburst spikes on initial impact frames
        if (alpha > 0.6) {
          ctx.globalAlpha = (alpha - 0.6) * 2.2;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4 + (vfxHash(fx.seed + i) - 0.5) * 0.2;
            const r1 = curR * 0.25;
            const r2 = curR * (0.85 + vfxHash(fx.seed + i * 7) * 0.45);
            ctx.beginPath();
            ctx.moveTo(fx.x + Math.cos(a) * r1, fx.y + Math.sin(a) * r1);
            ctx.lineTo(fx.x + Math.cos(a) * r2, fx.y + Math.sin(a) * r2);
            ctx.stroke();
          }
        }
      }
      // Expanding outer shockwave ring + hot inner ring
      ctx.globalAlpha = alpha * 0.95;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = Math.max(2, 7.5 * alpha);
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, 3 * alpha);
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, curR * 0.76, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'beam') {
      const x2 = fx.x2 ?? fx.x;
      const y2 = fx.y2 ?? fx.y;
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = fx.radius * 1.2 * alpha;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx.x, fx.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, fx.radius * 0.42 * alpha);
      ctx.beginPath();
      ctx.moveTo(fx.x, fx.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (fx.kind === 'lightning') {
      const x2 = fx.x2 ?? fx.x;
      const y2 = fx.y2 ?? fx.y + 80;
      const segs = 8;
      const pts: Array<{ x: number; y: number }> = [{ x: fx.x, y: fx.y }];
      const dx = x2 - fx.x;
      const dy = y2 - fx.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const jitter = (vfxHash(fx.seed + i * 31) - 0.5) * 28;
        pts.push({
          x: fx.x + dx * t + nx * jitter,
          y: fx.y + dy * t + ny * jitter,
        });
      }
      pts.push({ x: x2, y: y2 });

      ctx.globalAlpha = alpha * 0.6;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 6 * alpha;
      ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2 * alpha;
      ctx.beginPath();
      pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
    } else if (fx.kind === 'portal-flash' || fx.kind === 'nova') {
      const r = fx.radius * (0.3 + progress * 0.85);
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 3 * alpha;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = fx.secondaryColor ?? '#ffffff';
      ctx.lineWidth = 2 * alpha;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r * 0.68, progress * 3, progress * 3 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 3. Enhanced Particles (Smoke, Sparks, Shards, Stars, Droplets, Snowflakes)
// ---------------------------------------------------------------------------

export function drawEnhancedParticles(
  ctx: CanvasRenderingContext2D,
  particles: ParticleEffect[]
): void {
  for (const pt of particles) {
    ctx.save();
    ctx.globalAlpha = pt.alpha;
    if (pt.additive) {
      ctx.globalCompositeOperation = 'lighter';
    }
    const kind = pt.kind ?? 'spark';
    ctx.translate(pt.x, pt.y);
    if (pt.rotation) ctx.rotate(pt.rotation);

    if (kind === 'smoke') {
      const g = ctx.createRadialGradient(0, 0, 0.5, 0, 0, pt.radius * 1.8);
      g.addColorStop(0, pt.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, pt.radius * 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'star') {
      ctx.fillStyle = pt.color;
      drawFourPointStar(ctx, 0, 0, pt.radius * 1.7, pt.radius * 0.45);
      ctx.fill();
    } else if (kind === 'shard') {
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = '#090b16';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -pt.radius * 1.3);
      ctx.lineTo(pt.radius, 0);
      ctx.lineTo(0, pt.radius * 1.1);
      ctx.lineTo(-pt.radius * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'droplet') {
      const ang = Math.atan2(pt.vy, pt.vx);
      ctx.rotate(ang);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.radius * 1.5, 0);
      ctx.quadraticCurveTo(-pt.radius * 0.5, -pt.radius, -pt.radius * 1.2, 0);
      ctx.quadraticCurveTo(-pt.radius * 0.5, pt.radius, pt.radius * 1.5, 0);
      ctx.fill();
    } else if (kind === 'snowflake') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * -pt.radius, Math.sin(a) * -pt.radius);
        ctx.lineTo(Math.cos(a) * pt.radius, Math.sin(a) * pt.radius);
        ctx.stroke();
      }
    } else if (kind === 'leaf') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, pt.radius * 1.4, pt.radius * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(0, 0, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 4. Illustrated Architectural Towers
// ---------------------------------------------------------------------------

export function drawTowerEntity(
  ctx: CanvasRenderingContext2D,
  t: TowerEntity,
  timeSec: number
): void {
  const hw = t.width / 2;
  const hh = t.height / 2;
  const left = t.x - hw;
  const top = t.y - hh;

  ctx.save();
  ctx.lineJoin = 'round';

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(t.x, t.y + hh + 2, hw + 5, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (t.spellId === 'arcane-tower') {
    // Faceted crystal obelisk with levitating rune crown
    const grad = ctx.createLinearGradient(left, top, left + t.width, top + t.height);
    grad.addColorStop(0, '#c084fc');
    grad.addColorStop(0.5, '#7e22ce');
    grad.addColorStop(1, '#3b0764');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(left + 4, t.y + hh);
    ctx.lineTo(left + 1, top + 12);
    ctx.lineTo(t.x, top - 12);
    ctx.lineTo(left + t.width - 1, top + 12);
    ctx.lineTo(left + t.width - 4, t.y + hh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing arcane portal arch window
    ctx.fillStyle = '#f5d0fe';
    ctx.beginPath();
    ctx.ellipse(t.x, t.y + 4, 6, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Floating crown gem
    const floatY = top - 20 + Math.sin(timeSec * 3.5) * 3;
    ctx.fillStyle = '#e879f9';
    ctx.strokeStyle = '#fdf4ff';
    ctx.lineWidth = 1.3;
    drawFourPointStar(ctx, t.x, floatY, 7, 3);
    ctx.fill();
    ctx.stroke();
  } else if (t.spellId === 'tree-house') {
    // Oak trunk + wooden cabin + layered emerald foliage roof
    ctx.fillStyle = '#5c3a21';
    ctx.strokeStyle = '#1c1108';
    ctx.lineWidth = 2;
    ctx.fillRect(t.x - 10, t.y - 4, 20, hh + 4);
    ctx.strokeRect(t.x - 10, t.y - 4, 20, hh + 4);

    ctx.fillStyle = '#855834';
    ctx.fillRect(left - 2, top + 18, t.width + 4, 20);
    ctx.strokeRect(left - 2, top + 18, t.width + 4, 20);

    // Warm lantern window
    ctx.fillStyle = '#fde047';
    ctx.fillRect(t.x - 4, top + 24, 8, 8);

    // Leaf canopy
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(t.x - 11, top + 16, 13, 0, Math.PI * 2);
    ctx.arc(t.x + 11, top + 16, 13, 0, Math.PI * 2);
    ctx.arc(t.x, top + 8, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(t.x - 4, top + 6, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (t.spellId === 'snow-globe') {
    // Brass pedestal + domed glass sphere + tiny cozy roof
    ctx.fillStyle = '#b45309';
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 2;
    ctx.fillRect(left + 2, t.y + hh - 10, t.width - 4, 10);
    ctx.strokeRect(left + 2, t.y + hh - 10, t.width - 4, 10);

    const glassGrad = ctx.createRadialGradient(t.x - 6, t.y - 10, 4, t.x, t.y - 2, hw + 4);
    glassGrad.addColorStop(0, 'rgba(224, 242, 254, 0.92)');
    glassGrad.addColorStop(0.7, 'rgba(56, 189, 248, 0.55)');
    glassGrad.addColorStop(1, 'rgba(14, 116, 144, 0.8)');
    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.arc(t.x, t.y - 3, hw + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(t.x - 6, t.y - 11, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (t.spellId === 'clock-tower') {
    // Brass & stone tower + glowing illuminated clock face
    const grad = ctx.createLinearGradient(left, top, left + t.width, top);
    grad.addColorStop(0, '#92400e');
    grad.addColorStop(0.5, '#d97706');
    grad.addColorStop(1, '#451a03');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 2.2;
    ctx.fillRect(left, top + 10, t.width, t.height - 10);
    ctx.strokeRect(left, top + 10, t.width, t.height - 10);

    // Pointed copper spire
    ctx.fillStyle = '#0d9488';
    ctx.beginPath();
    ctx.moveTo(left - 2, top + 10);
    ctx.lineTo(t.x, top - 14);
    ctx.lineTo(left + t.width + 2, top + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Clock dial
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(t.x, t.y - 4, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y - 4);
    ctx.lineTo(t.x + Math.cos(timeSec * 2) * 6, t.y - 4 + Math.sin(timeSec * 2) * 6);
    ctx.moveTo(t.x, t.y - 4);
    ctx.lineTo(t.x, t.y - 10);
    ctx.stroke();
  } else {
    // Stone/Ice/Dark/Light/Sand/Floating keep with masonry shading & battlements
    const isIce = t.spellId === 'ice-castle';
    const isDark = t.spellId === 'den-of-darkness';
    const isLight = t.spellId === 'castle-of-light';
    const isSand = t.spellId === 'sand-castle';
    const lightCol = isIce ? '#bae6fd' : isDark ? '#581c87' : isLight ? '#fef9c3' : isSand ? '#fde68a' : t.color;
    const darkCol = isIce ? '#0284c7' : isDark ? '#1e0b36' : isLight ? '#ca8a04' : isSand ? '#92400e' : '#1e293b';

    const grad = ctx.createLinearGradient(left, top, left + t.width, top);
    grad.addColorStop(0, lightCol);
    grad.addColorStop(0.75, t.color);
    grad.addColorStop(1, darkCol);
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 2.2;
    ctx.fillRect(left, top, t.width, t.height);
    ctx.strokeRect(left, top, t.width, t.height);

    // Subtle stone courses
    ctx.strokeStyle = 'rgba(9, 11, 22, 0.35)';
    ctx.lineWidth = 1;
    for (let y = top + 12; y < t.y + hh - 6; y += 12) {
      ctx.beginPath();
      ctx.moveTo(left + 2, y);
      ctx.lineTo(left + t.width - 2, y);
      ctx.stroke();
    }

    // Crenelated battlements
    ctx.fillStyle = lightCol;
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 1.8;
    const merlonW = t.width / 3;
    for (let i = 0; i < 3; i += 2) {
      ctx.fillRect(left + i * merlonW - 1, top - 7, merlonW + 1, 8);
      ctx.strokeRect(left + i * merlonW - 1, top - 7, merlonW + 1, 8);
    }

    // Arched door / glowing slit
    ctx.fillStyle = isDark ? '#e879f9' : isLight ? '#fef08a' : '#0f172a';
    ctx.beginPath();
    ctx.arc(t.x, t.y + hh - 10, 6, Math.PI, 0);
    ctx.lineTo(t.x + 6, t.y + hh);
    ctx.lineTo(t.x - 6, t.y + hh);
    ctx.closePath();
    ctx.fill();

    // Floating levitation crystal underneath Floating Castle
    if (t.floatingAscent) {
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.moveTo(t.x - 8, t.y + hh);
      ctx.lineTo(t.x + 8, t.y + hh);
      ctx.lineTo(t.x, t.y + hh + 14);
      ctx.closePath();
      ctx.fill();
    }

    // Fluttering pennant flag
    const wave = Math.sin(timeSec * 6 + t.x) * 2.5;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(t.x, top);
    ctx.lineTo(t.x, top - 16);
    ctx.stroke();
    ctx.fillStyle = isDark ? '#a855f7' : '#ef4444';
    ctx.beginPath();
    ctx.moveTo(t.x, top - 16);
    ctx.lineTo(t.x + 12, top - 13 + wave);
    ctx.lineTo(t.x, top - 9);
    ctx.closePath();
    ctx.fill();
  }

  // Sleek HP bar & number above tower
  const pct = Math.max(0, Math.min(1, t.hp / Math.max(1, t.maxHp)));
  ctx.fillStyle = 'rgba(9, 11, 22, 0.85)';
  ctx.fillRect(t.x - 16, top - 23, 32, 6);
  ctx.fillStyle = '#fb923c';
  ctx.fillRect(t.x - 15, top - 22, 30 * pct, 4);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${t.hp}`, t.x, top - 26);

  ctx.restore();
}

// ---------------------------------------------------------------------------
// 5. Expressive Creature Sprites for Minions
// ---------------------------------------------------------------------------

export function drawMinionEntity(
  ctx: CanvasRenderingContext2D,
  m: MinionEntity,
  isSelected: boolean,
  timeSec: number
): void {
  const idLower = `${m.spellId} ${m.name}`.toLowerCase();
  const bob = m.flying ? Math.sin(timeSec * 6 + m.x * 0.05) * 2.5 : 0;
  const bodyColor = m.classification === 'undead' ? '#6b21a8' : m.color;
  const r = m.radius;

  ctx.save();
  ctx.translate(m.x, m.y + bob);

  // Ground shadow & selection halo
  if (isSelected) {
    ctx.strokeStyle = '#ffd447';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, r + 2, r + 7, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.scale(m.facing, 1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 1.8;

  // Wings for flying minions (Dragons, Pegasus, Imps, Pixies, Sylphs, Bees)
  if (m.flying) {
    const flap = Math.sin(timeSec * 10) * 4;
    ctx.fillStyle = idLower.includes('dragon')
      ? bodyColor
      : 'rgba(224, 242, 254, 0.82)';
    ctx.beginPath();
    ctx.moveTo(-2, -2);
    ctx.quadraticCurveTo(-r - 12, -r - 6 + flap, -r - 8, 2 + flap * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (m.isImp || idLower.includes('imp') || idLower.includes('devil')) {
    // Horned Imp body + tail + glowing eyes
    const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, r);
    g.addColorStop(0, '#fb7185');
    g.addColorStop(1, bodyColor);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Horns
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-4, -r + 2);
    ctx.lineTo(-7, -r - 6);
    ctx.lineTo(-1, -r + 1);
    ctx.moveTo(4, -r + 2);
    ctx.lineTo(7, -r - 6);
    ctx.lineTo(1, -r + 1);
    ctx.fill();
    ctx.stroke();

    // Glowing eyes
    ctx.fillStyle = '#fde047';
    ctx.fillRect(2, -3, 3, 2);
  } else if (idLower.includes('dragon')) {
    // Swept dragon torso + horned snout + tail
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 2, r * 1.1, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Neck & head
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.lineTo(r + 6, -r * 0.7);
    ctx.lineTo(r + 10, -r * 0.2);
    ctx.lineTo(4, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing eye
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(r + 4, -r * 0.55, 2.5, 2);
  } else if (idLower.includes('pegasus') || idLower.includes('wolf') || idLower.includes('bear') || idLower.includes('boar') || idLower.includes('tiger') || idLower.includes('reindeer') || idLower.includes('goat')) {
    // Noble quadruped silhouette + head
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 2, r * 1.15, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.7, -r * 0.45, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (m.mountable) {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-5, -r * 0.65, 10, 4);
    }
    ctx.fillStyle = '#090b16';
    ctx.fillRect(r * 0.85, -r * 0.55, 2, 2);
  } else if (idLower.includes('paladin') || idLower.includes('knight') || idLower.includes('elf') || idLower.includes('dwarf')) {
    // Armored / hooded warrior + weapon
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(-r * 0.7, -r * 0.6, r * 1.4, r * 1.4, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(0, -r * 0.85, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Sword/bow
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r * 0.7, 2);
    ctx.lineTo(r * 1.35, -r * 0.7);
    ctx.stroke();
  } else {
    // Elemental spirit / golem / zombie / construct orb with shaded volume & eyes
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
    g.addColorStop(0, '#f8fafc');
    g.addColorStop(0.4, bodyColor);
    g.addColorStop(1, '#0f172a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = m.classification === 'undead' ? '#4ade80' : '#fef08a';
    ctx.fillRect(2, -3, 3, 2.5);
    ctx.fillRect(-3, -3, 3, 2.5);
  }

  ctx.restore();

  // Crisp name + HP label
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#090b16';
  ctx.fillText(`${m.name} (${m.hp})`, 1, -r - 6);
  ctx.fillStyle = m.classification === 'undead' ? '#d8b4fe' : '#f8fafc';
  ctx.fillText(`${m.name} (${m.hp})`, 0, -r - 7);

  ctx.restore();
}

// ---------------------------------------------------------------------------
// 6. Hazards, Two-Way Portals & Traps
// ---------------------------------------------------------------------------

export function drawHazardsPortalsTraps(
  ctx: CanvasRenderingContext2D,
  hazards: HazardEntity[],
  portals: PortalEntity[],
  traps: TrapEntity[],
  activeWizardId: string | undefined,
  timeSec: number
): void {
  for (const h of hazards) {
    ctx.save();
    if (h.kind === 'black-hole' || h.kind === 'vortex') {
      const grad = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, h.radius);
      grad.addColorStop(0, '#05050a');
      grad.addColorStop(0.45, h.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius * 0.68, timeSec * 4, timeSec * 4 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (h.kind === 'napalm' || h.kind === 'flame-wall' || h.kind === 'volcano') {
      const grad = ctx.createRadialGradient(h.x, h.y, 2, h.x, h.y, h.radius);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
      grad.addColorStop(0.5, 'rgba(249, 115, 22, 0.35)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      // Animated flame tongues
      ctx.fillStyle = 'rgba(251, 146, 60, 0.72)';
      for (let i = -2; i <= 2; i++) {
        const fx = h.x + i * (h.radius * 0.32);
        const fh = 12 + Math.sin(timeSec * 9 + i * 2) * 5;
        ctx.beginPath();
        ctx.moveTo(fx - 6, h.y + 4);
        ctx.lineTo(fx, h.y - fh);
        ctx.lineTo(fx + 6, h.y + 4);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      const grad = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, h.radius);
      grad.addColorStop(0, `${h.color}55`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = h.color;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, timeSec * 1.2, timeSec * 1.2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  for (const portal of portals) {
    if (!portal.alive) continue;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(portal.x, portal.y, 2, portal.x, portal.y, portal.radius * 1.2);
    g.addColorStop(0, '#fdf4ff');
    g.addColorStop(0.5, portal.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(portal.x, portal.y, portal.radius * 0.8, portal.radius * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(
      portal.x,
      portal.y,
      portal.radius * 0.65,
      portal.radius * 0.95,
      0,
      timeSec * 4,
      timeSec * 4 + Math.PI * 2
    );
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  for (const trap of traps) {
    if (!trap.alive) continue;
    if (trap.invisibleToEnemies && trap.ownerId !== activeWizardId) continue;
    ctx.save();
    if (trap.kind === 'present') {
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#090b16';
      ctx.lineWidth = 1.6;
      ctx.fillRect(trap.x - 8, trap.y - 8, 16, 16);
      ctx.strokeRect(trap.x - 8, trap.y - 8, 16, 16);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(trap.x - 2, trap.y - 8, 4, 16);
      ctx.fillRect(trap.x - 8, trap.y - 2, 16, 4);
    } else if (trap.kind === 'conductor-rod') {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(trap.x, trap.y + 8);
      ctx.lineTo(trap.x, trap.y - 14);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(trap.x, trap.y - 15, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = trap.color;
      ctx.fillStyle = `${trap.color}55`;
      ctx.lineWidth = 2;
      drawFourPointStar(ctx, trap.x, trap.y, 10, 4);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 7. Wizard Shields, Buffs & Active Turn Ring
// ---------------------------------------------------------------------------

export function drawWizardAuras(
  ctx: CanvasRenderingContext2D,
  w: WizardEntity,
  isCurrent: boolean,
  timeSec: number
): void {
  ctx.save();

  // Soft ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + 12, 14, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isCurrent) {
    ctx.strokeStyle = '#ffd447';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(w.x, w.y + 12, 18 + Math.sin(timeSec * 5) * 1.5, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (w.shield > 0 || w.invulnTurns > 0) {
    const col = w.invulnTurns > 0 ? '#fef08a' : '#60a5fa';
    const g = ctx.createRadialGradient(w.x - 4, w.y - 4, 2, w.x, w.y, 22);
    g.addColorStop(0, 'rgba(255,255,255,0.04)');
    g.addColorStop(0.75, w.invulnTurns > 0 ? 'rgba(254,240,138,0.22)' : 'rgba(96,165,250,0.22)');
    g.addColorStop(1, col);
    ctx.fillStyle = g;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (w.flameShieldTurns > 0) {
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      const a = timeSec * 4 + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.arc(w.x, w.y, 24, a, a + 0.45);
      ctx.stroke();
    }
  }

  if (w.staticShieldTurns > 0 || w.stormShieldTurns > 0) {
    ctx.strokeStyle = '#38bdf8';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, 26, timeSec * 5, timeSec * 5 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (w.windShieldTurns > 0) {
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(w.x, w.y, 23, -timeSec * 3.5, -timeSec * 3.5 + Math.PI * 1.4);
    ctx.stroke();
  }

  if (w.iceShieldCharges > 0) {
    ctx.fillStyle = '#bae6fd';
    for (let i = 0; i < Math.min(5, w.iceShieldCharges); i++) {
      const a = timeSec * 2.5 + (i * Math.PI * 2) / Math.min(5, w.iceShieldCharges);
      const sx = w.x + Math.cos(a) * 23;
      const sy = w.y + Math.sin(a) * 23;
      drawFourPointStar(ctx, sx, sy, 4.5, 1.8);
      ctx.fill();
    }
  }

  if (w.frozenTurns > 0) {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.38)';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.8;
    ctx.fillRect(w.x - 14, w.y - 24, 28, 36);
    ctx.strokeRect(w.x - 14, w.y - 24, 28, 36);
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// 8. Animated Liquid Plane (Water / Lava / Acid / Void)
// ---------------------------------------------------------------------------

export function drawLiquidPlane(
  ctx: CanvasRenderingContext2D,
  waterY: number,
  worldW: number,
  worldH: number,
  palette: MapPalette,
  mapStyle: MapStyleId,
  timeSec: number
): void {
  ctx.save();

  // Subsurface depth fill
  ctx.globalAlpha = 0.78;
  const liqGrad = ctx.createLinearGradient(0, waterY, 0, worldH + 140);
  liqGrad.addColorStop(0, palette.liquidTop);
  liqGrad.addColorStop(0.35, palette.liquidDeep);
  liqGrad.addColorStop(1, '#040712');
  ctx.fillStyle = liqGrad;

  const wavePhase = timeSec * 3.2;
  ctx.beginPath();
  ctx.moveTo(-300, worldH + 240);
  ctx.lineTo(-300, waterY);
  for (let wx = -260; wx <= worldW + 300; wx += 32) {
    const wy =
      waterY +
      Math.sin(wx * 0.025 + wavePhase) * 2.8 +
      Math.cos(wx * 0.055 - wavePhase * 1.3) * 1.4;
    ctx.lineTo(wx, wy);
  }
  ctx.lineTo(worldW + 300, worldH + 240);
  ctx.closePath();
  ctx.fill();

  // Luminous surface crest rim
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle =
    mapStyle === 'giants-mountains' || mapStyle === 'volcano' || mapStyle === 'dark-fortress'
      ? '#fde047'
      : mapStyle === 'wasteland' || mapStyle === 'goblin-caves' || mapStyle === 'murky-swamp'
        ? '#bef264'
        : '#e0f2fe';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let wx = -260; wx <= worldW + 300; wx += 32) {
    const wy =
      waterY +
      Math.sin(wx * 0.025 + wavePhase) * 2.8 +
      Math.cos(wx * 0.055 - wavePhase * 1.3) * 1.4;
    if (wx === -260) ctx.moveTo(wx, wy);
    else ctx.lineTo(wx, wy);
  }
  ctx.stroke();

  // Animated surface shimmer / bubbles
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 14; i++) {
    const bx = ((i * 157 + timeSec * 18) % (worldW + 200)) - 100;
    const by = waterY + 12 + ((i * 37) % 28);
    const bw = 18 + (i % 3) * 10;
    ctx.fillRect(bx, by, bw, 2);
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// 9. Classic Arcanists Overhead HP/Shield Bar, Floating Familiar & Aim Overlay
// ---------------------------------------------------------------------------

export function drawWizardOverheadHud(
  ctx: CanvasRenderingContext2D,
  w: WizardEntity,
  shelter: TowerEntity | null,
  isCurrent: boolean
): void {
  ctx.save();
  const barW = 46;
  const barH = 6;
  const bx = w.x - barW / 2;
  const by = w.y - 36;
  const hpPct = Math.max(0, Math.min(1, w.hp / Math.max(1, w.maxHp)));

  // Ink-outlined HP bar
  ctx.fillStyle = 'rgba(9, 11, 22, 0.9)';
  ctx.fillRect(bx - 1.5, by - 1.5, barW + 3, barH + 3);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(bx, by, barW, barH);
  ctx.fillStyle = hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#facc15' : '#ef4444';
  ctx.fillRect(bx, by, barW * hpPct, barH);

  // Cyan shield overlay along top strip
  if (w.shield > 0) {
    const shPct = Math.max(0.08, Math.min(1, w.shield / 100));
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(bx, by - 2.5, barW * shPct, 2);
  }

  // Amber sheltering tower strip underneath
  if (shelter) {
    const tPct = Math.max(0.05, Math.min(1, shelter.hp / Math.max(1, shelter.maxHp)));
    ctx.fillStyle = 'rgba(9, 11, 22, 0.9)';
    ctx.fillRect(bx - 1.5, by + barH + 1, barW + 3, 4);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(bx, by + barH + 1.5, barW * tPct, 2.8);
  }

  // Crisp outlined nameplate + HP text above bar
  const label = shelter ? `${w.name} (${w.hp}+${shelter.hp})` : `${w.name} (${w.hp})`;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = '#090b16';
  ctx.strokeText(label, w.x, by - 5);
  ctx.fillStyle = isCurrent ? '#ffd447' : '#f8fafc';
  ctx.fillText(label, w.x, by - 5);

  ctx.restore();
}

export function drawWizardFamiliar(
  ctx: CanvasRenderingContext2D,
  w: WizardEntity,
  bookAccent: string,
  timeSec: number
): void {
  if (!w.familiarBookId) return;
  const lvl = Math.max(0, w.familiarLevel);
  const bob = Math.sin(timeSec * 3.4 + w.x * 0.04) * 3.5;
  const fx = w.x - w.facing * 24;
  const fy = w.y - 21 + bob;
  const orbR = 5.5 + lvl * 0.7;

  ctx.save();
  // Soft familiar halo
  const halo = ctx.createRadialGradient(fx, fy, 1, fx, fy, orbR * 2.3);
  halo.addColorStop(0, '#ffffff');
  halo.addColorStop(0.35, bookAccent);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.45 + lvl * 0.08;
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(fx, fy, orbR * 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Wing wisps
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#e0f2fe';
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 1.3;
  const wingFlap = Math.sin(timeSec * 9) * 2.2;
  ctx.beginPath();
  ctx.moveTo(fx - 2, fy);
  ctx.quadraticCurveTo(fx - 12, fy - 7 + wingFlap, fx - 9, fy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(fx + 2, fy);
  ctx.quadraticCurveTo(fx + 12, fy - 7 + wingFlap, fx + 9, fy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Luminous Spirit Core
  const core = ctx.createRadialGradient(fx - 1.5, fy - 1.5, 1, fx, fy, orbR);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.5, bookAccent);
  core.addColorStop(1, '#0f172a');
  ctx.fillStyle = core;
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(fx, fy, orbR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Orbiting rune pips for unlocked levels (1..5)
  for (let i = 0; i < lvl; i++) {
    const a = timeSec * 2.8 + (i * Math.PI * 2) / lvl;
    const rx = fx + Math.cos(a) * (orbR + 5);
    const ry = fy + Math.sin(a) * (orbR + 4);
    ctx.fillStyle = '#ffd447';
    ctx.beginPath();
    ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export interface ArcanistsAimRenderParams {
  wizard: WizardEntity;
  selectedMinion: MinionEntity | null;
  archetype: SpellArchetype | null;
  angleRad: number;
  power: number;
  isCharging: boolean;
  targetX: number;
  targetY: number;
  arrowTargetX: number | null;
  arrowTargetY: number | null;
  altExtend: boolean;
  bombFuseSeconds: number;
  showTrajectory: boolean;
  prevShot: { angleRad: number; power: number; spellId: string } | null;
  origin: { x: number; y: number };
  launchSpeed: number;
  wind: number;
  gravityScale: number;
  windScale: number;
  blastRadius: number;
  isSolid: (x: number, y: number) => boolean;
  targetValidation: { ok: boolean; reason?: string; maxRange: number };
  timeSec: number;
}

export function drawArcanistsAimOverlay(
  ctx: CanvasRenderingContext2D,
  params: ArcanistsAimRenderParams
): void {
  const {
    wizard,
    selectedMinion,
    archetype,
    angleRad,
    power,
    isCharging,
    targetX,
    targetY,
    arrowTargetX,
    arrowTargetY,
    altExtend,
    bombFuseSeconds,
    showTrajectory,
    prevShot,
    origin,
    launchSpeed,
    wind,
    gravityScale,
    windScale,
    blastRadius,
    isSolid,
    targetValidation,
    timeSec,
  } = params;

  const anchorX = selectedMinion ? selectedMinion.x : wizard.x;
  const anchorY = selectedMinion ? selectedMinion.y : wizard.y - 8;

  // 1. Alt-extend muzzle tether
  if (
    !selectedMinion &&
    altExtend &&
    archetype &&
    (archetype.startsWith('projectile') ||
      archetype === 'personal-flash' ||
      archetype === 'personal-melee')
  ) {
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY);
    ctx.lineTo(origin.x, origin.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 2. Minion aiming indicator
  if (selectedMinion) {
    ctx.save();
    if (isCharging) {
      const pct = Math.max(0.05, Math.min(1, power / 100));
      drawTaperedPowerWedge(ctx, anchorX, anchorY, angleRad, pct);
      drawPowerBadge(ctx, selectedMinion.x, selectedMinion.y + selectedMinion.radius + 16, power);
    }
    drawCompassArrow(ctx, anchorX, anchorY, angleRad, 28, '#ffd447');
    ctx.restore();
    return;
  }

  if (!archetype) return;

  // 3. Arrow homing target beacon (placed Step 1 target OR live Step 1 cursor reticle)
  if (archetype === 'projectile-arrow') {
    if (arrowTargetX !== null && arrowTargetY !== null) {
      drawBeaconReticle(ctx, arrowTargetX, arrowTargetY, timeSec, '#fb923c', 'LOCKED');
    } else {
      drawBeaconReticle(ctx, targetX, targetY, timeSec, '#ffd447', 'CLICK TARGET');
    }
  }

  // 4. Targeted spells: range ring + valid/invalid preview + reason badge
  if (archetype.startsWith('targeted')) {
    ctx.save();
    if (Number.isFinite(targetValidation.maxRange)) {
      ctx.strokeStyle = targetValidation.ok ? 'rgba(125, 211, 252, 0.4)' : 'rgba(248, 113, 113, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(anchorX, anchorY, targetValidation.maxRange, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const pulse = 1 + Math.sin(timeSec * 6) * 0.06;
    if (targetValidation.ok) {
      const validColor = archetype === 'targeted-teleport' ? '#38bdf8' : '#4ade80';
      if (archetype === 'targeted-teleport') {
        const g = ctx.createRadialGradient(targetX, targetY, 2, targetX, targetY, 22 * pulse);
        g.addColorStop(0, 'rgba(125, 211, 252, 0.45)');
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(targetX, targetY, 15 * pulse, 22 * pulse, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = validColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(targetX, targetY, 13 * pulse, 19 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const previewR = Math.max(18, blastRadius || 36);
        ctx.fillStyle = 'rgba(74, 222, 128, 0.14)';
        ctx.strokeStyle = validColor;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(targetX, targetY, previewR * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // Crisp crosshair center
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(targetX - 8, targetY);
      ctx.lineTo(targetX + 8, targetY);
      ctx.moveTo(targetX, targetY - 8);
      ctx.lineTo(targetX, targetY + 8);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(targetX, targetY, 16 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(targetX - 8, targetY - 8);
      ctx.lineTo(targetX + 8, targetY + 8);
      ctx.moveTo(targetX + 8, targetY - 8);
      ctx.lineTo(targetX - 8, targetY + 8);
      ctx.stroke();

      if (targetValidation.reason) {
        drawStatusPill(ctx, targetX, targetY - 26, targetValidation.reason, '#f87171');
      }
    }
    ctx.restore();
    return;
  }

  // 5. Projectile Spells (Bolt straight sightline vs Ball/Bomb/Arrow compass + tapered power wedge)
  if (archetype === 'projectile-bolt') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 212, 71, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(origin.x + Math.cos(angleRad) * 84, origin.y + Math.sin(angleRad) * 84);
    ctx.stroke();
    ctx.setLineDash([]);
    drawCompassArrow(ctx, anchorX, anchorY, angleRad, 32, '#ffd447');
    ctx.restore();
    return;
  }

  if (archetype.startsWith('projectile')) {
    ctx.save();

    // Subtle compass ring clear of the wizard silhouette
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(anchorX, anchorY, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Last-shot ghost marker (direction + power tick)
    if (prevShot) {
      const gx = anchorX + Math.cos(prevShot.angleRad) * 34;
      const gy = anchorY + Math.sin(prevShot.angleRad) * 34;
      ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
      ctx.strokeStyle = '#090b16';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(gx, gy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Optional practice trajectory dots (starts past compass ring so wizard stays uncluttered)
    if (showTrajectory) {
      let px = origin.x;
      let py = origin.y;
      let pvx = Math.cos(angleRad) * launchSpeed;
      let pvy = Math.sin(angleRad) * launchSpeed;
      for (let step = 0; step < 28; step++) {
        pvx += wind * windScale;
        pvy += GRAVITY * gravityScale;
        px += pvx;
        py += pvy;
        if (step >= 3 && step % 2 === 1) {
          ctx.fillStyle = `rgba(255, 224, 115, ${Math.max(0.18, 0.88 - step * 0.028).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        if (isSolid(px, py)) break;
      }
    }

    // Hold-LMB Tapered Power Wedge (classic Arcanists feel) + % pill BELOW wizard feet
    if (isCharging) {
      const pct = Math.max(0.05, Math.min(1, power / 100));
      drawTaperedPowerWedge(ctx, anchorX, anchorY, angleRad, pct);
      drawPowerBadge(ctx, wizard.x, wizard.y + 30, power);
    }

    // Crisp gold directional compass arrow
    drawCompassArrow(ctx, anchorX, anchorY, angleRad, 34, '#ffd447');

    if (archetype === 'projectile-bomb') {
      drawStatusPill(ctx, wizard.x, wizard.y + (isCharging ? 48 : 30), `Fuse ${bombFuseSeconds}s`, '#fca5a5');
    }

    ctx.restore();
  }
}

function drawCompassArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angle: number,
  radius: number,
  color: string
): void {
  const tipX = cx + Math.cos(angle) * (radius + 9);
  const tipY = cy + Math.sin(angle) * (radius + 9);
  const baseL = angle + 2.45;
  const baseR = angle - 2.45;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(cx + Math.cos(angle) * radius + Math.cos(baseL) * 7, cy + Math.sin(angle) * radius + Math.sin(baseL) * 7);
  ctx.lineTo(cx + Math.cos(angle) * (radius + 2), cy + Math.sin(angle) * (radius + 2));
  ctx.lineTo(cx + Math.cos(angle) * radius + Math.cos(baseR) * 7, cy + Math.sin(angle) * radius + Math.sin(baseR) * 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawTaperedPowerWedge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angle: number,
  pct: number
): void {
  const startR = 26;
  const maxLen = 70;
  const curR = startR + maxLen * pct;
  const halfAngleStart = 0.08;
  const halfAngleEnd = 0.08 + 0.16 * pct;

  ctx.save();
  // Faint background max-power track outline
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(angle - halfAngleStart) * startR, cy + Math.sin(angle - halfAngleStart) * startR);
  ctx.lineTo(cx + Math.cos(angle - 0.24) * (startR + maxLen), cy + Math.sin(angle - 0.24) * (startR + maxLen));
  ctx.arc(cx, cy, startR + maxLen, angle - 0.24, angle + 0.24);
  ctx.lineTo(cx + Math.cos(angle + halfAngleStart) * startR, cy + Math.sin(angle + halfAngleStart) * startR);
  ctx.closePath();
  ctx.stroke();

  // Filled gradient wedge
  const x1 = cx + Math.cos(angle) * startR;
  const y1 = cy + Math.sin(angle) * startR;
  const x2 = cx + Math.cos(angle) * (startR + maxLen);
  const y2 = cy + Math.sin(angle) * (startR + maxLen);
  const grad = ctx.createLinearGradient(x1, y1, x2, y2);
  grad.addColorStop(0, '#22c55e');
  grad.addColorStop(0.5, '#facc15');
  grad.addColorStop(0.85, '#f97316');
  grad.addColorStop(1, '#ef4444');

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(angle - halfAngleStart) * startR, cy + Math.sin(angle - halfAngleStart) * startR);
  ctx.lineTo(cx + Math.cos(angle - halfAngleEnd) * curR, cy + Math.sin(angle - halfAngleEnd) * curR);
  ctx.arc(cx, cy, curR, angle - halfAngleEnd, angle + halfAngleEnd);
  ctx.lineTo(cx + Math.cos(angle + halfAngleStart) * startR, cy + Math.sin(angle + halfAngleStart) * startR);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawPowerBadge(ctx: CanvasRenderingContext2D, x: number, y: number, power: number): void {
  const pct = Math.max(0, Math.min(100, Math.round(power)));
  const color = pct < 45 ? '#4ade80' : pct < 80 ? '#facc15' : '#f87171';
  drawStatusPill(ctx, x, y, `${pct}%`, color);
}

function drawStatusPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  textColor: string
): void {
  ctx.save();
  ctx.font = 'bold 11px sans-serif';
  const w = Math.max(36, ctx.measureText(text).width + 14);
  ctx.fillStyle = 'rgba(9, 11, 22, 0.9)';
  ctx.strokeStyle = textColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 9, w, 18, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

function drawBeaconReticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeSec: number,
  color: string,
  label: string
): void {
  ctx.save();
  const r = 13 + Math.sin(timeSec * 6) * 1.8;
  ctx.translate(x, y);
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  const rot = timeSec * 1.6;
  ctx.rotate(rot);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(r - 4, 0);
    ctx.lineTo(r + 6, 0);
    ctx.stroke();
  }
  ctx.restore();

  drawStatusPill(ctx, x, y - 22, label, color);
}
