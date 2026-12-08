// The gallery guard's patrol: walks a loop, stopping in front of each gallery
// and side room. Plain state + math (no three.js), updated once a frame by
// GalleryGuard.tsx and read by everything that moves the visitor.
//
// Guard and visitor never walk through each other: each plans its route
// around the other, and GUARD_GAP is a hard limit on top (a step that would
// bring them closer than that isn't taken).
import { findPath, isWalkable, type XZ } from "./navPath";
import { resolveMove, type BoxCollider } from "./collision";

/** Closest the guard's and visitor's centers may get (two 0.3m bodies + a hair). */
export const GUARD_GAP = 0.65;
/** Routes are planned to keep this far from the other person. */
const AVOID_RADIUS = 0.9;
const GUARD_SPEED = 1.0; // m/s — an unhurried stroll
const TURN_RATE = 5;
const REPLAN_EVERY = 0.5; // s

/** Where he stops, in order, and the direction he faces (yaw: 0 = +z).
 *  Beside each opening, never in it, and clear of every tour stop. */
export const GUARD_POSTS: readonly { name: string; at: XZ; yaw: number; dwell: number }[] = [
  { name: "Gallery III", at: [-3.0, 0.45], yaw: Math.PI, dwell: 8 },
  { name: "Gallery II", at: [-4.6, -3.4], yaw: 0, dwell: 8 },
  { name: "AI Predictions Wing", at: [-0.9, -3.4], yaw: 0, dwell: 8 },
  { name: "Tech Vault", at: [5.65, -3.4], yaw: 0, dwell: 8 },
  { name: "Main Gallery", at: [5.5, 0.4], yaw: Math.PI, dwell: 8 },
];

export interface GuardState {
  x: number;
  z: number;
  yaw: number;
  walking: boolean;
  post: number;
  dwell: number;
  path: XZ[];
  replanIn: number;
  /** Seconds he's been held up by the visitor. */
  stuck: number;
  /** Seconds left of stepping back to let them by. */
  backing: number;
}

export const createGuard = (): GuardState => ({
  x: GUARD_POSTS[0].at[0],
  z: GUARD_POSTS[0].at[1],
  yaw: GUARD_POSTS[0].yaw,
  walking: false,
  post: 0,
  dwell: 4,
  path: [],
  replanIn: 0,
  stuck: 0,
  backing: 0,
});

// The guard currently in the gallery (null until he has loaded).
let active: GuardState | null = null;
export function setActiveGuard(g: GuardState | null) {
  active = g;
}

const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

/** True if the first `ahead` meters of from→points pass within `gap` of (ox, oz). */
function routeMeets(from: XZ, points: readonly XZ[], ahead: number, ox: number, oz: number, gap: number): boolean {
  let [x, z] = from;
  let left = ahead;
  for (const [px, pz] of points) {
    const seg = dist(x, z, px, pz);
    const len = Math.min(seg, left);
    if (seg > 1e-6) {
      // Closest point of this stretch to the other person.
      const ux = (px - x) / seg;
      const uz = (pz - z) / seg;
      const t = Math.min(len, Math.max(0, (ox - x) * ux + (oz - z) * uz));
      if (dist(x + ux * t, z + uz * t, ox, oz) < gap) return true;
    }
    left -= len;
    if (left <= 0) return false;
    x = px;
    z = pz;
  }
  return false;
}

function turnToward(g: GuardState, yaw: number, dt: number) {
  const d = Math.atan2(Math.sin(yaw - g.yaw), Math.cos(yaw - g.yaw));
  g.yaw += d * (1 - Math.exp(-TURN_RATE * dt));
}

/** One step directly away from the visitor, or as near to that as walls allow. */
function stepAway(g: GuardState, dt: number, vx: number, vz: number, gap: number) {
  const away = gap > 1e-3 ? Math.atan2(g.x - vx, g.z - vz) : 0;
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.5, -1.5]) {
    const x = g.x + Math.sin(away + turn) * GUARD_SPEED * dt;
    const z = g.z + Math.cos(away + turn) * GUARD_SPEED * dt;
    if (!isWalkable([x, z])) continue;
    turnToward(g, away + turn, dt);
    g.x = x;
    g.z = z;
    g.walking = true;
    g.path = [];
    g.replanIn = 0;
    return;
  }
}

