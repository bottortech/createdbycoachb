"use client";

import { useRef, useState, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture, Text, Html } from "@react-three/drei";
import * as THREE from "three";
import { textureSrc } from "./textureSrc";
import { Project } from "../gallery/ProjectModal";
import GalleryLight from "./GalleryLight";
import type { CharacterOutState } from "./CharacterController";

// Portal is only clickable when the camera is within this many world units.
// ~3.5m covers both the dedicated portal stop (2m) and the WiggleWoo Character
// stop (~3.2m), so users can discover it peripherally from the Character view.
const PORTAL_PROXIMITY = 3.5;

const WORK_TYPE: Record<string, string> = {
  "WiggleWoo's Word Quest": "Educational Game / Web App",
  "Carla's Creation": "Flyer Design",
  "JB TV": "Brand Logo / Visual Identity",
  "Lush Brows": "Logo Design",
  "RetroRack.app": "Inventory Management Web App",
  "RetroRack Logo": "Brand Logo Design",
  "RetroRack Extension": "Chrome Extension / Cross Listing Tool",
  "Bottor Assist": "AI Tool / Web App",
  "By Any Means": "Brand Logo Design",
  "WiggleWoo Character": "Character Design",
  "Professor WiggleWoo": "Children's Book",
};

// Frame PNG textures with actual image aspect ratios and inner cutout ratios.
// cutout = what fraction of the frame PNG width is the inner opening
const FRAME_TEXTURES: Record<string, { src: string; pngAspect: number; cutout: number }> = {
  square:    { src: "/images/frames/frame-square.png",    pngAspect: 1024 / 1536, cutout: 0.72 },
  landscape: { src: "/images/frames/frame-landscape.png", pngAspect: 1536 / 1024, cutout: 0.62 },
  portrait:  { src: "/images/frames/frame-portrait.png",  pngAspect: 1024 / 1536, cutout: 0.58 },
};

const FRAME_ASPECT: Record<string, number> = {
  square: 1,
  landscape: 3 / 2,
  portrait: 2 / 3,
};

interface WallArtworkProps {
  position: [number, number, number];
  rotation: [number, number, number];
  width: number;
  frameType: "square" | "landscape" | "portrait";
  project: Project;
  onClick: () => void;
  isActive?: boolean;
  isPortal?: boolean;
  noPlaque?: boolean;
  noLight?: boolean;
  /** Live character position — see the proximity check in useFrame below for
   *  why the portal's tap-to-enter distance needs this instead of just the
   *  camera. */
  characterStateRef?: RefObject<CharacterOutState>;
}

