import type {
  WizardHatId,
  WizardHeadId,
  WizardLeftHandId,
  WizardOutfit,
  WizardRightHandId,
  WizardRobeId,
} from '../types/match';

const OUTFIT_STORAGE_KEY = 'arcanists_wizard_outfit_v1';

export const DEFAULT_WIZARD_OUTFIT: WizardOutfit = {
  hat: 'pointed',
  head: 'classic',
  robe: 'classic',
  leftHand: 'orb',
  rightHand: 'staff',
  primaryColor: '#38bdf8',
  secondaryColor: '#1e1b4b',
  accentColor: '#ffd447',
};

export const HAT_OPTIONS: Array<{ id: WizardHatId; label: string }> = [
  { id: 'pointed', label: 'Arcane Pointed' },
  { id: 'hood', label: 'Shadow Hood' },
  { id: 'crown', label: 'Royal Crown' },
  { id: 'horns', label: 'Demon Horns' },
  { id: 'pirate', label: 'Tricorne' },
  { id: 'santa', label: 'Festive Cap' },
  { id: 'lich-skull', label: 'Lich Crest' },
  { id: 'halo', label: 'Seraph Halo' },
];

export const HEAD_OPTIONS: Array<{ id: WizardHeadId; label: string }> = [
  { id: 'classic', label: 'Arcanist' },
  { id: 'bearded', label: 'Archmage Beard' },
  { id: 'visor', label: 'Knight Visor' },
  { id: 'masked', label: 'Rogue Mask' },
  { id: 'skull', label: 'Bone Skull' },
  { id: 'elven', label: 'Elven Sage' },
];

export const ROBE_OPTIONS: Array<{ id: WizardRobeId; label: string }> = [
  { id: 'classic', label: 'Classic Vestments' },
  { id: 'battlemage', label: 'Battlemage Cape' },
  { id: 'cloak', label: 'Mist Cloak' },
  { id: 'scholar', label: 'Grand Scholar' },
  { id: 'archlich', label: 'Archlich Shroud' },
  { id: 'plate', label: 'Runic Plate' },
];

export const LEFT_HAND_OPTIONS: Array<{ id: WizardLeftHandId; label: string }> = [
  { id: 'none', label: 'Empty' },
  { id: 'orb', label: 'Mana Orb' },
  { id: 'grimoire', label: 'Spellbook' },
  { id: 'shield', label: 'Aegis Buckler' },
  { id: 'lantern', label: 'Soul Lantern' },
];

export const RIGHT_HAND_OPTIONS: Array<{ id: WizardRightHandId; label: string }> = [
  { id: 'staff', label: 'Elder Staff' },
  { id: 'wand', label: 'Star Wand' },
  { id: 'scepter', label: 'Sun Scepter' },
  { id: 'scythe', label: 'Reaper Scythe' },
  { id: 'runeblade', label: 'Runeblade' },
];

export const OUTFIT_COLOR_SWATCHES = [
  '#38bdf8',
  '#f97316',
  '#22c55e',
  '#c084fc',
  '#ef4444',
  '#eab308',
  '#14b8a6',
  '#6366f1',
  '#1e1b4b',
  '#f8fafc',
];

export function loadSavedOutfit(): WizardOutfit {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_WIZARD_OUTFIT };
    }
    const raw = window.localStorage.getItem(OUTFIT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_WIZARD_OUTFIT };
    const parsed = JSON.parse(raw) as Partial<WizardOutfit>;
    return {
      ...DEFAULT_WIZARD_OUTFIT,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_WIZARD_OUTFIT };
  }
}

