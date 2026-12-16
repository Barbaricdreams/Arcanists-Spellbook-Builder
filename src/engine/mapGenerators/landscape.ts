import type { MapStyleId } from '../../types/match';
import type { MapPalette } from './index';

type Brush = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const noise = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function shape(g: Brush, ink: string, ...xy: number[]) {
  g.fillStyle = ink;
  g.beginPath();
  g.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) g.lineTo(xy[i], xy[i + 1]);
  g.closePath();
  g.fill();
}

// One continuous scalloped contour, with the sunlit edge receding into haze.
export function drawCloudBank(g: Brush, x: number, y: number, scale: number, warm: boolean) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  for (let j = 0; j < 2; j++) {
    const wash = g.createLinearGradient(0, -48, 0, 18);
    wash.addColorStop(0, warm ? '#ffc58b99' : '#fffffce6');
    wash.addColorStop(1, warm ? '#9e524f33' : '#caeaff22');
    g.fillStyle = j ? wash : warm ? '#792f392b' : '#43689c20';
    g.beginPath();
    g.moveTo(-148, 18);
    g.bezierCurveTo(-128, 9, -106, 14, -96, 6);
    g.quadraticCurveTo(-88, -6, -62, -5);
    g.bezierCurveTo(-56, -29, -33, -30, -23, -23);
    g.bezierCurveTo(-4, -72, 54, -54, 57, -20);
    g.bezierCurveTo(76, -23, 90, -12, 94, 3);
    g.quadraticCurveTo(117, 0, 132, 14);
    g.lineTo(175, 18);
    g.quadraticCurveTo(23, 25, -148, 18);
    g.fill();
    g.translate(3, -6);
  }
  g.restore();
}

function turret(g: Brush, x: number, base: number, w: number, h: number, flag: boolean, night: boolean) {
  const dark = night ? '#26244f' : '#516696';
  const wall = night ? '#534781' : '#93a7c2';
  const rim = night ? '#9c8ae0' : '#edf0dc';
  const roof = night ? '#403366' : '#675781';
  const y = base - h;
  g.fillStyle = wall;
  g.fillRect(x - w, y, w * 2, h);
  g.fillStyle = dark;
  g.fillRect(x - w, y, w * 1.13, h);
  g.fillRect(x - w * 1.18, y - 3, w * 2.36, 6);
  g.fillStyle = rim;
  g.fillRect(x + w - 2, y, 2, h);
  g.fillRect(x - w, y + 10, 2 * w, 1.6);
  const spire = y - w * (flag ? 4.1 : 2.6);
  shape(g, roof, x - w * 1.45, y - 2, x - w * 0.7, y - w, x, spire, x + w * 0.78, y - w, x + w * 1.45, y - 2);
  shape(g, night ? '#8171bf' : '#ba8295', x, spire, x + w * 0.78, y - w, x + w * 1.45, y - 2, x + 2, y - 2);
  g.fillStyle = dark;
  g.fillRect(x - 0.9, spire - 14, 1.8, 17);
  if (flag) shape(g, night ? '#f7bb84' : '#c55b69', x, spire - 14, x + 12, spire - 16, x + 31, spire - 10, x + 17, spire - 8, x + 23, spire - 3, x, spire - 5);
  for (let k = 16; k < h - 7; k += 19) {
    g.fillStyle = night ? '#ffe3aa' : '#44537d';
    g.fillRect(x + 3, y + k, 3, 7);
    g.fillRect(x - 6, y + k, 3, 7);
  }
}

