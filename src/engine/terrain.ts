import type { MapStyleId } from '../types/match';
import { mulberry32, randRange } from './prng';

interface MapPalette {
  skyTop: string;
  skyBottom: string;
  fillMain: string;
  fillDark: string;
  crustColor: string;
  outlineColor: string;
  liquidTop: string;
  liquidDeep: string;
  scorchColor: string;
}

export const MAP_PALETTES: Record<MapStyleId, MapPalette> = {
  'grassy-hills': {
    skyTop: '#19263b',
    skyBottom: '#39526c',
    fillMain: '#695730',
    fillDark: '#4d3e21',
    crustColor: '#569632',
    outlineColor: '#1a1d11',
    liquidTop: '#1d75c4',
    liquidDeep: '#0a3361',
    scorchColor: '#2c2212',
  },
  'arcane-crystals': {
    skyTop: '#120822',
    skyBottom: '#2d134d',
    fillMain: '#474252',
    fillDark: '#2e2a38',
    crustColor: '#9333ea',
    outlineColor: '#120a1f',
    liquidTop: '#7e22ce',
    liquidDeep: '#3b0764',
    scorchColor: '#1a1124',
  },
  graveyard: {
    skyTop: '#121721',
    skyBottom: '#2a3342',
    fillMain: '#4d535e',
    fillDark: '#31363f',
    crustColor: '#576850',
    outlineColor: '#0e1117',
    liquidTop: '#365e3a',
    liquidDeep: '#182b1a',
    scorchColor: '#1e2126',
  },
  'sky-castles': {
    skyTop: '#1b3154',
    skyBottom: '#4e79a8',
    fillMain: '#7d7a8c',
    fillDark: '#575463',
    crustColor: '#e2e8f0',
    outlineColor: '#1b2030',
    liquidTop: '#2589d8',
    liquidDeep: '#0d3f73',
    scorchColor: '#363542',
  },
  volcano: {
    skyTop: '#1f0b0b',
    skyBottom: '#571b13',
    fillMain: '#42312e',
    fillDark: '#291d1b',
    crustColor: '#b91c1c',
    outlineColor: '#140908',
    liquidTop: '#f97316',
    liquidDeep: '#991b1b',
    scorchColor: '#140c0b',
  },
  'mos-le-harmless': {
    skyTop: '#112a38',
    skyBottom: '#2b6778',
    fillMain: '#7d6840',
    fillDark: '#59482a',
    crustColor: '#4da33b',
    outlineColor: '#181a12',
    liquidTop: '#0ea5e9',
    liquidDeep: '#075985',
    scorchColor: '#302718',
  },
  'snowy-peaks': {
    skyTop: '#172940',
    skyBottom: '#4e7294',
    fillMain: '#5b6c82',
    fillDark: '#3f4c5e',
    crustColor: '#e0f2fe',
    outlineColor: '#111c29',
    liquidTop: '#0284c7',
    liquidDeep: '#0c4a6e',
    scorchColor: '#283342',
  },
  'goblin-caves': {
    skyTop: '#17110d',
    skyBottom: '#33251a',
    fillMain: '#634d36',
    fillDark: '#423221',
    crustColor: '#8f693e',
    outlineColor: '#140e09',
    liquidTop: '#65a30d',
    liquidDeep: '#365314',
    scorchColor: '#211810',
  },
  'desert-sands': {
    skyTop: '#242342',
    skyBottom: '#9c6738',
    fillMain: '#b88944',
    fillDark: '#87612b',
    crustColor: '#eab354',
    outlineColor: '#291c0b',
    liquidTop: '#0284c7',
    liquidDeep: '#075985',
    scorchColor: '#453114',
  },
  'murky-swamp': {
    skyTop: '#111d17',
    skyBottom: '#294232',
    fillMain: '#474f38',
    fillDark: '#2f3624',
    crustColor: '#65a30d',
    outlineColor: '#0e140c',
    liquidTop: '#4d7c0f',
    liquidDeep: '#1a2e05',
    scorchColor: '#1f2418',
  },
  'elven-isles': {
    skyTop: '#132a36',
    skyBottom: '#346968',
    fillMain: '#635333',
    fillDark: '#473a21',
    crustColor: '#22c55e',
    outlineColor: '#101d12',
    liquidTop: '#06b6d4',
    liquidDeep: '#0e7490',
    scorchColor: '#262013',
  },
  'cosmos-void': {
    skyTop: '#070614',
    skyBottom: '#1c1842',
    fillMain: '#433e66',
    fillDark: '#292542',
    crustColor: '#818cf8',
    outlineColor: '#080717',
    liquidTop: '#6366f1',
    liquidDeep: '#312e81',
    scorchColor: '#171529',
  },
};

