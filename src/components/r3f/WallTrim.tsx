"use client";

import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";

// Every wall run in the gallery and its two side rooms: [x0, z0, x1, z1] and
// the direction the wall faces (into the room). Runs stop at doorways.
// Coordinates match the wall planes in GalleryRoom / GalleryThree /
// PredictionsWing / TechVault (and their colliders in src/lib/collision.ts).
type Run = [number, number, number, number, number, number];
const RUNS: Run[] = [
  // Main Gallery (x 0..19, z -4..1)
  [1.25, 1, 19, 1, 0, -1], [0, -4, 3, -4, 0, 1], [5, -4, 19, -4, 0, 1], [19, -4, 19, 1, -1, 0],
  // Gallery II (x -19..0, z -4..1)
  [-19, 1, -3.75, 1, 0, -1], [-19, -4, -3.5, -4, 0, 1], [-1.5, -4, 0, -4, 0, 1], [-19, -4, -19, 1, 1, 0],
  // Gallery III (x -3.75..1.25, z 1..17)
  [-3.75, 1, -3.75, 17, 1, 0], [1.25, 1, 1.25, 17, -1, 0], [-3.75, 17, 1.25, 17, 0, -1],
  // Entry display panel (both faces)
  [-0.95, -1, 0.95, -1, 0, 1], [-0.95, -1, 0.95, -1, 0, -1],
  // AI Predictions Wing (x -5..0, z -9..-4)
  [-5, -9, 0, -9, 0, 1], [-5, -9, -5, -4, 1, 0], [0, -9, 0, -4, -1, 0], [-5, -4, -3.5, -4, 0, -1], [-1.5, -4, 0, -4, 0, -1],
  // Tech Vault (x 0.5..7.5, z -11..-4)
  [0.5, -11, 7.5, -11, 0, 1], [0.5, -11, 0.5, -4, 1, 0], [7.5, -11, 7.5, -4, -1, 0], [0.5, -4, 3, -4, 0, -1], [5, -4, 7.5, -4, 0, -1],
];

const H = 3.6; // wall height everywhere
// Each trim layer: height, depth (out from the wall), center height.
const LAYERS = {
  base: { h: 0.12, d: 0.024, y: 0.06 },
  reveal: { h: 0.012, d: 0.03, y: 0.126 },
  ceiling: { h: 0.05, d: 0.012, y: H - 0.025 },
} as const;

function useRunMatrices(ref: React.RefObject<THREE.InstancedMesh | null>, layer: keyof typeof LAYERS) {
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const { h, d, y } = LAYERS[layer];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    RUNS.forEach(([x0, z0, x1, z1, nx, nz], i) => {
      const len = Math.hypot(x1 - x0, z1 - z0) + 0.02; // tiny overlap so corners close
      // Box length runs along the wall; its depth points into the room.
      q.setFromAxisAngle(up, Math.atan2(-(z1 - z0), x1 - x0));
      const off = d / 2 + 0.003; // sit just proud of the wall plane
      m.compose(
        new THREE.Vector3((x0 + x1) / 2 + nx * off, y, (z0 + z1) / 2 + nz * off),
        q,
        new THREE.Vector3(len, h, d)
      );
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [ref, layer]);
}

/**
 * Baseboards (dark walnut with a thin gold reveal on top) along every wall,
 * and a recessed shadow line where walls meet the ceiling. Three instanced
 * meshes = three draw calls for all the trim in the gallery.
 */
export default function WallTrim() {
  const base = useRef<THREE.InstancedMesh>(null);
  const reveal = useRef<THREE.InstancedMesh>(null);
  const ceiling = useRef<THREE.InstancedMesh>(null);
  useRunMatrices(base, "base");
  useRunMatrices(reveal, "reveal");
  useRunMatrices(ceiling, "ceiling");
  return (
    <group>
      <instancedMesh ref={base} args={[undefined, undefined, RUNS.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#2a1d12" roughness={0.55} metalness={0.1} />
      </instancedMesh>
      <instancedMesh ref={reveal} args={[undefined, undefined, RUNS.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#b89248" roughness={0.32} metalness={0.85} />
      </instancedMesh>
      <instancedMesh ref={ceiling} args={[undefined, undefined, RUNS.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#0d0a07" roughness={0.9} />
      </instancedMesh>
    </group>
  );
}

// Shallow ceiling beams across each gallery every ~3m: [x0, z0, x1, z1]
// spanning the corridor's width. Spaced to clear the hanging signs
// (x=2.4, x=-4.6) and Gallery III's entrance beam (z=1).
const BEAMS: [number, number, number, number][] = [
  // Main Gallery (x 0..19): across z -4..1
  ...[4, 7, 10, 13, 16].map((x) => [x, -4, x, 1] as [number, number, number, number]),
  // Gallery II (x -19..0)
  ...[-7.5, -10.5, -13.5, -16.5].map((x) => [x, -4, x, 1] as [number, number, number, number]),
  // Gallery III (z 1..17): across x -3.75..1.25
  ...[4, 7, 10, 13, 16].map((z) => [-3.75, z, 1.25, z] as [number, number, number, number]),
];
const BEAM_W = 0.16;
const BEAM_D = 0.12; // how far it drops below the ceiling

/** Walnut ceiling beams, one instanced mesh (one draw call). */
export function CeilingBeams() {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    BEAMS.forEach(([x0, z0, x1, z1], i) => {
      q.setFromAxisAngle(up, Math.atan2(-(z1 - z0), x1 - x0));
      m.compose(
        new THREE.Vector3((x0 + x1) / 2, H - BEAM_D / 2, (z0 + z1) / 2),
        q,
        new THREE.Vector3(Math.hypot(x1 - x0, z1 - z0), BEAM_D, BEAM_W)
      );
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, BEAMS.length]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#241a11" roughness={0.6} />
    </instancedMesh>
  );
}
