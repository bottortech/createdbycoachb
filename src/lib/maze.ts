// Random hedge maze for the hidden maze room (behind the east-wall painting).
// Pure data — no three.js — so it can be generated, collided against and
// tested anywhere. A new maze is generated on every visit.
import type { BoxCollider } from "./collision";

export const MAZE_SIZE = 9; // cells per side (odd, so there's a true center cell)
export const MAZE_CELL = 2.4; // m — leaves ~2m-wide paths for the follow camera
export const MAZE_WALL = 0.4; // hedge thickness, m
export const MAZE_HEIGHT = 2.6; // hedge height, m — taller than the camera boom
// Far from the gallery (which spans z:-11..2) so neither is visible from the other.
export const MAZE_ORIGIN: [number, number] = [-(MAZE_SIZE * MAZE_CELL) / 2, 140];
// Mazes whose solution is shorter than this many cells are regenerated.
const MIN_SOLUTION_CELLS = 22;

export interface Maze {
  /** walls.n[r][c] etc: whether that side of cell (c, r) has a hedge. Row 0 is north. */
  north: boolean[][];
  west: boolean[][];
  /** Axis-aligned hedge boxes (for collisions and rendering). */
  hedges: BoxCollider[];
  start: { cell: [number, number]; pos: [number, number, number]; facing: [number, number, number] };
  goal: { cell: [number, number]; pos: [number, number, number] };
  /** Cells from start to goal (inclusive), for reference/testing. */
  solution: [number, number][];
  /** Cells holding a collectible coin — dead ends off the solution path. */
  coins: [number, number][];
}

export const MAZE_COIN_COUNT = 5;

/** Small seeded PRNG (mulberry32): same seed → same maze. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** World-space center of a cell (x, z). */
export function cellCenter(c: number, r: number): [number, number] {
  return [MAZE_ORIGIN[0] + (c + 0.5) * MAZE_CELL, MAZE_ORIGIN[1] + (r + 0.5) * MAZE_CELL];
}

/** Cell (col, row) containing a world point, or null when outside the maze. */
export function cellAt(x: number, z: number): [number, number] | null {
  const c = Math.floor((x - MAZE_ORIGIN[0]) / MAZE_CELL);
  const r = Math.floor((z - MAZE_ORIGIN[1]) / MAZE_CELL);
  return c >= 0 && c < MAZE_SIZE && r >= 0 && r < MAZE_SIZE ? [c, r] : null;
}

const N = MAZE_SIZE;
const key = (c: number, r: number) => r * N + c;

/** Open neighbours of a cell given the wall layout. */
function neighbours(north: boolean[][], west: boolean[][], c: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  if (r > 0 && !north[r][c]) out.push([c, r - 1]);
  if (r < N - 1 && !north[r + 1][c]) out.push([c, r + 1]);
  if (c > 0 && !west[r][c]) out.push([c - 1, r]);
  if (c < N - 1 && !west[r][c + 1]) out.push([c + 1, r]);
  return out;
}

/** Shortest cell path between two cells (BFS) — used for the solution and the hint. */
export function solveMaze(maze: Pick<Maze, "north" | "west">, from: [number, number], to: [number, number]): [number, number][] {
  const prev = new Map<number, number>();
  const queue: [number, number][] = [from];
  prev.set(key(...from), -1);
  while (queue.length) {
    const [c, r] = queue.shift()!;
    if (c === to[0] && r === to[1]) break;
    for (const [nc, nr] of neighbours(maze.north, maze.west, c, r)) {
      if (prev.has(key(nc, nr))) continue;
      prev.set(key(nc, nr), key(c, r));
      queue.push([nc, nr]);
    }
  }
  if (!prev.has(key(...to))) return [];
  const path: [number, number][] = [];
  for (let k = key(...to); k !== -1; k = prev.get(k)!) path.push([k % N, Math.floor(k / N)]);
  return path.reverse();
}

