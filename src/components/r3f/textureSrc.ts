// Large source images that have a lighter WebP twin in public/ (same path,
// .webp extension; ≤2048px, quality 85). The 3D gallery loads the WebP as a
// texture; the rest of the site (next/image, social previews) keeps using
// the original file, so only gallery downloads change.
const WEBP_TWINS = new Set([
  "/images/ryma-hero-virtual-studio.png", // 3.7 MB → 187 KB
  "/images/silke-vme-website.png", // 1.4 MB → 81 KB
  "/images/tech-vault.png", // 2.0 MB → 144 KB
  "/images/left-side.png", // 1.7 MB → 141 KB
  "/images/right-side.png", // 1.4 MB → 50 KB
  "/images/anime-brother.png", // 2.5 MB → 191 KB (Jamal's portrait, memorial pedestal)
]);

/** Path to load as a 3D texture: the WebP twin when there is one. */
export function textureSrc(path: string): string {
  return WEBP_TWINS.has(path) ? path.replace(/\.(png|jpe?g)$/i, ".webp") : path;
}
