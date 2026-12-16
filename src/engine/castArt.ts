import type { DamageElement, VisualEffect } from '../types/match';

type Brush = CanvasRenderingContext2D;
const TAU = 2 * Math.PI;

// Pure presentation. Particles orbit inward while held, then spread on release.
export function castSeal(g: Brush, x: number, y: number, tint: string, t: number, power: number, release = 0) {
  const r = (6 + power * 8) * (1 + release * 1.35);
  g.save();
  g.translate(x, y);
  g.globalAlpha = 1 - release;
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.75);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.24, tint);
  glow.addColorStop(0.57, tint + '66');
  glow.addColorStop(1, tint + '00');
  g.fillStyle = glow;
  g.fillRect(-2 * r, -2 * r, 4 * r, 4 * r);
  g.rotate(t * 2.6 + release);
  g.strokeStyle = '#2714319e';
  g.lineWidth = 2.4;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.stroke();
  g.strokeStyle = tint;
  g.lineWidth = 1.4;
  g.stroke();
  for (let i = 0; i < 6; i++) {
    g.rotate(TAU / 6);
    g.strokeStyle = '#fffddc';
    g.beginPath();
    g.arc(0, 0, r * 0.76, 0.15, 0.82);
    g.stroke();
    const d = r * (1.13 + ((i * 0.618 + t * 1.2) % 1) * 0.5);
    g.fillStyle = i % 2 ? tint : '#fffde0';
    g.beginPath();
    g.moveTo(d - 2, 0);
    g.lineTo(d, -1.6);
    g.lineTo(d + 3 + power * 2, 0);
    g.lineTo(d, 1.6);
    g.fill();
  }
  g.restore();
}

export function releaseEffect(x: number, y: number, tint: string, power: number, tick: number): VisualEffect {
  return { kind: 'release', x, y, color: tint, radius: Math.max(0, Math.min(1, power / 100)), seed: tick, life: 13, maxLife: 13 };
}

// Opaque, ink-edged silhouettes keep hits visible against a bright sky as well as at night.
export function impactArt(g: Brush, fx: VisualEffect, element: DamageElement) {
  const fade = fx.life / fx.maxLife;
  const t = 1 - fade;
  const r = fx.radius * (0.22 + (1 - fade * fade) * 0.65);
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.translate(fx.x, fx.y);
  g.rotate(fx.seed * 0.36);
  g.globalAlpha = Math.min(1, fade * 1.55);
  if (element === 'flame') {
    for (let i = 0; i < 9; i++) {
      g.rotate(TAU / 9);
      const d = r * (0.68 + 0.16 * Math.sin(i * 81 + fx.seed));
      const puff = r * (0.22 + 0.35 * fade);
      for (const [scale, color] of [[1, '#8d2627'], [0.86, '#fa5017'], [0.58, '#ffb329']] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(d - (1 - scale) * puff, 0, puff * scale, 0, TAU);
        g.fill();
      }
    }
  } else if (element === 'frost' || element === 'stone' || element === 'nature' || element === 'blood') {
    for (let i = 0; i < 11; i++) {
      g.rotate(TAU / 11);
      const tip = r * (0.87 + Math.sin(fx.seed + i * 23) * 0.33);
      const w = r * (element === 'stone' ? 0.21 : 0.11);
      g.fillStyle = fx.color;
      g.strokeStyle = element === 'frost' ? '#2468a5' : '#311d32';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(r * t * 0.7, 0);
      g.lineTo(r * 0.54, -w);
      g.lineTo(tip, 0);
      g.lineTo(r * 0.62, w);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = fx.secondaryColor ?? '#fff';
      g.beginPath();
      g.moveTo(r * 0.54, -w * 0.85);
      g.lineTo(tip, 0);
      g.lineTo(r * 0.45, 0);
      g.fill();
    }
  } else if (element === 'arcane' || element === 'death' || element === 'light') {
    g.rotate(t * 0.6);
    g.strokeStyle = fx.color;
    g.lineWidth = 1.3 + 1.8 * fade;
    for (let i = 0; i < 8; i++) {
      g.rotate(TAU / 8);
      g.beginPath();
      g.moveTo(r * 0.73, 0);
      g.lineTo(r * 0.89, -r * 0.075);
      g.lineTo(r * 1.13, 0);
      g.lineTo(r * 0.89, r * 0.075);
      g.closePath();
      g.stroke();
    }
  }
  g.restore();
}

export function portalArt(g: Brush, fx: VisualEffect) {
  const t = 1 - fx.life / fx.maxLife;
  const open = Math.sin((0.04 + t * 0.96) * Math.PI);
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = Math.min(1, open * 2);
  g.translate(fx.x, fx.y - 7);
  g.scale(0.55 * open, 0.95);
  const r = Math.max(1, fx.radius * 0.86);
  const fill = g.createRadialGradient(0, 0, 0, 0, 0, r);
  fill.addColorStop(0, '#211545a0');
  fill.addColorStop(0.68, '#5a3ad3c0');
  fill.addColorStop(0.9, fx.color);
  fill.addColorStop(1, '#fff');
  g.fillStyle = fill;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  for (let i = 0; i < 3; i++) {
    const a = t * 5 + i * TAU / 3;
    g.strokeStyle = fx.secondaryColor ?? '#d4fbff';
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(0, 0, r * 1.13, a, a + 1.5);
    g.stroke();
  }
  g.restore();
}
