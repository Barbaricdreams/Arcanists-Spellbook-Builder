import { castSeal, impactArt, portalArt } from './castArt';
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
import { SUMMON_RADIUS } from './minionCatalog';
import type { FlightPath } from './flight';
import { getFamiliarSprite } from './spriteCache';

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
  const pal = p.visualKind === 'water' ? ELEMENT_VFX.water : ELEMENT_VFX[p.element] ?? ELEMENT_VFX.normal;
  const angle = Math.atan2(p.vy, p.vx);

  ctx.save();

  // Readable silhouettes even in a dense shower. No additive halos on small drops.
  if (p.isWaterDroplet || p.spellId === 'brine-bolt') {
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    const r = p.radius;
    const brine = p.spellId === 'brine-bolt';
    const tail = r + Math.min(14, Math.hypot(p.vx, p.vy) * 0.95);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = brine ? '#3b5077' : '#075985';
    ctx.fillStyle = brine ? '#dae7fa' : '#40c9fc';
    ctx.beginPath();
    ctx.moveTo(-tail, 0);
    if (brine) {
      ctx.lineTo(0, -r);
      ctx.lineTo(r * 1.5, 0);
      ctx.lineTo(0, r);
    } else {
      ctx.arc(0, 0, r * 0.85, -1.9, 1.9);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f2ffff';
    ctx.beginPath();
    ctx.ellipse(-r * 0.35, -r * 0.32, r * 0.7, r * 0.23, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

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

  const vk = p.visualKind;
  if (p.isWaterBall || p.isHydrationOrb || p.spellId === 'maelstrom' || p.spellId === 'oceans-fury') {
    const salt = p.element === 'normal';
    const r = p.radius * (p.isWaterBall || p.isHydrationOrb ? 1.6 : 1.18);
    const glass = ctx.createRadialGradient(-0.3 * r, -0.46 * r, 0, 0, 0, r);
    glass.addColorStop(0, '#dffcff');
    glass.addColorStop(0.38, p.isHydrationOrb ? '#2dd4bf' : salt ? '#91b9ff' : '#39cffa');
    glass.addColorStop(0.86, salt ? '#3349ab' : '#0069bb');
    glass.addColorStop(1, '#71e7ff');
    ctx.fillStyle = glass;
    ctx.strokeStyle = '#e2fcff';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.rotate(p.ageFrames * 0.15);
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.73, 0.2, 1.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r + 2, 0, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = '#c9faff';
      ctx.fill();
      ctx.rotate(Math.PI);
    }
  } else if (p.arrowStage || vk === 'arrow') {
    // Homing / Standard Arrow: sleek shaft + barbed head + energy fletching
    ctx.rotate(angle);
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(11, 0);
    ctx.stroke();

    ctx.strokeStyle = pal.mid;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(11, 0);
    ctx.stroke();

    // Fletching
    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(-20, -5.5);
    ctx.lineTo(-11, -2);
    ctx.lineTo(-11, 2);
    ctx.lineTo(-20, 5.5);
    ctx.closePath();
    ctx.fill();

    // Barbed tip
    ctx.fillStyle = pal.core;
    ctx.strokeStyle = pal.outer;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(5, -5.5);
    ctx.lineTo(7, 0);
    ctx.lineTo(5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (vk === 'gear') {
    // Rotating mechanical brass gear
    ctx.rotate(timeSec * 10 + p.ageFrames * 0.12);
    const r = Math.max(7, p.radius + 2);
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#1c1108';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const teeth = 8;
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i * Math.PI) / teeth;
      const rr = i % 2 === 0 ? r * 1.2 : r * 0.8;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (vk === 'axe') {
    // Spinning enchanted double-bit battle axe
    ctx.rotate(timeSec * 14 + p.ageFrames * 0.2);
    ctx.strokeStyle = '#1c1108';
    ctx.fillStyle = '#78350f';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-1.5, -10, 3, 20);
    ctx.strokeRect(-1.5, -10, 3, 20);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(1.5, -8);
    ctx.quadraticCurveTo(11, -3, 1.5, 2);
    ctx.moveTo(-1.5, -8);
    ctx.quadraticCurveTo(-11, -3, -1.5, 2);
    ctx.fill();
    ctx.stroke();
  } else if (vk === 'rocket') {
    // Striped Firework Rocket
    ctx.rotate(angle);
    ctx.fillStyle = p.color || '#ef4444';
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-9, -4, 14, 8);
    ctx.strokeRect(-9, -4, 14, 8);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(5, -5);
    ctx.lineTo(13, 0);
    ctx.lineTo(5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (vk === 'mud') {
    // Splattering brown mud clod
    const r = Math.max(6, p.radius + 1);
    ctx.fillStyle = '#6b4f2b';
    ctx.strokeStyle = '#291c0d';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = r * (i % 2 === 0 ? 1.15 : 0.85);
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (vk === 'snow') {
    const r = Math.max(6, p.radius + 1);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (vk === 'clam') {
    // Chomping giant ribbed sea clam shell
    ctx.rotate(timeSec * 4);
    const r = Math.max(7, p.radius + 1);
    const open = 0.25 + Math.abs(Math.sin(timeSec * 8)) * 0.25;
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, open, Math.PI - open);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI + open, Math.PI * 2 - open);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (vk === 'star') {
    // Bright radiant golden star comet
    ctx.rotate(timeSec * 5);
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 1.6;
    drawFourPointStar(ctx, 0, 0, p.radius + 5, p.radius * 0.6);
    ctx.fill();
    ctx.stroke();
  } else if (vk === 'vine') {
    // Tangled thorny vine seed bomb
    ctx.rotate(timeSec * 6);
    const r = Math.max(6, p.radius + 1);
    ctx.fillStyle = '#16a34a';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(r * 0.35, -r * 0.3, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (vk === 'thorn') {
    // Spiky Nature Thorn Ball
    ctx.rotate(timeSec * 7);
    const r = Math.max(6, p.radius);
    ctx.fillStyle = '#15803d';
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rr = i % 2 === 0 ? r * 1.45 : r * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (vk === 'skull') {
    // Glowing Underdark Skull
    const r = Math.max(6, p.radius + 1);
    ctx.fillStyle = '#e9d5ff';
    ctx.strokeStyle = '#2e1065';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -1, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#090b16';
    ctx.fillRect(-3.5, -2.5, 2.2, 2.5);
    ctx.fillRect(1.5, -2.5, 2.2, 2.5);
  } else if (p.conductorRod) {
    // Copper lightning rod with glowing cyan electric tip
    ctx.rotate(angle);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(10, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.fuseFrames > 0 || vk === 'bomb') {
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
  } else if (vk === 'lightning' && p.isBolt) {
    ctx.rotate(angle);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-21, 4);
    ctx.lineTo(-5, -4);
    ctx.lineTo(-7, 1);
    ctx.lineTo(9, -2);
    ctx.strokeStyle = pal.outer;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = pal.core;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  } else if (vk === 'ice' && !p.isBolt) {
    ctx.rotate(angle);
    const r = p.radius * 1.45;
    ctx.fillStyle = '#78ceff';
    ctx.strokeStyle = '#143557';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(r * 1.4, 0);
    ctx.lineTo(-r * 0.3, -r);
    ctx.lineTo(-r, 0);
    ctx.lineTo(-r * 0.3, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ebfcff';
    ctx.beginPath();
    ctx.moveTo(r * 1.4, 0);
    ctx.lineTo(-r * 0.3, -r);
    ctx.lineTo(-r * 0.6, -1);
    ctx.fill();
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
    const r = Math.max(4.5, p.radius * (p.element === 'flame' ? 1.45 : 1.12));
    if (p.element === 'flame') {
      ctx.save();
      ctx.rotate(angle + Math.PI);
      const flicker = Math.sin(p.ageFrames * 0.8);
      for (let i = -1; i <= 1; i++) {
        ctx.fillStyle = i ? '#ff6a0a' : '#ffd756';
        ctx.beginPath();
        ctx.moveTo(0, (i * 0.55 - 0.54) * r);
        ctx.quadraticCurveTo(r, i * r * 0.22, (i ? 2.7 : 4.5) * r + flicker * 4, i * r + flicker * 2);
        ctx.quadraticCurveTo(r * 1.3, i * r, 0, (i * 0.55 + 0.54) * r);
        ctx.fill();
      }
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

    if (fx.kind === 'release') {
      castSeal(ctx, fx.x, fx.y, fx.color, fx.seed / 60, fx.radius, progress);
    } else if (fx.kind === 'portal-flash') {
      portalArt(ctx, fx);
    } else if (fx.kind === 'shockwave') {
      if (fx.element) impactArt(ctx, fx, fx.element);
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
    } else if (fx.kind === 'nova') {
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
  } else if (t.spellId === 'arcane-tower') {
    // Translucent faceted violet crystal spire + hovering apex gem + arched doorway
    const crysGrad = ctx.createLinearGradient(left, top, left + t.width, t.y + hh);
    crysGrad.addColorStop(0, 'rgba(216, 180, 254, 0.88)');
    crysGrad.addColorStop(0.5, 'rgba(139, 92, 246, 0.82)');
    crysGrad.addColorStop(1, 'rgba(76, 29, 149, 0.92)');
    ctx.fillStyle = crysGrad;
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left + 1, t.y + hh);
    ctx.lineTo(left + 4, top + 12);
    ctx.lineTo(t.x, top - 12);
    ctx.lineTo(left + t.width - 4, top + 12);
    ctx.lineTo(left + t.width - 1, t.y + hh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Specular prism facet stripe
    ctx.fillStyle = 'rgba(245, 208, 254, 0.36)';
    ctx.beginPath();
    ctx.moveTo(t.x - 4, top + 4);
    ctx.lineTo(t.x - 10, t.y + hh - 4);
    ctx.lineTo(t.x - 2, t.y + hh - 4);
    ctx.closePath();
    ctx.fill();

    // Glowing arcane archway inside tower
    ctx.fillStyle = 'rgba(233, 213, 255, 0.38)';
    ctx.beginPath();
    ctx.arc(t.x, t.y + hh - 10, 7, Math.PI, 0);
    ctx.lineTo(t.x + 7, t.y + hh);
    ctx.lineTo(t.x - 7, t.y + hh);
    ctx.closePath();
    ctx.fill();

    // Hovering diamond prism orb above spire apex
    const bobGem = Math.sin(timeSec * 4) * 2.5;
    ctx.fillStyle = '#e879f9';
    ctx.beginPath();
    ctx.moveTo(t.x, top - 22 + bobGem);
    ctx.lineTo(t.x + 5, top - 16 + bobGem);
    ctx.lineTo(t.x, top - 10 + bobGem);
    ctx.lineTo(t.x - 5, top - 16 + bobGem);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Stone/Ice/Dark/Light/Sand/Floating keep with masonry shading & battlements
    const isFortress = t.spellId === 'fortress';
    const isIce = t.spellId === 'ice-castle';
    const isDark = t.spellId === 'den-of-darkness';
    const isLight = t.spellId === 'castle-of-light';
    const isSand = t.spellId === 'sand-castle';
    const isSanc = t.spellId === 'nature-sanctuary';
    const lightCol = isIce ? '#e0f2fe' : isFortress ? '#78716c' : isDark ? '#581c87' : isLight ? '#fef9c3' : isSand ? '#fde68a' : isSanc ? '#bbf7d0' : t.color;
    const darkCol = isIce ? '#0284c7' : isFortress ? '#1c1917' : isDark ? '#1e0b36' : isLight ? '#ca8a04' : isSand ? '#92400e' : isSanc ? '#14532d' : '#1e293b';

    const grad = ctx.createLinearGradient(left, top, left + t.width, top);
    grad.addColorStop(0, lightCol);
    grad.addColorStop(0.75, isIce ? '#7dd3fc' : isSanc ? '#4ade80' : t.color);
    grad.addColorStop(1, darkCol);
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = isFortress ? 2.8 : 2.2;
    ctx.fillRect(left, top, t.width, t.height);
    ctx.strokeRect(left, top, t.width, t.height);

    // Fortress iron bands, Ice Castle sheen, Dark Decay aura ring, Light Castle radiance, Nature Sanctuary petals
    if (isFortress) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(left - 1, top + 14, t.width + 2, 5);
      ctx.fillRect(left - 1, top + t.height - 18, t.width + 2, 5);
    } else if (isIce) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.moveTo(left + 4, top + 2);
      ctx.lineTo(left + 14, top + 2);
      ctx.lineTo(left + 6, t.y + hh - 4);
      ctx.lineTo(left + 2, t.y + hh - 4);
      ctx.closePath();
      ctx.fill();
    } else if (isDark) {
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 44, timeSec * 1.5, timeSec * 1.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isSanc) {
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.65)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 52, -timeSec * 1.8, -timeSec * 1.8 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (t.spellId === 'clock-tower') {
      // Brass rotating cog accent on Clock Tower face
      ctx.save();
      ctx.translate(t.x, top + 18);
      ctx.rotate(timeSec * 2.2);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (t.spellId === 'tree-house') {
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.arc(t.x, top - 6, t.width * 0.62, 0, Math.PI * 2);
      ctx.fill();
    } else if (t.spellId === 'macair') {
      ctx.strokeStyle = '#818cf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + t.height * 0.45, t.width * 0.65, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.beginPath();
      ctx.arc(t.x, top + 12, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (t.spellId === 'sand-castle') {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(t.x, top - 4, 8, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(234, 179, 84, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.width * 0.62, 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.spellId === 'snow-globe') {
      ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(t.x, t.y - 2, t.width * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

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
  timeSec: number,
  crowded = false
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
    // Horned Imp whose arcane core glows brighter as absorbed HP rises toward 250
    const powerRatio = Math.min(1, m.hp / 200);
    const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, r);
    g.addColorStop(0, powerRatio > 0.4 ? '#f0abfc' : '#c084fc');
    g.addColorStop(1, '#581c87');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Arcane chest rune (glows when powered up)
    ctx.fillStyle = powerRatio > 0.3 ? '#fef08a' : '#e879f9';
    drawFourPointStar(ctx, 0, 1, 3 + powerRatio * 2.5, 1.4);
    ctx.fill();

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
    // Winged armored dragon torso + tail + horned snout
    const isFlameDragon = idLower.includes('flame');
    ctx.strokeStyle = '#090b16';
    ctx.fillStyle = isFlameDragon ? '#b91c1c' : bodyColor;
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, 2);
    ctx.quadraticCurveTo(-r * 1.4, -2, -r * 1.75, -6);
    ctx.lineTo(-r * 1.45, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isFlameDragon ? '#ea580c' : bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 2, r * 1.15, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (isFlameDragon) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(1, 6, r * 0.82, r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = isFlameDragon ? '#dc2626' : bodyColor;
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.lineTo(r + 7, -r * 0.75);
    ctx.lineTo(r + 11, -r * 0.15);
    ctx.lineTo(4, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(r + 2, -r * 0.65);
    ctx.lineTo(r - 2, -r * 1.1);
    ctx.lineTo(r + 5, -r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(r + 4, -r * 0.52, 3, 2.2);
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
  } else if (idLower.includes('wraith') || idLower.includes('phantom') || idLower.includes('spirit') || idLower.includes('sylph') || idLower.includes('wisp') || idLower.includes('swarm') || m.classification === 'undead') {
    // Cloaked Spectral Wraith / Zombie / Ghostly Spirit
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, m.classification === 'undead' ? '#a855f7' : bodyColor);
    g.addColorStop(1, '#0f172a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -r * 0.25, r * 0.72, Math.PI, 0);
    ctx.lineTo(r * 0.85, r);
    ctx.lineTo(r * 0.3, r * 0.7);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.3, r * 0.7);
    ctx.lineTo(-r * 0.85, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = m.classification === 'undead' ? '#4ade80' : '#fef08a';
    ctx.fillRect(1.5, -r * 0.4, 3, 2.5);
  } else if (idLower.includes('troll') || idLower.includes('giant') || idLower.includes('goblin') || idLower.includes('gargoyle') || idLower.includes('sphinx') || idLower.includes('kraken')) {
    // Hulked fantasy monster with broad shoulders & glowing brow
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 1, r * 1.05, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(2, -r * 0.3, 4, 2.5);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(3, -r * 0.3, 2, 2);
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

    ctx.fillStyle = '#fef08a';
    ctx.fillRect(2, -3, 3, 2.5);
    ctx.fillRect(-3, -3, 3, 2.5);
  }

  ctx.restore();

  // Frost Giant iconic personal snow cloud above head
  if (m.spellId === 'summon-frost-giant') {
    ctx.save();
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    const cy = -r - 22;
    ctx.beginPath();
    ctx.arc(-6, cy, 6, 0, Math.PI * 2);
    ctx.arc(0, cy - 3, 7.5, 0, Math.PI * 2);
    ctx.arc(7, cy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (let s = -1; s <= 1; s++) {
      const fy = cy + 7 + ((timeSec * 18 + s * 5) % 10);
      ctx.fillRect(s * 5, fy, 2, 2);
    }
    ctx.restore();
  }

  // Crisp name + HP label
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  const label = crowded && !isSelected ? String(m.hp) : `${m.name} (${m.hp})`;
  const labelY = -r - (crowded && isSelected ? 20 : 7);
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 3;
  ctx.strokeText(label, 0, labelY);
  ctx.fillStyle = isSelected ? '#fde68a' : m.classification === 'undead' ? '#d8b4fe' : '#f8fafc';
  ctx.fillText(label, 0, labelY);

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
    } else if (h.kind === 'flame-wall') {
      if (h.suppressedUntilOwnerTurn) {
        // Smoldering deactivated ember bed until owner's next turn
        ctx.fillStyle = 'rgba(124, 45, 18, 0.7)';
        ctx.beginPath();
        ctx.ellipse(h.x, h.y + 2, 16, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.arc(h.x + i * 5, h.y + 1, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Tall animated curtain of crimson-orange-yellow flames rising ~54px
        ctx.globalCompositeOperation = 'lighter';
        for (let i = -3; i <= 3; i++) {
          const fx = h.x + i * 4.5;
          const sway = Math.sin(timeSec * 11 + i * 1.7) * 3.5;
          const fh = 40 + ((i + 3) % 3) * 6 + Math.sin(timeSec * 9 + i) * 5;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(239, 68, 68, 0.72)' : 'rgba(249, 115, 22, 0.78)';
          ctx.beginPath();
          ctx.moveTo(fx - 5, h.y + 3);
          ctx.quadraticCurveTo(fx - 3 + sway, h.y - fh * 0.55, fx + sway, h.y - fh);
          ctx.quadraticCurveTo(fx + 3 + sway, h.y - fh * 0.55, fx + 5, h.y + 3);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
          ctx.beginPath();
          ctx.moveTo(fx - 2.2, h.y + 2);
          ctx.lineTo(fx + sway * 0.6, h.y - fh * 0.62);
          ctx.lineTo(fx + 2.2, h.y + 2);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else if (h.kind === 'volcano') {
      // Dark volcanic basalt cone with glowing magma fissures & caldera crater
      const hCone = 44 + (h.eruptionLevel ?? 1) * 4;
      const wBase = 36 + (h.eruptionLevel ?? 1) * 3;
      const coneGrad = ctx.createLinearGradient(h.x, h.y - hCone, h.x, h.y + 6);
      coneGrad.addColorStop(0, '#7f1d1d');
      coneGrad.addColorStop(0.55, '#451a03');
      coneGrad.addColorStop(1, '#1c1917');
      ctx.fillStyle = coneGrad;
      ctx.strokeStyle = '#090b16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(h.x - wBase, h.y + 6);
      ctx.lineTo(h.x - 12, h.y - hCone);
      ctx.lineTo(h.x + 12, h.y - hCone);
      ctx.lineTo(h.x + wBase, h.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(h.x, h.y - hCone, 11, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(h.x - 4, h.y - hCone + 3);
      ctx.lineTo(h.x - 9, h.y - hCone * 0.45);
      ctx.lineTo(h.x - 16, h.y);
      ctx.moveTo(h.x + 4, h.y - hCone + 3);
      ctx.lineTo(h.x + 11, h.y - hCone * 0.35);
      ctx.stroke();
    } else if (h.kind === 'napalm') {
      ctx.fillStyle = 'rgba(28, 25, 23, 0.55)';
      ctx.beginPath();
      ctx.ellipse(h.x, h.y + 2, h.radius * 0.85, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
      for (let i = -2; i <= 2; i++) {
        const fx = h.x + i * (h.radius * 0.28);
        const fh = 8 + Math.sin(timeSec * 12 + i * 2 + h.x) * 4;
        ctx.beginPath();
        ctx.moveTo(fx - 3.8, h.y + 2);
        ctx.lineTo(fx, h.y - fh);
        ctx.lineTo(fx + 3.8, h.y + 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.beginPath();
      ctx.arc(h.x, h.y - 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (h.kind === 'mist') {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + timeSec * 0.4;
        const px = h.x + Math.cos(a) * (h.radius * 0.42);
        const py = h.y + Math.sin(a) * (h.radius * 0.32);
        const g = ctx.createRadialGradient(px, py, 2, px, py, h.radius * 0.55);
        g.addColorStop(0, 'rgba(192, 132, 252, 0.32)');
        g.addColorStop(1, 'rgba(88, 28, 135, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, h.radius * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (h.kind === 'storm-cloud' || h.kind === 'blizzard-cloud') {
      const isBliz = h.kind === 'blizzard-cloud';
      // Wide brooding thunderhead or frosted snow cloud + active precipitation
      ctx.fillStyle = isBliz ? 'rgba(186, 230, 253, 0.85)' : 'rgba(30, 41, 59, 0.92)';
      ctx.strokeStyle = isBliz ? '#7dd3fc' : '#0f172a';
      ctx.lineWidth = 2.2;
      const puffs = [
        [-42, 4, 24],
        [-18, -6, 30],
        [14, -8, 32],
        [44, 4, 24],
      ] as const;
      ctx.beginPath();
      for (const [ox, oy, pr] of puffs) {
        ctx.arc(h.x + ox, h.y + oy, pr, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      if (isBliz) {
        ctx.fillStyle = 'rgba(240, 249, 255, 0.88)';
        for (let i = 0; i < 12; i++) {
          const fx = h.x - 56 + ((i * 23 + Math.sin(timeSec * 2 + i) * 6) % 112);
          const fy = h.y + 18 + ((timeSec * 45 + i * 19) % 120);
          ctx.beginPath();
          ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Internal flickering lightning arc inside thunderhead
        if (Math.sin(timeSec * 18) > 0.25) {
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(h.x - 16, h.y);
          ctx.lineTo(h.x - 2, h.y + 14);
          ctx.lineTo(h.x + 12, h.y + 4);
          ctx.stroke();
        }
      }
    } else if (h.kind === 'rising-star') {
      // Celestial golden seal + pulsing sky beam guide
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 18 + Math.sin(timeSec * 5) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      drawFourPointStar(ctx, h.x, h.y, 12, 4.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(h.x, 0);
      ctx.lineTo(h.x, h.y);
      ctx.stroke();
    } else if (h.kind === 'natures-wrath') {
      // Towering emerald whirlwind column with orbiting leaves
      const wr = h.radius * 0.52;
      const wg = ctx.createLinearGradient(h.x - wr, 0, h.x + wr, 0);
      wg.addColorStop(0, 'rgba(21, 128, 61, 0)');
      wg.addColorStop(0.5, 'rgba(74, 222, 128, 0.28)');
      wg.addColorStop(1, 'rgba(21, 128, 61, 0)');
      ctx.fillStyle = wg;
      ctx.fillRect(h.x - wr, 0, wr * 2, h.y + 18);
      ctx.fillStyle = '#4ade80';
      for (let i = 0; i < 10; i++) {
        const yPos = ((h.y + 12 - timeSec * 90 - i * 32) % (h.y + 20) + h.y + 20) % (h.y + 20);
        const xPos = h.x + Math.sin(timeSec * 6 + i * 1.4) * wr * 0.85;
        ctx.beginPath();
        ctx.ellipse(xPos, yPos, 4, 2, timeSec * 4 + i, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (h.kind === 'rain-cloud') {
      // English Summer slate-blue rain cloud with heavy fresh water streaks
      ctx.fillStyle = 'rgba(51, 65, 85, 0.9)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [ox, oy, pr] of [[-40, 4, 22], [-14, -6, 28], [16, -6, 28], [40, 4, 22]] as const) {
        ctx.arc(h.x + ox, h.y + oy, pr, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.82)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 10; i++) {
        const rx = h.x - 48 + ((i * 19) % 96);
        const ry = h.y + 18 + ((timeSec * 140 + i * 23) % 120);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 2, ry + 10);
        ctx.stroke();
      }
    } else if (h.kind === 'maelstrom') {
      // Churning salt-water spiral geyser
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.4;
      for (let r = 14; r <= 48; r += 11) {
        const a0 = timeSec * 6 + r * 0.2;
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, r, r * 0.36, 0, a0, a0 + Math.PI * 1.4);
        ctx.stroke();
      }
    } else if (h.kind === 'sanctuary') {
      const grad = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, h.radius);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.28)');
      grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, timeSec * 1.2, timeSec * 1.2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (h.kind === 'static-field') {
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, timeSec * 3.5, timeSec * 3.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fill();
    } else if (h.kind === 'morning-sun') {
      const g = ctx.createLinearGradient(h.x - 28, 0, h.x + 28, 0);
      g.addColorStop(0, 'rgba(253, 224, 71, 0)');
      g.addColorStop(0.5, 'rgba(253, 224, 71, 0.28)');
      g.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(h.x - 28, 0, 56, h.y + 18);
    } else if (h.kind === 'autumn-leaves') {
      const leafCols = ['#ea580c', '#f59e0b', '#dc2626', '#fb923c'];
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = leafCols[i % leafCols.length];
        const lx = h.x + Math.sin(i * 2.1 + timeSec) * (h.radius * 0.72);
        const ly = h.y - 4 + Math.cos(i * 1.7 + timeSec * 1.5) * 6;
        ctx.beginPath();
        ctx.ellipse(lx, ly, 5, 2.5, i, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (h.kind === 'magical-barrier') {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
      ctx.fill();
    } else if (h.kind === 'blood-mist') {
      const g = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, h.radius);
      g.addColorStop(0, 'rgba(225, 29, 72, 0.34)');
      g.addColorStop(1, 'rgba(136, 19, 55, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (h.kind === 'prickly-barrier') {
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + timeSec * 0.4;
        ctx.beginPath();
        ctx.moveTo(h.x + Math.cos(a) * (h.radius - 4), h.y + Math.sin(a) * (h.radius - 4));
        ctx.lineTo(h.x + Math.cos(a) * (h.radius + 7), h.y + Math.sin(a) * (h.radius + 7));
        ctx.stroke();
      }
    } else if (h.kind === 'grove-renewal') {
      const g = ctx.createRadialGradient(h.x, h.y, 6, h.x, h.y, h.radius);
      g.addColorStop(0, 'rgba(74, 222, 128, 0.32)');
      g.addColorStop(1, 'rgba(22, 163, 74, 0.06)');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (h.kind === 'supernova' || h.kind === 'dark-matter-echo' || h.kind === 'collision-course') {
      const g = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, h.radius);
      g.addColorStop(0, h.kind === 'supernova' ? 'rgba(244, 114, 182, 0.45)' : 'rgba(129, 140, 248, 0.42)');
      g.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius * 0.72, -timeSec * 2, -timeSec * 2 + Math.PI * 1.4);
      ctx.stroke();
    } else if (h.kind === 'pyramid') {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(h.x, h.y - 24);
      ctx.lineTo(h.x - 20, h.y + 10);
      ctx.lineTo(h.x + 20, h.y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (h.kind === 'static-orb') {
      const g = ctx.createRadialGradient(h.x, h.y, 2, h.x, h.y, 16);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, '#38bdf8');
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, timeSec * 3, timeSec * 3 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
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
    } else if (trap.kind === 'butterfly-jar') {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.32)';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(trap.x, trap.y - 2, 16, Math.PI, 0);
      ctx.lineTo(trap.x + 16, trap.y + 12);
      ctx.lineTo(trap.x - 16, trap.y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#92400e';
      ctx.fillRect(trap.x - 7, trap.y - 21, 14, 4);
    } else if (trap.kind === 'thorn-mine') {
      ctx.fillStyle = '#15803d';
      ctx.strokeStyle = '#090b16';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const r = k % 2 === 0 ? 11 : 5.5;
        const px = trap.x + Math.cos(a) * r;
        const py = trap.y + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(trap.x, trap.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (trap.kind === 'arcane-glyph' || trap.kind === 'arcane-sigil') {
      const rHex = trap.kind === 'arcane-sigil' ? 11 : 8;
      const g = ctx.createRadialGradient(trap.x, trap.y, 1, trap.x, trap.y, rHex + 5);
      g.addColorStop(0, '#fdf4ff');
      g.addColorStop(0.45, 'rgba(192, 132, 252, 0.65)');
      g.addColorStop(1, 'rgba(126, 34, 206, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(trap.x, trap.y, rHex + 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(trap.x, trap.y);
      ctx.rotate(timeSec * (trap.kind === 'arcane-sigil' ? -2.4 : 1.8));
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const px = Math.cos(a) * rHex;
        const py = Math.sin(a) * rHex;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      drawFourPointStar(ctx, 0, 0, rHex * 0.55, 1.8);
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
    const dim = Boolean(w.flameShieldSuppressed);
    for (let i = 0; i < 6; i++) {
      const a = timeSec * (dim ? 1.5 : 4.2) + (i * Math.PI) / 3;
      const fx = w.x + Math.cos(a) * 23;
      const fy = w.y + Math.sin(a) * 23;
      ctx.fillStyle = dim ? 'rgba(194, 65, 12, 0.45)' : i % 2 === 0 ? '#fb923c' : '#fde047';
      ctx.beginPath();
      ctx.moveTo(fx - 3.2, fy + 2);
      ctx.lineTo(fx, fy - (dim ? 5 : 9));
      ctx.lineTo(fx + 3.2, fy + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (w.staticShieldTurns > 0) {
    ctx.strokeStyle = '#38bdf8';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, 26, timeSec * 5, timeSec * 5 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (w.stormShieldTurns > 0) {
    // Crackling jagged electric aura rings around caster
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = timeSec * 7 + (i * Math.PI) / 2;
      const sx = w.x + Math.cos(a) * 23;
      const sy = w.y + Math.sin(a) * 23;
      const mx = w.x + Math.cos(a + 0.35) * 29;
      const my = w.y + Math.sin(a + 0.35) * 29;
      const ex = w.x + Math.cos(a + 0.7) * 23;
      const ey = w.y + Math.sin(a + 0.7) * 23;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  }

  if (w.windShieldTurns > 0) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.9)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 2; k++) {
      const a0 = -timeSec * 4.5 + k * Math.PI;
      ctx.beginPath();
      ctx.arc(w.x, w.y, 24 + k * 3, a0, a0 + Math.PI * 0.85);
      ctx.stroke();
    }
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

  if (w.shiningPowerActive) {
    // Radiant angel wings behind flying caster
    const flap = Math.sin(timeSec * 8) * 4;
    ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 1.5;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(w.x + side * 6, w.y - 6);
      ctx.quadraticCurveTo(w.x + side * 26, w.y - 22 + flap, w.x + side * 22, w.y + 4 + flap);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  if (w.lichForm) {
    // Purple necrotic aura & orbiting skull wisps
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.78)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(w.x, w.y, 25, -timeSec * 2.4, -timeSec * 2.4 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 3; i++) {
      const a = timeSec * 2.8 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#e9d5ff';
      ctx.beginPath();
      ctx.arc(w.x + Math.cos(a) * 25, w.y + Math.sin(a) * 25, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (w.entangled) {
    // Crisscrossing emerald vines rooting wizard
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = 2.4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(w.x - 13, w.y + 14 + i * 5);
      ctx.quadraticCurveTo(w.x, w.y + 4 + i * 4, w.x + 13, w.y + 12 + i * 5);
      ctx.stroke();
    }
  }

  if (w.darkDefencesActive) {
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(w.x, w.y, 20, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (w.apparitionTurns > 0) {
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.arc(w.x, w.y, 24, timeSec * 3, timeSec * 3 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (w.retributionTurns > 0) {
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 6; i++) {
      const a = timeSec * 2 + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(w.x + Math.cos(a) * 18, w.y + Math.sin(a) * 18);
      ctx.lineTo(w.x + Math.cos(a) * 24, w.y + Math.sin(a) * 24);
      ctx.stroke();
    }
  }

  if (w.infectedTurns && w.infectedTurns > 0) {
    ctx.fillStyle = '#be123c';
    for (let i = 0; i < 4; i++) {
      const a = timeSec * 4 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(w.x + Math.cos(a) * 16, w.y - 6 + Math.sin(a) * 14, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (w.glideTurns && w.glideTurns > 0) {
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y - 14, 18, Math.PI, 0);
    ctx.stroke();
  }

  if ((w.fusionTurns ?? 0) > 0) {
    ctx.strokeStyle = '#818cf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(w.x, w.y - 4, 21, timeSec * 2.5, timeSec * 2.5 + Math.PI * 1.5);
    ctx.stroke();
  }

  if (w.bearFormTurns > 0) {
    ctx.strokeStyle = '#84cc16';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(w.x, w.y - 4, 22, 0, Math.PI * 2);
    ctx.stroke();
  }

  if ((w.gravityWellTurns ?? 0) > 0) {
    ctx.strokeStyle = '#a855f7';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(w.x, w.y - 4, 26, -timeSec * 3, -timeSec * 3 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (w.sandsOfTimeTarget) {
    const sx = w.sandsOfTimeTarget.x;
    const sy = w.sandsOfTimeTarget.y;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 10 + Math.sin(timeSec * 4) * 2, 0, Math.PI * 2);
    ctx.stroke();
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
  ctx.moveTo(-3000, worldH + 3000);
  ctx.lineTo(-3000, waterY);
  for (let wx = -260; wx <= worldW + 300; wx += 32) {
    const wy =
      waterY +
      Math.sin(wx * 0.025 + wavePhase) * 2.8 +
      Math.cos(wx * 0.055 - wavePhase * 1.3) * 1.4;
    ctx.lineTo(wx, wy);
  }
  ctx.lineTo(worldW + 3000, waterY);
  ctx.lineTo(worldW + 3000, worldH + 3000);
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

  // Broken reflections drift in two bands under the exact physical waterline.
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 2; i++) {
    ctx.globalAlpha = 0.46 - i * 0.16;
    ctx.beginPath();
    for (let x = -240; x <= worldW + 280; x += 12) {
      const y = waterY + 7 + i * 6 + 2.6 * Math.sin(x * 0.024 - wavePhase * 0.68 + i) + 1.8 * Math.cos(x * 0.064 + wavePhase);
      if (Math.sin(x * 0.028 + wavePhase * 0.5 + i) > 0) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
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
  const barW = 56;
  const barH = 6;
  const bx = w.x - barW / 2;
  const by = w.y - (shelter ? shelter.height / 2 + 28 : 50);
  const hpPct = Math.max(0, Math.min(1, w.hp / Math.max(1, w.maxHp)));

  // Ink-outlined HP bar
  ctx.fillStyle = 'rgba(9, 11, 22, 0.9)';
  ctx.fillRect(bx - 1.5, by - 1.5, barW + 3, barH + 3);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(bx, by, barW, barH);
  ctx.fillStyle = hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#facc15' : '#ef4444';
  ctx.fillRect(bx, by, barW * hpPct, barH);

  ctx.fillStyle = '#ffffff65';
  ctx.fillRect(bx, by, barW * hpPct, 1.6);
  ctx.fillStyle = '#00000044';
  ctx.fillRect(bx, by + barH - 1.5, barW * hpPct, 1.5);
  for (let i = 1; i < 5; i++) ctx.fillRect(bx + i * barW / 5, by, 1, barH);
  if (isCurrent) {
    ctx.fillStyle = '#ffe27b';
    ctx.strokeStyle = '#392035';
    ctx.lineWidth = 1.5;
    for (const side of [-1, 1]) {
      const end = w.x + side * (barW / 2 + 3);
      ctx.beginPath();
      ctx.moveTo(end, by + 3);
      ctx.lineTo(end + 5 * side, by - 1);
      ctx.lineTo(end + 5 * side, by + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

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
  const label = w.name + '  ' + w.hp + (shelter ? '+' + shelter.hp : '') + (w.shield > 0 ? ' +' + w.shield : '');
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = '#090b16';
  ctx.lineJoin = 'round';
  ctx.strokeText(label, w.x, by - 5, 175);
  ctx.fillStyle = isCurrent ? '#ffd447' : '#f8fafc';
  ctx.fillText(label, w.x, by - 5, 175);
  if (w.inWater) {
    ctx.font = 'bold 10px sans-serif';
    ctx.strokeText('IN WATER', w.x, by + 17);
    ctx.fillStyle = '#a5f3fc';
    ctx.fillText('IN WATER', w.x, by + 17);
  }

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
  const fx = w.x - w.facing * 26;
  const fy = w.y - 23 + bob;
  const orbR = 7 + lvl * 0.8;
  const spriteImg = getFamiliarSprite(w.familiarBookId);

  ctx.save();
  // Soft familiar halo
  const halo = ctx.createRadialGradient(fx, fy, 1, fx, fy, orbR * 2.4);
  halo.addColorStop(0, '#ffffff');
  halo.addColorStop(0.4, bookAccent);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.45 + lvl * 0.09;
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(fx, fy, orbR * 2.4, 0, Math.PI * 2);
  ctx.fill();

  if (spriteImg) {
    // Official Arcanists 2 Familiar sprite rendered cleanly beside the wizard
    ctx.globalAlpha = 0.96;
    const sz = 22 + lvl * 1.5;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.scale(w.facing, 1);
    ctx.drawImage(spriteImg, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
  } else {
    // Crisp winged spirit fallback if image is still loading or headless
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
  }

  // Orbiting level rune pips (1..5)
  ctx.globalAlpha = 1;
  for (let i = 0; i < lvl; i++) {
    const a = timeSec * 2.8 + (i * Math.PI * 2) / lvl;
    const rx = fx + Math.cos(a) * (orbR + 6);
    const ry = fy + Math.sin(a) * (orbR + 5);
    ctx.fillStyle = '#ffd447';
    ctx.beginPath();
    ctx.arc(rx, ry, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawAmbientWeather(
  ctx: CanvasRenderingContext2D,
  mapStyle: MapStyleId,
  season: string | null,
  viewWidth: number,
  viewHeight: number,
  timeSec: number
): void {
  const isSnow = season === 'winter' || mapStyle === 'snowy-hills' || mapStyle === 'snowy-peaks';
  const isEmbers = mapStyle === 'giants-mountains' || mapStyle === 'volcano' || mapStyle === 'dark-fortress';
  const isLeaves = season === 'autumn' || mapStyle === 'grassy-hills' || mapStyle === 'elven-isles' || mapStyle === 'kharazi-jungle';
  const isStars = mapStyle === 'space-nexus' || mapStyle === 'cosmos-void' || mapStyle === 'arcane-crystals' || mapStyle === 'alien-world';
  if (!isSnow && !isEmbers && !isLeaves && !isStars) return;

  ctx.save();
  const count = 24;
  for (let i = 0; i < count; i++) {
    const seedX = vfxHash(i * 97 + 13);
    const seedY = vfxHash(i * 193 + 29);
    if (isEmbers) {
      const px = ((seedX * viewWidth + Math.sin(timeSec * 2 + i) * 24) % viewWidth + viewWidth) % viewWidth;
      const py = viewHeight - ((seedY * viewHeight + timeSec * (28 + (i % 4) * 8)) % viewHeight);
      ctx.globalAlpha = 0.45 + 0.35 * Math.sin(timeSec * 5 + i);
      ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#fde047';
      ctx.beginPath();
      ctx.arc(px, py, 2 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    } else if (isSnow) {
      const px = ((seedX * viewWidth + timeSec * 16 + Math.sin(timeSec + i) * 14) % viewWidth + viewWidth) % viewWidth;
      const py = (seedY * viewHeight + timeSec * (24 + (i % 3) * 10)) % viewHeight;
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 2 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    } else if (isLeaves) {
      const px = ((seedX * viewWidth + timeSec * 20) % viewWidth + viewWidth) % viewWidth;
      const py = (seedY * viewHeight + timeSec * 14 + Math.sin(timeSec * 2 + i) * 12) % viewHeight;
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = season === 'autumn' ? '#fb923c' : i % 3 === 0 ? '#fef08a' : '#86efac';
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(timeSec * 1.5 + i);
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.5, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const px = (seedX * viewWidth) % viewWidth;
      const py = (seedY * viewHeight) % viewHeight;
      ctx.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(timeSec * 2.4 + i));
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(px, py, 2.2, 2.2);
    }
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
  paths: FlightPath[];
  summons: { x: number; y: number; radius: number }[];
  tint: string;
  blastRadius: number;
  targetValidation: { ok: boolean; reason?: string; maxRange: number; landing?: { x: number; y: number } };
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
    paths,
    tint,
    blastRadius,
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

  if (showTrajectory) {
    ctx.save();
    ctx.lineWidth = 1.3;
    for (const path of paths) {
      ctx.fillStyle = paths.length > 1 ? tint : '#ffe38b';
      ctx.strokeStyle = '#12152b';
      ctx.globalAlpha = paths.length > 1 ? 0.7 : 0.92;
      ctx.beginPath();
      for (const point of path.points) {
        if (Math.hypot(point.x - anchorX, point.y - anchorY) < 44) continue;
        const r = paths.length > 1 ? 1.6 : 2.2;
        ctx.moveTo(point.x + r, point.y);
        ctx.arc(point.x, point.y, r, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.fill();
      ctx.strokeStyle = '#ffbb74';
      for (const bounce of path.rebounds) {
        ctx.beginPath();
        ctx.moveTo(bounce.x - 4, bounce.y - 3);
        ctx.lineTo(bounce.x, bounce.y + 1);
        ctx.lineTo(bounce.x + 4, bounce.y - 3);
        ctx.stroke();
      }
      if (path.end === 'limit' || path.end === 'miss') continue;
      if (path.end === 'blocked') {
        ctx.strokeStyle = '#ff9caa';
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(path.x - 5, path.y - 5);
        ctx.lineTo(path.x + 5, path.y + 5);
        ctx.moveTo(path.x + 5, path.y - 5);
        ctx.lineTo(path.x - 5, path.y + 5);
        ctx.stroke();
        continue;
      }
      if (path.spray) {
        ctx.save();
        ctx.strokeStyle = '#90ecff';
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        for (let i = 0; i < path.spray.length; i += 2) {
          const { vx, vy } = path.spray[i];
          ctx.moveTo(path.x + vx, path.y + vy);
          ctx.lineTo(path.x + vx * 3.3, path.y + vy * 3.3);
        }
        ctx.stroke();
        ctx.restore();
      }
      if (path.end === 'impact' && archetype === 'projectile-bomb' && !selectedMinion) {
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = '#fef3b7';
        ctx.fillStyle = 'rgba(255,183,70,0.09)';
        ctx.beginPath();
        ctx.arc(path.x, path.y, blastRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = path.end === 'bounce' ? '#ffbb74' : '#fffbe6';
      ctx.beginPath();
      ctx.arc(path.x, path.y, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Minion aiming indicator
  if (selectedMinion) {
    ctx.save();
    if (isCharging) {
      const muzzle = selectedMinion.radius + 8;
      castSeal(ctx, anchorX + Math.cos(angleRad) * muzzle, anchorY + Math.sin(angleRad) * muzzle, tint, timeSec, power / 100);
      const pct = Math.max(0.05, Math.min(1, power / 100));
      drawTaperedPowerWedge(ctx, anchorX, anchorY, angleRad, pct);
      drawPowerBadge(ctx, selectedMinion.x, selectedMinion.y + selectedMinion.radius + 16, power);
    }
    drawCompassArrow(ctx, anchorX, anchorY, angleRad, 28, '#ffd447');
    ctx.restore();
    return;
  }

  if (!archetype) return;

  if (archetype === 'minion') {
    ctx.save();
    ctx.strokeStyle = params.summons.length ? '#fef3c7' : '#f87171';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(wizard.x, wizard.y, SUMMON_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = tint + '77';
    for (const spot of params.summons) {
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, spot.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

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
        const landing = targetValidation.landing;
        if (landing) {
          ctx.save();
          ctx.strokeStyle = '#99f6e4';
          ctx.lineWidth = 1.8;
          if (landing.y > targetY + 22) {
            ctx.setLineDash([4, 5]);
            ctx.beginPath();
            ctx.moveTo(landing.x, targetY + 22);
            ctx.lineTo(landing.x, landing.y);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.fillStyle = 'rgba(45,212,191,0.32)';
          ctx.beginPath();
          ctx.ellipse(landing.x, landing.y - 2, 17, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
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

  if (archetype === 'personal-flash' || archetype === 'personal-melee') {
    const reach = archetype === 'personal-melee' ? (altExtend ? 38 : 22) : altExtend ? 28 : 0;
    ctx.save();
    ctx.strokeStyle = tint;
    ctx.fillStyle = tint + '20';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(wizard.x + Math.cos(angleRad) * reach, wizard.y + Math.sin(angleRad) * reach,
      blastRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (archetype === 'projectile-bolt') {
    ctx.save();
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

    if (isCharging) {
      castSeal(ctx, origin.x, origin.y, tint, timeSec, power / 100);
      const pct = Math.max(0.05, Math.min(1, power / 100));
      drawTaperedPowerWedge(ctx, anchorX, anchorY, angleRad, pct);
      drawPowerBadge(ctx, wizard.x, wizard.y + 30, power);
    }

    // Crisp gold directional compass arrow
    if (!isCharging) drawCompassArrow(ctx, anchorX, anchorY, angleRad, 34, '#ffd447');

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
  const startR = 32;
  const maxLen = 70;
  const curR = startR + maxLen * pct;
  const halfAngleStart = 0.08;
  const halfAngleEnd = 0.08 + 0.08 * pct;

  ctx.save();
  // Faint background max-power track outline
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(angle - halfAngleStart) * startR, cy + Math.sin(angle - halfAngleStart) * startR);
  ctx.lineTo(cx + Math.cos(angle - 0.16) * (startR + maxLen), cy + Math.sin(angle - 0.16) * (startR + maxLen));
  ctx.arc(cx, cy, startR + maxLen, angle - 0.16, angle + 0.16);
  ctx.lineTo(cx + Math.cos(angle + halfAngleStart) * startR, cy + Math.sin(angle + halfAngleStart) * startR);
  ctx.closePath();
  ctx.fillStyle = '#12112380';
  ctx.fill();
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
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = '#ffffffb3';
  ctx.lineWidth = 1.4;
  for (const portion of [0.25, 0.5, 0.75, 1]) {
    const r = startR + portion * maxLen;
    const h = r * (0.08 + 0.08 * portion);
    ctx.beginPath();
    ctx.moveTo(r - 1, -h + 1);
    ctx.lineTo(r - 1, -h + 4);
    ctx.moveTo(r - 1, h - 1);
    ctx.lineTo(r - 1, h - 4);
    ctx.stroke();
  }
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
