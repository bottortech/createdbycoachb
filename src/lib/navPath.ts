// Walkable-route planning for scripted moves (auto tour, map jumps).
//
// Free walking already collides with GALLERY_COLLIDERS, but scripted moves
// used to travel in straight lines between stops (plus hand-placed detour
// stops), so the character could cut through walls, the entry display panel,
// the goat statue, vitrines or pedestals. Here the same colliders become an
// occupancy grid, widened by the character's radius plus a safety margin,
// and every scripted move follows an A* route around them.
import { GALLERY_COLLIDERS, CHARACTER_RADIUS_DEFAULT, type BoxCollider } from "./collision";

export type XZ = [number, number];

const CELL = 0.1;
const MIN_X = -19.6;
const MAX_X = 19.6;
const MIN_Z = -11.6;
const MAX_Z = 17.6; // Gallery III runs north to z=17
const COLS = Math.ceil((MAX_X - MIN_X) / CELL);
const ROWS = Math.ceil((MAX_Z - MIN_Z) / CELL);

/** Clearance kept from every wall/object: the character's radius plus a
 *  margin for the scripted chase cutting corners slightly. */
export const PATH_CLEARANCE = CHARACTER_RADIUS_DEFAULT + 0.1;

const colOf = (x: number) => Math.min(COLS - 1, Math.max(0, Math.floor((x - MIN_X) / CELL)));
const rowOf = (z: number) => Math.min(ROWS - 1, Math.max(0, Math.floor((z - MIN_Z) / CELL)));
const cx = (c: number) => MIN_X + (c + 0.5) * CELL;
const cz = (r: number) => MIN_Z + (r + 0.5) * CELL;

function buildGrid(colliders: BoxCollider[], clearance: number): Uint8Array {
  const blocked = new Uint8Array(COLS * ROWS);
  const c2 = clearance * clearance;
  for (const b of colliders) {
    // Only cells within the collider's widened bounds can be blocked by it.
    const c0 = colOf(b.minX - clearance), c1 = colOf(b.maxX + clearance);
    const r0 = rowOf(b.minZ - clearance), r1 = rowOf(b.maxZ + clearance);
    for (let r = r0; r <= r1; r++) {
      const z = cz(r);
      const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
      for (let c = c0; c <= c1; c++) {
        const x = cx(c);
        // Distance from the cell center to the box (0 inside it).
        const dx = Math.max(b.minX - x, 0, x - b.maxX);
        if (dx * dx + dz * dz < c2) blocked[r * COLS + c] = 1;
      }
    }
  }
  return blocked;
}

/** Blocks every open cell that can't be walked to from `seed` (e.g. the
 *  sealed strip behind the entrance wall), so nothing plans a route into —
 *  or places the character in — a pocket that's open but unreachable. */
function keepReachable(blocked: Uint8Array, seed: XZ): Uint8Array {
  const start = rowOf(seed[1]) * COLS + colOf(seed[0]);
  if (blocked[start]) return blocked;
  const reached = new Uint8Array(COLS * ROWS);
  const queue = [start];
  reached[start] = 1;
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const r = Math.floor(cur / COLS);
    const c = cur % COLS;
    if (r > 0 && !blocked[cur - COLS] && !reached[cur - COLS]) { reached[cur - COLS] = 1; queue.push(cur - COLS); }
    if (r < ROWS - 1 && !blocked[cur + COLS] && !reached[cur + COLS]) { reached[cur + COLS] = 1; queue.push(cur + COLS); }
    if (c > 0 && !blocked[cur - 1] && !reached[cur - 1]) { reached[cur - 1] = 1; queue.push(cur - 1); }
    if (c < COLS - 1 && !blocked[cur + 1] && !reached[cur + 1]) { reached[cur + 1] = 1; queue.push(cur + 1); }
  }
  for (let i = 0; i < blocked.length; i++) if (!reached[i]) blocked[i] = 1;
  return blocked;
}

// Seed: the character's spawn spot in the corridor by the entrance.
const REACHABLE_SEED: XZ = [0, -0.4];

let grid: Uint8Array | null = null;
const getGrid = () => (grid ??= keepReachable(buildGrid(GALLERY_COLLIDERS, PATH_CLEARANCE), REACHABLE_SEED));

