"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import * as THREE from "three";
import { setActiveColliders } from "@/lib/collision";
import { MAZE_CELL, MAZE_HEIGHT, MAZE_ORIGIN, MAZE_SIZE, cellCenter, type Maze } from "@/lib/maze";
import type { CharacterOutState } from "./CharacterController";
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

/** Small seeded PRNG so decorations are stable for a given maze. */
function rng(seed: number) {
  let a = Math.abs(Math.floor(seed)) % 2147483646 || 1;
  return () => {
    a = (a * 16807) % 2147483647;
    return (a - 1) / 2147483646;
  };
}

// ── Garden sounds: generated in the browser (no files) ───────────────────
// A soft fountain trickle (filtered noise) and occasional cricket chirps.
function startGardenSounds(): () => void {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5);
  master.connect(ctx.destination);
  // Fountain: looping brownish noise through a band-pass.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 900;
  band.Q.value = 0.6;
  const water = ctx.createGain();
  water.gain.value = 0.05;
  noise.connect(band).connect(water).connect(master);
  noise.start();
  // Crickets: short high chirp bursts at random intervals.
  let timer: ReturnType<typeof setTimeout> | null = null;
  const chirp = () => {
    const t = ctx.currentTime;
    for (let k = 0; k < 3; k++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 4300 + Math.random() * 400;
      g.gain.setValueAtTime(0, t + k * 0.07);
      g.gain.linearRampToValueAtTime(0.012, t + k * 0.07 + 0.01);
      g.gain.linearRampToValueAtTime(0, t + k * 0.07 + 0.05);
      o.connect(g).connect(master);
      o.start(t + k * 0.07);
      o.stop(t + k * 0.07 + 0.06);
    }
    timer = setTimeout(chirp, 900 + Math.random() * 2600);
  };
  timer = setTimeout(chirp, 1200);
  return () => {
    if (timer) clearTimeout(timer);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
    setTimeout(() => ctx.close().catch(() => {}), 500);
  };
}