function citadel(g: Brush, x: number, y: number, scale: number, night: boolean, floating: boolean) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  const rock = night ? '#332755' : '#536f96';
  const edge = night ? '#7564a6' : '#8fb2be';
  if (floating) {
    // Hanging rock, split mineral keel and two streams trailing off into mist.
    for (const dx of [-74, 54]) {
      const water = g.createLinearGradient(0, 6, 0, 218);
      water.addColorStop(0, night ? '#92fcffba' : '#faffffdc');
      water.addColorStop(1, '#abffff00');
      g.fillStyle = water;
      for (let i = 0; i < 4; i++) g.fillRect(dx + i * 4, 2, 1 + i % 3, 223);
    }
    shape(g, rock, -117, -5, 110, 0, 76, 37, 37, 46, 13, 98, -3, 78, -15, 113, -54, 43, -88, 31);
    shape(g, edge, 15, 2, 86, 6, 43, 30, 13, 98, 24, 39, 4, 56);
    for (let i = 0; i < 8; i++) {
      const dx = (i % 2 ? 1 : -1) * (50 + noise(i) * 100), dy = noise(i + 22) * 55 + 20;
      const r = 3 + noise(5 * i) * 6;
      shape(g, rock, dx - r, dy, dx + r, dy - 2, dx, dy + r * 2);
    }
  } else {
    shape(g, rock, -230, 206, -107, 15, -65, -12, 72, -18, 138, 59, 251, 214);
    shape(g, edge, 72, -18, 138, 59, 251, 214, 74, 88, 101, 82, 47, 23);
  }
  turret(g, -45, -4, 10, 90, false, night);
  turret(g, 36, -7, 12, 105, false, night);
  turret(g, -7, -8, 17, 142, true, night);
  g.fillStyle = rock;
  g.fillRect(-80, -48, 160, 54);
  for (let x = -80; x < 80; x += 10) g.fillRect(x, -54, 6, 9);
  for (const dx of [-75, -26, 20, 72]) turret(g, dx, 0, 10, 49 + noise(dx) * 19, false, night);
  shape(g, rock, -118, -6, -62, -13, 21, -5, 84, -12, 117, 1, 5, 17, -98, 8);
  shape(g, edge, -118, -6, -62, -13, 21, -5, 84, -12, 117, 1, 14, 3);
  g.restore();
}

