"use client";

import * as THREE from "three";
import { tile } from "./tiledTexture";
import SpotLightWithTarget from "./SpotLightWithTarget";
import { PooledPointLight } from "./LightPool";
import { PolishedFloorMaterial, ROOM_WALLS } from "./Architecture";

// Gallery III — open wing running north off the entrance, through the gap in
// the north wall between Gallery II and the Main Gallery.
// Same 5m width, height and finishes as Galleries I and II.
// Holds the Audio & Characters pieces (GALLERY_III_ARTWORKS in GalleryRoom).
export const G3_X_MIN = -3.75;
export const G3_X_MAX = 1.25;
export const G3_Z_MIN = 1; // the old north wall line (GZ + GW)
export const G3_Z_MAX = 17;
const H = 3.6;
const CX = (G3_X_MIN + G3_X_MAX) / 2;
const LEN = G3_Z_MAX - G3_Z_MIN;
const CZ = (G3_Z_MIN + G3_Z_MAX) / 2;
const WALL_COLOR = ROOM_WALLS.galleryIII;

interface GalleryThreeProps {
  wallTex: THREE.Texture;
  floorTex: THREE.Texture;
  ceilingTex: THREE.Texture;
  /** Wall positions of the wing's artworks; each side-wall piece gets a
   *  track light aimed at it (the end-wall piece uses the end spotlight). */
  artPositions: [number, number, number][];
}

export default function GalleryThree({ wallTex, floorTex, ceilingTex, artPositions }: GalleryThreeProps) {
  const sidePieces = artPositions.filter(([, , z]) => z < G3_Z_MAX - 0.5);
  return (
    <group>
      {/* Floor + ceiling */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[CX, 0, CZ]} receiveShadow>
        <planeGeometry args={[G3_X_MAX - G3_X_MIN, LEN]} />
        <PolishedFloorMaterial map={tile(floorTex, G3_X_MAX - G3_X_MIN, LEN, "surface")} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[CX, H, CZ]}>
        <planeGeometry args={[G3_X_MAX - G3_X_MIN, LEN]} />
        <meshStandardMaterial map={tile(ceilingTex, G3_X_MAX - G3_X_MIN, LEN, "surface")} color="#807468" />
      </mesh>

      {/* Side walls (facing in) and end wall */}
      <mesh position={[G3_X_MIN, H / 2, CZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[LEN, H]} />
        <meshStandardMaterial map={tile(wallTex, LEN, H, "wall")} color={WALL_COLOR} />
      </mesh>
      <mesh position={[G3_X_MAX, H / 2, CZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[LEN, H]} />
        <meshStandardMaterial map={tile(wallTex, LEN, H, "wall")} color={WALL_COLOR} />
      </mesh>
      <mesh position={[CX, H / 2, G3_Z_MAX]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[G3_X_MAX - G3_X_MIN, H]} />
        <meshStandardMaterial map={tile(wallTex, G3_X_MAX - G3_X_MIN, H, "wall")} color={WALL_COLOR} />
      </mesh>

      {/* Ceiling track rail + track lights aimed at alternating walls */}
      <mesh position={[CX, H - 0.08, CZ]}>
        <boxGeometry args={[0.025, 0.025, LEN]} />
        <meshStandardMaterial color="#222" metalness={0.7} roughness={0.4} />
      </mesh>
      {sidePieces.map(([x, , z], i) => (
        <group key={z}>
          <mesh position={[CX, H - 0.15, z]} rotation={[(i % 3 - 1) * 0.04, 0, 0]}>
            <cylinderGeometry args={[0.04, 0.06, 0.1, 8]} />
            <meshStandardMaterial color="#333" metalness={0.8} roughness={0.3} />
          </mesh>
          <SpotLightWithTarget
            position={[CX, H - 0.2, z]}
            targetPosition={[x < CX ? G3_X_MIN + 0.3 : G3_X_MAX - 0.3, 1.5, z]}
            intensity={20}
            angle={0.65}
            penumbra={0.7}
            distance={10}
          />
        </group>
      ))}
      {/* Soft fill so the wing reads as part of the warm gallery */}
      <PooledPointLight position={[CX, 2.2, CZ]} intensity={0.6} distance={16} color="#ffe8cc" />

      {/* End-wall centerpiece light (SIX hangs there — see GALLERY_III_ARTWORKS) */}
      <SpotLightWithTarget
        position={[CX, H - 0.2, G3_Z_MAX - 2.2]}
        targetPosition={[CX, 1.85, G3_Z_MAX]}
        intensity={24}
        angle={0.45}
        penumbra={0.6}
        distance={8}
      />
    </group>
  );
}
