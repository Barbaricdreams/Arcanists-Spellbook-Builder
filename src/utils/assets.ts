/**
 * Resolves a public/ asset path against Vite's BASE_URL so relative GitHub Pages
 * deployments (e.g. https://user.github.io/repo/) load icons reliably.
 */
export function resolveAssetUrl(assetPath: string): string {
  if (!assetPath) return '';
  if (/^https?:\/\//i.test(assetPath)) return assetPath;
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${assetPath.replace(/^\/+/, '')}`;
}
