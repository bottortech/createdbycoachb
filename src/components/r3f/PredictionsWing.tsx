"use client";

import { useRef, useState, useLayoutEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture, Text, Html } from "@react-three/drei";
import * as THREE from "three";
import { tile } from "./tiledTexture";
import { PooledPointLight } from "./LightPool";
import { getPublishedPredictions } from "@/data/predictions";
import { PREDICTION_STATUS_META, type PredictionMeta } from "@/types/prediction";
import SpotLightWithTarget from "./SpotLightWithTarget";
import { BOARD_HEIGHT, BOARD_WIDTH, getBoardSlots } from "./predictionsLayout";

// South-facing alcove off the Gallery II / main gallery south wall at z=-4.
// Doorway cut into the south wall at x=-3.5..-1.5.
// Room occupies x=-5..0, z=-9..-4 (5 × 5 units).
const ALCOVE_X_MIN = -5;
const ALCOVE_X_MAX = 0;
const ALCOVE_Z_MIN = -9; // back wall
const ALCOVE_Z_MAX = -4; // doorway / shared with gallery south wall
const ALCOVE_HEIGHT = 3.6;
const ALCOVE_CX = (ALCOVE_X_MIN + ALCOVE_X_MAX) / 2; // -2.5
const ALCOVE_CZ = (ALCOVE_Z_MIN + ALCOVE_Z_MAX) / 2; // -6.5
const ALCOVE_W = ALCOVE_X_MAX - ALCOVE_X_MIN;         // 5
const ALCOVE_D = ALCOVE_Z_MAX - ALCOVE_Z_MIN;         // 5

const DOOR_X_MIN = -3.5;
const DOOR_X_MAX = -1.5;

// Door-side wall (interior) left/right segment widths
const LEFT_SEG_W = DOOR_X_MIN - ALCOVE_X_MIN;           // 1.5
const LEFT_SEG_CX = (ALCOVE_X_MIN + DOOR_X_MIN) / 2;   // -4.25
const RIGHT_SEG_W = ALCOVE_X_MAX - DOOR_X_MAX;           // 1.5
const RIGHT_SEG_CX = (DOOR_X_MAX + ALCOVE_X_MAX) / 2;  // -0.75

// ── Prediction frame ──────────────────────────────────────────────────────────

interface PredictionFrameProps {
  position: [number, number, number];
  rotation: [number, number, number];
  prediction: PredictionMeta;
  onSelect: (slug: string) => void;
  width?: number;
  height?: number;
  /** Flanking frames are physically smaller than the main one — rather than
   *  cramming the same content in at a shrunk size (the actual readability
   *  problem being fixed here), compact drops the core-idea line entirely
   *  and gives number/title/status/date their own generous layout. Full
   *  content is always one click away in the modal regardless. */
  compact?: boolean;
  /** Per-board ceiling spotlight. Off for the wall boards, which share one
   *  wash light per wall instead (lights are the main per-frame cost on phones). */
  light?: boolean;
}