function carve(seed: number) {
  const rand = rng(seed);
  // north[r][c]: hedge on the north side of cell (c, r); north[N][c] is the south boundary.
  const north = Array.from({ length: N + 1 }, () => Array<boolean>(N).fill(true));
  // west[r][c]: hedge on the west side of cell (c, r); west[r][N] is the east boundary.
  const west = Array.from({ length: N }, () => Array<boolean>(N + 1).fill(true));
  const seen = new Set<number>();
  const start: [number, number] = [Math.floor(rand() * N), Math.floor(rand() * N)];
  const stack: [number, number][] = [start];
  seen.add(key(...start));
  // Recursive backtracker: long winding corridors, exactly one route between any two cells.
  while (stack.length) {
    const [c, r] = stack[stack.length - 1];
    const options = ([[0, -1], [0, 1], [-1, 0], [1, 0]] as const)
      .map(([dc, dr]) => [c + dc, r + dr] as [number, number])
      .filter(([nc, nr]) => nc >= 0 && nc < N && nr >= 0 && nr < N && !seen.has(key(nc, nr)));
    if (!options.length) { stack.pop(); continue; }
    const [nc, nr] = options[Math.floor(rand() * options.length)];
    if (nc === c) north[Math.max(r, nr)][c] = false;
    else west[r][Math.max(c, nc)] = false;
    seen.add(key(nc, nr));
    stack.push([nc, nr]);
  }
  return { north, west };
}

export function generateMaze(seed: number): Maze {
  const startCell: [number, number] = [Math.floor(N / 2), N - 1]; // middle of the south edge
  const goalCell: [number, number] = [Math.floor(N / 2), Math.floor(N / 2)]; // center
  let layout = carve(seed);
  let solution = solveMaze(layout, startCell, goalCell);
  for (let tries = 1; solution.length < MIN_SOLUTION_CELLS && tries < 200; tries++) {
    layout = carve(seed + tries * 7919);
    solution = solveMaze(layout, startCell, goalCell);
  }
  const { north, west } = layout;

  // Hedge boxes. Each wall segment spans its cell edge plus half a hedge at
  // each end, so corners close cleanly.
  const [ox, oz] = MAZE_ORIGIN;
  const h = MAZE_WALL / 2;
  const hedges: BoxCollider[] = [];
  for (let r = 0; r <= N; r++) {
    for (let c = 0; c < N; c++) {
      if (!north[r][c]) continue;
      // Entrance: leave the south boundary open at the start cell.
      if (r === N && c === startCell[0]) continue;
      const z = oz + r * MAZE_CELL;
      hedges.push({ minX: ox + c * MAZE_CELL - h, maxX: ox + (c + 1) * MAZE_CELL + h, minZ: z - h, maxZ: z + h });
    }
  }
  for (let r = 0; r < N; r++) {
    for (let c = 0; c <= N; c++) {
      if (!west[r][c]) continue;
      const x = ox + c * MAZE_CELL;
      hedges.push({ minX: x - h, maxX: x + h, minZ: oz + r * MAZE_CELL - h, maxZ: oz + (r + 1) * MAZE_CELL + h });
    }
  }
  // Small entry nook outside the south entrance, so you start just outside
  // the maze looking in (closed on three sides).
  const [sx] = cellCenter(...startCell);
  const southZ = oz + N * MAZE_CELL;
  const nookDepth = MAZE_CELL * 1.2;
  hedges.push(
    { minX: sx - MAZE_CELL / 2 - h, maxX: sx - MAZE_CELL / 2 + h, minZ: southZ, maxZ: southZ + nookDepth },
    { minX: sx + MAZE_CELL / 2 - h, maxX: sx + MAZE_CELL / 2 + h, minZ: southZ, maxZ: southZ + nookDepth },
    { minX: sx - MAZE_CELL / 2 - h, maxX: sx + MAZE_CELL / 2 + h, minZ: southZ + nookDepth - h, maxZ: southZ + nookDepth + h },
  );

  // Coins: in dead ends (one open side), never the start or goal, favouring
  // ones far from the entrance so wrong turns are worth exploring.
  const coinRand = rng(seed ^ 0x9e3779b9);
  const onPath = new Set(solution.map(([c, r]) => key(c, r)));
  const deadEnds: [number, number][] = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      if (neighbours(north, west, c, r).length === 1 && !onPath.has(key(c, r))) deadEnds.push([c, r]);
  const fromStart = (cell: [number, number]) => solveMaze({ north, west }, startCell, cell).length;
  const coins = deadEnds
    .map((cell) => ({ cell, w: fromStart(cell) + coinRand() * 6 }))
    .sort((a, b) => b.w - a.w)
    .slice(0, MAZE_COIN_COUNT)
    .map((d) => d.cell);

  const startZ = southZ + nookDepth * 0.55;
  const [gx, gz] = cellCenter(...goalCell);
  return {
    north,
    west,
    hedges,
    start: { cell: startCell, pos: [sx, 0, startZ], facing: [sx, 0, southZ - MAZE_CELL] },
    goal: { cell: goalCell, pos: [gx, 0, gz] },
    solution,
    coins,
  };
}
