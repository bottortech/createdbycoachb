"use client";

import { useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { tile } from "./tiledTexture";

// Shared finishes for the gallery's architecture (visual audit phase 2).
const WALNUT = "#2a1d12";
const GOLD = "#b89248";
const WALL = "#a8a4a0";
// Each gallery is painted its own museum color (multiplied with the wall
// texture, so these read much deeper on screen): forest green, oxblood,
// midnight navy. The entrance keeps the original warm stone.
export const ROOM_WALLS = {
  entrance: WALL,
  galleryIII: "#5f9a74",
  galleryII: "#b85a5f",
  main: "#5d76a8",
} as const;
const H = 3.6;

/**
 * A finished doorway in a wall running along X at `z`, opening x0..x1:
 * walnut jambs lining the opening, a walnut soffit, a wall-filled header
 * above the door (was an open gap behind the banner), and on both faces a
 * 12cm walnut casing with a thin gold inner bead. Replaces the 4cm gold
 * posts, so the opening reads as a real door in a real wall.
 */
export function Doorway({ x0, x1, z, height = 2.6, wallTex, color = WALL }: { x0: number; x1: number; z: number; height?: number; wallTex: THREE.Texture; color?: string }) {
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const headerH = H - height;
  return (
    <group>
      {/* Header wall above the door, with a little depth */}
      <mesh position={[cx, height + headerH / 2, z]}>
        <boxGeometry args={[w, headerH, 0.06]} />
        <meshStandardMaterial map={tile(wallTex, w, headerH, "wall")} color={color} />
      </mesh>
      {/* Jambs + soffit (walnut lining of the opening) */}
      {[x0 + 0.015, x1 - 0.015].map((x) => (
        <mesh key={x} position={[x, height / 2, z]}>
          <boxGeometry args={[0.03, height, 0.06]} />
          <meshStandardMaterial color={WALNUT} roughness={0.55} />
        </mesh>
      ))}
      <mesh position={[cx, height - 0.015, z]}>
        <boxGeometry args={[w, 0.03, 0.06]} />
        <meshStandardMaterial color={WALNUT} roughness={0.55} />
      </mesh>
      {/* Casing on both faces */}
      {[1, -1].map((s) => {
        const zf = z + s * 0.045;
        return (
          <group key={s}>
            {[x0 - 0.06, x1 + 0.06].map((x) => (
              <mesh key={x} position={[x, (height + 0.12) / 2, zf]}>
                <boxGeometry args={[0.12, height + 0.12, 0.03]} />
                <meshStandardMaterial color={WALNUT} roughness={0.5} />
              </mesh>
            ))}
            <mesh position={[cx, height + 0.06, zf]}>
              <boxGeometry args={[w + 0.24, 0.12, 0.03]} />
              <meshStandardMaterial color={WALNUT} roughness={0.5} />
            </mesh>
            {/* Gold bead along the inner edge */}
            {[x0 - 0.008, x1 + 0.008].map((x) => (
              <mesh key={x} position={[x, height / 2, zf + s * 0.017]}>
                <boxGeometry args={[0.012, height, 0.006]} />
                <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
              </mesh>
            ))}
            <mesh position={[cx, height + 0.008, zf + s * 0.017]}>
              <boxGeometry args={[w + 0.028, 0.012, 0.006]} />
              <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Full-height grand opening in a wall along X at `z` (Gallery III's mouth):
 * a walnut pilaster at each side (plinth, gold bead lines, gold capital)
 * carrying a header beam. The pilasters have colliders in collision.ts.
 */
export function GrandOpening({ x0, x1, z }: { x0: number; x1: number; z: number }) {
  const P = 0.32; // pilaster width/depth
  const beamH = 0.3;
  return (
    <group>
      {[x0, x1].map((x) => (
        <group key={x} position={[x, 0, z]}>
          <mesh position={[0, 0.08, 0]}>
            <boxGeometry args={[P + 0.06, 0.16, P + 0.06]} />
            <meshStandardMaterial color="#1c130b" roughness={0.6} />
          </mesh>
          <mesh position={[0, H / 2, 0]}>
            <boxGeometry args={[P, H, P]} />
            <meshStandardMaterial color={WALNUT} roughness={0.5} />
          </mesh>
          {/* gold bead lines on both open faces */}
          {[1, -1].map((s) =>
            [-0.09, 0.09].map((dx) => (
              <mesh key={`${s}${dx}`} position={[dx, 0.16 + (H - beamH - 0.16) / 2, s * (P / 2 + 0.003)]}>
                <boxGeometry args={[0.012, H - beamH - 0.4, 0.006]} />
                <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
              </mesh>
            ))
          )}
          <mesh position={[0, H - beamH - 0.04, 0]}>
            <boxGeometry args={[P + 0.05, 0.08, P + 0.05]} />
            <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.32} />
          </mesh>
        </group>
      ))}
      {/* Header beam with a gold bead along its underside, both faces */}
      <mesh position={[(x0 + x1) / 2, H - beamH / 2, z]}>
        <boxGeometry args={[x1 - x0 + P, beamH, P]} />
        <meshStandardMaterial color={WALNUT} roughness={0.5} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={[(x0 + x1) / 2, H - beamH + 0.02, z + s * (P / 2 + 0.003)]}>
          <boxGeometry args={[x1 - x0 + P, 0.012, 0.006]} />
          <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * A wing sign hung from the ceiling on two thin rods: the sign image in
 * front (same walnut-and-gold style as the AI Predictions / Tech Vault
 * banners), a plain walnut back so it looks finished from behind.
 */
export function HangingSign({ src, position, rotationY = 0, width = 1.5 }: { src: string; position: [number, number, number]; rotationY?: number; width?: number }) {
  const tex = useTexture(src);
  const h = width / 3;
  const rodLen = H - (position[1] + h / 2);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0, -0.012]}>
        <boxGeometry args={[width + 0.02, h + 0.02, 0.02]} />
        <meshStandardMaterial color={WALNUT} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0, 0.0005]}>
        <planeGeometry args={[width, h]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      {[-width * 0.35, width * 0.35].map((x) => (
        <mesh key={x} position={[x, h / 2 + rodLen / 2, -0.012]}>
          <cylinderGeometry args={[0.006, 0.006, rodLen, 6]} />
          <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

// ── Polished floor ────────────────────────────────────────────────────
// One floor finish everywhere: a soft polished sheen from a small, dim,
// warm environment (a dark room with rows of warm track-light strips),
// generated once on the GPU. Replaces the Main Gallery's mirror reflection
// (which re-rendered the scene every frame, on High only) so every wing
// matches on every quality level.
let floorEnv: THREE.Texture | null = null;
function getFloorEnv(gl: THREE.WebGLRenderer): THREE.Texture {
  if (floorEnv) return floorEnv;
  const scene = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(24, 7, 24), new THREE.MeshBasicMaterial({ color: "#1b140d", side: THREE.BackSide }));
  scene.add(room);
  const strip = new THREE.MeshBasicMaterial({ color: "#ffd7a0" });
  for (let i = -3; i <= 3; i++) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 18), strip);
    s.rotation.x = Math.PI / 2;
    s.position.set(i * 3, 3.4, 0);
    scene.add(s);
  }
  const pmrem = new THREE.PMREMGenerator(gl);
  floorEnv = pmrem.fromScene(scene, 0.04).texture;
  pmrem.dispose();
  room.geometry.dispose();
  return floorEnv;
}

/** Floor material shared by every wing: tiled marble + polished sheen. */
export function PolishedFloorMaterial({ map, color = "#908478" }: { map: THREE.Texture; color?: string }) {
  const gl = useThree((s) => s.gl);
  const env = useMemo(() => getFloorEnv(gl), [gl]);
  return <meshStandardMaterial map={map} color={color} roughness={0.34} metalness={0.25} envMap={env} envMapIntensity={0.55} />;
}