// A cached illustration behind collision geometry. Coordinates include bleed for camera travel.
function paintValley(g: Brush, map: MapStyleId, palette: MapPalette, night: boolean, hot: boolean) {
  const crystal = ['arcane-crystals','space-nexus','cosmos-void','alien-world'].includes(map);
  const frosty = map === 'snowy-hills' || map === 'snowy-peaks';
  const dry = hot || map === 'desert-sands' || map === 'wasteland';
  const ocean = map === 'ocean-floor';
  const wooded = ['grassy-hills', 'elven-isles', 'kharazi-jungle', 'sky-castles', 'murky-swamp'].includes(map);
  const rock = hot ? '#73323e' : night ? '#282351' : frosty ? '#758eb8' : dry ? '#ab6557' : '#427ea6';
  const shadow = hot ? '#451f37' : night ? '#141736' : ocean ? '#144763' : dry ? '#894448' : '#345c86';
  const light = hot ? '#fc8754' : night ? '#9778ce' : dry ? '#f7bd84' : '#c2e8eb';

  g.save();
  g.translate(200, 0);
  // Irregular peaks with separate light faces and broken snow lines.
  for (let layer = 0; layer < 2; layer++) {
    g.globalAlpha = 0.32 + layer * 0.2;
    for (let i = -3; i < 14; i++) {
      const x = i * 162 + noise(i * 14 + layer) * 92;
      const tip = 292 + 110 * layer + 144 * noise(i + 43 * layer) + (ocean ? 120 : 0);
      const side = 56 + noise(i + 81) * 74;
      shape(g, rock, x - 275, 810, x - side, tip + 102, x - 54, tip + 84, x, tip,
        x + 48, tip + 43, x + side, tip + 142, x + side + 32, tip + 147, x + 307, 810);
      shape(g, light, x, tip, x + 48, tip + 43, x + side, tip + 142, x + side + 32, tip + 147,
        x + 166, tip + 260, x + 52, tip + 134, x + 65, tip + 168, x + 10, tip + 82, x + 22, tip + 86);
      if ((frosty || wooded) && !hot) {
        shape(g, '#f4fcff', x - 38, tip + 59, x, tip, x + 48, tip + 43, x + 23, tip + 32,
          x + 28, tip + 52, x - 2, tip + 26, x - 13, tip + 48, x - 15, tip + 36);
      }
    }
  }
  g.globalAlpha = 0.82;
  if (map === 'arcane-crystals' || map === 'sky-castles' || map === 'elven-isles') {
    citadel(g, 520, 319, 0.91, night, true);
  } else if (wooded || frosty || ['graveyard', 'dark-fortress', 'ghostly-halls'].includes(map)) {
    citadel(g, 476, 456, 1.03, night, false);
  }

  // Ruined colonnades sit behind the playable platforms, in the haze.
  if (map === 'arcane-crystals' || map === 'ghostly-halls' || map === 'sky-castles' || ocean) {
    g.globalAlpha = 0.34;
    for (const [x, base, scale] of [[155, 494, 0.68], [997, 435, 0.78], [1680, 562, 1.24]]) {
      g.save();
      g.translate(x, base);
      g.scale(scale, scale);
      shape(g, shadow, -124, 18, -59, -12, 88, -4, 107, 25, 60, 45, 15, 92, -24, 64, -44, 76);
      for (let i = 0; i < 4; i++) {
        const dx = -84 + i * 49;
        const h = i < 2 ? 153 : i === 2 ? 64 : 97;
        g.fillStyle = rock;
        g.fillRect(dx, -h, 23, h + 2);
        g.fillRect(dx - 6, -10, 35, 16);
        g.fillStyle = shadow;
        g.fillRect(dx, -h, 8, h - 8);
        g.fillStyle = light;
        g.fillRect(dx + 19, -h, 3, h - 8);
        if (i < 2) {
          g.fillRect(dx - 6, -h + 6, 35, 4);
          g.fillStyle = shadow;
          g.fillRect(dx - 6, -h, 35, 6);
        } else {
          shape(g, rock, dx, -h, dx + 15, -h - 10, dx + 17, -h - 3, dx + 23, -h - 7, dx + 23, -h);
        }
      }
      shape(g, rock, -95, -155, -95, -165, -49, -181, -8, -170, 9, -154);
      shape(g, light, -95, -165, -49, -184, -8, -170, -49, -178);
      g.restore();
    }
  }
  for (let layer = 0; layer < 2; layer++) {
    const ridge = (x: number) => 550 + 104 * layer + Math.sin(x * 0.007 + layer) * 44 + Math.cos(x * 0.015) * 23;
    const ink = layer ? shadow : rock;
    g.globalAlpha = layer ? 0.75 : 0.56;
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(-210, 1000);
    for (let x = -210; x < 1830; x += 12) g.lineTo(x, ridge(x));
    g.lineTo(1830, 1000);
    g.fill();
    for (let i = -18; i < 155; i++) {
      const x = i * 13 + 7 * noise(i);
      const y = ridge(x) + 9;
      const h = (0.4 + noise(i * 7 + layer)) * (32 + layer * 22);
      if (crystal || dry || ocean) {
        if (i % 4 !== 0) continue;
        const lift = h * (crystal ? 3.4 : 1.7), tip = x + 56 * Math.sin(i * 7);
        shape(g, ink, x - 46, y + 42, tip - 22, y - lift * 0.75, tip, y - lift, tip + 21, y - lift * 0.65, x + 54, y + 45);
        shape(g, light, tip - 22, y - lift * 0.75, tip, y - lift, x - 10, y - 12);
      } else {
        shape(g, ink, x - h * 0.34, y, x - 5, y - h * 0.46, x - h * 0.22, y - h * 0.4,
          x, y - h, x + h * 0.22, y - h * 0.4, x + 6, y - h * 0.45, x + h * 0.36, y);
      }
    }
  }
  g.globalAlpha = 1;
  const haze = g.createLinearGradient(0, 315, 0, 850);
  haze.addColorStop(0, palette.skyBottom + '00');
  haze.addColorStop(0.42, palette.skyBottom + '5a');
  haze.addColorStop(1, shadow);
  g.fillStyle = haze;
  g.fillRect(-210, 315, 2040, 680);
  g.restore();
}

let cache: { key: MapStyleId; canvas: HTMLCanvasElement } | undefined;

export function drawValley(g: Brush, map: MapStyleId, palette: MapPalette, night: boolean, hot: boolean,
  width: number, height: number, camX: number, camY: number) {
  if (cache?.key !== map && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 2000;
    canvas.height = 960;
    const layer = canvas.getContext('2d');
    if (layer) {
      paintValley(layer, map, palette, night, hot);
      cache = { key: map, canvas };
    }
  }
  const shift = Math.max(-152, Math.min(152, (camX - 800) * 0.11));
  g.save();
  g.scale(width / 1600, height / 900);
  g.translate(-200 - shift, Math.max(-50, Math.min(0, -camY * 0.045)));
  if (cache?.key === map) g.drawImage(cache.canvas, 0, 0);
  else paintValley(g, map, palette, night, hot);
  g.restore();
}

