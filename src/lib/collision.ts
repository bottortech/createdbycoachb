// Hand-rolled 2D (X/Z) AABB collision for the walkable gallery character.
// No physics library in this project, and every wall in the scene is
// axis-aligned (rotations are multiples of 90°), so a flat array of boxes
// checked with simple arithmetic is both correct and effectively free
// compared to what already stressed the GPU on weak hardware.

import { LECTERN, LECTERN_FOOTPRINT } from "@/components/r3f/predictionsLayout";
import { THEATER_SEATS, THEATER_SEAT_W } from "@/lib/seats";

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

const WALL_THICKNESS = 0.15;

/** A wall running along X at a fixed Z (e.g. "north wall z=1, x:0..20"). */
function wallAlongX(z: number, xMin: number, xMax: number, label?: string): BoxCollider {
  const h = WALL_THICKNESS / 2;
  return { minX: xMin, maxX: xMax, minZ: z - h, maxZ: z + h, label };
}

/** A wall running along Z at a fixed X (e.g. "east end wall x=19, z:-4..1"). */
function wallAlongZ(x: number, zMin: number, zMax: number, label?: string): BoxCollider {
  const h = WALL_THICKNESS / 2;
  return { minX: x - h, maxX: x + h, minZ: zMin, maxZ: zMax, label };
}

/** A free-standing footprint (pedestal/vitrine/statue), centered on (cx, cz). */
function footprint(cx: number, cz: number, width: number, depth: number, label?: string): BoxCollider {
  return { minX: cx - width / 2, maxX: cx + width / 2, minZ: cz - depth / 2, maxZ: cz + depth / 2, label };
}

const GZ = -1.5;

// Full-height room walls (H=3.6) — block both the ground-level character
// and the 3rd-person camera (which sits at ~1.6m).
const WALLS: BoxCollider[] = [
  // --- Entry ---
  wallAlongX(-1, -0.95, 0.95, "entry display panel"),

  // --- Gallery III — open wing north off the entrance (x:-3.75..1.25, z:1..17) ---
  wallAlongZ(-3.75, 1, 17, "gallery III west wall"),
  wallAlongZ(1.25, 1, 17, "gallery III east wall"),
  wallAlongX(17, -3.75, 1.25, "gallery III end wall"),
  footprint(-3.75, 1, 0.38, 0.38, "gallery III west pilaster"),
  footprint(1.25, 1, 0.38, 0.38, "gallery III east pilaster"),

  // --- Main Gallery corridor (x:0..19, z:-4..1) ---
  wallAlongX(1, 1.25, 20, "main gallery north wall (east of Gallery III)"),
  wallAlongX(-4, 0, 3, "main gallery south wall (west of Tech Vault doorway)"),
  wallAlongX(-4, 5, 20, "main gallery south wall (east of Tech Vault doorway)"),
  wallAlongZ(19, -4, 1, "main gallery east end wall"),

  // --- Gallery II west wing (x:-19..0, z:-4..1) ---
  wallAlongX(1, -19, -3.75, "gallery II north wall (west of Gallery III)"),
  wallAlongX(-4, -19, -3.5, "gallery II south wall (west of Predictions doorway)"),
  wallAlongX(-4, -1.5, 0, "gallery II south wall (east of Predictions doorway)"),
  wallAlongZ(-19, -4, 1, "gallery II west end wall"),

  // --- Screening Room (x:-5..0, z:-9..-4) ---
  wallAlongX(-9, -5, 0, "predictions wing back wall"),
  wallAlongZ(-5, -9, -4, "predictions wing west wall"),
  wallAlongZ(0, -9, -4, "predictions wing east wall"),

  // --- Tech Vault (x:0.5..7.5, z:-11..-4) ---
  wallAlongZ(0.5, -11, -4, "tech vault west wall"),
  wallAlongZ(7.5, -11, -4, "tech vault east wall"),
  wallAlongX(-11, 0.5, 7.5, "tech vault back wall"),
];

