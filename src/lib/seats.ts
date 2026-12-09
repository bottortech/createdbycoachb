// Gallery seating: the benches a visitor can sit on, and the shared state
// GalleryScene and CharacterController use to sit Coach B down and stand him
// back up.
//
// Tapping a bench walks Coach B to a spot in front of it (on the side he's
// on), facing away from it; once there he plays Stand To Sit, stays in
// Sitting Idle, and plays Sit To Stand before he moves again.

/** A bench's center and footprint. Every bench's long side runs along X, so
 *  you sit facing +z or -z. Mirrored in GalleryRoom (the benches drawn) and
 *  src/lib/collision.ts (their footprints). */
export const BENCHES: { x: number; z: number }[] = [
  { x: -13.25, z: -1.5 }, // Gallery II
  { x: 12.4, z: -1.5 }, // Main Gallery
  { x: -1.25, z: 12.6 }, // Gallery III, facing SIX
];

/** Distance from the bench's center line to where the character stands
 *  before sitting, and so where his hips start the sit-down. Kept just past
 *  the walking clearance (bench half-depth 0.225 + 0.4), so it's a spot the
 *  route planner can reach. */
export const SEAT_STAND_DIST = 0.64;

export type SeatSide = 1 | -1; // +1 = sitting facing +z, -1 = facing -z

/** Stop label for sitting on a bench, facing one way. */
export const seatStopLabel = (bench: number, side: SeatSide) => `__seat_${bench}_${side > 0 ? "n" : "s"}`;

/** Where to stand, which way to face, and a camera behind the bench looking
 *  past the seated character at what he's facing. */
export function seatView(bench: number, side: SeatSide) {
  const b = BENCHES[bench];
  return {
    avatar: [b.x, 0, b.z + side * SEAT_STAND_DIST] as [number, number, number],
    facing: [b.x, 1.2, b.z + side * 3] as [number, number, number],
    camera: [b.x + 0.9, 2.05, b.z - side * 1.55] as [number, number, number],
    look: [b.x, 1.0, b.z + side * 1.6] as [number, number, number],
  };
}

/** Shared, mutated in place (no re-renders). GalleryScene sets `sitAt` and
 *  bumps `standSignal`; CharacterController writes `phase`. */
export interface SeatControl {
  /** Stand spot (x, z) to sit from once the character arrives there; null = none pending. */
  sitAt: [number, number] | null;
  /** Bumped to ask a seated (or sitting-down) character to stand up. */
  standSignal: number;
  phase: "none" | "down" | "seated" | "up";
}

export const createSeatControl = (): SeatControl => ({ sitAt: null, standSignal: 0, phase: "none" });