// The decorative pass is clipped to terrain alpha and runs once, before play.
export function paintStrata(g: Brush, map: MapStyleId, palette: MapPalette, width: number, height: number,
  mask: Uint8Array, seed: number) {
  const gems = ['arcane-crystals','alien-world','space-nexus','cosmos-void'].includes(map);
  const hot = map === 'volcano' || map === 'giants-mountains';
  const masonry = ['dark-fortress','sky-castles','ghostly-halls'].includes(map);
  const color = gems ? '#ab90ff' : hot ? '#ffaf65' : palette.crustColor;
  g.save();
  g.globalCompositeOperation = 'source-atop';
  // Long, broken shelves follow the exposed surface instead of repeating a tile.
  for (let x = 0; x < width; x++) {
    let depth = 0;
    const drift = 7 * Math.sin(x * 0.036) + 3 * Math.sin(x * 0.127);
    for (let y = 0; y < height; y++) {
      if (!mask[y * width + x]) {
        depth = 0;
        continue;
      }
      depth++;
      if (depth === 1) {
        g.fillStyle = '#130b2280';
        g.fillRect(x, y + 5, 1, 18 + drift);
        g.fillStyle = gems ? '#8a74f659' : '#ffca7435';
        g.fillRect(x, y + 23 + drift, 1, 3);
        if (!masonry) {
          g.fillStyle = '#130c2029';
          g.fillRect(x, y + 26 + drift, 1, 30 + Math.sin(x * 0.059) * 9);
        }
      }
      if ((x === 0 || !mask[y * width + x - 1]) || (x + 1 === width || !mask[y * width + x + 1])) {
        const left = x === 0 || !mask[y * width + x - 1];
        g.fillStyle = left ? '#ffffff18' : '#170e2945';
        g.fillRect(left ? x : x - 7, y, 8, 1);
      }
    }
  }
  for (let i = 0; i < width * height / 1450; i++) {
    const x = Math.floor(noise(i + seed) * width), y = Math.floor(noise(i + seed + 840) * height);
    if (!mask[y * width + x] || !mask[(y - 9) * width + x]) continue;
    const w = 3 + noise(i + 88) * 19, h = 2 + noise(i + 5) * 10;
    if (gems || hot) {
      const hi = i % 9 === 0;
      shape(g, hi ? color + '8a' : '#ad9eff20', x - w, y, x + 1, y - h, x + w, y - 5, x + w * 0.2, y + h);
      shape(g, hi ? '#d5f6ffa0' : '#16122c66', x - w, y, x + 1, y - h, x + w * 0.2, y + h);
      if (hi) shape(g, '#f5f4ffa0', x - w, y, x + 1, y - h, x + 6, y - h, x + 1, y - h + 2);
    } else if (!masonry) {
      g.fillStyle = '#27182a3d';
      g.beginPath();
      g.ellipse(x, y, w * 0.57, h * 0.5, noise(i) - 0.5, 0, TAU);
      g.fill();
      g.fillStyle = '#ffe5b839';
      g.fillRect(x - w / 3, y - h * 0.42, w * 0.46, 1.7);
    }
  }
  g.restore();
}

export function drawOak(g: Brush, x: number, y: number, size: number, swamp: boolean) {
  g.save();
  g.translate(x, y);
  const s = Math.max(0.68, size / 56) * (0.85 + noise(x) * 0.45);
  g.scale(s * (noise(x + 8) > 0.5 ? 1 : -1), s);
  shape(g, '#352132', -14, 0, -6, -7, -3, -23, -19, -42, -4, -34, -1, -50, 5, -33, 22, -44, 6, -23, 6, -8, 13, 0);
  shape(g, '#9c6039', -9, -2, -4, -8, -1, -23, -9, -34, 3, -24, 1, -9, 5, -2);
  const colors = swamp ? ['#152a28','#28573f','#507747','#89a64f'] : ['#123b36','#216742','#519739','#98c83d'];
  for (const [dx,dy,r] of [[-18,-35,15],[14,-43,19],[-7,-54,21],[3,-35,14]]) {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = colors[i];
      g.beginPath();
      g.ellipse(dx - i, dy - 2.6 * i, r - i * 2, r * 0.9 - i * 2.8, 0.3 * Math.sin(dx), 0, TAU);
      g.fill();
    }
    for (let j = 0; j < 10; j++) {
      const a = noise(x + dx + j) * TAU;
      g.fillStyle = colors[Math.sin(a) < 0 ? 3 : 1];
      g.beginPath();
      g.ellipse(dx + Math.cos(a) * r * 0.76, dy + Math.sin(a) * r * 0.72, 4, 2.3, a, 0, TAU);
      g.fill();
    }
  }
  g.restore();
}