// Tech Vault display vitrines — pedestal (0.3m) + glass case (1.7m) = 2.0m
// tall, taller than the camera, so these block it too, unlike the low
// furniture below.
const VITRINES: BoxCollider[] = [
  footprint(2, -10, 0.8, 0.6, "tech vault vitrine: backend"),
  footprint(4, -10, 0.8, 0.6, "tech vault vitrine: ai core"),
  footprint(6, -10, 0.8, 0.6, "tech vault vitrine: frontend"),
  footprint(1.5, -7.5, 0.8, 0.6, "tech vault vitrine: dev tools"),
  footprint(3, -7.5, 0.8, 0.6, "tech vault vitrine: payments"),
  footprint(4.5, -7.5, 0.8, 0.6, "tech vault vitrine: game dev"),
  footprint(6, -7.5, 0.8, 0.6, "tech vault vitrine: automation"),
];

// Low furniture (service pedestals ~0.6m, goat statue's tallest tier ~0.5m)
// — well under the ~1.6m camera height, so these should block the
// ground-level character but never the boom camera flying over them.
const LOW_OBSTACLES: BoxCollider[] = [
  footprint(17.5, GZ + 1.2, 0.7, 0.7, "service pedestal: connect"),
  footprint(17.5, GZ + 0.4, 0.7, 0.7, "service pedestal: enterprise"),
  footprint(17.5, GZ - 0.4, 0.7, 0.7, "service pedestal: commission"),
  footprint(17.5, GZ - 1.2, 0.7, 0.7, "service pedestal: appointments"),
  // Goat statue inside its velvet rope (posts at x 9.15..10.85, z ±0.65)
  footprint(10, GZ, 1.7, 1.3, "goat statue + velvet rope"),
  // Museum benches (1.6m × 0.45m)
  footprint(-13.25, GZ, 1.6, 0.45, "bench: gallery II"),
  footprint(12.4, GZ, 1.6, 0.45, "bench: main gallery"),
  footprint(-1.25, 12.6, 1.6, 0.45, "bench: gallery III"),
  // (The gallery guard moves, so he isn't listed here — see guardPatrol.ts.)
  footprint(-9.5, GZ, 0.85, 0.85, "memorial pendant vitrine"), // 0.55m pedestal at 1.4x scale, + margin
  // Side-room double doors, open: each leaf lies along its doorway's edge,
  // 1m into the room (DoubleDoors.tsx). Screening Room, then Tech Vault.
  footprint(-3.5 + 0.055, -4.5, 0.07, 1.0, "screening room door (west leaf)"),
  footprint(-1.5 - 0.055, -4.5, 0.07, 1.0, "screening room door (east leaf)"),
  footprint(3 + 0.055, -4.5, 0.07, 1.0, "tech vault door (west leaf)"),
  footprint(5 - 0.055, -4.5, 0.07, 1.0, "tech vault door (east leaf)"),
  // Screening Room theater seats: only the back half (backrest end, +z) is
  // solid, so the spot in front where you stand to sit stays walkable.
  ...THEATER_SEATS.map((t, i) =>
    footprint(t.x, t.z + 0.1375, THEATER_SEAT_W, 0.325, `theater seat ${i}`)
  ),
  // AI Predictions book lectern, Main Gallery aisle (predictionsLayout.ts; ~1.1m tall)
  footprint(LECTERN.x, LECTERN.z, LECTERN_FOOTPRINT.width, LECTERN_FOOTPRINT.depth, "predictions book lectern"),
];

/** Ground-level colliders for the walkable character (WASD/joystick, free mode). */
export const GALLERY_COLLIDERS: BoxCollider[] = [...WALLS, ...VITRINES, ...LOW_OBSTACLES];

/** Colliders tall enough to matter for the 3rd-person boom camera — walls and vitrines only. */
export const CAMERA_COLLIDERS: BoxCollider[] = [...WALLS, ...VITRINES];