/** The point itself if the character can stand there and reach it from the
 *  gallery; otherwise the nearest point that is. */
export function nearestWalkable([x, z]: XZ): XZ {
  if (isWalkable([x, z])) return [x, z];
  const i = nearestFree(x, z);
  return [cx(i % COLS), cz(Math.floor(i / COLS))];
}


/** True when the point is inside the walkable (cleared) area. */
export function isWalkable([x, z]: XZ): boolean {
  if (x < MIN_X || x > MAX_X || z < MIN_Z || z > MAX_Z) return false;
  return getGrid()[rowOf(z) * COLS + colOf(x)] === 0;
}

/** Nearest walkable cell to a point (breadth-first), as a cell index. */
function nearestFree(x: number, z: number): number {
  const g = getGrid();
  const start = rowOf(z) * COLS + colOf(x);
  if (!g[start]) return start;
  const seen = new Uint8Array(COLS * ROWS);
  const queue = [start];
  seen[start] = 1;
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    if (!g[cur]) return cur;
    const r = Math.floor(cur / COLS);
    const c = cur % COLS;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
      const n = nr * COLS + nc;
      if (!seen[n]) { seen[n] = 1; queue.push(n); }
    }
  }
  return start;
}

/** Straight segment stays inside the walkable area the whole way. */
export function segmentWalkable(a: XZ, b: XZ): boolean {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const steps = Math.max(1, Math.ceil(len / (CELL * 0.5)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkable([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) return false;
  }
  return true;
}

// Binary min-heap of (cell, f-score) pairs in typed arrays — no per-push
// allocation. Duplicate entries are allowed; stale ones are skipped on pop.
const HEAP_CAP = COLS * ROWS * 4;
const heapCell = new Int32Array(HEAP_CAP);
const heapF = new Float64Array(HEAP_CAP);
let heapSize = 0;
function heapPush(cell: number, f: number) {
  if (heapSize >= HEAP_CAP) return;
  let i = heapSize++;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapF[p] <= f) break;
    heapCell[i] = heapCell[p];
    heapF[i] = heapF[p];
    i = p;
  }
  heapCell[i] = cell;
  heapF[i] = f;
}
function heapPop(): number {
  const top = heapCell[0];
  const lastCell = heapCell[--heapSize];
  const lastF = heapF[heapSize];
  let i = 0;
  for (;;) {
    const l = 2 * i + 1;
    if (l >= heapSize) break;
    const r = l + 1;
    const m = r < heapSize && heapF[r] < heapF[l] ? r : l;
    if (heapF[m] >= lastF) break;
    heapCell[i] = heapCell[m];
    heapF[i] = heapF[m];
    i = m;
  }
  heapCell[i] = lastCell;
  heapF[i] = lastF;
  return top;
}

// Search state reused between calls; `stamp` marks which entries belong to
// the current search, so nothing has to be cleared between searches.
const gScore = new Float64Array(COLS * ROWS);
const came = new Int32Array(COLS * ROWS);
const seenStamp = new Uint32Array(COLS * ROWS);
const closedStamp = new Uint32Array(COLS * ROWS);
let stamp = 0;

// Slightly greedy heuristic weight: far fewer cells explored, and the route
// is straightened afterwards anyway.
const HEURISTIC_WEIGHT = 1.3;

const DR = [1, -1, 0, 0, 1, 1, -1, -1];
const DC = [0, 0, 1, -1, 1, -1, 1, -1];
const DCOST = [CELL, CELL, CELL, CELL, CELL * Math.SQRT2, CELL * Math.SQRT2, CELL * Math.SQRT2, CELL * Math.SQRT2];

/**
 * Route from `from` to `to` that keeps PATH_CLEARANCE from every wall and
 * object. Returns the corner points after `from`, ending at `to` (or at the
 * nearest walkable point to it, when `to` itself is too close to something;
 * or at the closest reachable point, when `to` is walled off — a route never
 * passes through a wall to get somewhere).
 * A direct line is returned as just [goal] when nothing is in the way.
 * `avoid` is a circle to route around for this search only.
 */
