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

export interface MapLandmark {
  kind: 'tree' | 'tombstone' | 'crystal' | 'pillar' | 'coral' | 'arch' | 'spire';
  x: number;
  y: number;
  h: number;
}

export interface MapGeometrySpec {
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
    skyTop: '#120822',
    skyBottom: '#35165c',
    fillMain: '#474252',
    fillDark: '#2e2a38',
    crustColor: '#9333ea',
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

export function generateMapGeometry(
  mapStyle: MapStyleId,
  width: number,
  height: number,
  rng: () => number
): MapGeometrySpec {
  const blobs: MapBlob[] = [];
  const rects: MapRect[] = [];
  const carves: MapBlob[] = [];
  const landmarks: MapLandmark[] = [];

  if (mapStyle === 'arcane-crystals') {
    // 2x wide, 0.5x tall: flat crystalline ridges spanning left-center-right
    const spires = 7;
    for (let i = 0; i < spires; i++) {
      const cx = width * (0.08 + (i / (spires - 1)) * 0.84);
      const cy = height * (i % 2 === 0 ? 0.58 : 0.68) + randRange(rng, -18, 18);
      blobs.push({ x: cx, y: cy, rx: randRange(rng, 130, 190), ry: randRange(rng, 52, 78) });
      blobs.push({ x: cx, y: height * 0.84, rx: randRange(rng, 140, 210), ry: 72 });
      landmarks.push({ kind: 'crystal', x: cx, y: cy - 50, h: 34 });
    }
    // Connecting flat faceted bridges
    rects.push({ x: width * 0.5, y: height * 0.61, w: width * 0.72, h: 26 });
    for (let i = 0; i < 6; i++) {
      carves.push({
        x: width * randRange(rng, 0.14, 0.86),
        y: height * randRange(rng, 0.7, 0.84),
        rx: randRange(rng, 34, 62),
        ry: randRange(rng, 18, 28),
      });
    }
  } else if (mapStyle === 'dark-fortress') {
    // Tallest & narrowest vertical citadel with stacked tiers & gothic battlements
    rects.push({ x: width * 0.5, y: height * 0.86, w: width * 0.64, h: 90 });
    rects.push({ x: width * 0.24, y: height * 0.66, w: 190, h: 36 });
    rects.push({ x: width * 0.76, y: height * 0.66, w: 190, h: 36 });
    rects.push({ x: width * 0.5, y: height * 0.52, w: width * 0.48, h: 34 });
    rects.push({ x: width * 0.22, y: height * 0.36, w: 165, h: 32 });
    rects.push({ x: width * 0.78, y: height * 0.36, w: 165, h: 32 });
    rects.push({ x: width * 0.5, y: height * 0.22, w: 220, h: 30 });
    // Citadel pillars
    rects.push({ x: width * 0.32, y: height * 0.56, w: 46, h: height * 0.42 });
    rects.push({ x: width * 0.68, y: height * 0.56, w: 46, h: height * 0.42 });
    // Outer island bases near waterline for Turn-0 FTT spawn safety
    blobs.push({ x: width * 0.26, y: height * 0.88, rx: 140, ry: 70 });
    blobs.push({ x: width * 0.74, y: height * 0.88, rx: 140, ry: 70 });
    landmarks.push({ kind: 'spire', x: width * 0.5, y: height * 0.2, h: 48 });
  } else if (mapStyle === 'goblin-caves') {
    // Enclosed subterranean cavern roof across entire top + stalactite/stalagmite pillars
    rects.push({ x: width * 0.5, y: 58, w: width * 0.94, h: 72 });
    for (let i = 0; i < 12; i++) {
      const rx = width * (0.06 + (i / 11) * 0.88);
      blobs.push({ x: rx, y: 82 + randRange(rng, -12, 22), rx: randRange(rng, 85, 130), ry: randRange(rng, 34, 52) });
      // Floor hills
      blobs.push({
        x: rx,
        y: height * (0.64 + Math.sin(i * 0.9) * 0.09),
        rx: randRange(rng, 95, 145),
        ry: randRange(rng, 90, 140),
      });
    }
    // Central support pillars
    rects.push({ x: width * 0.32, y: height * 0.46, w: 58, h: height * 0.36 });
    rects.push({ x: width * 0.68, y: height * 0.46, w: 58, h: height * 0.36 });
    for (let i = 0; i < 6; i++) {
      carves.push({
        x: width * randRange(rng, 0.14, 0.86),
        y: height * randRange(rng, 0.56, 0.76),
        rx: randRange(rng, 36, 62),
        ry: randRange(rng, 22, 38),
      });
    }
  } else if (mapStyle === 'elven-isles' || mapStyle === 'sky-castles') {
    const islandCount = 6;
    const prevCenters: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < islandCount; i++) {
      const cx = width * (0.12 + (i / (islandCount - 1)) * 0.76) + randRange(rng, -26, 26);
      const cy = height * randRange(rng, 0.36, 0.66);
      const rx = randRange(rng, 86, 128);
      const ry = randRange(rng, 44, 68);
      blobs.push({ x: cx, y: cy, rx, ry });
      blobs.push({ x: cx - rx * 0.42, y: cy + 12, rx: rx * 0.62, ry: ry * 0.72 });
      blobs.push({ x: cx + rx * 0.42, y: cy + 12, rx: rx * 0.62, ry: ry * 0.72 });
      if (mapStyle === 'elven-isles') {
        landmarks.push({ kind: 'tree', x: cx, y: cy - ry, h: 42 });
      } else {
        landmarks.push({ kind: 'pillar', x: cx, y: cy - ry, h: 36 });
      }
      if (prevCenters.length > 0 && mapStyle === 'elven-isles') {
        const prev = prevCenters[prevCenters.length - 1];
        const midX = (prev.x + cx) / 2;
        const midY = (prev.y + cy) / 2;
        rects.push({ x: midX, y: midY, w: Math.abs(cx - prev.x) * 0.62, h: 16 });
      }
      prevCenters.push({ x: cx, y: cy });
    }
  } else if (mapStyle === 'giants-mountains' || mapStyle === 'volcano' || mapStyle === 'snowy-peaks') {
    // Steep jagged peaks rising high on flanks + central volcanic ridge
    const peaks = 11;
    for (let i = 0; i < peaks; i++) {
      const px = width * (0.07 + (i / (peaks - 1)) * 0.86);
      const distFromMid = Math.abs(i - (peaks - 1) / 2) / ((peaks - 1) / 2);
      const peakLift = distFromMid > 0.28 ? -0.18 : 0.08;
      const py = height * (0.54 + peakLift) + randRange(rng, -38, 32);
      blobs.push({ x: px, y: py, rx: randRange(rng, 78, 125), ry: randRange(rng, 115, 178) });
      blobs.push({ x: px, y: height * 0.83, rx: randRange(rng, 95, 150), ry: 110 });
    }
    blobs.push({ x: width * 0.5, y: height * 0.64, rx: 115, ry: 52 });
  } else if (mapStyle === 'ocean-floor') {
    // Deep seabed base + tall coral spires & sunken ship arches
    rects.push({ x: width * 0.5, y: height * 0.83, w: width * 0.9, h: 72 });
    for (let i = 0; i < 8; i++) {
      const cx = width * (0.1 + (i / 7) * 0.8) + randRange(rng, -24, 24);
      const topY = height * randRange(rng, 0.38, 0.66);
      rects.push({ x: cx, y: (topY + height * 0.8) / 2, w: randRange(rng, 34, 56), h: height * 0.82 - topY });
      blobs.push({ x: cx, y: topY, rx: randRange(rng, 44, 72), ry: randRange(rng, 28, 42) });
      landmarks.push({ kind: 'coral', x: cx, y: topY - 24, h: 32 });
    }
  } else if (mapStyle === 'space-nexus' || mapStyle === 'cosmos-void') {
    // Sci-fi orbital deck plates at varying altitudes
    const decks = [
      { x: 0.16, y: 0.48, w: 220, h: 28 },
      { x: 0.36, y: 0.62, w: 230, h: 26 },
      { x: 0.5, y: 0.38, w: 210, h: 26 },
      { x: 0.64, y: 0.62, w: 230, h: 26 },
      { x: 0.84, y: 0.48, w: 220, h: 28 },
      { x: 0.5, y: 0.76, w: 340, h: 32 },
    ];
    for (const d of decks) {
      rects.push({ x: width * d.x, y: height * d.y, w: d.w, h: d.h });
      blobs.push({ x: width * d.x, y: height * d.y + 18, rx: d.w * 0.36, ry: 24 });
    }
  } else if (mapStyle === 'kharazi-jungle') {
    // Multi-tier jungle canopy platforms + trunk pillars
    for (let i = 0; i < 7; i++) {
      const cx = width * (0.1 + (i / 6) * 0.8);
      const canopyY = height * (i % 2 === 0 ? 0.44 : 0.62) + randRange(rng, -22, 22);
      blobs.push({ x: cx, y: canopyY, rx: randRange(rng, 88, 128), ry: randRange(rng, 32, 48) });
      rects.push({ x: cx, y: (canopyY + height * 0.84) / 2, w: 32, h: height * 0.84 - canopyY });
      blobs.push({ x: cx, y: height * 0.84, rx: 120, ry: 68 });
      landmarks.push({ kind: 'tree', x: cx, y: canopyY - 30, h: 46 });
    }
  } else if (mapStyle === 'alien-world') {
    // Bioluminescent ovoid pods floating at staggered altitudes
    for (let i = 0; i < 8; i++) {
      const px = width * (0.1 + (i / 7) * 0.8) + randRange(rng, -25, 25);
      const py = height * randRange(rng, 0.34, 0.7);
      const rx = randRange(rng, 78, 118);
      const ry = randRange(rng, 52, 84);
      blobs.push({ x: px, y: py, rx, ry });
      if (i % 2 === 0) {
        carves.push({ x: px, y: py + 6, rx: rx * 0.42, ry: ry * 0.34 });
      }
      landmarks.push({ kind: 'crystal', x: px, y: py - ry, h: 28 });
    }
  } else if (mapStyle === 'ghostly-halls') {
    // Gothic nave floor + tall arched colonnade roof segments
    rects.push({ x: width * 0.5, y: height * 0.82, w: width * 0.86, h: 58 });
    for (let i = 0; i < 5; i++) {
      const cx = width * (0.15 + (i / 4) * 0.7);
      rects.push({ x: cx, y: height * 0.54, w: 46, h: height * 0.52 });
      rects.push({ x: cx, y: height * 0.28, w: 145, h: 26 });
      landmarks.push({ kind: 'arch', x: cx, y: height * 0.26, h: 38 });
    }
  } else if (mapStyle === 'mos-le-harmless') {
    // Separated tropical archipelago islands
    for (let i = 0; i < 5; i++) {
      const ix = width * (0.12 + (i / 4) * 0.76) + randRange(rng, -20, 20);
      const iy = height * randRange(rng, 0.54, 0.7);
      blobs.push({ x: ix, y: iy, rx: randRange(rng, 105, 145), ry: randRange(rng, 68, 98) });
      blobs.push({ x: ix, y: height * 0.85, rx: randRange(rng, 120, 165), ry: 80 });
      landmarks.push({ kind: 'tree', x: ix, y: iy - 65, h: 48 });
    }
  } else if (mapStyle === 'wasteland') {
    // Industrial ruins, broken highway slabs & jagged craters
    for (let i = 0; i < 10; i++) {
      const px = width * (0.08 + (i / 9) * 0.84);
      const py = height * (0.64 + (i % 3) * 0.06);
      blobs.push({ x: px, y: py, rx: randRange(rng, 95, 138), ry: randRange(rng, 85, 125) });
      if (i % 2 === 1) {
        rects.push({ x: px, y: py - 70, w: 140, h: 22 });
      }
    }
    for (let i = 0; i < 5; i++) {
      carves.push({
        x: width * randRange(rng, 0.16, 0.84),
        y: height * randRange(rng, 0.56, 0.74),
        rx: randRange(rng, 32, 54),
        ry: randRange(rng, 22, 34),
      });
    }
  } else {
    // Rolling connected hills (grassy-hills, snowy-hills, murky-swamp, graveyard, desert-sands)
    const segments = 14;
    const isLowSwamp = mapStyle === 'murky-swamp';
    const baseRatio = isLowSwamp ? 0.68 : 0.58;
    const waveAmp = isLowSwamp ? 0.09 : 0.16;
    for (let i = 0; i <= segments; i++) {
      const px = width * (0.07 + (i / segments) * 0.86);
      const hillWave = Math.sin((i / segments) * Math.PI * 2.4 + randRange(rng, -0.4, 0.4));
      const py = height * (baseRatio + hillWave * waveAmp) + randRange(rng, -28, 28);
      blobs.push({
        x: px,
        y: py,
        rx: randRange(rng, 92, 148),
        ry: randRange(rng, 82, 145),
      });
      blobs.push({
        x: px + randRange(rng, -36, 36),
        y: height * 0.84,
        rx: randRange(rng, 105, 160),
        ry: randRange(rng, 95, 135),
      });
      if (i % 3 === 1) {
        landmarks.push({
          kind: mapStyle === 'graveyard' ? 'tombstone' : 'tree',
          x: px,
          y: py - 72,
          h: mapStyle === 'graveyard' ? 28 : 42,
        });
      }
    }
    if (mapStyle === 'graveyard') {
      for (let i = 0; i < 4; i++) {
        carves.push({
          x: width * randRange(rng, 0.18, 0.82),
          y: height * randRange(rng, 0.56, 0.74),
          rx: randRange(rng, 28, 46),
          ry: randRange(rng, 18, 28),
        });
      }
    }
  }

  return { blobs, rects, carves, landmarks };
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
    ctx.beginPath();
    ctx.arc(moonX - 14, moonY - 8, 9, 0, Math.PI * 2);
    ctx.arc(moonX + 12, moonY + 10, 11, 0, Math.PI * 2);
    ctx.arc(moonX + 4, moonY - 18, 6, 0, Math.PI * 2);
    ctx.fill();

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
