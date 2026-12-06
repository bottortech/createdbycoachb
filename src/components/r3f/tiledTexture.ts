import * as THREE from "three";

// Real-world tile sizes (meters) for the gallery's 3:2 (512×341) surface
// textures. Walls show one tile per full 3.6m height; floors and ceilings
// one per 3×2m. Every surface then has the same grain/marble scale, however
// long it is — a single shared texture with one repeat setting stretched the
// grain ~9m on the long walls and squeezed it on the short ones.
const TILE = {
  wall: [5.4, 3.6],
  surface: [3, 2],
} as const;

const cache = new Map<string, THREE.Texture>();

/**
 * A copy of `tex` repeated to suit a plane of `w`×`h` meters. Copies share
 * the image (one download, one GPU upload); only the UV repeat differs.
 * Cached per texture + repeat, so identical surfaces share one copy.
 */
export function tile(tex: THREE.Texture, w: number, h: number, kind: keyof typeof TILE): THREE.Texture {
  const [tw, th] = TILE[kind];
  const rx = Math.max(0.25, Math.round((w / tw) * 100) / 100);
  const ry = Math.max(0.25, Math.round((h / th) * 100) / 100);
  const key = `${tex.uuid}:${rx}:${ry}`;
  let t = cache.get(key);
  if (!t) {
    t = tex.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    // No needsUpdate: the copy shares the original's already-loaded image
    // (useTexture resolves only once loaded); flagging it would re-upload
    // that image for every copy.
    cache.set(key, t);
  }
  return t;
}