export function findPath(from: XZ, to: XZ, avoid?: { x: number; z: number; r: number }): XZ[] {
  if (!avoid) return planPath(from, to);
  // Someone standing in the way (the guard, or the visitor for the guard):
  // block their spot for this one search, then restore the grid.
  const g = getGrid();
  const marked: number[] = [];
  // Never block the walker's own spot, or the route would start by jumping.
  const r = Math.min(avoid.r, Math.hypot(from[0] - avoid.x, from[1] - avoid.z) - CELL);
  for (let row = rowOf(avoid.z - r); r > 0 && row <= rowOf(avoid.z + r); row++)
    for (let col = colOf(avoid.x - r); col <= colOf(avoid.x + r); col++) {
      const i = row * COLS + col;
      if (!g[i] && Math.hypot(cx(col) - avoid.x, cz(row) - avoid.z) < r) {
        g[i] = 1;
        marked.push(i);
      }
    }
  const path = planPath(from, to);
  for (const i of marked) g[i] = 0;
  return path;
}

function planPath(from: XZ, to: XZ): XZ[] {
  const g = getGrid();
  const s = nearestFree(from[0], from[1]);
  const t = nearestFree(to[0], to[1]);
  const goal: XZ = g[rowOf(to[1]) * COLS + colOf(to[0])] ? [cx(t % COLS), cz(Math.floor(t / COLS))] : to;
  const start: XZ = isWalkable(from) ? from : [cx(s % COLS), cz(Math.floor(s / COLS))];
  if (segmentWalkable(start, goal)) return start === from ? [goal] : [start, goal];

  // A* over 8-connected cells (no corner cutting), octile heuristic.
  stamp++;
  heapSize = 0;
  const tr = Math.floor(t / COLS);
  const tc = t % COLS;
  const h = (i: number) => {
    const dr = Math.abs(Math.floor(i / COLS) - tr);
    const dc = Math.abs((i % COLS) - tc);
    return (Math.max(dr, dc) + (Math.SQRT2 - 1) * Math.min(dr, dc)) * CELL * HEURISTIC_WEIGHT;
  };
  gScore[s] = 0;
  came[s] = -1;
  seenStamp[s] = stamp;
  heapPush(s, h(s));
  // Closest explored cell to the goal: where to go if the goal is walled off
  // from here (never cut through a wall to reach it).
  let best = s;
  let bestH = h(s);
  let found = false;
  while (heapSize) {
    const cur = heapPop();
    if (closedStamp[cur] === stamp) continue;
    if (cur === t) { found = true; break; }
    closedStamp[cur] = stamp;
    const hc = h(cur);
    if (hc < bestH) { bestH = hc; best = cur; }
    const r = Math.floor(cur / COLS);
    const c = cur % COLS;
    for (let d = 0; d < 8; d++) {
      const dr = DR[d];
      const dc = DC[d];
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
      const n = nr * COLS + nc;
      if (g[n] || closedStamp[n] === stamp) continue;
      if (dr && dc && (g[r * COLS + nc] || g[nr * COLS + c])) continue; // no squeezing past corners
      const tentative = gScore[cur] + DCOST[d];
      if (seenStamp[n] !== stamp || tentative < gScore[n]) {
        seenStamp[n] = stamp;
        came[n] = cur;
        gScore[n] = tentative;
        heapPush(n, tentative + h(n));
      }
    }
  }
  const end = found ? t : best;
  const endPoint: XZ = found ? goal : [cx(end % COLS), cz(Math.floor(end / COLS))];

  const cells: XZ[] = [];
  for (let i = end; i !== -1; i = came[i]) cells.push([cx(i % COLS), cz(Math.floor(i / COLS))]);
  cells.reverse();
  cells[0] = start;
  cells[cells.length - 1] = endPoint;
  if (cells.length === 1) return [endPoint];

  // String-pull: keep only the corners needed for clear straight segments.
  const out: XZ[] = [];
  let anchor = cells[0];
  let i = 1;
  while (i < cells.length) {
    let j = i;
    while (j + 1 < cells.length && segmentWalkable(anchor, cells[j + 1])) j++;
    out.push(cells[j]);
    anchor = cells[j];
    i = j + 1;
  }
  return start === from ? out : [start, ...out];
}
