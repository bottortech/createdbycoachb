"use client";

import { useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

type Box = { min: [number, number, number]; max: [number, number, number] };

const _frustum = new THREE.Frustum();
const _projView = new THREE.Matrix4();
const _camPos = new THREE.Vector3();
const _box = new THREE.Box3();
const _mirror = new THREE.Box3();

// Keep everything visible this many frames after mount so all of the room's
// shaders/textures compile up front (no hitch the first time it comes into view).
const WARMUP_FRAMES = 60;

/**
 * Hides a walled-off room whenever nothing inside it can be on screen.
 *
 * The Tech Vault and Predictions Wing are alcoves behind the corridor wall,
 * visible only through their doorways. three.js already skips meshes outside
 * the camera's view, but not meshes that are in view yet hidden behind the
 * wall — those still cost draw calls and vertex work every frame. A room is
 * shown when the camera is inside it, or when its doorway (or the doorway's
 * reflection in the floor) is within the camera's view; otherwise nothing
 * in it can show, so hiding it doesn't change what's on screen.
 */
export default function DoorwayCulled({ room, doorway, children }: { room: Box; doorway: Box; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const frames = useRef(0);

  useFrame(({ camera }) => {
    const g = group.current;
    if (!g) return;
    frames.current += 1;
    if (frames.current < WARMUP_FRAMES) {
      g.visible = true;
      return;
    }
    _box.min.set(...room.min);
    _box.max.set(...room.max);
    _box.expandByScalar(0.5);
    if (_box.containsPoint(camera.getWorldPosition(_camPos))) {
      g.visible = true;
      return;
    }
    camera.updateMatrixWorld();
    _projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projView);
    _box.min.set(...doorway.min);
    _box.max.set(...doorway.max);
    _box.expandByScalar(0.25);
    // Floor (y=0) reflection of the doorway.
    _mirror.min.set(_box.min.x, -_box.max.y, _box.min.z);
    _mirror.max.set(_box.max.x, -_box.min.y, _box.max.z);
    g.visible = _frustum.intersectsBox(_box) || _frustum.intersectsBox(_mirror);
  });

  return <group ref={group}>{children}</group>;
}