function PredictionFrame({
  position,
  rotation,
  prediction,
  onSelect,
  width = 1.6,
  height = 1.1,
  compact = false,
  light = true,
}: PredictionFrameProps) {
  const [hovered, setHovered] = useState(false);
  const glowRef = useRef<THREE.Mesh>(null);
  const PAD = 0.052;
  const statusColor = PREDICTION_STATUS_META[prediction.status].color;

  useFrame(({ clock }) => {
    if (glowRef.current) {
      const mat = glowRef.current.material as THREE.MeshBasicMaterial;
      const base = hovered ? 0.2 : 0.06;
      const pulse = Math.sin(clock.getElapsedTime() * 1.4) * 0.03;
      mat.opacity = base + pulse;
    }
  });

  return (
    <group position={position} rotation={rotation}>
      {/* Gold frame border */}
      <mesh position={[0, 0, -0.016]}>
        <boxGeometry args={[width + PAD * 2, height + PAD * 2, 0.016]} />
        <meshStandardMaterial color="#c9a84c" metalness={0.82} roughness={0.18} />
      </mesh>

      {/* Dark canvas */}
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color="#06060e" />
      </mesh>

      {/* Pulsing glow overlay — unchanged from before, not a new effect */}
      <mesh ref={glowRef} position={[0, 0, 0.001]}>
        <planeGeometry args={[width + PAD * 4, height + PAD * 4]} />
        <meshBasicMaterial color="#c9a84c" transparent opacity={0.06} depthWrite={false} />
      </mesh>

      {/* Prediction number kicker */}
      <Text
        position={[0, height / 2 - 0.095, 0.003]}
        fontSize={compact ? 0.05 : 0.054}
        color="#c9a84c"
        letterSpacing={0.32}
        anchorX="center"
        anchorY="middle"
      >
        {`AI PREDICTION ${prediction.number}`}
      </Text>

      {/* Thin divider */}
      <mesh position={[0, height / 2 - (compact ? 0.17 : 0.195), 0.003]}>
        <planeGeometry args={[width - 0.12, 0.002]} />
        <meshBasicMaterial color="#c9a84c" transparent opacity={0.35} />
      </mesh>

      {/* Title */}
      <Text
        position={[0, compact ? 0.09 : 0.21, 0.003]}
        fontSize={compact ? 0.08 : 0.092}
        color="#ffffff"
        maxWidth={width - 0.12}
        textAlign="center"
        anchorX="center"
        anchorY="middle"
        lineHeight={1.3}
      >
        {prediction.title}
      </Text>

      {/* Core idea — main frame only, see compact prop doc above */}
      {!compact && (
        <Text
          position={[0, -0.08, 0.003]}
          fontSize={0.048}
          color="rgba(215,215,228,0.92)"
          maxWidth={width - 0.1}
          textAlign="center"
          anchorX="center"
          anchorY="middle"
          lineHeight={1.5}
        >
          {prediction.coreIdea}
        </Text>
      )}

      {/* Status badge — colored dot + label, single source of truth is
          PREDICTION_STATUS_META so this always matches the DOM badges. */}
      <group position={[0, compact ? -0.13 : -0.365, 0.003]}>
        <mesh position={[compact ? -0.13 : -0.16, 0, 0]}>
          <circleGeometry args={[compact ? 0.013 : 0.016, 16]} />
          <meshBasicMaterial color={statusColor} toneMapped={false} />
        </mesh>
        <Text
          position={[compact ? -0.1 : -0.12, 0, 0]}
          fontSize={compact ? 0.034 : 0.038}
          color={statusColor}
          letterSpacing={0.16}
          anchorX="left"
          anchorY="middle"
        >
          {PREDICTION_STATUS_META[prediction.status].label.toUpperCase()}
        </Text>
      </group>

      {/* Date */}
      <Text
        position={[0, -(height / 2 - 0.095), 0.003]}
        fontSize={compact ? 0.032 : 0.036}
        color="rgba(214,182,102,0.85)"
        letterSpacing={0.1}
        anchorX="center"
        anchorY="middle"
      >
        {new Date(prediction.date + "T12:00:00").toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
        })}
      </Text>

      {/* Always-visible read hint — touch screens never get the hover tooltip */}
      {compact && (
        <Text
          position={[0, -0.25, 0.003]}
          fontSize={0.027}
          color="rgba(201,168,76,0.75)"
          letterSpacing={0.22}
          anchorX="center"
          anchorY="middle"
        >
          TAP TO READ
        </Text>
      )}

      {/* Hover tooltip */}
      {hovered && (
        <Html position={[0, height / 2 + 0.2, 0.01]} center style={{ pointerEvents: "none" }}>
          <div
            style={{
              background: "rgba(12,10,8,0.92)",
              border: "1px solid rgba(201,168,76,0.45)",
              borderRadius: "6px",
              padding: "6px 14px",
              whiteSpace: "nowrap",
            }}
          >
            <div
              style={{
                color: "#c9a84c",
                fontSize: "11px",
                fontWeight: 600,
                letterSpacing: "0.06em",
              }}
            >
              Click to read
            </div>
          </div>
        </Html>
      )}

      {/* Clickable hit area */}
      <mesh
        position={[0, 0, 0.012]}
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
          onSelect(prediction.slug);
        }}
        visible={false}
      >
        <planeGeometry args={[width + 0.1, height + 0.1]} />
        <meshBasicMaterial transparent opacity={0.001} depthWrite={false} />
      </mesh>

      {/* Ceiling spotlight */}
      {light && (
        <SpotLightWithTarget
          position={[position[0], ALCOVE_HEIGHT - 0.2, position[2] + 0.5]}
          targetPosition={[position[0], position[1], position[2]]}
          intensity={20}
          angle={0.42}
          penumbra={0.6}
          distance={8}
          castShadow={false}
          color="#ffeedd"
        />
      )}

      {/* Brass category plaque */}
      <group position={[0, -(height / 2) - 0.068, 0.005]}>
        <mesh>
          <boxGeometry args={[Math.max(0.76, width * 0.86), 0.076, 0.01]} />
          <meshStandardMaterial color="#c9a84c" metalness={0.85} roughness={0.15} />
        </mesh>
        <Text
          position={[0, 0, 0.007]}
          fontSize={0.028}
          color="#1a1108"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.07}
          maxWidth={Math.max(0.72, width * 0.82)}
          textAlign="center"
        >
          {prediction.category.toUpperCase()}
        </Text>
      </group>
    </group>
  );
}

