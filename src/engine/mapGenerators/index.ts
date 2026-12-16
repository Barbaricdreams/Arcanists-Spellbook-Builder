import type { MapStyleId } from '../../types/match';
import { randRange } from '../prng';

export interface MapPalette {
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

export interface MapBlob {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

export interface MapRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapPoint {
  x: number;
  y: number;
}

export interface MapLandmark {
  kind:
    | 'tree'
    | 'palm'
    | 'pine'
    | 'tombstone'
    | 'fence'
    | 'boulder'
    | 'crystal'
    | 'pillar'
    | 'coral'
    | 'arch'
    | 'spire';
  x: number;
  y: number;
  h: number;
}

export interface MapGeometrySpec {
  polys: MapPoint[][];
  blobs: MapBlob[];
  rects: MapRect[];
  carves: MapBlob[];
  landmarks: MapLandmark[];
}

export const MAP_PALETTES: Record<MapStyleId, MapPalette> = {
  'grassy-hills': {
    skyTop: '#1b5eb5',
    skyBottom: '#82cdf7',
    fillMain: '#7a542f',
    fillDark: '#4d3218',
    crustColor: '#48b832',
    outlineColor: '#151c0e',
    liquidTop: '#1d82d4',
    liquidDeep: '#093973',
    scorchColor: '#261a0e',
  },
  'giants-mountains': {
    skyTop: '#1f0b0b',
    skyBottom: '#692116',
    fillMain: '#473330',
    fillDark: '#291c1a',
    crustColor: '#dc2626',
    outlineColor: '#140908',
    liquidTop: '#f97316',
    liquidDeep: '#991b1b',
    scorchColor: '#140c0b',
  },
  'elven-isles': {
    skyTop: '#0e5c72',
    skyBottom: '#5be2cf',
    fillMain: '#6e5834',
    fillDark: '#483920',
    crustColor: '#22c55e',
    outlineColor: '#101d12',
    liquidTop: '#06b6d4',
    liquidDeep: '#0e7490',
    scorchColor: '#262013',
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
  'murky-swamp': {
    skyTop: '#13241c',
    skyBottom: '#355742',
    fillMain: '#474f38',
    fillDark: '#2f3624',
    crustColor: '#65a30d',
    outlineColor: '#0e140c',
    liquidTop: '#4d7c0f',
    liquidDeep: '#1a2e05',
    scorchColor: '#1f2418',
  },
  graveyard: {
    skyTop: '#121721',
    skyBottom: '#2d3748',
    fillMain: '#4d535e',
    fillDark: '#31363f',
    crustColor: '#576850',
    outlineColor: '#0e1117',
    liquidTop: '#365e3a',
    liquidDeep: '#182b1a',
    scorchColor: '#1e2126',
  },
  'sky-castles': {
    skyTop: '#1c4ec4',
    skyBottom: '#8cc5fc',
    fillMain: '#848096',
    fillDark: '#575366',
    crustColor: '#f1f5f9',
    outlineColor: '#1b2030',
    liquidTop: '#2589d8',
    liquidDeep: '#0d3f73',
    scorchColor: '#363542',
  },
  'mos-le-harmless': {
    skyTop: '#124e73',
    skyBottom: '#5cc4e8',
    fillMain: '#8c7044',
    fillDark: '#5c4829',
    crustColor: '#48ad38',
    outlineColor: '#181a12',
    liquidTop: '#0ea5e9',
    liquidDeep: '#075985',
    scorchColor: '#302718',
  },
  'arcane-crystals': {
    skyTop: '#090f2b',
    skyBottom: '#784d9b',
    fillMain: '#3a365f',
    fillDark: '#191531',
    crustColor: '#a367f5',
    outlineColor: '#120a1f',
    liquidTop: '#7e22ce',
    liquidDeep: '#3b0764',
    scorchColor: '#1a1124',
  },
  'snowy-hills': {
    skyTop: '#1c4594',
    skyBottom: '#92c7f7',
    fillMain: '#5b6c82',
    fillDark: '#3f4c5e',
    crustColor: '#f0f9ff',
    outlineColor: '#111c29',
    liquidTop: '#0284c7',
    liquidDeep: '#0c4a6e',
    scorchColor: '#283342',
  },
  'ocean-floor': {
    skyTop: '#041e2e',
    skyBottom: '#0c4a6e',
    fillMain: '#385866',
    fillDark: '#223842',
    crustColor: '#2dd4bf',
    outlineColor: '#05161f',
    liquidTop: '#0284c7',
    liquidDeep: '#082f49',
    scorchColor: '#132630',
  },
  'dark-fortress': {
    skyTop: '#140814',
    skyBottom: '#33112b',
    fillMain: '#362d3d',
    fillDark: '#211a26',
    crustColor: '#dc2626',
    outlineColor: '#0d060d',
    liquidTop: '#ea580c',
    liquidDeep: '#7c2d12',
    scorchColor: '#1a1019',
  },
  wasteland: {
    skyTop: '#1c1d14',
    skyBottom: '#424729',
    fillMain: '#524b3a',
    fillDark: '#363024',
    crustColor: '#84cc16',
    outlineColor: '#14130d',
    liquidTop: '#65a30d',
    liquidDeep: '#365314',
    scorchColor: '#242016',
  },
  'space-nexus': {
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
  'kharazi-jungle': {
    skyTop: '#0b2114',
    skyBottom: '#1c4d2e',
    fillMain: '#5e4c2c',
    fillDark: '#3d301a',
    crustColor: '#16a34a',
    outlineColor: '#0c170b',
    liquidTop: '#0d9488',
    liquidDeep: '#115e59',
    scorchColor: '#241c0f',
  },
  'alien-world': {
    skyTop: '#160929',
    skyBottom: '#3b155e',
    fillMain: '#4c3266',
    fillDark: '#2d1c40',
    crustColor: '#e879f9',
    outlineColor: '#12071f',
    liquidTop: '#a21caf',
    liquidDeep: '#4a044e',
    scorchColor: '#211230',
  },
  'ghostly-halls': {
    skyTop: '#0d111a',
    skyBottom: '#232c3d',
    fillMain: '#464d5e',
    fillDark: '#2a303d',
    crustColor: '#94a3b8',
    outlineColor: '#0a0d14',
    liquidTop: '#475569',
    liquidDeep: '#1e293b',
    scorchColor: '#1b1f29',
  },
  // Legacy aliases preserved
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

export function getMapBaseDimensions(
  mapStyle: MapStyleId,
  widthPct = 100,
  heightPct = 100
): { width: number; height: number } {
  if (mapStyle === 'arcane-crystals') {
    return {
      width: Math.max(1400, Math.min(2800, Math.round((2400 * widthPct) / 100))),
      height: Math.max(480, Math.min(850, Math.round((620 * heightPct) / 100))),
    };
  }
  if (mapStyle === 'dark-fortress') {
    return {
      width: Math.max(820, Math.min(1400, Math.round((1040 * widthPct) / 100))),
      height: Math.max(960, Math.min(1450, Math.round((1240 * heightPct) / 100))),
    };
  }
  return {
    width: Math.max(960, Math.min(2200, Math.round((1600 * widthPct) / 100))),
    height: Math.max(640, Math.min(1250, Math.round((900 * heightPct) / 100))),
  };
}

function sampleHeightfieldPoly(
  x0: number,
  x1: number,
  steps: number,
  bottomY: number,
  heightAt: (t: number, x: number) => number,
  cliffDrop = 36
): MapPoint[] {
  const pts: MapPoint[] = [];
  pts.push({ x: x0, y: bottomY });
  pts.push({ x: Math.max(x0, x0 - 10), y: heightAt(0, x0) + cliffDrop });
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    pts.push({ x: Math.round(x), y: Math.round(heightAt(t, x)) });
  }
  pts.push({ x: Math.min(x1 + 10, x1 + 6), y: heightAt(1, x1) + cliffDrop });
  pts.push({ x: x1, y: bottomY });
  return pts;
}

function buildFloatingIslandPoly(
  cx: number,
  topY: number,
  halfW: number,
  depth: number,
  rng: () => number
): MapPoint[] {
  const pts: MapPoint[] = [];
  const topSteps = 10;
  for (let i = 0; i <= topSteps; i++) {
    const t = i / topSteps;
    const x = cx - halfW + t * halfW * 2;
    const dome = Math.sin(t * Math.PI) * 14 + randRange(rng, -3, 3);
    pts.push({ x: Math.round(x), y: Math.round(topY - dome) });
  }
  // Tapered rocky crag underside
  pts.push({ x: Math.round(cx + halfW * 0.72), y: Math.round(topY + depth * 0.48) });
  pts.push({ x: Math.round(cx + halfW * 0.28), y: Math.round(topY + depth * 0.88) });
  pts.push({ x: Math.round(cx + randRange(rng, -12, 12)), y: Math.round(topY + depth) });
  pts.push({ x: Math.round(cx - halfW * 0.32), y: Math.round(topY + depth * 0.84) });
  pts.push({ x: Math.round(cx - halfW * 0.74), y: Math.round(topY + depth * 0.46) });
  return pts;
}

export function generateMapGeometry(
  mapStyle: MapStyleId,
  width: number,
  height: number,
  rng: () => number
): MapGeometrySpec {
  const polys: MapPoint[][] = [];
  const blobs: MapBlob[] = [];
  const rects: MapRect[] = [];
  const carves: MapBlob[] = [];
  const landmarks: MapLandmark[] = [];
  const bottomY = height + 40;

  if (mapStyle === 'arcane-crystals') {
    // 2x wide, 0.5x tall: faceted amethyst crystal plateaus & bridged shelves
    const plateauCount = 6;
    const centers: Array<{ x: number; y: number; w: number }> = [];
    for (let i = 0; i < plateauCount; i++) {
      const cx = width * (0.08 + (i / (plateauCount - 1)) * 0.84);
      const topY = height * (i % 2 === 0 ? 0.48 : 0.6) + randRange(rng, -16, 16);
      const hw = randRange(rng, 118, 165);
      polys.push([
        { x: cx - hw, y: topY + 18 },
        { x: cx - hw * 0.72, y: topY },
        { x: cx - hw * 0.15, y: topY - 12 },
        { x: cx + hw * 0.45, y: topY - 4 },
        { x: cx + hw * 0.88, y: topY + 8 },
        { x: cx + hw, y: bottomY },
        { x: cx - hw, y: bottomY },
      ]);
      centers.push({ x: cx, y: topY, w: hw });
      landmarks.push({ kind: 'crystal', x: cx - 18, y: topY, h: 36 });
      landmarks.push({ kind: 'crystal', x: cx + 28, y: topY, h: 24 });
    }
    for (let i = 0; i < centers.length - 1; i++) {
      const a = centers[i];
      const b = centers[i + 1];
      rects.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 12, w: Math.abs(b.x - a.x) * 0.52, h: 22 });
    }
    for (let i = 0; i < 6; i++) {
      carves.push({
        x: width * randRange(rng, 0.14, 0.86),
        y: height * randRange(rng, 0.72, 0.86),
        rx: randRange(rng, 32, 54),
        ry: randRange(rng, 16, 26),
      });
    }
  } else if (mapStyle === 'dark-fortress') {
    // Tall narrow gothic fortress with stepped masonry battlements & vaulted wings
    rects.push({ x: width * 0.5, y: height * 0.86, w: width * 0.72, h: 88 });
    rects.push({ x: width * 0.24, y: height * 0.67, w: 205, h: 36 });
    rects.push({ x: width * 0.76, y: height * 0.67, w: 205, h: 36 });
    rects.push({ x: width * 0.5, y: height * 0.52, w: width * 0.54, h: 34 });
    rects.push({ x: width * 0.22, y: height * 0.36, w: 175, h: 32 });
    rects.push({ x: width * 0.78, y: height * 0.36, w: 175, h: 32 });
    rects.push({ x: width * 0.5, y: height * 0.22, w: 240, h: 30 });
    rects.push({ x: width * 0.32, y: height * 0.56, w: 46, h: height * 0.42 });
    rects.push({ x: width * 0.68, y: height * 0.56, w: 46, h: height * 0.42 });
    polys.push(buildFloatingIslandPoly(width * 0.26, height * 0.83, 145, 95, rng));
    polys.push(buildFloatingIslandPoly(width * 0.74, height * 0.83, 145, 95, rng));
    landmarks.push({ kind: 'spire', x: width * 0.5, y: height * 0.2, h: 52 });
    landmarks.push({ kind: 'spire', x: width * 0.22, y: height * 0.34, h: 36 });
    landmarks.push({ kind: 'spire', x: width * 0.78, y: height * 0.34, h: 36 });
  } else if (mapStyle === 'goblin-caves') {
    // Continuous subterranean jagged roof + continuous sculpted cavern floor + stout rock columns
    const roofPts: MapPoint[] = [{ x: width * 0.02, y: -10 }];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const x = width * (0.02 + t * 0.96);
      const stalactite = i % 2 === 0 ? randRange(rng, 68, 108) : randRange(rng, 44, 72);
      roofPts.push({ x: Math.round(x), y: Math.round(stalactite) });
    }
    roofPts.push({ x: width * 0.98, y: -10 });
    polys.push(roofPts);

    const p1 = randRange(rng, 0.5, 2.2);
    polys.push(
      sampleHeightfieldPoly(
        width * 0.04,
        width * 0.96,
        36,
        bottomY,
        (t) => height * (0.64 + Math.sin(t * Math.PI * 3.1 + p1) * 0.09) + Math.cos(t * 24) * 10
      )
    );
    rects.push({ x: width * 0.31, y: height * 0.44, w: 54, h: height * 0.44 });
    rects.push({ x: width * 0.69, y: height * 0.44, w: 54, h: height * 0.44 });
    for (let i = 0; i < 6; i++) {
      carves.push({
        x: width * randRange(rng, 0.14, 0.86),
        y: height * randRange(rng, 0.68, 0.82),
        rx: randRange(rng, 36, 58),
        ry: randRange(rng, 22, 34),
      });
    }
  } else if (mapStyle === 'elven-isles' || mapStyle === 'sky-castles') {
    const islandCount = 6;
    const prevCenters: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < islandCount; i++) {
      const cx = width * (0.11 + (i / (islandCount - 1)) * 0.78) + randRange(rng, -22, 22);
      const cy = height * randRange(rng, 0.36, 0.64);
      const halfW = randRange(rng, 92, 134);
      const depth = randRange(rng, 72, 108);
      polys.push(buildFloatingIslandPoly(cx, cy, halfW, depth, rng));
      if (mapStyle === 'elven-isles') {
        landmarks.push({ kind: 'tree', x: cx - 16, y: cy, h: 48 });
      } else {
        landmarks.push({ kind: 'pillar', x: cx - 22, y: cy, h: 38 });
        landmarks.push({ kind: 'spire', x: cx + 24, y: cy, h: 42 });
      }
      if (prevCenters.length > 0 && mapStyle === 'elven-isles') {
        const prev = prevCenters[prevCenters.length - 1];
        rects.push({
          x: (prev.x + cx) / 2,
          y: (prev.y + cy) / 2 + 2,
          w: Math.abs(cx - prev.x) * 0.56,
          h: 15,
        });
      }
      prevCenters.push({ x: cx, y: cy });
    }
  } else if (mapStyle === 'giants-mountains' || mapStyle === 'volcano' || mapStyle === 'snowy-peaks') {
    const p1 = randRange(rng, 0, Math.PI);
    const isVolcano = mapStyle === 'giants-mountains' || mapStyle === 'volcano';
    polys.push(
      sampleHeightfieldPoly(width * 0.05, width * 0.95, 44, bottomY, (t) => {
        const ridge = Math.sin(t * Math.PI * 5 + p1) * 44;
        const crag = Math.abs(((t * 14) % 2) - 1) * 58 - 29;
        const caldera = isVolcano && t > 0.42 && t < 0.58 ? 85 : 0;
        const flankLift = Math.abs(t - 0.5) > 0.25 ? -72 : 12;
        return height * 0.52 + ridge + crag + flankLift + caldera;
      })
    );
    for (let i = 0; i < 6; i++) {
      const lx = width * (0.14 + i * 0.14);
      landmarks.push({
        kind: mapStyle === 'snowy-peaks' ? 'pine' : 'boulder',
        x: lx,
        y: height * 0.5,
        h: mapStyle === 'snowy-peaks' ? 46 : 24,
      });
    }
  } else if (mapStyle === 'ocean-floor') {
    polys.push(
      sampleHeightfieldPoly(
        width * 0.05,
        width * 0.95,
        36,
        bottomY,
        (t) => height * 0.72 + Math.sin(t * Math.PI * 4.5) * 26
      )
    );
    for (let i = 0; i < 7; i++) {
      const cx = width * (0.11 + (i / 6) * 0.78) + randRange(rng, -20, 20);
      const topY = height * randRange(rng, 0.4, 0.62);
      polys.push(buildFloatingIslandPoly(cx, topY, randRange(rng, 52, 82), height * 0.85 - topY, rng));
      landmarks.push({ kind: 'coral', x: cx, y: topY, h: 34 });
    }
  } else if (mapStyle === 'space-nexus' || mapStyle === 'cosmos-void') {
    const decks = [
      { x: 0.16, y: 0.48, w: 230, h: 28 },
      { x: 0.36, y: 0.62, w: 240, h: 26 },
      { x: 0.5, y: 0.38, w: 220, h: 26 },
      { x: 0.64, y: 0.62, w: 240, h: 26 },
      { x: 0.84, y: 0.48, w: 230, h: 28 },
      { x: 0.5, y: 0.77, w: 360, h: 32 },
    ];
    for (const d of decks) {
      rects.push({ x: width * d.x, y: height * d.y, w: d.w, h: d.h });
      polys.push(buildFloatingIslandPoly(width * d.x, height * d.y + 8, d.w * 0.4, 42, rng));
    }
  } else if (mapStyle === 'kharazi-jungle') {
    polys.push(
      sampleHeightfieldPoly(
        width * 0.06,
        width * 0.94,
        34,
        bottomY,
        (t) => height * 0.68 + Math.sin(t * Math.PI * 3) * 32
      )
    );
    for (let i = 0; i < 6; i++) {
      const cx = width * (0.12 + (i / 5) * 0.76);
      const canopyY = height * (i % 2 === 0 ? 0.42 : 0.56) + randRange(rng, -18, 18);
      polys.push(buildFloatingIslandPoly(cx, canopyY, randRange(rng, 92, 130), 48, rng));
      rects.push({ x: cx, y: (canopyY + height * 0.82) / 2, w: 28, h: height * 0.82 - canopyY });
      landmarks.push({ kind: 'palm', x: cx, y: canopyY, h: 52 });
    }
  } else if (mapStyle === 'alien-world') {
    for (let i = 0; i < 7; i++) {
      const px = width * (0.1 + (i / 6) * 0.8) + randRange(rng, -20, 20);
      const py = height * randRange(rng, 0.38, 0.66);
      const hw = randRange(rng, 88, 128);
      polys.push(buildFloatingIslandPoly(px, py, hw, randRange(rng, 68, 98), rng));
      landmarks.push({ kind: 'crystal', x: px, y: py, h: 34 });
    }
  } else if (mapStyle === 'ghostly-halls') {
    rects.push({ x: width * 0.5, y: height * 0.81, w: width * 0.88, h: 62 });
    for (let i = 0; i < 5; i++) {
      const cx = width * (0.15 + (i / 4) * 0.7);
      rects.push({ x: cx, y: height * 0.54, w: 46, h: height * 0.52 });
      rects.push({ x: cx, y: height * 0.28, w: 155, h: 28 });
      landmarks.push({ kind: 'arch', x: cx, y: height * 0.26, h: 40 });
    }
  } else if (mapStyle === 'mos-le-harmless') {
    for (let i = 0; i < 5; i++) {
      const ix = width * (0.11 + (i / 4) * 0.78) + randRange(rng, -18, 18);
      const iy = height * randRange(rng, 0.52, 0.66);
      const hw = randRange(rng, 108, 148);
      polys.push(
        sampleHeightfieldPoly(
          ix - hw,
          ix + hw,
          14,
          bottomY,
          (t) => iy - Math.sin(t * Math.PI) * 34 + Math.cos(t * 9) * 8
        )
      );
      landmarks.push({ kind: 'palm', x: ix - 14, y: iy, h: 56 });
    }
  } else if (mapStyle === 'wasteland') {
    polys.push(
      sampleHeightfieldPoly(width * 0.05, width * 0.95, 38, bottomY, (t) => {
        return height * 0.62 + Math.sin(t * 11) * 28 + (iHasStep(t) ? -22 : 12);
      })
    );
    for (let i = 0; i < 4; i++) {
      const px = width * (0.2 + i * 0.2);
      rects.push({ x: px, y: height * 0.5, w: 132, h: 22 });
      landmarks.push({ kind: 'boulder', x: px, y: height * 0.5, h: 24 });
    }
    for (let i = 0; i < 5; i++) {
      carves.push({
        x: width * randRange(rng, 0.16, 0.84),
        y: height * randRange(rng, 0.66, 0.82),
        rx: randRange(rng, 32, 54),
        ry: randRange(rng, 22, 34),
      });
    }
  } else {
    // Rolling continuous spline terrain (grassy-hills, snowy-hills, murky-swamp, graveyard, desert-sands)
    const phaseA = randRange(rng, 0.2, Math.PI * 2);
    const phaseB = randRange(rng, 0.5, Math.PI * 2);
    const phaseC = randRange(rng, 0.1, Math.PI * 2);
    const isLowSwamp = mapStyle === 'murky-swamp';
    const isDesert = mapStyle === 'desert-sands';
    const baseRatio = isLowSwamp ? 0.66 : isDesert ? 0.62 : 0.56;
    const ampA = isLowSwamp ? 44 : 84;
    const ampB = isDesert ? 28 : 44;

    polys.push(
      sampleHeightfieldPoly(
        width * 0.03,
        width * 0.97,
        54,
        bottomY,
        (t) => {
          const edgeDrop =
            t < 0.09
              ? Math.pow((0.09 - t) / 0.09, 1.55) * height * 0.38
              : t > 0.91
                ? Math.pow((t - 0.91) / 0.09, 1.55) * height * 0.38
                : 0;
          return (
            height * baseRatio +
            Math.sin(t * Math.PI * 2.5 + phaseA) * ampA +
            Math.cos(t * Math.PI * 5.2 + phaseB) * ampB +
            Math.sin(t * Math.PI * 9.5 + phaseC) * 14 +
            edgeDrop
          );
        }
      )
    );

    // Subterranean crypt pockets only on Graveyard (clean solid rolling earth on Grassy Hills)
    if (mapStyle === 'graveyard') {
      for (let c = 0; c < 3; c++) {
        carves.push({
          x: width * randRange(rng, 0.24, 0.76),
          y: height * randRange(rng, 0.72, 0.82),
          rx: randRange(rng, 58, 92),
          ry: randRange(rng, 26, 40),
        });
      }
    }

    // Populate diverse biome-matched props (snapped accurately to ground in TerrainEngine!)
    const propCount = 7;
    for (let i = 0; i < propCount; i++) {
      const px = Math.round(width * (0.1 + (i / (propCount - 1)) * 0.8) + randRange(rng, -24, 24));
      let kind: MapLandmark['kind'] = 'tree';
      if (mapStyle === 'graveyard') {
        kind = i % 3 === 0 ? 'fence' : i % 3 === 1 ? 'tombstone' : 'pine';
      } else if (mapStyle === 'snowy-hills') {
        kind = i % 3 === 0 ? 'boulder' : 'pine';
      } else if (mapStyle === 'desert-sands') {
        kind = i % 2 === 0 ? 'pillar' : 'boulder';
      } else if (mapStyle === 'murky-swamp') {
        kind = i % 3 === 0 ? 'boulder' : 'tree';
      } else {
        kind = i % 4 === 0 ? 'boulder' : 'tree';
      }
      landmarks.push({
        kind,
        x: px,
        y: height * 0.5,
        h: kind === 'boulder' || kind === 'fence' ? 24 : 50,
      });
    }
  }

