import type { MapStyleId } from '../types/match';
import { mulberry32, randRange } from './prng';
import {
  MAP_PALETTES,
  generateMapGeometry,
  getMapBaseDimensions,
  type MapLandmark,
  type MapPalette,
  type MapPoint,
} from './mapGenerators';

export { MAP_PALETTES };

export class TerrainEngine {
  readonly width: number;
  readonly height: number;
  readonly mapStyle: MapStyleId;
  readonly palette: MapPalette;
  readonly canvas: HTMLCanvasElement | null;
  readonly ctx: CanvasRenderingContext2D | null;
  readonly sceneryCanvas: HTMLCanvasElement | null;
  readonly sceneryCtx: CanvasRenderingContext2D | null;
  readonly solidMask: Uint8Array;
  initialWaterY: number;

  constructor(
    mapStyle: MapStyleId,
    seed: number,
    widthPct = 100,
    heightPct = 100
  ) {
    this.mapStyle = mapStyle;
    this.palette = MAP_PALETTES[mapStyle] ?? MAP_PALETTES['grassy-hills'];
    const dims = getMapBaseDimensions(mapStyle, widthPct, heightPct);
    this.width = dims.width;
    this.height = dims.height;
    this.initialWaterY = this.height - 54;

    let canvas: HTMLCanvasElement | null = null;
    let context: CanvasRenderingContext2D | null = null;
    let sceneryCanvas: HTMLCanvasElement | null = null;
    let sceneryCtx: CanvasRenderingContext2D | null = null;
    if (typeof document !== 'undefined') {
      canvas = document.createElement('canvas');
      canvas.width = this.width;
      canvas.height = this.height;
      context = canvas.getContext('2d', { willReadFrequently: true });
      if (context) {
        sceneryCanvas = document.createElement('canvas');
        sceneryCanvas.width = this.width;
        sceneryCanvas.height = this.height;
        sceneryCtx = sceneryCanvas.getContext('2d');
      }
    }
    this.canvas = context ? canvas : null;
    this.ctx = context;
    this.sceneryCanvas = sceneryCtx ? sceneryCanvas : null;
    this.sceneryCtx = sceneryCtx;
    this.solidMask = new Uint8Array(this.width * this.height);

    this.generate(seed);
  }

