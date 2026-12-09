// Where the AI Predictions book sits in the AI Predictions Wing, shared by
// the room itself (PredictionsWing.tsx, lazy-loaded), the scene
// (GalleryScene.tsx, which walks a visitor up to the book) and the gallery
// stops. Kept in its own tiny module so importing it doesn't pull the whole
// wing into the main gallery bundle.
//
// Room: x=-5..0, z=-9..-4 (doorway in the z=-4 wall). Every prediction lives
// in one open book on a walnut lectern in the middle of the room, facing the
// doorway; its footprint is mirrored in src/lib/collision.ts.

type Vec3 = [number, number, number];

export const LECTERN = { x: -2.5, z: -7.1 };
/** Footprint of the lectern's base (meters), for the collider. */
export const LECTERN_FOOTPRINT = { width: 0.7, depth: 0.6 };
/** Height of the book's spine above the floor. */
export const BOOK_HEIGHT = 1.08;

/** Where the avatar stands to read the book, and a camera framing that keeps
 *  the avatar beside (not in front of) the sight line to the open pages. */
export const LECTERN_VIEW: { avatar: Vec3; facing: Vec3; camera: Vec3; look: Vec3 } = {
  avatar: [LECTERN.x + 0.8, 0, LECTERN.z + 0.6],
  facing: [LECTERN.x, BOOK_HEIGHT, LECTERN.z],
  camera: [LECTERN.x, 2.3, LECTERN.z + 1.9],
  look: [LECTERN.x, BOOK_HEIGHT - 0.05, LECTERN.z],
};