/** Writes instance matrices (outside the component: it mutates meshes). */
function fillInstances(mesh: THREE.InstancedMesh | null, items: { p: [number, number, number]; s: [number, number, number] }[]) {
  if (!mesh) return;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  items.forEach(({ p, s }, i) => {
    m.compose(new THREE.Vector3(...p), q, new THREE.Vector3(...s));
    mesh.setMatrixAt(i, m);
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
}

/** Moves the fireflies along slow sine paths (outside the component: it mutates the geometry). */
function driftFireflies(geo: THREE.BufferGeometry, base: Float32Array, n: number, t: number) {
  const arr = geo.attributes.position.array as Float32Array;
  for (let i = 0; i < n; i++) {
    arr[i * 3] = base[i * 3] + Math.sin(t * 0.35 + i) * 0.6;
    arr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.8 + i * 1.7) * 0.25;
    arr[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.3 + i * 0.7) * 0.6;
  }
  geo.attributes.position.needsUpdate = true;
}

interface MazeRoomProps {
  maze: Maze;
  /** Cells to light up as the hint trail, or null. */
  hintPath: [number, number][] | null;
  characterStateRef: React.RefObject<CharacterOutState>;
  /** Called once when the character reaches the center. */
  onReachGoal: () => void;
  /** Indices into maze.coins already picked up. */
  collectedCoins: number[];
  onCollectCoin: (index: number) => void;
  /** Play the garden ambience (follows the gallery's sound setting). */
  soundOn: boolean;
}

const FOUNTAIN_R = 0.75; // basin radius
const COIN_PICKUP = 0.75;

/**
 * Hedge maze for the hidden room behind the east-wall painting. A new random
 * layout every visit (see src/lib/maze.ts). Free walking collides with the
 * hedges while this is mounted.
 */
export default function MazeRoom({ maze, hintPath, characterStateRef, onReachGoal, collectedCoins, onCollectCoin, soundOn }: MazeRoomProps) {
  const scene = useThree((s) => s.scene);
  const hedgeTex = useMemo(() => makeHedgeTexture(), []);
  const gravelTex = useMemo(() => makeGravelTexture(), []);
  const reached = useRef(false);
  const [gx, , gz] = maze.goal.pos;

  // Hedges (+ the fountain) become the walls for walking and the follow
  // camera; the gallery's fog is pushed back so the overhead peek can see
  // the whole maze.
  useEffect(() => {
    setActiveColliders([...maze.hedges, { minX: gx - FOUNTAIN_R, maxX: gx + FOUNTAIN_R, minZ: gz - FOUNTAIN_R, maxZ: gz + FOUNTAIN_R }]);
    const saved = setFogRange(scene, 18, 70);
    reached.current = false;
    return () => {
      setActiveColliders(null);
      if (saved) setFogRange(scene, saved[0], saved[1]);
    };
  }, [maze, scene, gx, gz]);

  useEffect(() => () => {
    hedgeTex.dispose();
    gravelTex.dispose();
  }, [hedgeTex, gravelTex]);

  useEffect(() => (soundOn ? startGardenSounds() : undefined), [soundOn]);

  // ── Decorations, stable per maze ──────────────────────────────────────
  const deco = useMemo(() => {
    const rand = rng(maze.solution.length * 7919 + maze.hedges.length * 104729 + maze.coins.length);
    // Lanterns on hedge corners: grid corners that touch a hedge, thinned out.
    const lanterns: [number, number][] = [];
    for (let r = 0; r <= MAZE_SIZE; r++)
      for (let c = 0; c <= MAZE_SIZE; c++) {
        const x = MAZE_ORIGIN[0] + c * MAZE_CELL;
        const z = MAZE_ORIGIN[1] + r * MAZE_CELL;
        const touches = maze.hedges.some((b) => x >= b.minX - 0.01 && x <= b.maxX + 0.01 && z >= b.minZ - 0.01 && z <= b.maxZ + 0.01);
        if (touches && (r + c) % 2 === 0 && rand() < 0.7) lanterns.push([x, z]);
      }
    // Flowers on the hedges' long faces, blue and gold.
    const blue: { p: [number, number, number]; s: [number, number, number] }[] = [];
    const gold: { p: [number, number, number]; s: [number, number, number] }[] = [];
    for (const b of maze.hedges) {
      const alongX = b.maxX - b.minX > b.maxZ - b.minZ;
      const len = alongX ? b.maxX - b.minX : b.maxZ - b.minZ;
      const n = Math.floor(len * 2.2);
      for (let i = 0; i < n; i++) {
        const side = rand() < 0.5 ? -1 : 1;
        const t = rand();
        const y = 0.3 + rand() * 1.9;
        const p: [number, number, number] = alongX
          ? [b.minX + t * len, y, (side < 0 ? b.minZ : b.maxZ) + side * 0.015]
          : [(side < 0 ? b.minX : b.maxX) + side * 0.015, y, b.minZ + t * len];
        const sz = 0.035 + rand() * 0.03;
        (rand() < 0.55 ? blue : gold).push({ p, s: [sz, sz, sz] });
      }
    }
    return { lanterns, blue, gold };
  }, [maze]);

  // Instanced decoration meshes (one draw call each).
  const hedgeMesh = useRef<THREE.InstancedMesh>(null);
  const lanternPosts = useRef<THREE.InstancedMesh>(null);
  const lanternGlows = useRef<THREE.InstancedMesh>(null);
  const flowerBlue = useRef<THREE.InstancedMesh>(null);
  const flowerGold = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    fillInstances(hedgeMesh.current, maze.hedges.map((b) => ({
      p: [(b.minX + b.maxX) / 2, MAZE_HEIGHT / 2, (b.minZ + b.maxZ) / 2] as [number, number, number],
      s: [b.maxX - b.minX, MAZE_HEIGHT, b.maxZ - b.minZ] as [number, number, number],
    })));
    fillInstances(lanternPosts.current, deco.lanterns.map(([x, z]) => ({ p: [x, MAZE_HEIGHT + 0.14, z] as [number, number, number], s: [1, 1, 1] as [number, number, number] })));
    fillInstances(lanternGlows.current, deco.lanterns.map(([x, z]) => ({ p: [x, MAZE_HEIGHT + 0.33, z] as [number, number, number], s: [1, 1, 1] as [number, number, number] })));
    fillInstances(flowerBlue.current, deco.blue);
    fillInstances(flowerGold.current, deco.gold);
  }, [maze, deco]);

  // Fireflies: a few dozen drifting glow points over the maze.
  const fireflies = useMemo(() => {
    const rand = rng(maze.solution.length * 104729 + 17);
    const n = 70;
    const base = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      base[i * 3] = MAZE_ORIGIN[0] + rand() * MAZE_SIZE * MAZE_CELL;
      base[i * 3 + 1] = 0.6 + rand() * 2.6;
      base[i * 3 + 2] = MAZE_ORIGIN[1] + rand() * MAZE_SIZE * MAZE_CELL;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(base.slice(), 3));
    return { geo, base, n };
  }, [maze]);
  useEffect(() => () => fireflies.geo.dispose(), [fireflies]);

  const beamMat = useRef<THREE.MeshBasicMaterial>(null);
  const prize = useRef<THREE.Group>(null);
  const water = useRef<THREE.MeshStandardMaterial>(null);
  const hintGroup = useRef<THREE.Group>(null);
  const coinGroup = useRef<THREE.Group>(null);
  // Coins picked up this frame or earlier (the prop lags one render).
  const pickedRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    pickedRef.current = new Set(collectedCoins);
  }, [collectedCoins]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (beamMat.current) beamMat.current.opacity = 0.14 + Math.sin(t * 1.6) * 0.05;
    if (prize.current) {
      prize.current.rotation.y = t * 0.8;
      prize.current.position.y = 1.45 + Math.sin(t * 1.4) * 0.06;
    }
    if (water.current) water.current.emissiveIntensity = 0.35 + Math.sin(t * 2.3) * 0.08;
    if (hintGroup.current) hintGroup.current.children.forEach((o, i) => (o.position.y = 0.5 + Math.sin(t * 3 - i * 0.5) * 0.08));
    if (coinGroup.current)
      coinGroup.current.children.forEach((o, i) => {
        o.rotation.y = t * 2 + i;
        o.position.y = 1.0 + Math.sin(t * 2 + i) * 0.06;
      });
    driftFireflies(fireflies.geo, fireflies.base, fireflies.n, t);

    const c = characterStateRef.current;
    if (!c) return;
    // Coins: walk into one to pick it up.
    maze.coins.forEach(([cc, cr], i) => {
      if (pickedRef.current.has(i)) return;
      const [x, z] = cellCenter(cc, cr);
      if ((c.position.x - x) ** 2 + (c.position.z - z) ** 2 < COIN_PICKUP ** 2) {
        pickedRef.current.add(i);
        onCollectCoin(i);
      }
    });
    // Goal: touching the fountain from any side (it's solid: the
    // character's center stops ~1.05m from its middle, ~1.4m at a corner).
    if (!reached.current) {
      const dx = c.position.x - gx;
      const dz = c.position.z - gz;
      if (dx * dx + dz * dz < 1.5 * 1.5) {
        reached.current = true;
        onReachGoal();
      }
    }
  });

  const span = MAZE_SIZE * MAZE_CELL;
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

      {/* Blue and gold flowers on the hedges */}
      <instancedMesh ref={flowerBlue} args={[undefined, undefined, Math.max(1, deco.blue.length)]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#3d7fe0" emissive="#1d4fa8" emissiveIntensity={0.35} roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={flowerGold} args={[undefined, undefined, Math.max(1, deco.gold.length)]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#e6c25e" emissive="#8a6a20" emissiveIntensity={0.35} roughness={0.5} />
      </instancedMesh>

      {/* Lanterns on hedge corners: short post + warm glowing globe */}
      <instancedMesh ref={lanternPosts} args={[undefined, undefined, Math.max(1, deco.lanterns.length)]} frustumCulled={false}>
        <cylinderGeometry args={[0.025, 0.035, 0.28, 8]} />
        <meshStandardMaterial color="#2a1d12" metalness={0.4} roughness={0.5} />
      </instancedMesh>
      <instancedMesh ref={lanternGlows} args={[undefined, undefined, Math.max(1, deco.lanterns.length)]} frustumCulled={false}>
        <sphereGeometry args={[0.09, 12, 10]} />
        <meshBasicMaterial color="#ffd79a" toneMapped={false} />
      </instancedMesh>

      {/* Fireflies */}
      <points geometry={fireflies.geo} frustumCulled={false}>
        <pointsMaterial color="#d8ff8a" size={0.09} sizeAttenuation transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </points>

      {/* Entry sign, just inside the nook */}
      <Text position={[sx, 2.2, sz + 0.9]} rotation={[0, Math.PI, 0]} fontSize={0.22} color="#e6c48a" anchorX="center" anchorY="middle" letterSpacing={0.08}>
        FIND THE CENTER
      </Text>

      {/* Goal: garden fountain — stone basin, shimmering water, a column
          carrying the spinning gold gem, four lanterns, and a light beam
          visible over the hedges. */}
      <group position={[gx, 0, gz]}>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[FOUNTAIN_R, FOUNTAIN_R + 0.06, 0.44, 40]} />
          <meshStandardMaterial color="#b8b0a0" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[FOUNTAIN_R - 0.07, 40]} />
          <meshStandardMaterial ref={water} color="#2f6fb8" emissive="#3b88d8" emissiveIntensity={0.35} roughness={0.15} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.8, 0]}>
          <cylinderGeometry args={[0.09, 0.13, 0.8, 20]} />
          <meshStandardMaterial color="#c9a84c" metalness={0.75} roughness={0.3} />
        </mesh>
        <group ref={prize} position={[0, 1.45, 0]}>
          <mesh>
            <octahedronGeometry args={[0.24, 0]} />
            <meshStandardMaterial color="#ffd27a" emissive="#ffb43c" emissiveIntensity={1.4} metalness={0.4} roughness={0.25} />
          </mesh>
        </group>
        {[0, 1, 2, 3].map((i) => {
          const a = Math.PI / 4 + (i * Math.PI) / 2;
          return (
            <group key={i} position={[Math.cos(a) * (FOUNTAIN_R + 0.04), 0.44, Math.sin(a) * (FOUNTAIN_R + 0.04)]}>
              <mesh position={[0, 0.3, 0]}>
                <cylinderGeometry args={[0.02, 0.025, 0.6, 8]} />
                <meshStandardMaterial color="#2a1d12" />
              </mesh>
              <mesh position={[0, 0.66, 0]}>
                <sphereGeometry args={[0.07, 12, 10]} />
                <meshBasicMaterial color="#ffd79a" toneMapped={false} />
              </mesh>
            </group>
          );
        })}
        <mesh position={[0, 6, 0]}>
          <cylinderGeometry args={[0.45, 0.45, 12, 24, 1, true]} />
          <meshBasicMaterial ref={beamMat} color="#ffd27a" transparent opacity={0.14} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <PooledPointLight position={[0, 1.6, 0]} color="#ffcf80" intensity={3} distance={6} />
      </group>

      {/* Coins in dead ends */}
      <group ref={coinGroup}>
        {maze.coins.map(([c, r], i) => {
          if (collectedCoins.includes(i)) return null;
          const [x, z] = cellCenter(c, r);
          return (
            <group key={`${c}-${r}`} position={[x, 1.0, z]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.16, 0.16, 0.035, 28]} />
                <meshStandardMaterial color="#f2c94c" emissive="#c99a22" emissiveIntensity={0.9} metalness={0.8} roughness={0.25} />
              </mesh>
              <mesh>
                <sphereGeometry args={[0.32, 16, 12]} />
                <meshBasicMaterial color="#ffd86a" transparent opacity={0.12} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
              </mesh>
            </group>
          );
        })}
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
