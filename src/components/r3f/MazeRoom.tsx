"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import * as THREE from "three";
import { setActiveColliders } from "@/lib/collision";
import type { CharacterOutState } from "./CharacterController";
import { MAZE_CELL, MAZE_HEIGHT, MAZE_ORIGIN, MAZE_SIZE, cellCenter, type Maze } from "@/lib/maze";
import { PooledPointLight } from "./LightPool";

// Leafy hedge texture — generated once (no image download).
function makeHedgeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#1f4a1c";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const g = 70 + Math.random() * 90;
    ctx.fillStyle = `rgba(${20 + Math.random() * 40}, ${g}, ${20 + Math.random() * 30}, ${0.35 + Math.random() * 0.5})`;
    const r = 2 + Math.random() * 5;
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size, r, r * 0.6, Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  return tex;
}

// Pale gravel path texture.
function makeGravelTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#6b6252";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3500; i++) {
    const v = 80 + Math.random() * 90;
    ctx.fillStyle = `rgba(${v}, ${v * 0.93}, ${v * 0.8}, ${0.3 + Math.random() * 0.5})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2.5, 1 + Math.random() * 2.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 14);
  return tex;
}

/** Sets the scene fog's range; returns the previous one (outside the
 *  component: it mutates the scene's fog). */
function setFogRange(scene: THREE.Scene, near: number, far: number): [number, number] | null {
  if (!(scene.fog instanceof THREE.Fog)) return null;
  const prev: [number, number] = [scene.fog.near, scene.fog.far];
  scene.fog.near = near;
  scene.fog.far = far;
  return prev;
}

interface MazeRoomProps {
  maze: Maze;
  /** Cells to light up as the hint trail, or null. */
  hintPath: [number, number][] | null;
  characterStateRef: React.RefObject<CharacterOutState>;
  /** Called once when the character reaches the center. */
  onReachGoal: () => void;
}

/**
 * Hedge maze for the hidden room behind the east-wall painting. A new random
 * layout every visit (see src/lib/maze.ts). Free walking collides with the
 * hedges while this is mounted.
 */
export default function MazeRoom({ maze, hintPath, characterStateRef, onReachGoal }: MazeRoomProps) {
  const scene = useThree((s) => s.scene);
  const hedgeTex = useMemo(() => makeHedgeTexture(), []);
  const gravelTex = useMemo(() => makeGravelTexture(), []);
  const reached = useRef(false);

  // Hedges become the walls for walking + the follow camera; the gallery's
  // fog is pushed back so the overhead peek can see the whole maze.
  useEffect(() => {
    // The goal pedestal (0.8m square) is solid too.
    const [gx, , gz] = maze.goal.pos;
    setActiveColliders([...maze.hedges, { minX: gx - 0.4, maxX: gx + 0.4, minZ: gz - 0.4, maxZ: gz + 0.4 }]);
    const saved = setFogRange(scene, 18, 70);
    reached.current = false;
    return () => {
      setActiveColliders(null);
      if (saved) setFogRange(scene, saved[0], saved[1]);
    };
  }, [maze, scene]);

  useEffect(() => () => {
    hedgeTex.dispose();
    gravelTex.dispose();
  }, [hedgeTex, gravelTex]);

  // All hedges as one instanced mesh (one draw call).
  const hedgeMesh = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = hedgeMesh.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    maze.hedges.forEach((b, i) => {
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      m.compose(
        new THREE.Vector3((b.minX + b.maxX) / 2, MAZE_HEIGHT / 2, (b.minZ + b.maxZ) / 2),
        new THREE.Quaternion(),
        new THREE.Vector3(w, MAZE_HEIGHT, d)
      );
      mesh.setMatrixAt(i, m);
    });
    mesh.count = maze.hedges.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [maze]);

  // Goal glow + reach check.
  const beamMat = useRef<THREE.MeshBasicMaterial>(null);
  const prize = useRef<THREE.Group>(null);
  const hintGroup = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (beamMat.current) beamMat.current.opacity = 0.16 + Math.sin(t * 1.6) * 0.05;
    if (prize.current) {
      prize.current.rotation.y = t * 0.8;
      prize.current.position.y = 1.35 + Math.sin(t * 1.4) * 0.06;
    }
    if (hintGroup.current) {
      hintGroup.current.children.forEach((o, i) => {
        o.position.y = 0.5 + Math.sin(t * 3 - i * 0.5) * 0.08;
      });
    }
    const c = characterStateRef.current;
    if (!reached.current && c) {
      const dx = c.position.x - maze.goal.pos[0];
      const dz = c.position.z - maze.goal.pos[2];
      // Touching the pedestal from any side (it's solid: the character's
      // center stops ~0.7m from its middle, ~0.85m at a corner).
      if (dx * dx + dz * dz < 0.95 * 0.95) {
        reached.current = true;
        onReachGoal();
      }
    }
  });

  const span = MAZE_SIZE * MAZE_CELL;
  const [gx, , gz] = maze.goal.pos;
  const [sx, , sz] = maze.start.pos;

  return (
    <group>
      {/* Gravel floor under the maze and the entry nook */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[MAZE_ORIGIN[0] + span / 2, 0, MAZE_ORIGIN[1] + span / 2 + 2]}>
        <planeGeometry args={[span + 6, span + 10]} />
        <meshStandardMaterial map={gravelTex} roughness={1} />
      </mesh>

      {/* Hedges */}
      <instancedMesh ref={hedgeMesh} args={[undefined, undefined, maze.hedges.length + 8]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={hedgeTex} color="#8fbf7a" roughness={1} />
      </instancedMesh>

      {/* Entry sign, just inside the nook */}
      <Text position={[sx, 2.2, sz + 0.9]} rotation={[0, Math.PI, 0]} fontSize={0.22} color="#e6c48a" anchorX="center" anchorY="middle" letterSpacing={0.08}>
        FIND THE CENTER
      </Text>

      {/* Goal: golden pedestal, floating prize and a light beam above the hedges */}
      <group position={[gx, 0, gz]}>
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.32, 0.4, 0.9, 32]} />
          <meshStandardMaterial color="#c9a84c" metalness={0.7} roughness={0.3} emissive="#6b5216" emissiveIntensity={0.4} />
        </mesh>
        <group ref={prize} position={[0, 1.35, 0]}>
          <mesh>
            <octahedronGeometry args={[0.22, 0]} />
            <meshStandardMaterial color="#ffd27a" emissive="#ffb43c" emissiveIntensity={1.4} metalness={0.4} roughness={0.25} />
          </mesh>
        </group>
        <mesh position={[0, 6, 0]}>
          <cylinderGeometry args={[0.45, 0.45, 12, 24, 1, true]} />
          <meshBasicMaterial ref={beamMat} color="#ffd27a" transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <PooledPointLight position={[0, 1.6, 0]} color="#ffcf80" intensity={3} distance={6} />
      </group>

      {/* Hint trail: glowing orbs along the route to the center */}
      {hintPath && (
        <group ref={hintGroup}>
          {hintPath.slice(1).map(([c, r]) => {
            const [x, z] = cellCenter(c, r);
            return (
              <mesh key={`${c}-${r}`} position={[x, 0.5, z]}>
                <sphereGeometry args={[0.12, 16, 12]} />
                <meshBasicMaterial color="#9fe8ff" toneMapped={false} />
              </mesh>
            );
          })}
        </group>
      )}
    </group>
  );
}
