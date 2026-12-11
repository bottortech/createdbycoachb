"use client";

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Text } from "@react-three/drei";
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

/** Pulses the glow and bobs the letter (kept outside the component: it mutates). */
function animateLetter(
  mat: THREE.MeshBasicMaterial | null,
  bob: THREE.Group | null,
  t: number,
  hovered: boolean,
  size: number,
) {
  if (mat) mat.opacity = (hovered ? 0.7 : 0.4) + 0.2 * Math.sin(t * 2.2);
  if (bob) bob.position.y = Math.sin(t * 1.6) * size * 0.25;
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

  const bobRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    animateLetter(
      glowRef.current,
      bobRef.current,
      clock.elapsedTime,
      hovered,
      size,
    );
  });

  if (found) return null;

  // Invisible slightly-larger hit mesh for more forgiving click/tap targets.
  const HIT_PAD = size * 1.4;

  return (
    <group ref={groupRef} position={position} rotation={rotation}>
      <group ref={bobRef}>
        {/* Always turns to face the camera, so it reads from any angle. */}
        <Billboard>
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
            <circleGeometry args={[size * 1.0, 32]} />
            <meshBasicMaterial
              ref={glowRef}
              color="#ffcf6a"
              transparent
              opacity={0.25}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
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
        </Billboard>
      </group>
    </group>
  );
}