  return { polys, blobs, rects, carves, landmarks };
}

function iHasStep(t: number): boolean {
  return Math.sin(t * 17) > 0.2;
}

export function drawParallaxBackdrop(
  ctx: CanvasRenderingContext2D,
  mapStyle: MapStyleId,
  palette: MapPalette,
  viewWidth: number,
  viewHeight: number,
  camX: number,
  camY: number,
  timeSec: number
): void {
  const isDaytime =
    mapStyle === 'grassy-hills' ||
    mapStyle === 'sky-castles' ||
    mapStyle === 'elven-isles' ||
    mapStyle === 'mos-le-harmless' ||
    mapStyle === 'snowy-hills';

  const isNightOrCosmic =
    mapStyle === 'space-nexus' ||
    mapStyle === 'cosmos-void' ||
    mapStyle === 'alien-world' ||
    mapStyle === 'arcane-crystals' ||
    mapStyle === 'dark-fortress' ||
    mapStyle === 'graveyard' ||
    mapStyle === 'ghostly-halls' ||
    mapStyle === 'ocean-floor';

  const isVolcanic =
    mapStyle === 'giants-mountains' || mapStyle === 'volcano' || mapStyle === 'dark-fortress';

  // 1. Rich 3-stop atmospheric sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, viewHeight);
  skyGrad.addColorStop(0, palette.skyTop);
  skyGrad.addColorStop(0.68, palette.skyBottom);
  skyGrad.addColorStop(1, isDaytime ? '#cde8f9' : isNightOrCosmic ? palette.outlineColor : palette.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  ctx.save();

  if (isNightOrCosmic) {
    // Soft cosmic nebula clouds
    const nebGrad = ctx.createRadialGradient(
      viewWidth * 0.35 - camX * 0.03,
      viewHeight * 0.32,
      20,
      viewWidth * 0.35 - camX * 0.03,
      viewHeight * 0.32,
      viewWidth * 0.45
    );
    nebGrad.addColorStop(0, `${palette.crustColor}28`);
    nebGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nebGrad;
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    if (mapStyle === 'arcane-crystals') {
      // Luminous curtains behind the rock spires, offset slowly as the camera moves.
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 3; i++) {
        const h = viewHeight * (0.33 + i * 0.07);
        const light = ctx.createLinearGradient(0, 0, 0, h + 60);
        light.addColorStop(0, '#2961ac00');
        light.addColorStop(0.72, i === 0 ? '#22d3ee30' : '#7772ff24');
        light.addColorStop(1, '#9162ef00');
        ctx.fillStyle = light;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let x = 0; x <= viewWidth + 8; x += 8) {
          const a = (x + camX * 0.12) / viewWidth * 7 + timeSec * 0.055 + i * 0.65;
          ctx.lineTo(x, h + Math.sin(a) * 46 + Math.sin(a * 2.1) * 22);
        }
        ctx.lineTo(viewWidth, 0);
        ctx.fill();
      }
      ctx.restore();
    }

    // Twinkling star field
    for (let i = 0; i < 72; i++) {
      const seedX = ((i * 293 + 47) % 1000) / 1000;
      const seedY = ((i * 541 + 91) % 1000) / 1000;
      const px = ((seedX * viewWidth - camX * 0.05) % viewWidth + viewWidth) % viewWidth;
      const py = seedY * viewHeight * 0.74;
      const pulse = 0.28 + 0.62 * Math.abs(Math.sin(timeSec * 1.6 + i * 0.7));
      ctx.fillStyle = i % 7 === 0 ? palette.crustColor : `rgba(226, 232, 240, ${pulse.toFixed(2)})`;
      const sz = i % 9 === 0 ? 2.6 : 1.5;
      ctx.fillRect(px, py, sz, sz);
      if (i % 9 === 0) {
        ctx.fillRect(px + 0.8, py - 4, 1, 10);
        ctx.fillRect(px - 3, py + 0.8, 8, 1);
      }
    }

    // Glowing Cratered Moon / Ringed Planet
    const moonX = viewWidth * 0.78 - camX * 0.04;
    const moonY = viewHeight * 0.21 - camY * 0.02;
    const halo = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 108);
    halo.addColorStop(0, isVolcanic ? 'rgba(248, 113, 113, 0.38)' : 'rgba(226, 232, 240, 0.32)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 108, 0, Math.PI * 2);
    ctx.fill();

    const bodyGrad = ctx.createRadialGradient(moonX - 14, moonY - 14, 6, moonX, moonY, 44);
    bodyGrad.addColorStop(0, isVolcanic ? '#fca5a5' : '#f8fafc');
    bodyGrad.addColorStop(1, isVolcanic ? '#991b1b' : '#94a3b8');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 44, 0, Math.PI * 2);
    ctx.fill();

    // Moon surface craters
    ctx.fillStyle = isVolcanic ? 'rgba(127, 29, 29, 0.32)' : 'rgba(100, 116, 139, 0.25)';
    for (const [dx, dy, r] of [[-16,-8,7], [13,12,10], [7,-24,5], [-8,24,4], [-24,7,3]]) {
      ctx.beginPath();
      ctx.arc(moonX + dx, moonY + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (mapStyle === 'space-nexus' || mapStyle === 'cosmos-void' || mapStyle === 'alien-world') {
      ctx.strokeStyle = `${palette.crustColor}88`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(moonX, moonY, 74, 14, -0.25, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    // Warm sunlit orb + soft golden rays + painterly shaded clouds
    const sunX = viewWidth * 0.74 - camX * 0.03;
    const sunY = viewHeight * 0.2 - camY * 0.02;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 175);
    sunHalo.addColorStop(0, isVolcanic ? 'rgba(251, 146, 60, 0.65)' : 'rgba(255, 248, 196, 0.72)');
    sunHalo.addColorStop(0.45, isVolcanic ? 'rgba(234, 88, 12, 0.2)' : 'rgba(254, 240, 138, 0.25)');
    sunHalo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 175, 0, Math.PI * 2);
    ctx.fill();

    const sunDisc = ctx.createRadialGradient(sunX - 6, sunY - 6, 4, sunX, sunY, 34);
    sunDisc.addColorStop(0, '#ffffff');
    sunDisc.addColorStop(0.65, isVolcanic ? '#fb923c' : '#fde047');
    sunDisc.addColorStop(1, isVolcanic ? '#ea580c' : '#facc15');
    ctx.fillStyle = sunDisc;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();

    // Painterly multi-puff sunlit clouds with warm tops & shaded undersides
    for (let c = 0; c < 6; c++) {
      const cx =
        (((c * 310 + timeSec * (5 + (c % 3) * 1.8) - camX * 0.08) % (viewWidth + 320)) +
          viewWidth +
          320) %
          (viewWidth + 320) -
        160;
      const cy = viewHeight * (0.13 + (c % 3) * 0.09);
      const scale = 0.85 + (c % 3) * 0.22;

      // Soft shaded base puff
      ctx.fillStyle = isVolcanic
        ? 'rgba(120, 53, 35, 0.45)'
        : isDaytime
          ? 'rgba(186, 212, 238, 0.68)'
          : 'rgba(148, 163, 184, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx + 38 * scale, cy + 12 * scale, 56 * scale, 16 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Sunlit billowing upper puffs
      ctx.fillStyle = isVolcanic
        ? 'rgba(180, 83, 45, 0.42)'
        : isDaytime
          ? 'rgba(255, 253, 245, 0.88)'
          : 'rgba(226, 232, 240, 0.34)';
      ctx.beginPath();
      ctx.arc(cx + 8 * scale, cy + 3 * scale, 21 * scale, 0, Math.PI * 2);
      ctx.arc(cx + 28 * scale, cy - 8 * scale, 28 * scale, 0, Math.PI * 2);
      ctx.arc(cx + 52 * scale, cy - 5 * scale, 24 * scale, 0, Math.PI * 2);
      ctx.arc(cx + 70 * scale, cy + 4 * scale, 18 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Ocean Floor diagonal sunbeams
  if (mapStyle === 'ocean-floor') {
    ctx.fillStyle = 'rgba(45, 212, 191, 0.08)';
    for (let r = 0; r < 5; r++) {
      const rx = viewWidth * (0.1 + r * 0.22) - camX * 0.05;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 60, 0);
      ctx.lineTo(rx + 180, viewHeight);
      ctx.lineTo(rx + 40, viewHeight);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (mapStyle === 'arcane-crystals') {
    const haze = ctx.createLinearGradient(0, viewHeight * 0.27, 0, viewHeight * 0.65);
    haze.addColorStop(0, '#312858a3');
    haze.addColorStop(1, '#292149');
    for (let i = -1; i < viewWidth / 86 + 2; i++) {
      const x = i * 86 - (camX * 0.06) % 86;
      const y = viewHeight * 0.61;
      const h = (0.11 + Math.sin(i * 22.78) * 0.08 + Math.cos(i * 0.73) * 0.06) * viewHeight;
      const lean = Math.sin(i * 5) * 36;
      ctx.fillStyle = haze;
      ctx.beginPath();
      ctx.moveTo(x - 66, y + 64);
      ctx.lineTo(x - 31 + lean, y - h + 42);
      ctx.lineTo(x + lean, y - h);
      ctx.lineTo(x + 24 + lean, y - h + 32);
      ctx.lineTo(x + 72, y + 64);
      ctx.fill();
      ctx.fillStyle = '#bfa6ff1a';
      ctx.beginPath();
      ctx.moveTo(x + lean, y - h);
      ctx.lineTo(x - 31 + lean, y - h + 42);
      ctx.lineTo(x - 45, y + 18);
      ctx.fill();
    }
  }

  // 2. Far parallax ridge (0.10x) — soft aerial perspective hue on daytime maps
  ctx.fillStyle = isDaytime ? 'rgba(43, 94, 140, 0.46)' : 'rgba(8, 10, 22, 0.36)';
  ctx.beginPath();
  ctx.moveTo(0, viewHeight);
  const farOffset = camX * 0.1;
  for (let sx = -40; sx <= viewWidth + 40; sx += 44) {
    const worldSample = (sx + farOffset) * 0.007;
    const h =
      viewHeight * 0.57 +
      Math.sin(worldSample) * 58 +
      Math.cos(worldSample * 2.3) * 26;
    ctx.lineTo(sx, h);
  }
  ctx.lineTo(viewWidth, viewHeight);
  ctx.closePath();
  ctx.fill();

  // 3. Mid parallax ridges + distant landmarks (0.24x)
  ctx.fillStyle = isDaytime ? 'rgba(34, 88, 92, 0.55)' : 'rgba(8, 10, 22, 0.5)';
  ctx.beginPath();
  ctx.moveTo(0, viewHeight);
  const midOffset = camX * 0.24;
  for (let sx = -40; sx <= viewWidth + 40; sx += 34) {
    const worldSample = (sx + midOffset) * 0.013;
    const ridge =
      viewHeight * 0.71 +
      Math.sin(worldSample + 1.3) * 40 +
      Math.cos(worldSample * 1.9) * 24;
    ctx.lineTo(sx, ridge);
  }
  ctx.lineTo(viewWidth, viewHeight);
  ctx.closePath();
  ctx.fill();

  // Distant silhouettes (towers / spires / layered pines) on mid layer
  ctx.fillStyle = isDaytime ? 'rgba(26, 70, 68, 0.48)' : 'rgba(8, 10, 22, 0.44)';
  for (let i = 0; i < 7; i++) {
    const sx =
      (((i * 290 - midOffset) % (viewWidth + 240)) + viewWidth + 240) % (viewWidth + 240) - 120;
    const sy = viewHeight * 0.72 + Math.sin((sx + midOffset) * 0.013 + 1.3) * 32;
    if (mapStyle === 'dark-fortress' || mapStyle === 'ghostly-halls' || mapStyle === 'sky-castles') {
      ctx.fillRect(sx - 12, sy - 58, 24, 65);
      ctx.beginPath();
      ctx.moveTo(sx - 15, sy - 58);
      ctx.lineTo(sx, sy - 86);
      ctx.lineTo(sx + 15, sy - 58);
      ctx.closePath();
      ctx.fill();
    } else if (mapStyle === 'arcane-crystals' || mapStyle === 'alien-world') {
      ctx.beginPath();
      ctx.moveTo(sx - 10, sy + 10);
      ctx.lineTo(sx, sy - 64);
      ctx.lineTo(sx + 12, sy + 10);
      ctx.closePath();
      ctx.fill();
    } else {
      // Tiered distant fantasy pine/tree silhouette
      ctx.beginPath();
      ctx.moveTo(sx - 13, sy + 8);
      ctx.lineTo(sx, sy - 22);
      ctx.lineTo(sx + 13, sy + 8);
      ctx.moveTo(sx - 10, sy - 8);
      ctx.lineTo(sx, sy - 38);
      ctx.lineTo(sx + 10, sy - 8);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 4. Soft atmospheric horizon mist
  const mist = ctx.createLinearGradient(0, viewHeight * 0.66, 0, viewHeight);
  mist.addColorStop(0, 'rgba(0,0,0,0)');
  mist.addColorStop(1, isDaytime ? 'rgba(205, 232, 249, 0.35)' : `${palette.skyBottom}55`);
  ctx.fillStyle = mist;
  ctx.fillRect(0, viewHeight * 0.66, viewWidth, viewHeight * 0.34);

  ctx.restore();
}