export function saveOutfit(outfit: WizardOutfit): WizardOutfit {
  const clean: WizardOutfit = {
    ...DEFAULT_WIZARD_OUTFIT,
    ...outfit,
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(OUTFIT_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function randomizeOutfit(seed = Date.now()): WizardOutfit {
  let state = seed >>> 0;
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const pick = <T,>(arr: T[]): T => arr[Math.floor(next() * arr.length)];
  return {
    hat: pick(HAT_OPTIONS).id,
    head: pick(HEAD_OPTIONS).id,
    robe: pick(ROBE_OPTIONS).id,
    leftHand: pick(LEFT_HAND_OPTIONS).id,
    rightHand: pick(RIGHT_HAND_OPTIONS).id,
    primaryColor: pick(OUTFIT_COLOR_SWATCHES),
    secondaryColor: pick(OUTFIT_COLOR_SWATCHES),
    accentColor: pick(OUTFIT_COLOR_SWATCHES),
  };
}

export interface DrawOutfitOptions {
  scale?: number;
  primaryFallback?: string;
  lichForm?: boolean;
  flying?: boolean;
  walking?: boolean;
  casting?: boolean;
  castAngle?: number;
  battle?: boolean;
  hitFlash?: boolean;
  chargeColor?: string;
  timeSec?: number;
}

export function drawWizardOutfit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: 1 | -1,
  outfitInput?: WizardOutfit,
  opts: DrawOutfitOptions = {}
): void {
  const outfit = outfitInput ?? DEFAULT_WIZARD_OUTFIT;
  const scale = opts.scale ?? 1.18;
  const t = opts.timeSec ?? 0;
  const walkBob = opts.walking ? Math.sin(t * 14) * 1.8 : 0;
  const primary = opts.hitFlash
    ? '#fca5a5'
    : opts.lichForm
      ? '#581c87'
      : outfit.primaryColor || opts.primaryFallback || '#38bdf8';
  const secondary = opts.hitFlash
    ? '#ef4444'
    : opts.lichForm
      ? '#2e1065'
      : outfit.secondaryColor || '#1e1b4b';
  const accent = opts.chargeColor || outfit.accentColor || '#ffd447';

  ctx.save();
  ctx.translate(x, y + walkBob);
  ctx.scale(scale * facing, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Hovering Wings for Flight / Shining Power
  if (opts.flying) {
    const flap = Math.sin(t * 7) * 3;
    ctx.fillStyle = 'rgba(224, 242, 254, 0.78)';
    ctx.strokeStyle = '#090b16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.quadraticCurveTo(-22, -14 + flap, -18, 4 + flap * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.quadraticCurveTo(22, -14 + flap, 18, 4 + flap * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Robe / Cloak back silhouette
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 2;
  if (outfit.robe === 'battlemage' || outfit.robe === 'cloak') {
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(-6, -5);
    ctx.lineTo(-14, 12);
    ctx.lineTo(-3, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Main Robe Body with shaded gradient volume
  const robeGrad = ctx.createLinearGradient(-10, -5, 10, 12);
  robeGrad.addColorStop(0, primary);
  robeGrad.addColorStop(1, secondary);
  ctx.fillStyle = robeGrad;
  ctx.beginPath();
  if (outfit.robe === 'plate') {
    ctx.moveTo(-10, 12);
    ctx.lineTo(-9, -5);
    ctx.lineTo(9, -5);
    ctx.lineTo(10, 12);
  } else if (outfit.robe === 'archlich') {
    ctx.moveTo(-11, 13);
    ctx.lineTo(-7, -5);
    ctx.lineTo(7, -5);
    ctx.lineTo(11, 13);
    ctx.lineTo(5, 10);
    ctx.lineTo(0, 13);
    ctx.lineTo(-5, 10);
  } else {
    ctx.moveTo(-10, 12);
    ctx.lineTo(-7, -4);
    ctx.lineTo(7, -4);
    ctx.lineTo(10, 12);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (opts.battle && outfit.robe !== 'plate') {
    ctx.fillStyle = '#100d2b65';
    ctx.beginPath();
    ctx.moveTo(-8.5, 11);
    ctx.lineTo(-4, 1);
    ctx.lineTo(-3, 10);
    ctx.lineTo(1, 5);
    ctx.lineTo(3, 11);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(-8.5, 9.7, 17, 1.2);
  }

  // Accent belt / stole
  ctx.fillStyle = accent;
  ctx.fillRect(-7.5, 2, 15, 2.5);
  if (outfit.robe === 'scholar') {
    ctx.fillStyle = secondary;
    ctx.fillRect(-3.5, -4, 7, 15);
  }

  // Left-hand gear (trailing side, negative X in facing coordinates)
  ctx.save();
  ctx.translate(-11, 1);
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 1.6;
  if (outfit.leftHand === 'orb') {
    const og = ctx.createRadialGradient(0, 0, 1, 0, 0, 9);
    og.addColorStop(0, '#ffffff');
    og.addColorStop(0.45, accent);
    og.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (outfit.leftHand === 'grimoire') {
    ctx.fillStyle = secondary;
    ctx.fillRect(-4, -5, 7, 9);
    ctx.strokeRect(-4, -5, 7, 9);
    ctx.fillStyle = accent;
    ctx.fillRect(-2.5, -3, 4, 2);
  } else if (outfit.leftHand === 'shield') {
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(-4, -5);
    ctx.lineTo(3, -5);
    ctx.lineTo(3, 2);
    ctx.lineTo(-0.5, 6);
    ctx.lineTo(-4, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (outfit.leftHand === 'lantern') {
    const lg = ctx.createRadialGradient(0, 1, 1, 0, 1, 10);
    lg.addColorStop(0, 'rgba(253, 224, 71, 0.75)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(0, 1, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-3, -2, 6, 7);
    ctx.strokeRect(-3, -2, 6, 7);
  }
  ctx.restore();

  // Head
  const effectiveHead: WizardHeadId = opts.lichForm ? 'skull' : outfit.head;
  ctx.fillStyle =
    effectiveHead === 'skull'
      ? '#e2e8f0'
      : effectiveHead === 'visor'
        ? '#94a3b8'
        : '#fde68a';
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -9, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (effectiveHead === 'bearded') {
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(-5, -7);
    ctx.lineTo(5, -7);
    ctx.lineTo(1, 3);
    ctx.lineTo(-3, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (effectiveHead === 'masked') {
    ctx.fillStyle = secondary;
    ctx.fillRect(-6, -9, 12, 5);
  } else if (effectiveHead === 'visor') {
    ctx.fillStyle = '#090b16';
    ctx.fillRect(-1, -11, 7, 2.2);
  } else if (effectiveHead === 'skull') {
    ctx.fillStyle = '#090b16';
    ctx.beginPath();
    ctx.arc(2.4, -9.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (effectiveHead === 'elven') {
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(-5, -10);
    ctx.lineTo(-10, -13);
    ctx.lineTo(-5, -8);
    ctx.fill();
    ctx.stroke();
  }
  if (effectiveHead !== 'visor' && effectiveHead !== 'skull') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(2.5, -9.5, 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2.1, -10.2, 0.9, 0.9);
  }

  // Hat
  const effectiveHat: WizardHatId = opts.lichForm ? 'lich-skull' : outfit.hat;
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 2;
  ctx.fillStyle = secondary;
  if (effectiveHat === 'pointed' && opts.battle) {
    ctx.beginPath();
    ctx.moveTo(-13, -12);
    ctx.quadraticCurveTo(-6, -15, -6, -21);
    ctx.quadraticCurveTo(-6, -26, -12, -27);
    ctx.quadraticCurveTo(0, -31, 5, -20);
    ctx.quadraticCurveTo(7, -15, 12, -13);
    ctx.quadraticCurveTo(0, -10, -13, -12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(-7, -27);
    ctx.quadraticCurveTo(2, -27, 4, -17);
    ctx.lineTo(-1, -17);
    ctx.quadraticCurveTo(0, -23, -7, -27);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(-6.5, -16.5, 13, 2);
    ctx.fillStyle = '#fff8cc';
    ctx.fillRect(2, -17.3, 2.5, 3.4);
  } else if (effectiveHat === 'pointed') {
    ctx.beginPath();
    ctx.moveTo(-11, -12);
    ctx.lineTo(11, -12);
    ctx.lineTo(2, -27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(-6, -14.5, 12, 2.5);
  } else if (effectiveHat === 'hood') {
    ctx.beginPath();
    ctx.arc(0, -10, 7.8, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(6, -5);
    ctx.lineTo(-7, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (effectiveHat === 'crown') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-6, -13);
    ctx.lineTo(-6, -21);
    ctx.lineTo(-2, -17);
    ctx.lineTo(0, -23);
    ctx.lineTo(2, -17);
    ctx.lineTo(6, -21);
    ctx.lineTo(6, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (effectiveHat === 'horns') {
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(-5, -13);
    ctx.quadraticCurveTo(-11, -22, -4, -25);
    ctx.quadraticCurveTo(-5, -18, -2, -14);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, -13);
    ctx.quadraticCurveTo(11, -22, 4, -25);
    ctx.quadraticCurveTo(5, -18, 2, -14);
    ctx.fill();
    ctx.stroke();
  } else if (effectiveHat === 'pirate') {
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(-12, -13);
    ctx.quadraticCurveTo(0, -23, 12, -13);
    ctx.lineTo(8, -10);
    ctx.lineTo(-8, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -15, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (effectiveHat === 'santa') {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-8, -12);
    ctx.lineTo(7, -12);
    ctx.lineTo(-4, -25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-8, -14, 15, 3);
    ctx.beginPath();
    ctx.arc(-4, -25, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (effectiveHat === 'lich-skull') {
    ctx.fillStyle = '#581c87';
    ctx.beginPath();
    ctx.moveTo(-7, -13);
    ctx.lineTo(0, -24);
    ctx.lineTo(7, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.arc(0, -16, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (effectiveHat === 'halo') {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, -19, 8, 2.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Right-hand staff / weapon (front side, positive X in facing coordinates)
  ctx.save();
  ctx.translate(10, 0);
  if (opts.casting) {
    // In facing-local coordinates, turn the staff away from the wizard's face.
    ctx.rotate(opts.castAngle === undefined ? 0.5 :
      Math.min(1.55, Math.max(0.22, 1.12 + 0.68 * Math.asin(Math.sin(opts.castAngle)))));
  }
  ctx.strokeStyle = '#090b16';
  ctx.lineWidth = 2.4;
  if (outfit.rightHand === 'staff' || outfit.rightHand === 'scepter') {
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(2, -16);
    ctx.stroke();
    const tipR = outfit.rightHand === 'scepter' ? 4.4 : 3.6;
    const tipGlow = ctx.createRadialGradient(2, -18, 0.5, 2, -18, opts.casting ? 14 : 9);
    tipGlow.addColorStop(0, '#ffffff');
    tipGlow.addColorStop(0.45, accent);
    tipGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = tipGlow;
    ctx.beginPath();
    ctx.arc(2, -18, opts.casting ? 14 : 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(2, -18, tipR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (outfit.rightHand === 'wand') {
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(4, -10);
    ctx.stroke();
    const wg = ctx.createRadialGradient(4, -11, 0.5, 4, -11, opts.casting ? 11 : 7);
    wg.addColorStop(0, '#ffffff');
    wg.addColorStop(0.5, accent);
    wg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(4, -11, opts.casting ? 11 : 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(4, -11, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (outfit.rightHand === 'scythe') {
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(1, -17);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(1, -17);
    ctx.quadraticCurveTo(13, -18, 12, -8);
    ctx.quadraticCurveTo(7, -14, 1, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (outfit.rightHand === 'runeblade') {
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(-2, 4);
    ctx.lineTo(3, 4);
    ctx.lineTo(3, -16);
    ctx.lineTo(0.5, -21);
    ctx.lineTo(-2, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(-4, 3, 9, 2.5);
  }
  ctx.restore();

  ctx.restore();
}
