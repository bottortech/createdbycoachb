// Where the AI Predictions book stands: on a walnut lectern in the Main
// Gallery's center aisle, between Vision Minds and Kinlo/RYMA, facing the
// entrance (-x). Shared by the stand (PredictionBookStand.tsx), the scene
// (GalleryScene.tsx, which walks a visitor up to it), the gallery stops and
// the collider in src/lib/collision.ts.

type Vec3 = [number, number, number];

export const LECTERN = { x: 5.9, z: -1.5 };
/** The book faces -x (toward visitors walking in from the entrance). */
export const LECTERN_ROTATION_Y = -Math.PI / 2;
/** Footprint of the lectern's base in world X/Z (meters), for the collider. */
export const LECTERN_FOOTPRINT = { width: 0.6, depth: 0.7 };
/** Height of the book's spine above the floor. */
export const BOOK_HEIGHT = 1.08;

/** Where the avatar stands to read the book, and a camera framing that keeps
 *  the avatar beside (not in front of) the sight line to the open pages. */
export const LECTERN_VIEW: { avatar: Vec3; facing: Vec3; camera: Vec3; look: Vec3 } = {
  avatar: [LECTERN.x - 0.7, 0, LECTERN.z + 0.75],
  facing: [LECTERN.x, BOOK_HEIGHT, LECTERN.z],
  camera: [LECTERN.x - 1.9, 2.3, LECTERN.z],
  look: [LECTERN.x, BOOK_HEIGHT - 0.05, LECTERN.z],
};
