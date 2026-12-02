"use client";

import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Fixed-size light pool.
 *
 * three.js evaluates EVERY light in the scene for every pixel of every lit
 * material, so ~35 always-on lights made each pixel pay for lights on the
 * far side of the building. Turning lights on/off as the visitor walks would
 * fix that but changes the light count, which makes three.js compile new
 * shaders mid-walk (a visible freeze on slow GPUs).
 *
 * Instead, the scene renders a FIXED number of real spot/point lights
 * ("slots"). Lights placed in the scene register as virtual lights; every
 * frame the slots are given to the virtual lights that can actually affect
 * what's on screen (camera frustum, plus the floor reflection's mirrored
 * view), ranked by how bright and close they are. Lights fade in/out over a
 * quarter second so slot changes never pop. Shader light counts never
 * change, so nothing recompiles.
 */

export interface VirtualLight {
  kind: "spot" | "point";
  /** Object whose world position is the light's position (lets lights live
   *  inside transformed groups, exactly like a real child light would). */
  anchor: THREE.Object3D;
  /** World-space aim point (spot lights only). */
  target?: THREE.Vector3;
  color: THREE.Color;
  intensity: number;
  distance: number;
  decay: number;
  angle: number;
  penumbra: number;
}

interface PoolApi {
  add: (light: VirtualLight) => () => void;
  /** When false (balanced quality: renderer shadows off), would-be shadow
   *  casters join the pool too instead of staying permanent real lights. */
  shadowsEnabled: boolean;
}

/** Live counts for the ?fps=1 badge: lights that could affect the screen
 *  this frame ("wanted") vs. real slots available. */
export const lightPoolStats = { spotWanted: 0, spotSlots: 0, pointWanted: 0, pointSlots: 0 };

const LightPoolContext = createContext<PoolApi | null>(null);
export const useLightPool = () => useContext(LightPoolContext);

const FADE_PER_SECOND = 4; // 0 → full in 0.25s
const KEEP_BONUS = 1.3; // hysteresis: a lit slot keeps its light unless a rival is clearly better

interface Slot {
  light: THREE.SpotLight | THREE.PointLight;
  owner: VirtualLight | null;
  level: number;
}

const _pos = new THREE.Vector3();
const _center = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _sphere = new THREE.Sphere();
const _mirror = new THREE.Sphere();
const _frustum = new THREE.Frustum();
const _projView = new THREE.Matrix4();
const _camPos = new THREE.Vector3();