// Colliders currently in effect for free walking and the follow camera. The
// gallery's by default; the maze room swaps in its hedges while it's open
// (setActiveColliders) and restores these when it closes.
let activeWalk: BoxCollider[] = GALLERY_COLLIDERS;
let activeCamera: BoxCollider[] = CAMERA_COLLIDERS;
export function setActiveColliders(walk: BoxCollider[] | null, camera?: BoxCollider[]) {
  activeWalk = walk ?? GALLERY_COLLIDERS;
  activeCamera = walk ? camera ?? walk : CAMERA_COLLIDERS;
}
export const getWalkColliders = () => activeWalk;

export const CHARACTER_RADIUS_DEFAULT = 0.3;

function circleHitsBox(cx: number, cz: number, r: number, b: BoxCollider): boolean {
  const closestX = Math.max(b.minX, Math.min(cx, b.maxX));
  const closestZ = Math.max(b.minZ, Math.min(cz, b.maxZ));
  const dx = cx - closestX;
  const dz = cz - closestZ;
  return dx * dx + dz * dz < r * r;
}

function isBlocked(x: number, z: number, colliders: BoxCollider[], r: number): boolean {
  for (let i = 0; i < colliders.length; i++) {
    if (circleHitsBox(x, z, r, colliders[i])) return true;
  }
  return false;
}

/**
 * Marches outward from (originX, originZ) along a unit direction up to
 * maxDist, returning the furthest distance that doesn't overlap a collider
 * (expanded by `clearance`).
 */
function findSafeDistance(
  originX: number,
  originZ: number,
  dirX: number,
  dirZ: number,
  maxDist: number,
  colliders: BoxCollider[],
  clearance: number,
  steps = 48
): number {
  let safe = 0;
  for (let i = 1; i <= steps; i++) {
    const d = (maxDist * i) / steps;
    const x = originX + dirX * d;
    const z = originZ + dirZ * d;
    if (isBlocked(x, z, colliders, clearance)) break;
    safe = d;
  }
  return safe;
}

// How much of the true available space to actually use for the camera boom.
// Using a fixed clearance buffer instead of this scales badly: a buffer
// sized for a spacious room rejects almost the entire path in a tight spot
// (rounding all the way down to 0, which puts the camera inside the
// character's own body — worse than the wall-clip this is meant to avoid).
// Scaling off the true physical limit at each spot instead means a tight
// spot just gets a proportionally tighter — but still valid — shot.
const CAMERA_SAFETY_FACTOR = 0.85;

/**
 * Safe 3rd-person boom distance for a character at (charX, charZ) facing
 * along the unit direction (dirX, dirZ), up to `maxDist`. Every STOPS camera
 * spot in the gallery was tuned for a first-person view, which never needed
 * clearance behind it — several end up too close to a wall/vitrine for a
 * fixed-distance boom, embedding the camera in the wall. This keeps every
 * stop usable (proportionally tighter framing in tight spots, full distance
 * everywhere else) without hand-tuning each one.
 */
export function findSafeCameraDistance(charX: number, charZ: number, dirX: number, dirZ: number, maxDist: number): number {
  const trueLimit = findSafeDistance(charX, charZ, dirX, dirZ, maxDist, activeCamera, 0.02);
  return Math.min(maxDist, trueLimit * CAMERA_SAFETY_FACTOR);
}

/**
 * Axis-separated move-and-slide: tries the X-only move against the current
 * Z, then the Z-only move against the (possibly just-updated) X. This is
 * what turns a diagonal walk into a wall into sliding along it, instead of
 * a hard stop the instant either axis would overlap.
 */
export function resolveMove(
  x: number,
  z: number,
  dx: number,
  dz: number,
  colliders: BoxCollider[],
  radius: number = CHARACTER_RADIUS_DEFAULT
): { x: number; z: number } {
  let nx = x;
  let nz = z;
  if (dx !== 0) {
    const tryX = x + dx;
    if (!isBlocked(tryX, nz, colliders, radius)) nx = tryX;
  }
  if (dz !== 0) {
    const tryZ = z + dz;
    if (!isBlocked(nx, tryZ, colliders, radius)) nz = tryZ;
  }
  return { x: nx, z: nz };
}
