"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { tile } from "./tiledTexture";
import { PooledPointLight } from "./LightPool";
import { FILMS } from "@/data/screening";
import { screeningPlayer } from "@/lib/screeningPlayer";
import { SCREEN, THEATER_SEATS, THEATER_SEAT_D, THEATER_SEAT_W } from "@/lib/seats";

// The Screening Room: the alcove at x=-5..0, z=-9..-4 (doorway x=-3.5..-1.5
// in the z=-4 wall). A big screen on the back wall plays FILMS on a loop
// (src/lib/screeningPlayer.ts), two rows of red velvet seats face it, and
// the room is kept dim so the screen lights it. Seats are tappable: Coach B
// sits, and the film's sound comes up while he's seated.

const X0 = -5;
const X1 = 0;
const Z0 = -9;
const Z1 = -4;
const H = 3.6;
const CX = (X0 + X1) / 2;
const CZ = (Z0 + Z1) / 2;
const W = X1 - X0;
const D = Z1 - Z0;
const DOOR_X0 = -3.5;
const DOOR_X1 = -1.5;

const WALL = "#3a2a2c";
const VELVET = "#7a0f1c";
const GOLD = "#c9a24e";

const SCREEN_H = (SCREEN.width * 9) / 16;

/** The projector's video as a texture (outside the component: it mutates). */
function makeVideoTexture(): THREE.VideoTexture {
  const tex = new THREE.VideoTexture(screeningPlayer.element());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

function markSrgb(textures: THREE.Texture[]) {
  textures.forEach((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
  });
}

/** Sets the screen's picture: the playing video once it has frames, the
 *  film's still before that (outside the component: it mutates). */
function showOnScreen(mat: THREE.MeshBasicMaterial, map: THREE.Texture) {
  if (mat.map !== map) {
    mat.map = map;
    mat.needsUpdate = true;
  }
}

/** Fades the title card's band and text (outside the component: it mutates). */
function fadeCard(card: THREE.Object3D, f: number) {
  card.visible = f > 0.02;
  card.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.Material;
    m.transparent = true;
    m.opacity = mesh.name === "cardBg" ? f * 0.7 : f;
  });
}

function useFilmIndex() {
  return useSyncExternalStore(
    screeningPlayer.subscribe,
    () => screeningPlayer.index,
    () => 0
  );
}

function Screen() {
  const video = useMemo(() => makeVideoTexture(), []);
  useEffect(() => () => video.dispose(), [video]);
  const posters = useTexture(FILMS.map((f) => f.poster));
  useEffect(() => markSrgb(posters), [posters]);
  const index = useFilmIndex();
  const film = FILMS[index];
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const card = useRef<THREE.Group>(null);
  const cardFade = useRef(0);

  useFrame((_, delta) => {
    const el = screeningPlayer.element();
    if (mat.current) showOnScreen(mat.current, el.readyState >= 2 ? video : posters[index]);
    // Title card: in for the first ~6s of each film, then out.
    const target = el.readyState >= 2 && screeningPlayer.currentTime < 6 ? 1 : 0;
    cardFade.current += (target - cardFade.current) * (1 - Math.exp(-3 * Math.min(delta, 0.1)));
    if (card.current) fadeCard(card.current, cardFade.current);
  });

  return (
    <group position={[SCREEN.x, SCREEN.y, SCREEN.z]}>
      {/* Black masking frame */}
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[SCREEN.width + 0.24, SCREEN_H + 0.24, 0.04]} />
        <meshStandardMaterial color="#050506" roughness={0.9} />
      </mesh>
      <mesh>
        <planeGeometry args={[SCREEN.width, SCREEN_H]} />
        <meshBasicMaterial ref={mat} map={posters[0]} toneMapped={false} />
      </mesh>
      {/* Title card, lower left */}
      <group ref={card} position={[-SCREEN.width / 2 + 0.12, -SCREEN_H / 2 + 0.2, 0.01]}>
        <mesh name="cardBg" position={[0.9, 0.02, -0.002]}>
          <planeGeometry args={[1.9, 0.3]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.7} depthWrite={false} />
        </mesh>
        <Text position={[0, 0.07, 0]} fontSize={0.1} color="#ffffff" anchorX="left" anchorY="middle" letterSpacing={0.08}>
          {film.title.toUpperCase()}
        </Text>
        <Text position={[0, -0.05, 0]} fontSize={0.042} color="#e8dcc0" anchorX="left" anchorY="middle" maxWidth={1.8}>
          {film.caption}
        </Text>
      </group>
      {/* Gold marquee title above the screen */}
      <Text position={[0, SCREEN_H / 2 + 0.38, 0]} fontSize={0.13} color={GOLD} letterSpacing={0.3} anchorX="center" anchorY="middle">
        SCREENING ROOM
      </Text>
    </group>
  );
}