/** A real light under a hidden group gives no light; match that. */
function visibleInHierarchy(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/** Bounding sphere of the volume a light can illuminate. Spot lights use the
 *  smallest sphere around their cone; point lights use their range. */
function influenceSphere(v: VirtualLight, out: THREE.Sphere): THREE.Sphere {
  v.anchor.getWorldPosition(_pos);
  const range = v.distance > 0 ? v.distance : 1000;
  if (v.kind === "point" || !v.target) return out.set(_pos, range);
  _dir.subVectors(v.target, _pos).normalize();
  const baseRadius = range * Math.tan(Math.min(v.angle, Math.PI / 2 - 0.01));
  // Sphere through the apex and the base rim; when the cone is wider than
  // tall, the base circle itself bounds it.
  const c = baseRadius > range ? range : (range * range + baseRadius * baseRadius) / (2 * range);
  const r = baseRadius > range ? baseRadius : c;
  _center.copy(_pos).addScaledVector(_dir, c);
  return out.set(_center, r);
}

function makeSlots(kind: "spot" | "point", count: number): Slot[] {
  return Array.from({ length: count }, () => {
    const light = kind === "spot" ? new THREE.SpotLight() : new THREE.PointLight();
    light.intensity = 0;
    light.castShadow = false;
    return { light, owner: null, level: 0 };
  });
}

/** Per-frame slot assignment (kept outside the component: it mutates the
 *  pool's three.js lights and slot records every frame). */
function updatePool(
  pools: { spot: Slot[]; point: Slot[] },
  lights: Set<VirtualLight>,
  camera: THREE.Camera,
  dt: number,
  scene: THREE.Scene
) {
  // Read every frame: the room attaches its <fog> after the pool mounts.
  const fogFar = scene.fog instanceof THREE.Fog ? scene.fog.far : Infinity;
  camera.updateMatrixWorld();
  _projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frustum.setFromProjectionMatrix(_projView);
  const camPos = camera.getWorldPosition(_camPos);
  const step = Math.min(dt, 0.1) * FADE_PER_SECOND;

  for (const kind of ["spot", "point"] as const) {
    const slots = pools[kind];
    if (slots.length === 0) continue;

    // Score every on-screen light of this kind.
    const scored: { v: VirtualLight; score: number }[] = [];
    for (const v of lights) {
      if (v.kind !== kind || v.intensity <= 0 || !visibleInHierarchy(v.anchor)) continue;
      influenceSphere(v, _sphere);
      const distToCam = Math.max(0, _sphere.center.distanceTo(camPos) - _sphere.radius);
      if (distToCam > fogFar) continue; // entirely inside full fog
      _mirror.copy(_sphere);
      _mirror.center.y = -_mirror.center.y; // floor (y=0) reflection
      if (!_frustum.intersectsSphere(_sphere) && !_frustum.intersectsSphere(_mirror)) continue;
      const aim = kind === "spot" && v.target ? v.target : v.anchor.getWorldPosition(_pos);
      const d = Math.max(1, aim.distanceTo(camPos));
      let score = (v.intensity * (kind === "spot" ? 1 : 0.5)) / (d * d);
      if (slots.some((s) => s.owner === v && s.level > 0)) score *= KEEP_BONUS;
      scored.push({ v, score });
    }
    scored.sort((a, b) => b.score - a.score);
    lightPoolStats[kind === "spot" ? "spotWanted" : "pointWanted"] = scored.length;
    lightPoolStats[kind === "spot" ? "spotSlots" : "pointSlots"] = slots.length;
    const wanted = new Set(scored.slice(0, slots.length).map((s) => s.v));

    // Fade out slots whose light is no longer wanted; free them at zero.
    for (const s of slots) {
      if (s.owner && !wanted.has(s.owner)) {
        s.level = Math.max(0, s.level - step);
        if (s.level === 0) s.owner = null;
      }
    }
    // Give wanted lights without a slot a free one (or the dimmest fading one).
    for (const v of wanted) {
      if (slots.some((s) => s.owner === v)) continue;
      let slot = slots.find((s) => !s.owner);
      if (!slot) {
        const fading = slots.filter((s) => s.owner && !wanted.has(s.owner));
        slot = fading.sort((a, b) => a.level - b.level)[0];
      }
      if (!slot) continue;
      slot.owner = v;
      slot.level = 0;
    }
    // Fade in owned + wanted, then copy the virtual light onto the real one.
    for (const s of slots) {
      const v = s.owner;
      if (!v) {
        s.light.intensity = 0;
        continue;
      }
      if (wanted.has(v)) s.level = Math.min(1, s.level + step);
      v.anchor.getWorldPosition(s.light.position);
      s.light.color.copy(v.color);
      s.light.intensity = v.intensity * s.level;
      s.light.distance = v.distance;
      s.light.decay = v.decay;
      if (s.light instanceof THREE.SpotLight) {
        s.light.angle = v.angle;
        s.light.penumbra = v.penumbra;
        if (v.target) s.light.target.position.copy(v.target);
        s.light.target.updateMatrixWorld();
      }
    }
  }
}

function PoolSlots({
  lights,
  spotSlots,
  pointSlots,
}: {
  lights: React.RefObject<Set<VirtualLight>>;
  spotSlots: number;
  pointSlots: number;
}) {
  const scene = useThree((s) => s.scene);

  // Slots are plain three.js lights added to the scene directly (not via
  // JSX) and kept in a ref, since they are mutated every frame.
  const poolsRef = useRef<{ spot: Slot[]; point: Slot[] } | null>(null);
  useEffect(() => {
    const pools = { spot: makeSlots("spot", spotSlots), point: makeSlots("point", pointSlots) };
    for (const s of [...pools.spot, ...pools.point]) {
      scene.add(s.light);
      if (s.light instanceof THREE.SpotLight) scene.add(s.light.target);
    }
    poolsRef.current = pools;
    return () => {
      for (const s of [...pools.spot, ...pools.point]) {
        scene.remove(s.light);
        if (s.light instanceof THREE.SpotLight) scene.remove(s.light.target);
        s.light.dispose();
      }
      poolsRef.current = null;
    };
  }, [spotSlots, pointSlots, scene]);

  useFrame(({ camera }, dt) => {
    if (poolsRef.current) updatePool(poolsRef.current, lights.current, camera, dt, scene);
  });

  return null;
}

export function LightPool({
  spotSlots,
  pointSlots,
  shadowsEnabled,
  children,
}: {
  spotSlots: number;
  pointSlots: number;
  shadowsEnabled: boolean;
  children: ReactNode;
}) {
  const lights = useRef(new Set<VirtualLight>());
  const api = useMemo<PoolApi>(
    () => ({
      add: (light) => {
        lights.current.add(light);
        return () => {
          lights.current.delete(light);
        };
      },
      shadowsEnabled,
    }),
    [shadowsEnabled]
  );
  return (
    <LightPoolContext.Provider value={api}>
      <PoolSlots lights={lights} spotSlots={spotSlots} pointSlots={pointSlots} />
      {children}
    </LightPoolContext.Provider>
  );
}

/**
 * Drop-in replacement for <pointLight> that joins the pool when one is
 * present (falls back to a real light otherwise). Position is local to the
 * parent group, same as <pointLight>.
 */
export function PooledPointLight({
  position = [0, 0, 0],
  color = "#ffffff",
  intensity = 1,
  distance = 0,
  decay = 2,
}: {
  position?: [number, number, number];
  color?: THREE.ColorRepresentation;
  intensity?: number;
  distance?: number;
  decay?: number;
}) {
  const pool = useLightPool();
  const anchor = useRef<THREE.Object3D>(null);
  const colorKey = String(color);
  useEffect(() => {
    if (!pool || !anchor.current) return;
    return pool.add({
      kind: "point",
      anchor: anchor.current,
      color: new THREE.Color(colorKey),
      intensity,
      distance,
      decay,
      angle: 0,
      penumbra: 0,
    });
  }, [pool, colorKey, intensity, distance, decay]);

  if (!pool) {
    return <pointLight position={position} color={color} intensity={intensity} distance={distance} decay={decay} />;
  }
  return <object3D ref={anchor} position={position} />;
}
