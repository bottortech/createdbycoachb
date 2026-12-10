// Gallery seating: the benches and the Screening Room's theater seats a
// visitor can sit on, and the shared state GalleryScene and
// CharacterController use to sit Coach B down and stand him back up.
//
// Tapping a seat walks Coach B to a spot in front of it, facing away from
// it; once there he plays Stand To Sit, stays in Sitting Idle, and plays
// Sit To Stand before he moves again.

/** How far Stand To Sit carries the hips back (meters, for Coach B's build;
 *  AnimationController computes the exact value, ~0.49). */
const SIT_TRAVEL = 0.49;

export type SeatSide = 1 | -1; // +1 = sitting facing +z, -1 = facing -z

/** Benches: center and footprint 1.6 × 0.45, long side along X, so you sit
 *  facing +z or -z. Mirrored in src/lib/collision.ts (footprints). */
export const BENCHES: { x: number; z: number }[] = [
  { x: -13.25, z: -1.5 }, // Gallery II
  { x: 12.4, z: -1.5 }, // Main Gallery
  { x: -1.25, z: 12.6 }, // Gallery III, facing SIX
];

/** Screening Room theater seats (x:-5..0, z:-9..-4), all facing the screen
 *  (-z): two rows of four with a center aisle in line with the doorway. */
export const SCREEN = { x: -2.5, y: 1.95, z: -9 + 0.06, width: 3.2 };
export const THEATER_SEATS: { x: number; z: number }[] = [-6.9, -5.6].flatMap((z) =>
  [-4.15, -3.45, -1.55, -0.85].map((x) => ({ x, z }))
);
/** Theater seat footprint: 0.6 wide, 0.55 deep; only its back half (the
 *  backrest end) is a collider, so the stand spot in front stays walkable. */
export const THEATER_SEAT_W = 0.6;
export const THEATER_SEAT_D = 0.55;

export interface Seat {
  key: string;
  kind: "bench" | "theater";
  /** Where the hips rest. */
  x: number;
  z: number;
  side: SeatSide;
  /** Index into BENCHES or THEATER_SEATS. */
  index: number;
}

// Benches: hips 0.15 in front of the center line (so the stand spot, 0.64
// out, is just past the walking clearance). Theater seats: hips centered.
export const SEATS: Seat[] = [
  ...BENCHES.flatMap((b, i) =>
    ([1, -1] as SeatSide[]).map((side) => ({ key: `bench${i}${side > 0 ? "n" : "s"}`, kind: "bench" as const, x: b.x, z: b.z + side * 0.15, side, index: i }))
  ),
  ...THEATER_SEATS.map((t, i) => ({ key: `theater${i}`, kind: "theater" as const, x: t.x, z: t.z, side: -1 as SeatSide, index: i })),
];

export const seatStopLabel = (seat: Seat) => `__seat_${seat.key}`;

/** Where to stand, which way to face, and a held camera: for a bench, from
 *  behind it looking past him at what he faces; for a theater seat, from
 *  behind and above, looking at the screen. */
export function seatView(seat: Seat) {
  const { x, z, side } = seat;
  const avatar: [number, number, number] = [x, 0, z + side * SIT_TRAVEL];
  if (seat.kind === "theater") {
    return {
      avatar,
      facing: [x, 1.2, z + side * 3] as [number, number, number],
      camera: [x + (x < SCREEN.x ? 0.55 : -0.55), 1.95, z - side * 1.25] as [number, number, number],
      look: [SCREEN.x, SCREEN.y - 0.15, SCREEN.z] as [number, number, number],
    };
  }
  return {
    avatar,
    facing: [x, 1.2, z + side * 3] as [number, number, number],
    camera: [x + 0.9, 2.05, z - side * 1.7] as [number, number, number],
    look: [x, 1.0, z + side * 1.45] as [number, number, number],
  };
}

/** Shared, mutated in place (no re-renders). GalleryScene sets `sitAt` and
 *  `seatKey` and bumps `standSignal`; CharacterController writes `phase`. */
export interface SeatControl {
  /** Stand spot (x, z) to sit from once the character arrives there; null = none pending. */
  sitAt: [number, number] | null;
  /** The seat being sat on (or walked to). */
  seatKey: string | null;
  /** Bumped to ask a seated (or sitting-down) character to stand up. */
  standSignal: number;
  phase: "none" | "down" | "seated" | "up";
}

export const createSeatControl = (): SeatControl => ({ sitAt: null, seatKey: null, standSignal: 0, phase: "none" });
