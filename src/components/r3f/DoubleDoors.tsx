"use client";

import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CharacterOutState } from "./CharacterController";

// Walnut double doors for the side rooms (Screening Room, Tech Vault).
// They sit in a doorway cut into a wall running along X at `z`, and swing
// into the room (toward -z) as the visitor comes within OPEN_RANGE of the
// doorway, closing again once they've walked away. Open, each leaf lies
// along the doorway's edge; src/lib/collision.ts blocks that
// strip so walking never passes through an open door. A `locked` pair
// stays shut (its doorway is blocked in collision.ts).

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
}: {
  x0: number;
  x1: number;
  z: number;
  height?: number;
  characterStateRef?: RefObject<CharacterOutState>;
  locked?: boolean;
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
    </group>
  );
}
