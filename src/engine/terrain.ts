import type { MapStyleId } from '../types/match';
import { mulberry32, randRange } from './prng';
import {
  MAP_PALETTES,
  generateMapGeometry,
  getMapBaseDimensions,
  type MapPalette,
} from './mapGenerators';

export { MAP_PALETTES };

export class TerrainEngine {
  readonly width: number;
  readonly height: number;
  readonly mapStyle: MapStyleId;
  readonly palette: MapPalette;
  readonly canvas: HTMLCanvasElement | null;
  readonly ctx: CanvasRenderingContext2D | null;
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
    if (typeof document !== 'undefined') {
      canvas = document.createElement('canvas');
      canvas.width = this.width;
      canvas.height = this.height;
      context = canvas.getContext('2d', { willReadFrequently: true });
    }
    this.canvas = context ? canvas : null;
    this.ctx = context;
    this.solidMask = new Uint8Array(this.width * this.height);

    this.generate(seed);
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

  private generate(seed: number): void {
    const rng = mulberry32(seed + this.mapStyle.length * 7919);
    const { ctx, width, height, palette } = this;

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
    }

    const { blobs, rects, carves, landmarks } = generateMapGeometry(
      this.mapStyle,
      width,
      height,
      rng
    );

    if (ctx) {
      const vRng = mulberry32((seed ^ 0x7f4a7c15) >>> 0);

      // 1. Dark outer outline silhouette
      ctx.fillStyle = palette.outlineColor;
      for (const b of blobs) {
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.rx + 4, b.ry + 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const r of rects) {
        ctx.fillRect(r.x - r.w / 2 - 4, r.y - r.h / 2 - 4, r.w + 8, r.h + 8);
      }

      // 2. Main stone/earth body with vertical sunlit-to-bedrock gradient
      const bodyGrad = ctx.createLinearGradient(0, height * 0.15, 0, height);
      bodyGrad.addColorStop(0, palette.fillMain);
      bodyGrad.addColorStop(1, palette.fillDark);
      ctx.fillStyle = bodyGrad;
      for (const b of blobs) {
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const r of rects) {
        ctx.fillRect(r.x - r.w / 2, r.y - r.h / 2, r.w, r.h);
      }

      // 2b. Hand-crafted destructible landmarks (trees, crystals, tombstones, pillars, coral, spires)
      for (const lm of landmarks) {
        ctx.save();
        if (lm.kind === 'crystal') {
          const cg = ctx.createLinearGradient(lm.x - 10, lm.y - lm.h, lm.x + 10, lm.y + 8);
          cg.addColorStop(0, '#f5d0fe');
          cg.addColorStop(0.5, palette.crustColor);
          cg.addColorStop(1, palette.fillDark);
          ctx.fillStyle = cg;
          ctx.strokeStyle = palette.outlineColor;
          ctx.lineWidth = 2;
          // Center tall crystal + flanking shards
          ctx.beginPath();
          ctx.moveTo(lm.x - 11, lm.y + 8);
          ctx.lineTo(lm.x - 6, lm.y - lm.h * 0.65);
          ctx.lineTo(lm.x, lm.y - lm.h);
          ctx.lineTo(lm.x + 7, lm.y - lm.h * 0.6);
          ctx.lineTo(lm.x + 11, lm.y + 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Specular ridge
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(lm.x, lm.y - lm.h + 2);
          ctx.lineTo(lm.x - 2, lm.y + 4);
          ctx.stroke();
        } else if (lm.kind === 'tombstone') {
          ctx.fillStyle = palette.fillMain;
          ctx.strokeStyle = palette.outlineColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(lm.x, lm.y - lm.h + 9, 9, Math.PI, 0);
          ctx.lineTo(lm.x + 9, lm.y + 6);
          ctx.lineTo(lm.x - 9, lm.y + 6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = palette.fillDark;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(lm.x, lm.y - lm.h + 6);
          ctx.lineTo(lm.x, lm.y - 4);
          ctx.moveTo(lm.x - 4, lm.y - lm.h + 11);
          ctx.lineTo(lm.x + 4, lm.y - lm.h + 11);
          ctx.stroke();
        } else if (lm.kind === 'pillar' || lm.kind === 'arch' || lm.kind === 'spire') {
          ctx.fillStyle = palette.fillMain;
          ctx.strokeStyle = palette.outlineColor;
          ctx.lineWidth = 2;
          ctx.fillRect(lm.x - 8, lm.y - lm.h, 16, lm.h + 6);
          ctx.strokeRect(lm.x - 8, lm.y - lm.h, 16, lm.h + 6);
          ctx.fillStyle = palette.crustColor;
          ctx.fillRect(lm.x - 11, lm.y - lm.h - 4, 22, 6);
          ctx.strokeRect(lm.x - 11, lm.y - lm.h - 4, 22, 6);
        } else if (lm.kind === 'coral') {
          ctx.strokeStyle = palette.crustColor;
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(lm.x, lm.y + 6);
          ctx.lineTo(lm.x, lm.y - lm.h);
          ctx.moveTo(lm.x, lm.y - lm.h * 0.45);
          ctx.lineTo(lm.x - 10, lm.y - lm.h * 0.8);
          ctx.moveTo(lm.x, lm.y - lm.h * 0.6);
          ctx.lineTo(lm.x + 10, lm.y - lm.h * 0.9);
          ctx.stroke();
        } else if (lm.kind === 'tree') {
          // Illustrated cartoon-fantasy oak/deciduous tree with flared root trunk & 3-tone canopy
          const tw = 6;
          const th = Math.max(24, lm.h * 0.92);
          ctx.fillStyle = '#5a361a';
          ctx.strokeStyle = palette.outlineColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(lm.x - tw * 1.15, lm.y + 8);
          ctx.quadraticCurveTo(lm.x - tw * 0.5, lm.y - th * 0.3, lm.x - tw * 0.45, lm.y - th * 0.66);
          ctx.lineTo(lm.x + tw * 0.45, lm.y - th * 0.66);
          ctx.quadraticCurveTo(lm.x + tw * 0.5, lm.y - th * 0.3, lm.x + tw * 1.15, lm.y + 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Warm bark highlight strip
          ctx.strokeStyle = '#85532c';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(lm.x - 1.5, lm.y + 4);
          ctx.lineTo(lm.x - 1, lm.y - th * 0.58);
          ctx.stroke();

          // Underside canopy shadow puffs
          const cy = lm.y - th * 0.78;
          ctx.fillStyle = '#1f4d1a';
          ctx.strokeStyle = palette.outlineColor;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(lm.x - 13, cy + 5, 13, 0, Math.PI * 2);
          ctx.arc(lm.x + 13, cy + 5, 13, 0, Math.PI * 2);
          ctx.arc(lm.x, cy + 8, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Mid foliage canopy body
          ctx.fillStyle = palette.crustColor;
          ctx.beginPath();
          ctx.arc(lm.x - 11, cy, 13, 0, Math.PI * 2);
          ctx.arc(lm.x + 11, cy, 13, 0, Math.PI * 2);
          ctx.arc(lm.x, cy - 8, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Sunlit crown highlights
          ctx.fillStyle = '#86efac';
          ctx.globalAlpha = 0.5;
          ctx.beginPath();
          ctx.arc(lm.x - 4, cy - 11, 8, 0, Math.PI * 2);
          ctx.arc(lm.x + 7, cy - 5, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      // 3. Textured geological strata, masonry courses, veins & cobble pockets clipped inside terrain
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 420; i++) {
        const sx = randRange(rng, 0, width);
        const sy = randRange(rng, height * 0.08, height);
        const sr = randRange(rng, 5, 19);
        const rot = randRange(rng, 0, Math.PI);
        // Subtle translucent earth mottling (instead of harsh dark polka dots)
        ctx.fillStyle = i % 3 === 0 ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 245, 225, 0.045)';
        ctx.beginPath();
        ctx.ellipse(sx, sy, sr * 1.1, sr * 0.48, rot, 0, Math.PI * 2);
        ctx.fill();
      }

      const isCitadel =
        this.mapStyle === 'dark-fortress' ||
        this.mapStyle === 'ghostly-halls' ||
        this.mapStyle === 'sky-castles';
      const isEnergyVein =
        this.mapStyle === 'arcane-crystals' ||
        this.mapStyle === 'space-nexus' ||
        this.mapStyle === 'alien-world' ||
        this.mapStyle === 'giants-mountains' ||
        this.mapStyle === 'volcano';

      if (isCitadel) {
        // Architectural stone brick courses
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
        ctx.lineWidth = 1.4;
        for (let y = 24; y < height; y += 22) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
          const rowShift = ((y / 22) % 2) * 20;
          for (let x = rowShift; x < width; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + 22);
            ctx.stroke();
          }
        }
      } else if (isEnergyVein) {
        // Glowing crystal/magma fissures
        ctx.strokeStyle = `${palette.crustColor}55`;
        ctx.lineWidth = 2.2;
        for (let i = 0; i < 34; i++) {
          let vx = randRange(vRng, 0, width);
          let vy = randRange(vRng, height * 0.15, height);
          ctx.beginPath();
          ctx.moveTo(vx, vy);
          for (let seg = 0; seg < 4; seg++) {
            vx += randRange(vRng, -42, 42);
            vy += randRange(vRng, 12, 34);
            ctx.lineTo(vx, vy);
          }
          ctx.stroke();
        }
      } else {
        // Organic horizontal earth strata & pebble speckles
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.lineWidth = 2;
        for (let y = 80; y < height; y += 28) {
          ctx.beginPath();
          for (let x = 0; x <= width; x += 48) {
            const wy = y + Math.sin(x * 0.015 + y * 0.04) * 7;
            if (x === 0) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
          }
          ctx.stroke();
        }
        for (let i = 0; i < 240; i++) {
          const px = randRange(vRng, 0, width);
          const py = randRange(vRng, height * 0.1, height);
          const pr = randRange(vRng, 1.5, 4.5);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.08)';
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    } else {
      // Headless rasterization matching the outline silhouette + deterministic rng advance
      this.solidMask.fill(0);
      for (const b of blobs) {
        this.fillEllipseMask(b.x, b.y, b.rx + 4, b.ry + 4, 1);
      }
      for (const r of rects) {
        this.fillRectMask(r.x, r.y, r.w + 8, r.h + 8, 1);
      }
      for (let i = 0; i < 420; i++) {
        randRange(rng, 0, width);
        randRange(rng, height * 0.08, height);
        randRange(rng, 5, 19);
        randRange(rng, 0, Math.PI);
      }
    }

    // 4. Carve optional scenic hollows/caves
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

    // 5. Sync solidMask from alpha channel and paint surface crust along top-facing edges
    if (ctx) {
      this.syncMaskAndPaintCrust();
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
      const waveDepth = 7 + Math.round(Math.sin(x * 0.16) * 2 + Math.cos(x * 0.37) * 1);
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

      // Carve crater out
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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
