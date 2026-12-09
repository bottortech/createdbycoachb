"use client";

import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Text } from "@react-three/drei";
import type { CharacterOutState } from "./CharacterController";

// Walnut double doors for the side rooms (Tech Vault, future Screening Room).
// They sit in a doorway cut into a wall running along X at `z`, and swing
// into the room (toward -z) as the visitor comes within OPEN_RANGE of the
// doorway, closing again once they've walked away. Open, each leaf lies
// along the doorway's edge; src/lib/collision.ts blocks that
// strip so walking never passes through an open door. A `locked` pair
// stays shut (its doorway is blocked in collision.ts) and can carry a
// brass sign across the meeting edge, e.g. "Opening soon".

const WALNUT = "#3a2616";
const GOLD = "#c9a24e";
const OPEN_RANGE = 3.2; // meters from the doorway's center
const OPEN_ANGLE = Math.PI / 2 - 0.08;
const LEAF_T = 0.05; // thickness

function Leaf({ width, height }: { width: number; height: number }) {
  // Built in the leaf's own frame: hinge at x=0, leaf extends toward +x.
  const panelW = width - 0.2;
  return (
    <group>
      {/* Stiles and rails */}
      <mesh position={[width / 2, height / 2, 0]} castShadow>
        <boxGeometry args={[width, height, LEAF_T]} />
        <meshStandardMaterial color={WALNUT} roughness={0.5} />
      </mesh>
      {/* Smoked glass upper panel and a raised lower panel, both faces */}
      {[1, -1].map((s) => (
        <group key={s} position={[0, 0, s * (LEAF_T / 2 + 0.002)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
          <mesh position={[s > 0 ? width / 2 : -width / 2, height * 0.2, 0.004]}>
            <planeGeometry args={[panelW, height * 0.26]} />
            <meshStandardMaterial color="#4a3220" roughness={0.45} />
          </mesh>
          {/* Gold bead around the glass */}
          <mesh position={[s > 0 ? width / 2 : -width / 2, height * 0.62, 0.001]}>
            <planeGeometry args={[panelW + 0.03, height * 0.5 + 0.03]} />
            <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh position={[s > 0 ? width / 2 : -width / 2, height * 0.62, 0.002]}>
            <planeGeometry args={[panelW, height * 0.5]} />
            <meshStandardMaterial color="#1a1612" roughness={0.15} metalness={0.4} />
          </mesh>
          {/* Vertical brass pull near the meeting edge */}
          <mesh position={[s > 0 ? width - 0.1 : -(width - 0.1), height * 0.42, 0.025]}>
            <boxGeometry args={[0.022, 0.36, 0.022]} />
            <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.25} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export default function DoubleDoors({
  x0,
  x1,
  z,
  height = 2.58,
  characterStateRef,
  locked = false,
  sign,
}: {
  x0: number;
  x1: number;
  z: number;
  height?: number;
  characterStateRef?: RefObject<CharacterOutState>;
  locked?: boolean;
  /** Title and subtitle on a brass sign across the doors (gallery side). */
  sign?: [string, string];
}) {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const openness = useRef(0);
  const leafW = (x1 - x0) / 2 - 0.035; // inside the 3cm jambs, small gap in the middle
  const cx = (x0 + x1) / 2;

  useFrame((_, delta) => {
    const p = characterStateRef?.current?.position;
    const near = !locked && !!p && Math.hypot(p.x - cx, p.z - z) < OPEN_RANGE;
    const target = near ? 1 : 0;
    // Opens a little quicker than it closes.
    const rate = near ? 5 : 2.5;
    openness.current += (target - openness.current) * (1 - Math.exp(-rate * Math.min(delta, 0.1)));
    const a = openness.current * OPEN_ANGLE;
    if (left.current) left.current.rotation.y = a;
    if (right.current) right.current.rotation.y = -a;
  });

  return (
    <group>
      {/* Left leaf hinged at x0, right leaf hinged at x1 (mirrored) */}
      <group ref={left} position={[x0 + 0.03, 0, z - LEAF_T / 2]}>
        <Leaf width={leafW} height={height} />
      </group>
      <group ref={right} position={[x1 - 0.03, 0, z - LEAF_T / 2]}>
        <group scale={[-1, 1, 1]}>
          <Leaf width={leafW} height={height} />
        </group>
      </group>
      {sign && (
        <group position={[cx, 1.72, z + 0.03]}>
          <mesh>
            <boxGeometry args={[0.92, 0.3, 0.012]} />
            <meshStandardMaterial color={GOLD} metalness={0.75} roughness={0.32} />
          </mesh>
          <Text position={[0, 0.05, 0.008]} fontSize={0.075} color={WALNUT} letterSpacing={0.14} anchorX="center" anchorY="middle">
            {sign[0]}
          </Text>
          <Text position={[0, -0.07, 0.008]} fontSize={0.042} color={WALNUT} letterSpacing={0.3} anchorX="center" anchorY="middle">
            {sign[1]}
          </Text>
        </group>
      )}
    </group>
  );
}
