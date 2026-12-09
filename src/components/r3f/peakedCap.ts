import * as THREE from "three";

/** Peaked cap (the guard's style), built in meters with the brim toward +z
 *  (the face). Callers scale it into the Head bone's units. Shared by the
 *  gallery guard (navy with a gold badge) and Coach B (all black). */
export function makePeakedCap({
  crown,
  trim,
  badge,
}: {
  crown: string;
  trim: string;
  /** Badge color, or null for no badge. */
  badge: string | null;
}): THREE.Group {
  const crownMat = new THREE.MeshStandardMaterial({ color: crown, roughness: 0.6 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trim, roughness: 0.4 });
  const cap = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.105, 0.085, 24), crownMat);
  top.position.y = 0.04;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.107, 0.107, 0.03, 24), trimMat);
  band.position.y = 0.005;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.01, 20, 1, false, -Math.PI / 2, Math.PI), trimMat);
  brim.scale.set(1.3, 1, 1);
  brim.position.set(0, -0.004, 0.08);
  cap.add(top, band, brim);
  if (badge) {
    const gold = new THREE.MeshStandardMaterial({ color: badge, metalness: 0.85, roughness: 0.3 });
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.018, 6), gold);
    b.position.set(0, 0.04, 0.115);
    cap.add(b);
  }
  return cap;
}

/** Where the cap sits on the Head bone, in meters (matches the guard). */
export const CAP_ON_HEAD: [number, number, number] = [0, 0.165, 0.012];

/** Disposes a cap's geometries and materials. */
export function disposeCap(cap: THREE.Object3D) {
  cap.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  });
}