  private fillPolygonMask(pts: MapPoint[], value: 0 | 1): void {
    if (pts.length < 3) return;
    const { width, height, solidMask } = this;
    let minY = height;
    let maxY = 0;
    for (const pt of pts) {
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    minY = Math.max(0, Math.floor(minY));
    maxY = Math.min(height - 1, Math.ceil(maxY));

    const nodeX: number[] = [];
    for (let y = minY; y <= maxY; y++) {
      nodeX.length = 0;
      let j = pts.length - 1;
      for (let i = 0; i < pts.length; i++) {
        const pi = pts[i];
        const pj = pts[j];
        if ((pi.y < y && pj.y >= y) || (pj.y < y && pi.y >= y)) {
          nodeX.push(pi.x + ((y - pi.y) / (pj.y - pi.y)) * (pj.x - pi.x));
        }
        j = i;
      }
      nodeX.sort((a, b) => a - b);
      for (let k = 0; k < nodeX.length - 1; k += 2) {
        const xStart = Math.max(0, Math.ceil(nodeX[k]));
        const xEnd = Math.min(width - 1, Math.floor(nodeX[k + 1]));
        for (let x = xStart; x <= xEnd; x++) {
          solidMask[y * width + x] = value;
        }
      }
    }
  }

  private fillEllipseMask(cx: number, cy: number, rx: number, ry: number, value: 0 | 1): void {
    const { width, height, solidMask } = this;
    const minX = Math.max(0, Math.floor(cx - rx));
    const maxX = Math.min(width - 1, Math.ceil(cx + rx));
    const minY = Math.max(0, Math.floor(cy - ry));
    const maxY = Math.min(height - 1, Math.ceil(cy + ry));
    const invRx2 = 1 / Math.max(1, rx * rx);
    const invRy2 = 1 / Math.max(1, ry * ry);
    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const dy2 = dy * dy * invRy2;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx * invRx2 + dy2 <= 1) {
          solidMask[y * width + x] = value;
        }
      }
    }
  }

  private fillRectMask(cx: number, cy: number, w: number, h: number, value: 0 | 1): void {
    const { width, height, solidMask } = this;
    const minX = Math.max(0, Math.floor(cx - w / 2));
    const maxX = Math.min(width - 1, Math.ceil(cx + w / 2));
    const minY = Math.max(0, Math.floor(cy - h / 2));
    const maxY = Math.min(height - 1, Math.ceil(cy + h / 2));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        solidMask[y * width + x] = value;
      }
    }
  }

  private createBiomeTexturePattern(vRng: () => number): CanvasPattern | null {
    if (!this.ctx || typeof document === 'undefined') return null;
    const tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;

    const { palette, mapStyle } = this;
    const isCitadel =
      mapStyle === 'dark-fortress' ||
      mapStyle === 'ghostly-halls' ||
      mapStyle === 'sky-castles' ||
      mapStyle === 'wasteland';
    const isCrystal =
      mapStyle === 'arcane-crystals' || mapStyle === 'space-nexus' || mapStyle === 'alien-world';
    const isVolcanic = mapStyle === 'giants-mountains' || mapStyle === 'volcano';
    const isSnow = mapStyle === 'snowy-hills' || mapStyle === 'snowy-peaks';
    const isSand = mapStyle === 'desert-sands' || mapStyle === 'mos-le-harmless' || mapStyle === 'ocean-floor';

    if (isCitadel) {
      // Beveled ashlar stone masonry courses
      tctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      tctx.lineWidth = 1.6;
      for (let y = 0; y < 128; y += 22) {
        tctx.beginPath();
        tctx.moveTo(0, y);
        tctx.lineTo(128, y);
        tctx.stroke();
        // Top highlight bevel inside each brick course
        tctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        tctx.beginPath();
        tctx.moveTo(0, y + 2);
        tctx.lineTo(128, y + 2);
        tctx.stroke();
        tctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
        const shift = ((y / 22) % 2) * 20;
        for (let x = shift; x < 128; x += 42) {
          tctx.beginPath();
          tctx.moveTo(x, y);
          tctx.lineTo(x, y + 22);
          tctx.stroke();
        }
      }
    } else if (isCrystal || isVolcanic) {
      // Angular crystal/magma planes & glowing mineral seams
      for (let i = 0; i < 16; i++) {
        const fx = randRange(vRng, 0, 110);
        const fy = randRange(vRng, 0, 110);
        tctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.16)';
        tctx.beginPath();
        tctx.moveTo(fx, fy);
        tctx.lineTo(fx + 26, fy + 8);
        tctx.lineTo(fx + 14, fy + 26);
        tctx.closePath();
        tctx.fill();
      }
      tctx.strokeStyle = `${palette.crustColor}44`;
      tctx.lineWidth = 1.8;
      for (let i = 0; i < 5; i++) {
        let vx = randRange(vRng, 0, 128);
        let vy = randRange(vRng, 0, 128);
        tctx.beginPath();
        tctx.moveTo(vx, vy);
        for (let s = 0; s < 3; s++) {
          vx += randRange(vRng, -24, 24);
          vy += randRange(vRng, 10, 26);
          tctx.lineTo(vx, vy);
        }
        tctx.stroke();
      }
    } else if (isSnow || isSand) {
      // Wind-carved drifts & stippled sediment grain
      tctx.strokeStyle = isSnow ? 'rgba(186, 230, 253, 0.22)' : 'rgba(0, 0, 0, 0.1)';
      tctx.lineWidth = 2;
      for (let y = 12; y < 128; y += 24) {
        tctx.beginPath();
        tctx.moveTo(0, y);
        tctx.quadraticCurveTo(64, y + (y % 48 === 12 ? 6 : -6), 128, y);
        tctx.stroke();
      }
      for (let i = 0; i < 70; i++) {
        tctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
        tctx.fillRect(randRange(vRng, 0, 126), randRange(vRng, 0, 126), 2, 2);
      }
    } else {
      // Rich earthy geological strata bands + embedded pebbles & organic root speckles
      for (let y = 10; y < 128; y += 26) {
        tctx.fillStyle = y % 52 === 10 ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 235, 200, 0.035)';
        tctx.beginPath();
        tctx.moveTo(0, y);
        tctx.bezierCurveTo(42, y - 5, 86, y + 6, 128, y);
        tctx.lineTo(128, y + 12);
        tctx.bezierCurveTo(86, y + 17, 42, y + 7, 0, y + 12);
        tctx.closePath();
        tctx.fill();
      }
      // Subtle embedded stones & fine soil grain
      for (let i = 0; i < 18; i++) {
        const px = randRange(vRng, 4, 120);
        const py = randRange(vRng, 4, 120);
        const prx = randRange(vRng, 3, 7);
        const pry = randRange(vRng, 2, 4.5);
        const rot = randRange(vRng, -0.5, 0.5);
        tctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        tctx.beginPath();
        tctx.ellipse(px, py, prx, pry, rot, 0, Math.PI * 2);
        tctx.fill();
        tctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
        tctx.beginPath();
        tctx.ellipse(px - 0.8, py - 0.8, prx * 0.6, pry * 0.45, rot, 0, Math.PI * 2);
        tctx.fill();
      }
      for (let i = 0; i < 95; i++) {
        tctx.fillStyle = i % 2 === 0 ? 'rgba(0, 0, 0, 0.14)' : 'rgba(255, 235, 195, 0.06)';
        tctx.fillRect(randRange(vRng, 0, 126), randRange(vRng, 0, 126), 1.8, 1.8);
      }
    }

    return this.ctx.createPattern(tile, 'repeat');
  }

  private drawSceneryLandmarks(landmarks: MapLandmark[]): void {
    const ctx = this.sceneryCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);

    const { palette, mapStyle } = this;
    const scanStart = mapStyle === 'goblin-caves' ? 140 : 12;

    for (const lm of landmarks) {
      const groundY = this.findGroundY(lm.x, scanStart);
      if (groundY === null || groundY >= this.initialWaterY - 12) continue;
      // Verify flat/standing edge isn't an extreme vertical shear
      const leftY = this.findGroundY(Math.max(4, lm.x - 10), scanStart);
      const rightY = this.findGroundY(Math.min(this.width - 5, lm.x + 10), scanStart);
      if (leftY !== null && Math.abs(leftY - groundY) > 18) continue;
      if (rightY !== null && Math.abs(rightY - groundY) > 18) continue;

      const gx = lm.x;
      const gy = groundY + 3; // Embed base slightly into turf line for natural grounding

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (lm.kind === 'crystal') {
        const h = lm.h;
        const glow = ctx.createRadialGradient(gx, gy - h / 2, 1, gx, gy - h / 2, h);
        glow.addColorStop(0, '#c795ff88');
        glow.addColorStop(1, '#c795ff00');
        ctx.fillStyle = glow;
        ctx.fillRect(gx - h, gy - h * 1.5, h * 2, h * 2);
        for (const [offset, scale, tilt] of [[-7, 0.62, -0.45], [9, 0.45, 0.55], [0, 1, 0.12]]) {
          ctx.save();
          ctx.translate(gx + offset, gy);
          ctx.rotate(tilt);
          ctx.scale(scale, scale);
          const cg = ctx.createLinearGradient(0, -h, 0, 0);
          cg.addColorStop(0, '#f7edff');
          cg.addColorStop(0.32, '#b99cff');
          cg.addColorStop(1, '#5822a8');
          ctx.fillStyle = cg;
          ctx.strokeStyle = palette.outlineColor;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-8, 1);
          ctx.lineTo(-7, -h * 0.72);
          ctx.lineTo(1, -h);
          ctx.lineTo(8, -h * 0.65);
          ctx.lineTo(8, 1);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#41219399';
          ctx.beginPath();
          ctx.moveTo(1, -h);
          ctx.lineTo(8, -h * 0.65);
          ctx.lineTo(8, 1);
          ctx.lineTo(-2, 0);
          ctx.lineTo(0, -h * 0.56);
          ctx.fill();
          ctx.fillStyle = '#edffffcb';
          ctx.beginPath();
          ctx.moveTo(-7, -h * 0.72);
          ctx.lineTo(1, -h);
          ctx.lineTo(0, -h * 0.56);
          ctx.fill();
          ctx.restore();
        }
      } else if (lm.kind === 'tombstone') {
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = palette.outlineColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(gx, gy - lm.h + 10, 10, Math.PI, 0);
        ctx.lineTo(gx + 10, gy);
        ctx.lineTo(gx - 10, gy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(gx, gy - lm.h + 7);
        ctx.lineTo(gx, gy - 5);
        ctx.moveTo(gx - 4.5, gy - lm.h + 12);
        ctx.lineTo(gx + 4.5, gy - lm.h + 12);
        ctx.stroke();
      } else if (lm.kind === 'fence') {
        ctx.strokeStyle = palette.outlineColor;
        ctx.fillStyle = '#5c4028';
        ctx.lineWidth = 1.8;
        ctx.fillRect(gx - 16, gy - 14, 32, 4);
        ctx.strokeRect(gx - 16, gy - 14, 32, 4);
        for (const ox of [-12, 0, 12]) {
          ctx.beginPath();
          ctx.moveTo(gx + ox - 3, gy);
          ctx.lineTo(gx + ox - 3, gy - 20);
          ctx.lineTo(gx + ox, gy - 24);
          ctx.lineTo(gx + ox + 3, gy - 20);
          ctx.lineTo(gx + ox + 3, gy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (lm.kind === 'boulder') {
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = palette.outlineColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx - 15, gy);
        ctx.lineTo(gx - 12, gy - 11);
        ctx.lineTo(gx - 2, gy - 15);
        ctx.lineTo(gx + 11, gy - 10);
        ctx.lineTo(gx + 15, gy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.moveTo(gx - 10, gy - 9);
        ctx.lineTo(gx - 2, gy - 13);
        ctx.lineTo(gx + 6, gy - 8);
        ctx.closePath();
        ctx.fill();
      } else if (lm.kind === 'pillar' || lm.kind === 'arch' || lm.kind === 'spire') {
        ctx.fillStyle = palette.fillMain;
        ctx.strokeStyle = palette.outlineColor;
        ctx.lineWidth = 2;
        ctx.fillRect(gx - 8, gy - lm.h, 16, lm.h);
        ctx.strokeRect(gx - 8, gy - lm.h, 16, lm.h);
        ctx.fillStyle = palette.crustColor;
        ctx.fillRect(gx - 11, gy - lm.h - 4, 22, 6);
        ctx.strokeRect(gx - 11, gy - lm.h - 4, 22, 6);
      } else if (lm.kind === 'coral') {
        ctx.strokeStyle = palette.crustColor;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx, gy - lm.h);
        ctx.moveTo(gx, gy - lm.h * 0.45);
        ctx.lineTo(gx - 11, gy - lm.h * 0.8);
        ctx.moveTo(gx, gy - lm.h * 0.62);
        ctx.lineTo(gx + 11, gy - lm.h * 0.92);
        ctx.stroke();
      } else if (lm.kind === 'pine') {
        ctx.fillStyle = '#4a2e16';
        ctx.strokeStyle = palette.outlineColor;
        ctx.lineWidth = 1.8;
        ctx.fillRect(gx - 4, gy - 14, 8, 14);
        ctx.strokeRect(gx - 4, gy - 14, 8, 14);
        for (let tier = 0; tier < 3; tier++) {
          const ty = gy - 12 - tier * 12;
          const tw = 18 - tier * 3.5;
          ctx.fillStyle = tier === 2 ? '#16a34a' : '#15803d';
          ctx.beginPath();
          ctx.moveTo(gx - tw, ty);
          ctx.lineTo(gx, ty - 18);
          ctx.lineTo(gx + tw, ty);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          if (mapStyle === 'snowy-hills' || mapStyle === 'snowy-peaks') {
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.moveTo(gx - tw * 0.45, ty - 10);
            ctx.lineTo(gx, ty - 18);
            ctx.lineTo(gx + tw * 0.45, ty - 10);
            ctx.closePath();
            ctx.fill();
          }
        }
      } else if (lm.kind === 'palm') {
        ctx.strokeStyle = palette.outlineColor;
        ctx.fillStyle = '#784821';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx - 5, gy);
        ctx.quadraticCurveTo(gx + 10, gy - lm.h * 0.5, gx + 4, gy - lm.h);
        ctx.lineTo(gx + 9, gy - lm.h);
        ctx.quadraticCurveTo(gx + 15, gy - lm.h * 0.5, gx + 3, gy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        const topX = gx + 6;
        const topY = gy - lm.h;
        ctx.fillStyle = '#22c55e';
        for (let a = -2; a <= 2; a++) {
          ctx.beginPath();
          ctx.ellipse(topX + a * 9, topY + Math.abs(a) * 4, 13, 4.5, a * 0.42, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (lm.kind === 'tree') {
        const th = Math.max(28, lm.h);
        // Trunk with flared roots & bark shading
        ctx.fillStyle = '#5c3619';
        ctx.strokeStyle = palette.outlineColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx - 8, gy + 1);
        ctx.quadraticCurveTo(gx - 4, gy - th * 0.35, gx - 3.5, gy - th * 0.68);
        ctx.lineTo(gx + 3.5, gy - th * 0.68);
        ctx.quadraticCurveTo(gx + 4, gy - th * 0.35, gx + 8, gy + 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const cy = gy - th * 0.82;
        ctx.fillStyle = '#1b4717';
        ctx.beginPath();
        ctx.arc(gx - 14, cy + 5, 13, 0, Math.PI * 2);
        ctx.arc(gx + 14, cy + 5, 13, 0, Math.PI * 2);
        ctx.arc(gx, cy + 8, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = palette.crustColor;
        ctx.beginPath();
        ctx.arc(gx - 11, cy, 13, 0, Math.PI * 2);
        ctx.arc(gx + 11, cy, 13, 0, Math.PI * 2);
        ctx.arc(gx, cy - 8, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#86efac';
        ctx.globalAlpha = 0.48;
        ctx.beginPath();
        ctx.arc(gx - 4, cy - 11, 8, 0, Math.PI * 2);
        ctx.arc(gx + 7, cy - 5, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }
  }

  private generate(seed: number): void {
    const rng = mulberry32(seed + this.mapStyle.length * 7919);
    const { ctx, width, height, palette } = this;

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
    }

    const { polys, blobs, rects, carves, landmarks } = generateMapGeometry(
      this.mapStyle,
      width,
      height,
      rng
    );

    if (ctx) {
      const vRng = mulberry32((seed ^ 0x7f4a7c15) >>> 0);

      // 1. Main sculpted polygon, ellipse & architectural rect silhouettes filled cleanly (exact mask alignment)
      const bodyGrad = ctx.createLinearGradient(0, height * 0.14, 0, height);
      bodyGrad.addColorStop(0, palette.fillMain);
      bodyGrad.addColorStop(1, palette.fillDark);
      ctx.fillStyle = bodyGrad;

      for (const poly of polys) {
        if (poly.length < 3) continue;
        ctx.beginPath();
        ctx.moveTo(poly[0].x, poly[0].y);
        for (let i = 1; i < poly.length; i++) {
          ctx.lineTo(poly[i].x, poly[i].y);
        }
        ctx.closePath();
        ctx.fill();
      }
      for (const b of blobs) {
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const r of rects) {
        ctx.fillRect(Math.round(r.x - r.w / 2), Math.round(r.y - r.h / 2), Math.round(r.w), Math.round(r.h));
      }

      // 2. Tile rich procedural biome shader texture strictly inside solid terrain pixels
      const pattern = this.createBiomeTexturePattern(vRng);
      if (pattern) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    } else {
      // Headless exact rasterization matching polygon, ellipse, and rect bodies
      this.solidMask.fill(0);
      for (const poly of polys) {
        this.fillPolygonMask(poly, 1);
      }
      for (const b of blobs) {
        this.fillEllipseMask(b.x, b.y, b.rx, b.ry, 1);
      }
      for (const r of rects) {
        this.fillRectMask(r.x, r.y, r.w, r.h, 1);
      }
    }

    // 3. Carve scenic hollows/caves
    if (carves.length > 0) {
      if (ctx) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
      }
      for (const c of carves) {
        if (ctx) {
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          this.fillEllipseMask(c.x, c.y, c.rx, c.ry, 0);
        }
      }
      if (ctx) {
        ctx.restore();
      }
    }

    // 4. Sync solidMask from alpha channel, paint sculpted 3D surface crust, and snap scenery props to exact ground!
    if (ctx) {
      this.syncMaskAndPaintCrust();
      this.drawSceneryLandmarks(landmarks);
    }
  }

  private syncMaskAndPaintCrust(): void {
    const { width, height, ctx, solidMask, palette } = this;
    if (!ctx) return;
    const img = ctx.getImageData(0, 0, width, height);
    const data = img.data;

    for (let i = 0; i < width * height; i++) {
      solidMask[i] = data[i * 4 + 3] > 80 ? 1 : 0;
    }

    // Paint sculpted 3D-shaded top crust & dark overhang rim on exposed terrain surfaces
    const crustRgb = hexToRgb(palette.crustColor);
    const outlineRgb = hexToRgb(palette.outlineColor);
    const hiR = Math.min(255, crustRgb.r + 38);
    const hiG = Math.min(255, crustRgb.g + 38);
    const hiB = Math.min(255, crustRgb.b + 38);
    const shR = Math.max(0, Math.round(crustRgb.r * 0.62));
    const shG = Math.max(0, Math.round(crustRgb.g * 0.62));
    const shB = Math.max(0, Math.round(crustRgb.b * 0.62));

    for (let x = 0; x < width; x++) {
      const waveDepth = 10 + Math.round(Math.sin(x * 0.14) * 3 + Math.cos(x * 0.31) * 1.5);
      for (let y = 1; y < height - 10; y++) {
        const idx = y * width + x;
        if (solidMask[idx] === 1 && solidMask[(y - 1) * width + x] === 0) {
          // 2px crisp dark ink outline
          for (let d = 0; d < 2 && y + d < height; d++) {
            const p = ((y + d) * width + x) * 4;
            data[p] = outlineRgb.r;
            data[p + 1] = outlineRgb.g;
            data[p + 2] = outlineRgb.b;
          }
          // 2px sunlit crust rim highlight
          for (let d = 2; d < 4 && y + d < height; d++) {
            if (solidMask[(y + d) * width + x] === 1) {
              const p = ((y + d) * width + x) * 4;
              data[p] = hiR;
              data[p + 1] = hiG;
              data[p + 2] = hiB;
            }
          }
          // Vibrant mid crust
          for (let d = 4; d < waveDepth && y + d < height; d++) {
            if (solidMask[(y + d) * width + x] === 1) {
              const p = ((y + d) * width + x) * 4;
              data[p] = crustRgb.r;
              data[p + 1] = crustRgb.g;
              data[p + 2] = crustRgb.b;
            }
          }
          // 2px shadowed lip underneath crust
          for (let d = waveDepth; d < waveDepth + 2 && y + d < height; d++) {
            if (solidMask[(y + d) * width + x] === 1) {
              const p = ((y + d) * width + x) * 4;
              data[p] = shR;
              data[p + 1] = shG;
              data[p + 2] = shB;
            }
          }
        } else if (solidMask[idx] === 1 && solidMask[(y + 1) * width + x] === 0) {
          // Overhang underside dark shadow + ink border
          for (let d = 0; d < 3 && y - d >= 0; d++) {
            if (solidMask[(y - d) * width + x] === 1) {
              const p = ((y - d) * width + x) * 4;
              data[p] = outlineRgb.r;
              data[p + 1] = outlineRgb.g;
              data[p + 2] = outlineRgb.b;
            }
          }
        }
      }
    }

    ctx.putImageData(img, 0, 0);

    // Organic grass tufts / wildflower specks or snowdrift highlights along exposed surface (visual-only)
    const isLushMap =
      this.mapStyle === 'grassy-hills' ||
      this.mapStyle === 'elven-isles' ||
      this.mapStyle === 'mos-le-harmless' ||
      this.mapStyle === 'murky-swamp';
    const isSnowMap = this.mapStyle === 'snowy-hills' || this.mapStyle === 'sky-castles';

    if (isLushMap || isSnowMap) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      for (let x = 10; x < width - 10; x += 14) {
        const gy = this.findGroundY(x, 0);
        if (gy === null || gy >= height - 20) continue;
        if (isLushMap) {
          ctx.fillStyle = `rgb(${hiR}, ${hiG}, ${hiB})`;
          ctx.fillRect(x - 1, gy + 2, 2, 4);
          if (x % 42 === 0) {
            ctx.fillStyle = x % 84 === 0 ? '#fde047' : '#ffffff';
            ctx.fillRect(x, gy + 3, 2, 2);
          }
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.fillRect(x - 2, gy + 2, 5, 2);
        }
      }
      ctx.restore();
    }
  }

  isSolid(x: number, y: number): boolean {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return false;
    return this.solidMask[iy * this.width + ix] === 1;
  }

  /** Restores the destructible terrain mask (used by Cogs' Redo spell). */
  restoreSolidMask(mask: Uint8Array): void {
    const len = Math.min(this.solidMask.length, mask.length);
    for (let i = 0; i < len; i++) {
      this.solidMask[i] = mask[i];
    }
    if (this.ctx) {
      const img = this.ctx.getImageData(0, 0, this.width, this.height);
      const data = img.data;
      const fillRgb = hexToRgb(this.palette.fillMain);
      for (let i = 0; i < len; i++) {
        const p = i * 4;
        if (this.solidMask[i] === 1) {
          if (data[p + 3] <= 80) {
            data[p] = fillRgb.r;
            data[p + 1] = fillRgb.g;
            data[p + 2] = fillRgb.b;
            data[p + 3] = 255;
          }
        } else {
          data[p + 3] = 0;
        }
      }
      this.ctx.putImageData(img, 0, 0);
    }
  }

  findGroundY(x: number, startY = 0): number | null {
    const ix = Math.max(0, Math.min(this.width - 1, Math.floor(x)));
    const sy = Math.max(0, Math.floor(startY));
    for (let y = sy; y < this.height; y++) {
      if (this.solidMask[y * this.width + ix] === 1) {
        return y;
      }
    }
    return null;
  }

  carveCircle(cx: number, cy: number, radius: number): void {
    const r = Math.max(4, radius);
    const { ctx, width, height, solidMask, palette } = this;

    if (ctx) {
      ctx.save();
      // Multi-stage scorch gradient + crisp dark ink outline border on remaining terrain
      ctx.globalCompositeOperation = 'source-atop';
      ctx.strokeStyle = `${palette.scorchColor}88`;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = palette.scorchColor;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = palette.outlineColor;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 1, 0, Math.PI * 2);
      ctx.stroke();

      // Carve crater out of terrain and background scenery props
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (this.sceneryCtx) {
        this.sceneryCtx.save();
        this.sceneryCtx.globalCompositeOperation = 'destination-out';
        this.sceneryCtx.fillStyle = '#000';
        this.sceneryCtx.beginPath();
        this.sceneryCtx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
        this.sceneryCtx.fill();
        this.sceneryCtx.restore();
      }
    }

    // Update solidMask bounding box cleanly
    const minX = Math.max(0, Math.floor(cx - r - 1));
    const maxX = Math.min(width - 1, Math.ceil(cx + r + 1));
    const minY = Math.max(0, Math.floor(cy - r - 1));
    const maxY = Math.min(height - 1, Math.ceil(cy + r + 1));
    const r2 = r * r;

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          solidMask[y * width + x] = 0;
        }
      }
    }
  }

  carveFissure(cx: number, halfWidth = 22): void {
    const { ctx, width, height, solidMask } = this;
    const x0 = Math.max(0, Math.floor(cx - halfWidth));
    const x1 = Math.min(width - 1, Math.ceil(cx + halfWidth));

    if (ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillRect(x0, 0, x1 - x0, height);
      ctx.restore();
      if (this.sceneryCtx) {
        this.sceneryCtx.save();
        this.sceneryCtx.globalCompositeOperation = 'destination-out';
        this.sceneryCtx.fillRect(x0, 0, x1 - x0, height);
        this.sceneryCtx.restore();
      }
    }

    for (let y = 0; y < height; y++) {
      for (let x = x0; x <= x1; x++) {
        solidMask[y * width + x] = 0;
      }
    }
  }

  addTerrainCircle(cx: number, cy: number, radius: number, fillColor: string): void {
    const r = Math.max(4, radius);
    const { ctx, width, height, solidMask, palette } = this;

    if (ctx) {
      ctx.save();
      ctx.fillStyle = palette.outlineColor;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const minX = Math.max(0, Math.floor(cx - r - 2));
    const maxX = Math.min(width - 1, Math.ceil(cx + r + 2));
    const minY = Math.max(0, Math.floor(cy - r - 2));
    const maxY = Math.min(height - 1, Math.ceil(cy + r + 2));
    const r2 = (r + 1) * (r + 1);

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          solidMask[y * width + x] = 1;
        }
      }
    }
  }

  addTerrainRect(cx: number, cy: number, w: number, h: number, fillColor: string): void {
    const { ctx, width, height, solidMask, palette } = this;
    const x0 = Math.round(cx - w / 2);
    const y0 = Math.round(cy - h / 2);

    if (ctx) {
      ctx.save();
      ctx.fillStyle = palette.outlineColor;
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
      ctx.fillStyle = fillColor;
      ctx.fillRect(x0, y0, w, h);
      ctx.restore();
    }

    const minX = Math.max(0, x0 - 2);
    const maxX = Math.min(width - 1, x0 + w + 1);
    const minY = Math.max(0, y0 - 2);
    const maxY = Math.min(height - 1, y0 + h + 1);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        solidMask[y * width + x] = 1;
      }
    }
  }

  findSafeSpawnPoints(count: number, seed: number): Array<{ x: number; y: number }> {
    const rng = mulberry32(seed + 991);
    const spawns: Array<{ x: number; y: number }> = [];
    const margin = Math.round(this.width * 0.08);
    const usableW = this.width - margin * 2;

    for (let i = 0; i < count; i++) {
      const slotCenterX = margin + ((i + 0.5) / count) * usableW;
      let bestX = slotCenterX;
      let bestY = this.height * 0.35;
      let found = false;

      // Search around slotCenterX for solid ground safely above liquid
      // On Goblin Caves, scan inside the cavern below the ceiling (y >= 165)
      const scanStartY = this.mapStyle === 'goblin-caves' ? 165 : 40;
      for (let attempt = 0; attempt < 26; attempt++) {
        const offset = attempt === 0 ? 0 : randRange(rng, -110, 110);
        const testX = Math.max(margin, Math.min(this.width - margin, slotCenterX + offset));
        const groundY = this.findGroundY(testX, scanStartY);
        if (groundY !== null && groundY < this.initialWaterY - 26) {
          bestX = testX;
          bestY = groundY - 16;
          found = true;
          break;
        }
      }

      if (!found) {
        // Guarantee a small stone perch if procedural island had a gap
        this.addTerrainRect(bestX, this.height * 0.54, 72, 18, this.palette.fillMain);
        bestY = this.height * 0.54 - 24;
      }

      spawns.push({ x: bestX, y: bestY });
    }

    return spawns;
  }

  renderPreview(targetCanvas: HTMLCanvasElement): void {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const pw = targetCanvas.width;
    const ph = targetCanvas.height;

    const grad = ctx.createLinearGradient(0, 0, 0, ph);
    grad.addColorStop(0, this.palette.skyTop);
    grad.addColorStop(1, this.palette.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, pw, ph);

    if (this.canvas) {
      ctx.drawImage(this.canvas, 0, 0, pw, ph);
    }

    const waterRatio = this.initialWaterY / this.height;
    const waterTop = Math.round(waterRatio * ph);
    ctx.fillStyle = this.palette.liquidTop;
    ctx.globalAlpha = 0.78;
    ctx.fillRect(0, waterTop, pw, ph - waterTop);
    ctx.globalAlpha = 1;
  }
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}
