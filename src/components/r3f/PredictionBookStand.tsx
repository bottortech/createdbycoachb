"use client";

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, Html } from "@react-three/drei";
import * as THREE from "three";
import { getPublishedPredictions } from "@/data/predictions";
import { PREDICTION_STATUS_META } from "@/types/prediction";
import SpotLightWithTarget from "./SpotLightWithTarget";
import { BOOK_HEIGHT, LECTERN, LECTERN_ROTATION_Y } from "./predictionsLayout";

// ── The book on its lectern ───────────────────────────────────────────────────

const WALNUT = "#2a1d12";
const LEATHER = "#4a2516";
const PAPER = "#efe6d2";
const PAPER_EDGE = "#d9ccb0";
const INK = "#2a2118";
const GOLD = "#c9a24e";

const PAGE_W = 0.28;
const PAGE_D = 0.39;

function trim(text: string, max: number) {
  return text.length <= max ? text : text.slice(0, text.lastIndexOf(" ", max)) + "…";
}

/** A walnut reading lectern with the open AI Predictions book on its slanted
 *  top: the title page on the left, the newest prediction on the right.
 *  Faces +z (the doorway). Clicking anywhere on it opens the reader. */
export default function PredictionBookStand({ onOpen }: { onOpen: () => void }) {
  const [hovered, setHovered] = useState(false);
  const glow = useRef<THREE.Mesh>(null);
  const published = getPublishedPredictions();
  const latest = published[published.length - 1];
  const statusColor = latest ? PREDICTION_STATUS_META[latest.status].color : GOLD;

  useFrame(({ clock }) => {
    if (!glow.current) return;
    const mat = glow.current.material as THREE.MeshBasicMaterial;
    mat.opacity = (hovered ? 0.22 : 0.08) + Math.sin(clock.getElapsedTime() * 1.4) * 0.04;
  });

  // Top surface height of the slanted desk (its center).
  const DESK_Y = BOOK_HEIGHT - 0.06;
  const TILT = 0.32;

  return (
    <group
      position={[LECTERN.x, 0, LECTERN.z]}
      rotation={[0, LECTERN_ROTATION_Y, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "default";
      }}
    >
      {/* Base, column and gold collar */}
      <mesh position={[0, 0.04, 0]} castShadow>
        <boxGeometry args={[0.6, 0.08, 0.5]} />
        <meshStandardMaterial color={WALNUT} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.082, 0]}>
        <boxGeometry args={[0.62, 0.008, 0.52]} />
        <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.08 + (DESK_Y - 0.14) / 2, 0]} castShadow>
        <boxGeometry args={[0.24, DESK_Y - 0.14, 0.24]} />
        <meshStandardMaterial color={WALNUT} roughness={0.5} />
      </mesh>
      <mesh position={[0, DESK_Y - 0.07, 0]}>
        <boxGeometry args={[0.28, 0.012, 0.28]} />
        <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
      </mesh>

      {/* Brass plaque on the column */}
      <group position={[0, 0.62, 0.121]}>
        <mesh>
          <planeGeometry args={[0.2, 0.11]} />
          <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.35} />
        </mesh>
        <Text position={[0, 0.02, 0.002]} fontSize={0.019} color={WALNUT} anchorX="center" anchorY="middle" letterSpacing={0.12}>
          AI PREDICTIONS
        </Text>
        <Text position={[0, -0.022, 0.002]} fontSize={0.012} color={WALNUT} anchorX="center" anchorY="middle" letterSpacing={0.16}>
          TAP THE BOOK TO READ
        </Text>
      </group>

      {/* Slanted desk with the book on it (back edge higher, facing the doorway) */}
      <group position={[0, DESK_Y, 0]} rotation={[TILT, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.66, 0.03, 0.48]} />
          <meshStandardMaterial color={WALNUT} roughness={0.45} />
        </mesh>
        {/* lip that holds the book */}
        <mesh position={[0, 0.03, 0.235]}>
          <boxGeometry args={[0.66, 0.03, 0.015]} />
          <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
        </mesh>

        {/* Soft glow under the book */}
        <mesh ref={glow} position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.7, 0.5]} />
          <meshBasicMaterial color={GOLD} transparent opacity={0.08} depthWrite={false} toneMapped={false} />
        </mesh>

        {/* Leather cover */}
        <mesh position={[0, 0.025, 0]}>
          <boxGeometry args={[0.6, 0.012, 0.42]} />
          <meshStandardMaterial color={LEATHER} roughness={0.7} />
        </mesh>

        {/* Two page blocks, rising slightly from the spine */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * (PAGE_W / 2 + 0.004), 0.031, 0]} rotation={[0, 0, side * 0.07]}>
            <mesh position={[0, 0.011, 0]}>
              <boxGeometry args={[PAGE_W, 0.022, PAGE_D]} />
              <meshStandardMaterial color={PAPER_EDGE} roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.0225, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[PAGE_W, PAGE_D]} />
              <meshStandardMaterial color={PAPER} roughness={0.95} emissive={PAPER} emissiveIntensity={0.12} />
            </mesh>
          </group>
        ))}

        {/* Page text, lying on the pages (text "up" points away from the reader) */}
        <group position={[-(PAGE_W / 2 + 0.004), 0.056, 0]} rotation={[-Math.PI / 2, 0.07, 0]}>
          <Text position={[0, 0.13, 0]} fontSize={0.013} color={GOLD} letterSpacing={0.3} anchorX="center" anchorY="middle">
            AI PREDICTIONS
          </Text>
          <Text position={[0, 0.07, 0]} fontSize={0.034} color={INK} anchorX="center" anchorY="middle">
            The Archive
          </Text>
          <mesh position={[0, 0.035, 0]}>
            <planeGeometry args={[0.1, 0.0015]} />
            <meshBasicMaterial color={GOLD} toneMapped={false} />
          </mesh>
          <Text position={[0, 0.0, 0]} fontSize={0.013} color={INK} anchorX="center" anchorY="middle" maxWidth={PAGE_W - 0.06} textAlign="center" lineHeight={1.5}>
            {`${published.length} ${published.length === 1 ? "prediction" : "predictions"}, dated and tracked`}
          </Text>
          <Text position={[0, -0.12, 0]} fontSize={0.011} color="#7a6a52" anchorX="center" anchorY="middle" letterSpacing={0.12}>
            A NEW ENTRY ON THE 27TH OF EVERY MONTH
          </Text>
        </group>

        {latest && (
          <group position={[PAGE_W / 2 + 0.004, 0.056, 0]} rotation={[-Math.PI / 2, -0.07, 0]}>
            <Text position={[0, 0.15, 0]} fontSize={0.012} color={GOLD} letterSpacing={0.24} anchorX="center" anchorY="middle">
              {`LATEST · NO. ${latest.id}`}
            </Text>
            <Text position={[0, 0.1, 0]} fontSize={0.024} color={INK} anchorX="center" anchorY="middle" maxWidth={PAGE_W - 0.05} textAlign="center" lineHeight={1.25}>
              {latest.title}
            </Text>
            <Text position={[0, 0.0, 0]} fontSize={0.0125} color="#4a3d2c" anchorX="center" anchorY="middle" maxWidth={PAGE_W - 0.06} textAlign="center" lineHeight={1.55}>
              {trim(latest.coreIdea, 140)}
            </Text>
            <group position={[0, -0.1, 0]}>
              <mesh position={[-0.05, 0, 0]}>
                <circleGeometry args={[0.006, 16]} />
                <meshBasicMaterial color={statusColor} toneMapped={false} />
              </mesh>
              <Text position={[-0.038, 0, 0]} fontSize={0.011} color={statusColor} letterSpacing={0.16} anchorX="left" anchorY="middle">
                {PREDICTION_STATUS_META[latest.status].label.toUpperCase()}
              </Text>
            </group>
            <Text position={[0, -0.155, 0]} fontSize={0.011} color={GOLD} letterSpacing={0.24} anchorX="center" anchorY="middle">
              TAP TO READ
            </Text>
          </group>
        )}

        {/* Red ribbon marker over the front edge */}
        <mesh position={[0.02, 0.058, PAGE_D / 2 - 0.02]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.014, 0.09]} />
          <meshStandardMaterial color="#8c1f24" roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Light on the book */}
      <SpotLightWithTarget
        position={[0, 3.4, 0.7]}
        targetPosition={[0, BOOK_HEIGHT, 0]}
        intensity={26}
        angle={0.42}
        penumbra={0.65}
        distance={6}
        castShadow={false}
        color="#ffeedd"
      />

      {hovered && (
        <Html position={[0, BOOK_HEIGHT + 0.35, 0]} center style={{ pointerEvents: "none" }}>
          <div style={{ background: "rgba(12,10,8,0.92)", border: "1px solid rgba(201,168,76,0.45)", borderRadius: 6, padding: "6px 14px", whiteSpace: "nowrap", color: "#c9a84c", fontSize: 11, fontWeight: 600, letterSpacing: "0.06em" }}>
            Open the book
          </div>
        </Html>
      )}
    </group>
  );
}