export default function WallArtwork({
  position,
  rotation,
  width,
  frameType,
  project,
  onClick,
  isActive = false,
  isPortal = false,
  noPlaque = false,
  noLight = false,
  characterStateRef,
}: WallArtworkProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const portalReadyRef = useRef(false);
  const { camera } = useThree();
  const portalWorldPos = useRef(new THREE.Vector3(...position));

  // Portal activation — triple-tap (or triple-click) the painting within a
  // short window. Works on both desktop and touch. Requires the camera to
  // already be within portal proximity so stray taps from across the room
  // can't trigger it.

  const aspect = FRAME_ASPECT[frameType];
  const height = width / aspect;

  const D = 0.04;
  const frameBorder = 0.06;
  const matBorder = 0.02;

  const artW = width - (frameBorder + matBorder) * 2;
  const artH = height - (frameBorder + matBorder) * 2;

  const artTexture = useTexture(textureSrc(project.image));
  // plaque.png has no alpha — using 3D geometry instead
  const frameConfig = FRAME_TEXTURES[frameType];
  const hasFrameTexture = Boolean(frameConfig);
  const frameTexture = useTexture(hasFrameTexture ? frameConfig.src : textureSrc(project.image));

  // Frame plane dimensions — use the PNG's natural aspect ratio
  const frameScale = 1.15;
  const frameW = width * frameScale;
  const frameH = hasFrameTexture ? frameW / frameConfig.pngAspect : frameW / aspect;

  // Artwork dimensions — fill the inner opening of the frame
  const artScale = hasFrameTexture ? frameW * frameConfig.cutout : width * 0.58;
  const artAspect = aspect; // artwork matches the frame type's aspect ratio

  useFrame(() => {
    if (!groupRef.current) return;
    const targetZ = hovered ? 0.02 : 0;
    groupRef.current.position.z += (targetZ - groupRef.current.position.z) * 0.08;
    if (isPortal) {
      // While walking, the real camera trails the character by ~2.8m (see
      // ThirdPersonCamera's BACK_DISTANCE) — checking camera.position alone
      // means the character has to stand almost inside the wall before this
      // reads "close enough" to tap-enter. Prefer the character's own
      // position when available; x/z-only so the painting's mounted height
      // doesn't add irrelevant distance.
      const pos = characterStateRef?.current?.position ?? camera.position;
      const dx = pos.x - portalWorldPos.current.x;
      const dz = pos.z - portalWorldPos.current.z;
      portalReadyRef.current = Math.sqrt(dx * dx + dz * dz) < PORTAL_PROXIMITY;
    }
  });

  // Plaque dimensions — a two-line museum label (title, then type), sized to
  // read from the walking camera. Was a 10cm-tall gold-on-gold strip with
  // only the type, which read as a gold sliver from any distance.
  // Wide enough for the title on one line (~0.026m per character at the
  // title size) so long names like "Vision Minds Entertainment" never wrap
  // into the type line.
  const plaqueW = Math.min(0.85, Math.max(0.5, width * 0.6, project.title.length * 0.026));
  const plaqueH = 0.17;

  // Glow dimensions match the frame shape
  const glowW = hasFrameTexture ? frameW : width;
  const glowH = hasFrameTexture ? frameH : height;

  return (
    <group position={position} rotation={rotation}>
      <group
        ref={groupRef}
        onPointerOver={(e) => {
          // Portal shows no hover state — its activation is deliberately hidden.
          if (isPortal) return;
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = "default"; }}
        onClick={(e) => {
          e.stopPropagation();
          if (isPortal) {
            // One tap opens it when standing close enough (the painting now
            // announces itself with a "press E / tap" hint, so the old hidden
            // triple-tap just read as "nothing happens").
            if (portalReadyRef.current) onClick();
            return;
          }
          onClick();
        }}
      >
        {hasFrameTexture ? (
          <>
            {/* === PNG FRAME MODE === */}
            {/* Artwork behind — fills the inner opening of the frame */}
            <mesh position={[0, 0, 0.003]}>
              <planeGeometry args={[artScale, artScale / artAspect]} />
              <meshStandardMaterial map={artTexture} toneMapped={false} />
            </mesh>

            {/* Frame PNG in front — transparent center shows artwork behind */}
            <mesh position={[0, 0, 0.006]} renderOrder={1}>
              <planeGeometry args={[frameW, frameH]} />
              <meshBasicMaterial
                map={frameTexture}
                transparent
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </>
        ) : (
          <>
            {/* === 3D GEOMETRY FRAME MODE (landscape/portrait) === */}
            {/* Back plate */}
            <mesh position={[0, 0, 0.0025]}>
              <boxGeometry args={[width + 0.01, height + 0.01, 0.005]} />
              <meshStandardMaterial color="#080604" />
            </mesh>

            {/* Frame sides */}
            <mesh position={[0, height / 2 - frameBorder / 2, D / 2 + 0.0025]}>
              <boxGeometry args={[width, frameBorder, D]} />
              <meshStandardMaterial color="#2a1d10" metalness={0.3} roughness={0.65} />
            </mesh>
            <mesh position={[0, -height / 2 + frameBorder / 2, D / 2 + 0.0025]}>
              <boxGeometry args={[width, frameBorder, D]} />
              <meshStandardMaterial color="#2a1d10" metalness={0.3} roughness={0.65} />
            </mesh>
            <mesh position={[-width / 2 + frameBorder / 2, 0, D / 2 + 0.0025]}>
              <boxGeometry args={[frameBorder, height, D]} />
              <meshStandardMaterial color="#2a1d10" metalness={0.3} roughness={0.65} />
            </mesh>
            <mesh position={[width / 2 - frameBorder / 2, 0, D / 2 + 0.0025]}>
              <boxGeometry args={[frameBorder, height, D]} />
              <meshStandardMaterial color="#2a1d10" metalness={0.3} roughness={0.65} />
            </mesh>

            {/* Gilt trim */}
            <mesh position={[0, artH / 2 + matBorder + 0.005, D - 0.002]}>
              <boxGeometry args={[artW + matBorder * 2, 0.008, 0.006]} />
              <meshStandardMaterial color="#c9a84c" metalness={0.6} roughness={0.35} />
            </mesh>
            <mesh position={[0, -artH / 2 - matBorder - 0.005, D - 0.002]}>
              <boxGeometry args={[artW + matBorder * 2, 0.008, 0.006]} />
              <meshStandardMaterial color="#c9a84c" metalness={0.6} roughness={0.35} />
            </mesh>

            {/* Mat */}
            <mesh position={[0, 0, D - 0.008]}>
              <planeGeometry args={[artW + matBorder * 2, artH + matBorder * 2]} />
              <meshStandardMaterial color="#e8e0d0" />
            </mesh>

            {/* Artwork */}
            <mesh position={[0, 0, D - 0.004]}>
              <planeGeometry args={[artW, artH]} />
              <meshStandardMaterial map={artTexture} toneMapped={false} />
            </mesh>

            {/* Glass */}
            <mesh position={[0, 0, D + 0.001]}>
              <planeGeometry args={[width - frameBorder * 2, height - frameBorder * 2]} />
              <meshStandardMaterial color="#ffffff" transparent opacity={hovered ? 0.04 : 0.01} />
            </mesh>
          </>
        )}
      </group>

      {/* Hover glow — frame-shaped golden outline matching the piece */}
      {hovered && !isPortal && (
        <>
          {/* Outer glow plane */}
          <mesh position={[0, 0, -0.008]}>
            <planeGeometry args={[glowW + 0.06, glowH + 0.06]} />
            <meshBasicMaterial color="#c9a84c" transparent opacity={0.12} />
          </mesh>
          {/* Inner cutout (dark) to create border effect */}
          <mesh position={[0, 0, -0.006]}>
            <planeGeometry args={[glowW - 0.02, glowH - 0.02]} />
            <meshBasicMaterial color="#050403" transparent opacity={0.9} />
          </mesh>
          {/* Hover label */}
          <Html position={[0, (glowH / 2) + 0.15, 0.01]} center style={{ pointerEvents: "none" }}>
            <div style={{
              background: "rgba(12,10,8,0.9)",
              border: "1px solid rgba(201,168,76,0.4)",
              borderRadius: "6px",
              padding: "6px 12px",
              textAlign: "center",
              whiteSpace: "nowrap",
            }}>
              <div style={{ color: "#c9a84c", fontSize: "11px", fontWeight: 600, letterSpacing: "0.05em" }}>
                {project.title}
              </div>
              <div style={{ color: "rgba(255,255,255,0.5)", fontSize: "9px", marginTop: "2px" }}>
                {WORK_TYPE[project.title] || project.category}
              </div>
            </div>
          </Html>
        </>
      )}

      {/* Plaque — positioned below the frame's visual bottom (hidden for portal + decoys) */}
      {!isPortal && !noPlaque && (
      <group position={[0, -(hasFrameTexture ? (frameType === "square" ? frameH / 2 - 0.12 : frameH / 2) : height / 2) - 0.12 - plaqueH / 2, 0.005]}>
        {/* Walnut backing with a thin gold edge */}
        <mesh>
          <boxGeometry args={[plaqueW + 0.03, plaqueH + 0.03, 0.012]} />
          <meshStandardMaterial color="#2a1d12" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0, 0.0065]}>
          <boxGeometry args={[plaqueW + 0.012, plaqueH + 0.012, 0.002]} />
          <meshStandardMaterial color="#b89248" metalness={0.8} roughness={0.3} />
        </mesh>
        {/* Cream label face */}
        <mesh position={[0, 0, 0.0082]}>
          <planeGeometry args={[plaqueW, plaqueH]} />
          <meshStandardMaterial color="#efe4cc" roughness={0.9} />
        </mesh>
        {/* Title */}
        <Text
          position={[0, 0.032, 0.009]}
          fontSize={0.042}
          color="#1a1108"
          anchorX="center"
          anchorY="middle"
          maxWidth={plaqueW - 0.05}
          textAlign="center"
          letterSpacing={0.01}
        >
          {project.title}
        </Text>
        {/* Work type */}
        <Text
          position={[0, -0.038, 0.009]}
          fontSize={0.026}
          color="#6b5530"
          anchorX="center"
          anchorY="middle"
          maxWidth={plaqueW - 0.05}
          textAlign="center"
          letterSpacing={0.1}
        >
          {(WORK_TYPE[project.title] || project.category).toUpperCase()}
        </Text>
      </group>
      )}

      {/* Gallery picture light — above the frame (hidden for decoys).
          Offset is tuned so the outer halo (r=0.08) sits fully above the frame
          top, i.e. no additive overlay bleeds onto the art when the light is on. */}
      {!noLight && (
        <group position={[0, (hasFrameTexture ? frameH / 2 : height / 2) + 0.13, 0.01]}>
          <GalleryLight isActive={isActive} width={hasFrameTexture ? frameW : width} />
        </group>
      )}

    </group>
  );
}
