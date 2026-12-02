"use client";

import { useRef, useEffect } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useLightPool } from "./LightPool";

interface SpotLightWithTargetProps {
  position: [number, number, number];
  targetPosition: [number, number, number];
  angle?: number;
  penumbra?: number;
  intensity?: number;
  distance?: number;
  color?: string;
  /** Off by default: every shadow-casting light re-renders the scene into a
   *  shadow map each frame and adds shadow-map lookups to every receiving
   *  surface. Opt in only where the shadow is actually visible. */
  castShadow?: boolean;
  shadowMapSize?: number;
}

/**
 * SpotLight with a properly configured target Object3D.
 * R3F's spotLight doesn't support target-position directly,
 * so we create and manage the target manually.
 *
 * Inside a <LightPool>, non-shadow spotlights become virtual lights that
 * share the pool's fixed set of real lights (see LightPool.tsx). Shadow
 * casters stay real lights while shadows are enabled.
 */
export default function SpotLightWithTarget({
  position,
  targetPosition,
  angle = 0.55,
  penumbra = 0.8,
  intensity = 5,
  distance = 12,
  color = "#ffe5c0",
  castShadow = false,
  shadowMapSize = 512,
}: SpotLightWithTargetProps) {
  const lightRef = useRef<THREE.SpotLight>(null);
  const anchorRef = useRef<THREE.Object3D>(null);
  const { scene } = useThree();
  const pool = useLightPool();
  const pooled = !!pool && !(castShadow && pool.shadowsEnabled);
  const [tx, ty, tz] = targetPosition;

  // Real light: aim it at a target object added to the scene.
  useEffect(() => {
    if (pooled || !lightRef.current) return;
    const target = new THREE.Object3D();
    target.position.set(tx, ty, tz);
    scene.add(target);
    lightRef.current.target = target;
    return () => { scene.remove(target); };
  }, [pooled, scene, tx, ty, tz]);

  // Pooled light: register a virtual light anchored at this position.
  useEffect(() => {
    if (!pooled || !pool || !anchorRef.current) return;
    return pool.add({
      kind: "spot",
      anchor: anchorRef.current,
      target: new THREE.Vector3(tx, ty, tz),
      color: new THREE.Color(color),
      intensity,
      distance,
      decay: 2,
      angle,
      penumbra,
    });
  }, [pooled, pool, tx, ty, tz, color, intensity, distance, angle, penumbra]);

  if (pooled) return <object3D ref={anchorRef} position={position} />;

  return (
    <spotLight
      ref={lightRef}
      position={position}
      angle={angle}
      penumbra={penumbra}
      intensity={intensity}
      distance={distance}
      color={color}
      castShadow={castShadow}
      shadow-mapSize-width={shadowMapSize}
      shadow-mapSize-height={shadowMapSize}
      shadow-bias={-0.0005}
    />
  );
}
