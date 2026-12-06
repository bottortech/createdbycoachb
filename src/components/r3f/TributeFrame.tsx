"use client";

import { Text } from "@react-three/drei";
import * as THREE from "three";
import { useEffect, useMemo, useRef } from "react";

/**
 * Wall-mounted ornate memorial frame in the main gallery — replaces the
 * old floating-lantern portal trigger. A brass/walnut frame around a deep
 * plum velvet "doorway" (Jamal's portrait now lives on the memorial pendant's
 * pedestal at the center of Gallery II). A small engraved placard hangs below.
 *
 * Hovering switches the cursor to pointer (no visual brighten — the
 * frame stays at one steady appearance). Clicking flies the camera
 * into the tribute room and plays a soft wind-chime sound cue.
 */
interface TributeFrameProps {
  /** World position of the frame center (the photo center). */
  position: [number, number, number];
  /** Y rotation so the frame faces away from the wall it's mounted on.
   *  Default 0 = frame normal points in world +Z (mounted on a wall
   *  whose surface faces +Z, e.g. the south gallery wall). */
  rotationY?: number;
  /** Fires when the frame is clicked. Parent flies the camera into
   *  the tribute room. */
  onClick?: () => void;
}

const SOUND_SRC = "/audio/wind-chime.mp3";
const FRAME_W = 0.55;
const FRAME_H = 0.7;

export default function TributeFrame({ position, rotationY = 0, onClick }: TributeFrameProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Soft warm glow for the velvet doorway — canvas texture, made once.
  const glowTex = useMemo(() => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, "#6a3a5e");
    g.addColorStop(0.55, "#3a1c36");
    g.addColorStop(1, "#1c0b1a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
  useEffect(() => () => glowTex.dispose(), [glowTex]);

  // Lazy-load the chime audio. If the file is missing, .play() rejects
  // silently and we never crash the page.
  useEffect(() => {
    const a = new Audio(SOUND_SRC);
    a.volume = 0.35;
    audioRef.current = a;
    return () => {
      a.pause();
      audioRef.current = null;
    };
  }, []);

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "default";
      }}
      onClick={(e) => {
        e.stopPropagation();
        // Sound cue ON CLICK ONLY (no hover sound).
        const a = audioRef.current;
        if (a) {
          a.currentTime = 0;
          a.play().catch(() => {});
        }
        onClick?.();
      }}
    >
      {/* Outer dark walnut frame backing — gives the brass detail
          something to sit against. */}
      <mesh position={[0, 0, 0]} castShadow>
        <planeGeometry args={[FRAME_W + 0.22, FRAME_H + 0.22]} />
        <meshStandardMaterial color="#2a1c0a" roughness={0.6} />
      </mesh>
      {/* Brass inner border — ornate metallic, steady appearance. */}
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[FRAME_W + 0.16, FRAME_H + 0.16]} />
        <meshStandardMaterial
          color="#b89248"
          metalness={0.85}
          roughness={0.32}
          emissive="#5a3a18"
          emissiveIntensity={0.28}
        />
      </mesh>
      {/* Decorative brass inset — slightly darker stripe for an ornate
          molding feel. */}
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[FRAME_W + 0.1, FRAME_H + 0.1]} />
        <meshStandardMaterial
          color="#8a6a2a"
          metalness={0.7}
          roughness={0.45}
        />
      </mesh>
      {/* Mat surrounding the photo */}
      <mesh position={[0, 0, 0.003]}>
        <planeGeometry args={[FRAME_W + 0.04, FRAME_H + 0.04]} />
        <meshStandardMaterial color="#1a120a" roughness={0.7} />
      </mesh>
      {/* Velvet doorway — deep plum with a soft inner glow (unlit so it
          reads the same under any gallery lighting), inviting a click. */}
      <mesh position={[0, 0, 0.005]}>
        <planeGeometry args={[FRAME_W, FRAME_H]} />
        <meshBasicMaterial map={glowTex} toneMapped={false} />
      </mesh>
      <Text
        position={[0, -FRAME_H / 2 + 0.07, 0.006]}
        fontSize={0.026}
        color="#e6c48a"
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.2}
        maxWidth={FRAME_W - 0.06}
        textAlign="center"
      >
        ENTER THE TRIBUTE ROOM
      </Text>

      {/* Wall placard — small cream rectangle with brass border, mounted
          below the frame. Engraved memorial text in three lines. */}
      <group position={[0, -FRAME_H / 2 - 0.22, 0.005]}>
        {/* Brass border */}
        <mesh position={[0, 0, -0.001]}>
          <planeGeometry args={[0.5, 0.18]} />
          <meshStandardMaterial color="#8a6a2a" metalness={0.7} roughness={0.45} />
        </mesh>
        {/* Cream plate */}
        <mesh>
          <planeGeometry args={[0.46, 0.15]} />
          <meshStandardMaterial color="#e8d8b0" roughness={0.92} />
        </mesh>
        {/* Engraved text — three lines, deep brown ink */}
        <Text
          position={[0, 0.045, 0.001]}
          fontSize={0.018}
          color="#1a1208"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.2}
        >
          IN MEMORY
        </Text>
        <Text
          position={[0, 0.005, 0.001]}
          fontSize={0.024}
          color="#1a1208"
          anchorX="center"
          anchorY="middle"
        >
          Jamal Brown
        </Text>
        <Text
          position={[0, -0.04, 0.001]}
          fontSize={0.018}
          color="#3a2818"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.1}
        >
          1997 — 2021
        </Text>
      </group>
    </group>
  );
}