/** Advances the patrol one frame, given where the visitor is. */
export function updateGuard(g: GuardState, dt: number, vx: number, vz: number) {
  g.walking = false;
  g.replanIn -= dt;
  const gap = dist(g.x, g.z, vx, vz);

  // Give way: someone was placed on top of him (map arrival, leaving a
  // room), or they met head-on and neither can pass. Without the second
  // case both would stand there for good, stalling the auto tour.
  g.backing -= dt;
  if (gap < GUARD_GAP - 0.02 || (g.backing > 0 && gap < 2)) {
    stepAway(g, dt, vx, vz, gap);
    return;
  }

  if (g.dwell > 0) {
    g.dwell -= dt;
    turnToward(g, GUARD_POSTS[g.post].yaw, dt);
    if (g.dwell <= 0) {
      g.post = (g.post + 1) % GUARD_POSTS.length;
      g.path = [];
      g.replanIn = 0;
    }
    return;
  }

  // Plan, or re-plan around the visitor when they're in the way.
  const here: XZ = [g.x, g.z];
  if (g.replanIn <= 0 && (!g.path.length || routeMeets(here, g.path, 2, vx, vz, GUARD_GAP + 0.1))) {
    g.path = findPath(here, GUARD_POSTS[g.post].at, { x: vx, z: vz, r: AVOID_RADIUS });
    g.replanIn = REPLAN_EVERY;
  }
  if (!g.path.length) return;

  const [tx, tz] = g.path[0];
  const d = dist(g.x, g.z, tx, tz);
  const step = Math.min(d, GUARD_SPEED * dt);
  if (d > 1e-4) {
    const x = g.x + ((tx - g.x) / d) * step;
    const z = g.z + ((tz - g.z) / d) * step;
    const next = dist(x, z, vx, vz);
    if (next < GUARD_GAP && next < gap) {
      g.stuck += dt;
      if (g.stuck > 0.4) {
        g.stuck = 0;
        g.backing = 1;
      }
      return;
    }
    g.stuck = 0;
    g.x = x;
    g.z = z;
    g.walking = true;
    turnToward(g, Math.atan2(tx - here[0], tz - here[1]), dt);
  }
  if (d - step < 0.01) {
    g.path.shift();
    if (!g.path.length) {
      const post = GUARD_POSTS[g.post];
      // At the post (or as near as the visitor standing there allows).
      if (dist(g.x, g.z, post.at[0], post.at[1]) < 1.6) g.dwell = post.dwell;
    }
  }
}

// ── Visitor side ──────────────────────────────────────────────────────

/** The guard as something to plan a route around, if he's there. */
export const guardToAvoid = () => (active ? { x: active.x, z: active.z, r: AVOID_RADIUS } : undefined);

/** The guard is on, or right beside, the next stretch of this route. */
export const guardOnRoute = (from: XZ, points: readonly XZ[]) =>
  !!active && routeMeets(from, points, 2, active.x, active.z, GUARD_GAP + 0.1);

/** Moving from → to would walk into the guard. */
export function guardBlocks(fromX: number, fromZ: number, toX: number, toZ: number): boolean {
  if (!active) return false;
  const next = dist(toX, toZ, active.x, active.z);
  return next < GUARD_GAP && next < dist(fromX, fromZ, active.x, active.z);
}

/** Free walking: slides the visitor around the guard instead of through him. */
export function slideAroundGuard(from: { x: number; z: number }, to: { x: number; z: number }, colliders: BoxCollider[], radius: number): { x: number; z: number } {
  if (!active || !guardBlocks(from.x, from.z, to.x, to.z)) return to;
  const d = dist(to.x, to.z, active.x, active.z);
  if (d < 1e-3) return from;
  const keep = Math.min(GUARD_GAP, dist(from.x, from.z, active.x, active.z));
  const px = active.x + ((to.x - active.x) / d) * keep;
  const pz = active.z + ((to.z - active.z) / d) * keep;
  const slid = resolveMove(from.x, from.z, px - from.x, pz - from.z, colliders, radius);
  // A wall cut the slide short and left them too close: stay put.
  return dist(slid.x, slid.z, active.x, active.z) < keep - 1e-3 ? from : slid;
}
