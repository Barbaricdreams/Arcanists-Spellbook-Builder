const FAMILIAR_ICON_FILES: Record<string, string> = {
  arcane: 'unstable-portal.png',
  flame: 'harpy.png',
  stone: 'pet-rock.png',
  storm: 'storm-cloud.png',
  frost: 'frost-sprite.png',
  underdark: 'soul-jar.png',
  overlight: 'cherub.png',
  nature: 'tranquility.png',
  seas: 'seahorse.png',
  cogs: 'timepiece.png',
  seasons: 'raven.png',
  illusion: 'allusion.png',
  blood: 'lifeless.png',
  wilds: 'fungus.png',
  cosmos: 'gravitation.png',
  sands: 'crab.png',
  holiday: 'ho-ho-ho.png',
};

const imageCache = new Map<string, HTMLImageElement | null>();

function loadCachedImage(relPath: string): HTMLImageElement | null {
  if (typeof Image === 'undefined' || typeof window === 'undefined') {
    return null;
  }
  const existing = imageCache.get(relPath);
  if (existing !== undefined) {
    return existing && existing.complete && existing.naturalWidth > 0 ? existing : null;
  }
  imageCache.set(relPath, null);
  const base =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL
      ? (import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const img = new Image();
  img.onload = () => {
    imageCache.set(relPath, img);
  };
  img.onerror = () => {
    imageCache.set(relPath, null);
  };
  img.src = `${normalizedBase}${relPath.replace(/^\/+/, '')}`;
  return null;
}

export function getFamiliarSprite(familiarBookId: string | null): HTMLImageElement | null {
  if (!familiarBookId) return null;
  const file = FAMILIAR_ICON_FILES[familiarBookId];
  if (!file) return null;
  return loadCachedImage(`icons/familiars/${file}`);
}