// ── Wing component ────────────────────────────────────────────────────────────

interface PredictionsWingProps {
  onSelectPrediction: (slug: string) => void;
}

export default function PredictionsWing({ onSelectPrediction }: PredictionsWingProps) {
  const floorTex = useTexture("/images/gallery/floor.jpg");
  const ceilingTex = useTexture("/images/gallery/ceiling.jpg");
  const wallTex = useTexture("/images/gallery/wall.jpg");
  const bannerTex = useTexture("/images/ai-predictions.png");

  useLayoutEffect(() => {
    bannerTex.colorSpace = THREE.SRGBColorSpace;
  }, [bannerTex]);

  const wc = "#9a9690";

  return (
    <group>
      {/* ── Lighting ── */}
      {/* Its ambient light (0.28) lives in GalleryRoom: ambient light is
          scene-wide, so it must stay on when this alcove is hidden. */}
      <PooledPointLight
        position={[ALCOVE_CX, ALCOVE_HEIGHT - 0.3, ALCOVE_CZ]}
        intensity={3.5}
        distance={10}
        color="#ffd9a8"
      />
      {/* Cool intellectual accent */}
      <PooledPointLight
        position={[ALCOVE_CX, 1.5, ALCOVE_Z_MIN + 0.5]}
        intensity={1.2}
        distance={5}
        color="#a8b8e0"
      />

      {/* ── Floor ── */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ALCOVE_CX, 0.001, ALCOVE_CZ]}>
        <planeGeometry args={[ALCOVE_W, ALCOVE_D]} />
        <meshStandardMaterial map={tile(floorTex, ALCOVE_W, ALCOVE_D, "surface")} color="#807060" metalness={0.4} roughness={0.55} />
      </mesh>

      {/* ── Ceiling ── */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[ALCOVE_CX, ALCOVE_HEIGHT, ALCOVE_CZ]}>
        <planeGeometry args={[ALCOVE_W, ALCOVE_D]} />
        <meshStandardMaterial map={tile(ceilingTex, ALCOVE_W, ALCOVE_D, "surface")} color="#706860" />
      </mesh>

      {/* ── Back wall (z = ALCOVE_Z_MIN = -9), faces +z into room ── */}
      <mesh position={[ALCOVE_CX, ALCOVE_HEIGHT / 2, ALCOVE_Z_MIN]}>
        <planeGeometry args={[ALCOVE_W, ALCOVE_HEIGHT]} />
        <meshStandardMaterial map={tile(wallTex, ALCOVE_W, ALCOVE_HEIGHT, "wall")} color={wc} />
      </mesh>

      {/* ── West wall (x = ALCOVE_X_MIN = -5), faces +x into room ── */}
      <mesh
        position={[ALCOVE_X_MIN, ALCOVE_HEIGHT / 2, ALCOVE_CZ]}
        rotation={[0, Math.PI / 2, 0]}
      >
        <planeGeometry args={[ALCOVE_D, ALCOVE_HEIGHT]} />
        <meshStandardMaterial map={tile(wallTex, ALCOVE_D, ALCOVE_HEIGHT, "wall")} color={wc} />
      </mesh>

      {/* ── East wall (x = ALCOVE_X_MAX = 0), faces -x into room ── */}
      <mesh
        position={[ALCOVE_X_MAX, ALCOVE_HEIGHT / 2, ALCOVE_CZ]}
        rotation={[0, -Math.PI / 2, 0]}
      >
        <planeGeometry args={[ALCOVE_D, ALCOVE_HEIGHT]} />
        <meshStandardMaterial map={tile(wallTex, ALCOVE_D, ALCOVE_HEIGHT, "wall")} color={wc} />
      </mesh>

      {/* ── Door-side wall interior (z = -4), split by doorway, faces -z into room ── */}
      <mesh
        position={[LEFT_SEG_CX, ALCOVE_HEIGHT / 2, ALCOVE_Z_MAX]}
        rotation={[0, Math.PI, 0]}
      >
        <planeGeometry args={[LEFT_SEG_W, ALCOVE_HEIGHT]} />
        <meshStandardMaterial map={tile(wallTex, LEFT_SEG_W, ALCOVE_HEIGHT, "wall")} color={wc} />
      </mesh>
      <mesh
        position={[RIGHT_SEG_CX, ALCOVE_HEIGHT / 2, ALCOVE_Z_MAX]}
        rotation={[0, Math.PI, 0]}
      >
        <planeGeometry args={[RIGHT_SEG_W, ALCOVE_HEIGHT]} />
        <meshStandardMaterial map={tile(wallTex, RIGHT_SEG_W, ALCOVE_HEIGHT, "wall")} color={wc} />
      </mesh>

      {/* ── Ceiling track rail ── */}
      <mesh position={[ALCOVE_CX, ALCOVE_HEIGHT - 0.08, ALCOVE_CZ]}>
        <boxGeometry args={[ALCOVE_W, 0.025, 0.025]} />
        <meshStandardMaterial color="#222" metalness={0.7} roughness={0.4} />
      </mesh>

      {/* ── Doorway frame — gold trim at z=-4 ── */}
      {/* Top lintel */}
      <mesh
        position={[(DOOR_X_MIN + DOOR_X_MAX) / 2, 2.6, ALCOVE_Z_MAX]}
      >
        <boxGeometry args={[DOOR_X_MAX - DOOR_X_MIN + 0.08, 0.06, 0.08]} />
        <meshStandardMaterial
          color="#8a6a2e"
          emissive="#c9a84c"
          emissiveIntensity={0.22}
          metalness={0.85}
          roughness={0.35}
        />
      </mesh>
      {/* Left jamb */}
      <mesh position={[DOOR_X_MIN, 1.3, ALCOVE_Z_MAX]}>
        <boxGeometry args={[0.04, 2.6, 0.08]} />
        <meshStandardMaterial
          color="#8a6a2e"
          emissive="#c9a84c"
          emissiveIntensity={0.22}
          metalness={0.85}
          roughness={0.35}
        />
      </mesh>
      {/* Right jamb */}
      <mesh position={[DOOR_X_MAX, 1.3, ALCOVE_Z_MAX]}>
        <boxGeometry args={[0.04, 2.6, 0.08]} />
        <meshStandardMaterial
          color="#8a6a2e"
          emissive="#c9a84c"
          emissiveIntensity={0.22}
          metalness={0.85}
          roughness={0.35}
        />
      </mesh>

      {/* ── Wing sign above doorway — PNG banner, identical setup to Tech Vault ── */}
      <mesh position={[(DOOR_X_MIN + DOOR_X_MAX) / 2, 3.0, ALCOVE_Z_MAX + 0.06]}>
        <planeGeometry args={[1.8, 1.2]} />
        <meshBasicMaterial
          map={bannerTex}
          alphaTest={0.5}
          toneMapped={false}
        />
      </mesh>

      {/* ── Prediction boards — one per published prediction ── */}
      {/* Every published prediction gets its own board, numbered left to
          right as you walk in (see predictionsLayout.ts for the slot order).
          All boards share one size and the large-type compact layout so they
          read at a distance on a phone; the full text opens on tap, and the
          wing's PredictionsMap walks you up to any board. */}
      {(() => {
        const published = getPublishedPredictions();
        const slots = getBoardSlots(published.length);
        return slots.map((slot, i) => (
          <PredictionFrame
            key={published[i].slug}
            position={slot.position}
            rotation={slot.rotation}
            prediction={published[i]}
            onSelect={onSelectPrediction}
            width={BOARD_WIDTH}
            height={BOARD_HEIGHT}
            compact
            light={false}
          />
        ));
      })()}

      {/* One wash light per wall instead of one per board */}
      <SpotLightWithTarget
        position={[ALCOVE_CX, ALCOVE_HEIGHT - 0.2, ALCOVE_Z_MIN + 1.6]}
        targetPosition={[ALCOVE_CX, 1.9, ALCOVE_Z_MIN]}
        intensity={30}
        angle={0.95}
        penumbra={0.6}
        distance={8}
        castShadow={false}
        color="#ffeedd"
      />
      <SpotLightWithTarget
        position={[ALCOVE_X_MIN + 1.6, ALCOVE_HEIGHT - 0.2, ALCOVE_CZ]}
        targetPosition={[ALCOVE_X_MIN, 1.9, ALCOVE_CZ]}
        intensity={26}
        angle={0.95}
        penumbra={0.6}
        distance={8}
        castShadow={false}
        color="#ffeedd"
      />
      <SpotLightWithTarget
        position={[ALCOVE_X_MAX - 1.6, ALCOVE_HEIGHT - 0.2, ALCOVE_CZ]}
        targetPosition={[ALCOVE_X_MAX, 1.9, ALCOVE_CZ]}
        intensity={26}
        angle={0.95}
        penumbra={0.6}
        distance={8}
        castShadow={false}
        color="#ffeedd"
      />

      {/* Accent frame — inside the door wall, left of the doorway (the side
          walls now hold prediction boards). Mounted 4cm off the wall: at
          1.5cm its gold backing board poked through to the corridor side,
          showing as a bare gold rectangle beside the doorway from Gallery II. */}
      <group position={[LEFT_SEG_CX, 1.85, ALCOVE_Z_MAX - 0.04]} rotation={[0, Math.PI, 0]}>
        <mesh position={[0, 0, -0.014]}>
          <boxGeometry args={[1.2, 0.85, 0.014]} />
          <meshStandardMaterial color="#c9a84c" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh>
          <planeGeometry args={[1.1, 0.75]} />
          <meshStandardMaterial color="#06060e" />
        </mesh>
        <Text
          position={[0, 0.1, 0.003]}
          fontSize={0.054}
          color="rgba(212,184,120,0.85)"
          letterSpacing={0.28}
          anchorX="center"
          anchorY="middle"
        >
          DIGITAL MUSEUM
        </Text>
        <Text
          position={[0, -0.06, 0.003]}
          fontSize={0.042}
          color="rgba(200,208,228,0.6)"
          letterSpacing={0.12}
          textAlign="center"
          anchorX="center"
          anchorY="middle"
          maxWidth={1.0}
        >
          Of Ideas
        </Text>
      </group>

      {/* ── Ceiling spotlights ── */}
      {[-2.5].map((x, i) => (
        <group key={`pw-sp-${i}`}>
          <mesh position={[x, ALCOVE_HEIGHT - 0.15, ALCOVE_CZ]}>
            <cylinderGeometry args={[0.04, 0.06, 0.1, 8]} />
            <meshStandardMaterial color="#333" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