export class TerrainEngine {
  readonly width: number;
  readonly height: number;
  readonly mapStyle: MapStyleId;
  readonly palette: MapPalette;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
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
    this.width = Math.max(960, Math.min(2200, Math.round((1600 * widthPct) / 100)));
    this.height = Math.max(640, Math.min(1250, Math.round((900 * heightPct) / 100)));
    this.initialWaterY = this.height - 54;

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    const context = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      throw new Error('Could not acquire 2D context for TerrainEngine');
    }
    this.ctx = context;
    this.solidMask = new Uint8Array(this.width * this.height);

    this.generate(seed);
  }

  private generate(seed: number): void {
    const rng = mulberry32(seed + this.mapStyle.length * 7919);
    const { ctx, width, height, palette } = this;

    ctx.clearRect(0, 0, width, height);

    const blobs: Array<{ x: number; y: number; rx: number; ry: number }> = [];

    if (this.mapStyle === 'sky-castles' || this.mapStyle === 'cosmos-void') {
      // Floating island clusters across multiple elevations
      const islandCount = 7;
      for (let i = 0; i < islandCount; i++) {
        const cx = width * (0.12 + (i / (islandCount - 1)) * 0.76) + randRange(rng, -35, 35);
        const cy = height * randRange(rng, 0.34, 0.68);
        const rx = randRange(rng, 85, 135);
        const ry = randRange(rng, 45, 78);
        blobs.push({ x: cx, y: cy, rx, ry });
        blobs.push({ x: cx - rx * 0.45, y: cy + 12, rx: rx * 0.65, ry: ry * 0.72 });
        blobs.push({ x: cx + rx * 0.45, y: cy + 12, rx: rx * 0.65, ry: ry * 0.72 });
      }
    } else if (this.mapStyle === 'arcane-crystals' || this.mapStyle === 'volcano') {
      // Twin massive side spires + central bridge pedestal (matching screenshot 4!)
      const leftX = width * 0.24;
      const rightX = width * 0.76;
      for (let i = 0; i < 8; i++) {
        blobs.push({
          x: leftX + randRange(rng, -135, 125),
          y: height * randRange(rng, 0.34, 0.76),
          rx: randRange(rng, 85, 145),
          ry: randRange(rng, 75, 130),
        });
        blobs.push({
          x: rightX + randRange(rng, -125, 135),
          y: height * randRange(rng, 0.36, 0.78),
          rx: randRange(rng, 85, 145),
          ry: randRange(rng, 75, 130),
        });
      }
      // Central stone platform
      blobs.push({ x: width * 0.5, y: height * 0.62, rx: 110, ry: 44 });
    } else {
      // Rolling connected hills / ridges with caves & valleys
      const segments = 14;
      for (let i = 0; i <= segments; i++) {
        const px = width * (0.07 + (i / segments) * 0.86);
        const hillWave = Math.sin((i / segments) * Math.PI * 2.4 + randRange(rng, -0.4, 0.4));
        const py = height * (0.58 + hillWave * 0.16) + randRange(rng, -32, 32);
        blobs.push({
          x: px,
          y: py,
          rx: randRange(rng, 92, 148),
          ry: randRange(rng, 85, 155),
        });
        blobs.push({
          x: px + randRange(rng, -40, 40),
          y: height * 0.82,
          rx: randRange(rng, 105, 160),
          ry: randRange(rng, 95, 135),
        });
      }
    }

    // 1. Dark outer outline silhouette
    ctx.fillStyle = palette.outlineColor;
    for (const b of blobs) {
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.rx + 4, b.ry + 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Main stone/earth body
    ctx.fillStyle = palette.fillMain;
    for (const b of blobs) {
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Textured speckles & cobble pockets clipped inside terrain
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 420; i++) {
      const sx = randRange(rng, 0, width);
      const sy = randRange(rng, height * 0.18, height);
      const sr = randRange(rng, 5, 19);
      ctx.fillStyle = i % 3 === 0 ? palette.fillDark : 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 1.2, sr * 0.85, randRange(rng, 0, Math.PI), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. Carve optional scenic hollows/caves in cavern/crystal maps
    if (
      this.mapStyle === 'arcane-crystals' ||
      this.mapStyle === 'goblin-caves' ||
      this.mapStyle === 'graveyard'
    ) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 5; i++) {
        const cx = width * randRange(rng, 0.16, 0.84);
        const cy = height * randRange(rng, 0.48, 0.72);
        ctx.beginPath();
        ctx.ellipse(cx, cy, randRange(rng, 32, 58), randRange(rng, 22, 38), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Sync solidMask from alpha channel and paint surface crust along top-facing edges
    this.syncMaskAndPaintCrust();
  }

  private syncMaskAndPaintCrust(): void {
    const { width, height, ctx, solidMask, palette } = this;
    const img = ctx.getImageData(0, 0, width, height);
    const data = img.data;

    for (let i = 0; i < width * height; i++) {
      solidMask[i] = data[i * 4 + 3] > 80 ? 1 : 0;
    }

    // Paint 5px top crust on exposed upper terrain surfaces
    const crustRgb = hexToRgb(palette.crustColor);
    const outlineRgb = hexToRgb(palette.outlineColor);

    for (let x = 0; x < width; x++) {
      for (let y = 1; y < height - 6; y++) {
        const idx = y * width + x;
        if (solidMask[idx] === 1 && solidMask[(y - 1) * width + x] === 0) {
          // 2px dark outline right at surface edge
          for (let d = 0; d < 2 && y + d < height; d++) {
            const p = ((y + d) * width + x) * 4;
            data[p] = outlineRgb.r;
            data[p + 1] = outlineRgb.g;
            data[p + 2] = outlineRgb.b;
          }
          // 5px lush/colored crust just below edge
          for (let d = 2; d < 7 && y + d < height; d++) {
            if (solidMask[(y + d) * width + x] === 1) {
              const p = ((y + d) * width + x) * 4;
              data[p] = crustRgb.r;
              data[p + 1] = crustRgb.g;
              data[p + 2] = crustRgb.b;
            }
          }
        }
      }
    }

    ctx.putImageData(img, 0, 0);
  }

  isSolid(x: number, y: number): boolean {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return false;
    return this.solidMask[iy * this.width + ix] === 1;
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

    ctx.save();
    // Outer scorch ring on remaining terrain
    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = palette.scorchColor;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
    ctx.stroke();

    // Carve crater out
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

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

    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(x0, 0, x1 - x0, height);
    ctx.restore();

    for (let y = 0; y < height; y++) {
      for (let x = x0; x <= x1; x++) {
        solidMask[y * width + x] = 0;
      }
    }
  }

  addTerrainCircle(cx: number, cy: number, radius: number, fillColor: string): void {
    const r = Math.max(4, radius);
    const { ctx, width, height, solidMask, palette } = this;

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

    ctx.save();
    ctx.fillStyle = palette.outlineColor;
    ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    ctx.fillStyle = fillColor;
    ctx.fillRect(x0, y0, w, h);
    ctx.restore();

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
      for (let attempt = 0; attempt < 26; attempt++) {
        const offset = attempt === 0 ? 0 : randRange(rng, -110, 110);
        const testX = Math.max(margin, Math.min(this.width - margin, slotCenterX + offset));
        const groundY = this.findGroundY(testX, 40);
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

    ctx.drawImage(this.canvas, 0, 0, pw, ph);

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