/** A red velvet theater seat facing -z (the screen), tappable to sit. */
function TheaterSeat({ x, z, onSit }: { x: number; z: number; onSit?: () => void }) {
  const w = THEATER_SEAT_W;
  const d = THEATER_SEAT_D;
  return (
    <group
      position={[x, 0, z]}
      onClick={(e) => {
        if (!onSit) return;
        e.stopPropagation();
        onSit();
      }}
      onPointerOver={() => onSit && (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "default")}
    >
      {/* Pedestal */}
      <mesh position={[0, 0.17, 0.05]}>
        <boxGeometry args={[w * 0.5, 0.34, d * 0.5]} />
        <meshStandardMaterial color="#1a1416" roughness={0.6} />
      </mesh>
      {/* Seat cushion (top ~0.46m, like the benches) */}
      <mesh position={[0, 0.4, -0.02]} castShadow>
        <boxGeometry args={[w - 0.12, 0.12, d - 0.08]} />
        <meshStandardMaterial color={VELVET} roughness={0.85} />
      </mesh>
      {/* Backrest, tipped back a little */}
      <mesh position={[0, 0.78, d / 2 - 0.06]} rotation={[0.12, 0, 0]} castShadow>
        <boxGeometry args={[w - 0.12, 0.72, 0.1]} />
        <meshStandardMaterial color={VELVET} roughness={0.85} />
      </mesh>
      {/* Armrests with gold caps */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * (w / 2 - 0.03), 0, 0]}>
          <mesh position={[0, 0.33, 0.02]}>
            <boxGeometry args={[0.06, 0.66, d - 0.1]} />
            <meshStandardMaterial color="#1a1416" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.67, 0.02]}>
            <boxGeometry args={[0.07, 0.02, d - 0.08]} />
            <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export default function ScreeningRoom({ onSitSeat }: { onSitSeat?: (index: number) => void }) {
  const floorTex = useTexture("/images/gallery/floor.jpg");
  const ceilingTex = useTexture("/images/gallery/ceiling.jpg");
  const wallTex = useTexture("/images/gallery/wall.jpg");
  const leftW = DOOR_X0 - X0;
  const rightW = X1 - DOOR_X1;

  return (
    <group>
      {/* ── Light: dim house light, the screen's glow, low aisle lights ── */}
      <PooledPointLight position={[CX, H - 0.3, CZ + 1]} intensity={0.9} distance={8} color="#ffcf9a" />
      <PooledPointLight position={[SCREEN.x, SCREEN.y, SCREEN.z + 1.2]} intensity={2.2} distance={7} color="#b8c8ff" />

      {/* Floor: dark carpet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[CX, 0.001, CZ]}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={tile(floorTex, W, D, "surface")} color="#3a1c20" roughness={0.95} />
      </mesh>
      {/* Ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[CX, H, CZ]}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={tile(ceilingTex, W, D, "surface")} color="#2a2224" />
      </mesh>
      {/* Back wall (screen wall), side walls, door wall either side of the doorway */}
      <mesh position={[CX, H / 2, Z0]}>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial map={tile(wallTex, W, H, "wall")} color="#1c1618" />
      </mesh>
      <mesh position={[X0, H / 2, CZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[D, H]} />
        <meshStandardMaterial map={tile(wallTex, D, H, "wall")} color={WALL} />
      </mesh>
      <mesh position={[X1, H / 2, CZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[D, H]} />
        <meshStandardMaterial map={tile(wallTex, D, H, "wall")} color={WALL} />
      </mesh>
      <mesh position={[(X0 + DOOR_X0) / 2, H / 2, Z1]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[leftW, H]} />
        <meshStandardMaterial map={tile(wallTex, leftW, H, "wall")} color={WALL} />
      </mesh>
      <mesh position={[(DOOR_X1 + X1) / 2, H / 2, Z1]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[rightW, H]} />
        <meshStandardMaterial map={tile(wallTex, rightW, H, "wall")} color={WALL} />
      </mesh>

      {/* Fabric acoustic panels on the side walls */}
      {[X0 + 0.02, X1 - 0.02].map((x) =>
        [-8.1, -6.9, -5.7].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 1.75, z]} rotation={[0, x < CX ? Math.PI / 2 : -Math.PI / 2, 0]}>
            <boxGeometry args={[0.9, 2.2, 0.03]} />
            <meshStandardMaterial color="#4a1c22" roughness={1} />
          </mesh>
        ))
      )}
      {/* Low aisle lights (glowing, no light cost) */}
      {[-7.6, -6.25, -4.95].map((z) =>
        [-2.95, -2.05].map((x) => (
          <mesh key={`${x}${z}`} position={[x, 0.04, z]}>
            <boxGeometry args={[0.08, 0.03, 0.08]} />
            <meshBasicMaterial color="#ffcf80" toneMapped={false} />
          </mesh>
        ))
      )}

      <Screen />

      {THEATER_SEATS.map((s, i) => (
        <TheaterSeat key={i} x={s.x} z={s.z} onSit={onSitSeat ? () => onSitSeat(i) : undefined} />
      ))}
    </group>
  );
}
