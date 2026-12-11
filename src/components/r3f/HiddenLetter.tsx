"use client";

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import * as THREE from "three";

interface HiddenLetterProps {
  char: string;
  position: [number, number, number];
  /** Additional rotation so letters on walls or floors face the right way. */
  rotation?: [number, number, number];
  /** Font size in world units. Default ~12cm — small enough to feel hidden. */
  size?: number;
  /** Called when the user clicks/taps the letter. */
  onCollect: (char: string) => void;
  /** When true, the letter has been found and should not render. */
  found?: boolean;
}

/** Pulses the glow behind a letter (kept outside the component: it mutates). */
function pulseGlow(mat: THREE.MeshBasicMaterial, t: number, hovered: boolean) {
  mat.opacity = (hovered ? 0.55 : 0.22) + 0.14 * Math.sin(t * 2.2);
}

/**
 * A single hidden letter used by the scavenger hunt: a gold glyph with a
 * dark outline (so it reads on gold, red or marble) and a soft, slowly
 * pulsing glow behind it — tucked away, but findable once you look there.
 * Tapping it collects it.
 */
export default function HiddenLetter({
  char,
  position,
  rotation = [0, 0, 0],
  size = 0.12,
  onCollect,
  found = false,
}: HiddenLetterProps) {
  const groupRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.MeshBasicMaterial>(null);
  const [hovered, setHovered] = useState(false);

  useFrame(({ clock }) => {
    if (glowRef.current) pulseGlow(glowRef.current, clock.elapsedTime, hovered);
  });

  if (found) return null;

  // Invisible slightly-larger hit mesh for more forgiving click/tap targets.
  const HIT_PAD = size * 1.4;

  return (
    <group ref={groupRef} position={position} rotation={rotation}>
      <mesh
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "default";
        }}
        onClick={(e) => {
          e.stopPropagation();
          onCollect(char);
        }}
      >
        <planeGeometry args={[HIT_PAD, HIT_PAD]} />
        <meshBasicMaterial transparent opacity={0.001} depthWrite={false} />
      </mesh>
      {/* Soft glow behind the glyph; ignores taps (the hit plane takes them) */}
      <mesh position={[0, 0, 0.001]} raycast={() => null}>
        <circleGeometry args={[size * 0.85, 24]} />
        <meshBasicMaterial ref={glowRef} color="#ffcf6a" transparent opacity={0.25} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <Text
        position={[0, 0, 0.003]}
        fontSize={size}
        color={hovered ? "#fff0b8" : "#f2c75c"}
        anchorX="center"
        anchorY="middle"
        fontWeight="bold"
        letterSpacing={0.05}
        outlineWidth={size * 0.06}
        outlineColor="#1a1208"
      >
        {char}
      </Text>
    </group>
  );
}
