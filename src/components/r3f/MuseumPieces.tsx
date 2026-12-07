"use client";

import { useEffect, useMemo } from "react";
import { Text, useTexture } from "@react-three/drei";
import * as THREE from "three";

// "Museum Pass" furnishings: title walls, benches, the velvet rope, a
// display vitrine, the entrance title and the floor plan. Positions are
// world coordinates; each piece's footprint is mirrored in
// src/lib/collision.ts so walking and the tour route around it.

const WALNUT = "#2a1d12";
const GOLD = "#c9a24e";
const CREAM = "#efe4cc";
const MUTED = "#b9ab90";

/** Painted-on gallery title: name, theme, gold rule and curator's note.
 *  `rotationY` turns it to face into the room. */
export function TitleWall({
  position,
  rotationY,
  title,
  theme,
  note,
  width = 1.6,
}: {
  position: [number, number, number];
  rotationY: number;
  title: string;
  theme: string;
  note: string;
  width?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Text position={[0, 0.46, 0.01]} fontSize={0.11} color={GOLD} letterSpacing={0.14} anchorX="center" anchorY="middle" maxWidth={width}>
        {title}
      </Text>
      <Text position={[0, 0.3, 0.01]} fontSize={0.05} color={MUTED} letterSpacing={0.28} anchorX="center" anchorY="middle">
        {theme.toUpperCase()}
      </Text>
      <mesh position={[0, 0.2, 0.008]}>
        <planeGeometry args={[0.5, 0.006]} />
        <meshBasicMaterial color={GOLD} toneMapped={false} />
      </mesh>
      <Text position={[0, 0.12, 0.01]} fontSize={0.043} color={CREAM} lineHeight={1.55} textAlign="center" anchorX="center" anchorY="top" maxWidth={width}>
        {note}
      </Text>
    </group>
  );
}

/** Walnut gallery bench with a dark leather cushion and brass legs. Long
 *  axis along X (rotate with rotationY). 1.6m × 0.45m footprint. */
export function Bench({ position, rotationY = 0 }: { position: [number, number]; rotationY?: number }) {
  const L = 1.6;
  const D = 0.45;
  return (
    <group position={[position[0], 0, position[1]]} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.38, 0]} castShadow>
        <boxGeometry args={[L, 0.06, D]} />
        <meshStandardMaterial color={WALNUT} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.435, 0]}>
        <boxGeometry args={[L - 0.06, 0.05, D - 0.06]} />
        <meshStandardMaterial color="#3b2418" roughness={0.65} />
      </mesh>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (L / 2 - 0.1), 0.175, sz * (D / 2 - 0.07)]}>
            <cylinderGeometry args={[0.022, 0.018, 0.35, 10]} />
            <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
          </mesh>
        ))
      )}
      {/* brass stretcher between the leg pairs */}
      <mesh position={[0, 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, L - 0.2, 8]} />
        <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** Brass posts and a red velvet rope around a rectangle (x0..x1, z0..z1). */
export function VelvetRope({ x0, x1, z0, z1 }: { x0: number; x1: number; z0: number; z1: number }) {
  const posts = useMemo<[number, number][]>(() => {
    const mx = (x0 + x1) / 2;
    return [[x0, z0], [mx, z0], [x1, z0], [x1, z1], [mx, z1], [x0, z1]];
  }, [x0, x1, z0, z1]);
  const ropes = useMemo(() => {
    const top = 0.82;
    return posts.map((a, i) => {
      const b = posts[(i + 1) % posts.length];
      const mid = new THREE.Vector3((a[0] + b[0]) / 2, top - 0.12, (a[1] + b[1]) / 2);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(a[0], top, a[1]), mid, new THREE.Vector3(b[0], top, b[1])]);
      return new THREE.TubeGeometry(curve, 16, 0.014, 6, false);
    });
  }, [posts]);
  useEffect(() => () => ropes.forEach((g) => g.dispose()), [ropes]);
  return (
    <group>
      {posts.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.012, 0]}>
            <cylinderGeometry args={[0.1, 0.11, 0.024, 20]} />
            <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.43, 0]}>
            <cylinderGeometry args={[0.024, 0.03, 0.84, 12]} />
            <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.87, 0]}>
            <sphereGeometry args={[0.042, 14, 10]} />
            <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
          </mesh>
        </group>
      ))}
      {ropes.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color="#7a0f1c" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

/** Marks a loaded image texture as sRGB (outside the component: it mutates). */
function markSrgb(tex: THREE.Texture) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
}

/** Glass display case on a walnut plinth, showing an image on a small
 *  angled stand (e.g. a printed card), with a brass label. Clickable. */
export function Vitrine({
  position,
  image,
  imageAspect = 1.5,
  label,
  onSelect,
}: {
  position: [number, number];
  image: string;
  imageAspect?: number;
  label: string;
  onSelect?: () => void;
}) {
  const tex = useTexture(image);
  useEffect(() => markSrgb(tex), [tex]);
  const W = 0.6;
  const PH = 0.9; // plinth height
  const GH = 0.5; // glass height
  const cardW = 0.42;
  return (
    <group
      position={[position[0], 0, position[1]]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.();
      }}
      onPointerOver={() => onSelect && (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "default")}
    >
      <mesh position={[0, PH / 2, 0]} castShadow>
        <boxGeometry args={[W, PH, W]} />
        <meshStandardMaterial color={WALNUT} roughness={0.5} />
      </mesh>
      <mesh position={[0, PH + 0.006, 0]}>
        <boxGeometry args={[W + 0.02, 0.012, W + 0.02]} />
        <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
      </mesh>
      {/* card on a tilted stand */}
      <group position={[0, PH + 0.13, 0]} rotation={[-0.35, 0, 0]}>
        <mesh>
          <planeGeometry args={[cardW, cardW / imageAspect]} />
          <meshStandardMaterial map={tex} roughness={0.6} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.25} />
        </mesh>
      </group>
      {/* glass case */}
      <mesh position={[0, PH + GH / 2 + 0.012, 0]}>
        <boxGeometry args={[W, GH, W]} />
        <meshPhysicalMaterial color="#dfeff2" transparent opacity={0.14} roughness={0.05} metalness={0} depthWrite={false} />
      </mesh>
      {/* brass edges on the glass */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * W / 2, PH + GH / 2 + 0.012, sz * W / 2]}>
            <boxGeometry args={[0.012, GH, 0.012]} />
            <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
          </mesh>
        ))
      )}
      {/* label on the plinth's corridor-facing sides */}
      {[0, Math.PI].map((r) => (
        <group key={r} rotation={[0, r, 0]}>
          <mesh position={[0, PH - 0.16, W / 2 + 0.004]}>
            <planeGeometry args={[0.44, 0.1]} />
            <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.35} />
          </mesh>
          <Text position={[0, PH - 0.16, W / 2 + 0.008]} fontSize={0.03} color={WALNUT} anchorX="center" anchorY="middle" maxWidth={0.4} textAlign="center">
            {label}
          </Text>
        </group>
      ))}
    </group>
  );
}

/** Exhibition title over the entrance artwork. */
export function EntranceTitle({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* One line: the entrance camera is close, so a second line above the
          picture light falls out of frame. */}
      <Text fontSize={0.062} color={GOLD} letterSpacing={0.12} anchorX="center" anchorY="middle" maxWidth={1.84}>
        CREATED BY COACH B · SELECTED WORKS
      </Text>
    </group>
  );
}

// ── Floor plan ────────────────────────────────────────────────────────
// Rooms in world X/Z. Drawn as seen by someone facing +z (the plan hangs
// on the back of the entrance panel, facing -z), so the drawing's "up" is
// +z and its "right" is -x.
const PLAN_ROOMS: { name: string; x0: number; x1: number; z0: number; z1: number; fill: string; lines?: string[] }[] = [
  { name: "MAIN GALLERY", lines: ["Websites & Apps"], x0: 0, x1: 19, z0: -4, z1: 1, fill: "#2b3a5c" },
  { name: "GALLERY II", lines: ["Brand & Design"], x0: -19, x1: 0, z0: -4, z1: 1, fill: "#5a2a2e" },
  { name: "GALLERY III", lines: ["Audio &", "Characters"], x0: -3.75, x1: 1.25, z0: 1, z1: 17, fill: "#2c4a37" },
  { name: "AI PREDICTIONS", x0: -5, x1: 0, z0: -9, z1: -4, fill: "#2a2a33" },
  { name: "TECH VAULT", x0: 0.5, x1: 7.5, z0: -11, z1: -4, fill: "#2a2a33" },
];

function drawFloorPlan(): THREE.CanvasTexture {
  const W = 1024;
  const Hc = 768;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = Hc;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#14100b";
  ctx.fillRect(0, 0, W, Hc);
  ctx.strokeStyle = "#c9a24e";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, W - 20, Hc - 20);

  // world → canvas: u = -x, v = -z (z up on the drawing)
  const minU = -19.5, maxU = 19.5, minV = -17.5, maxV = 11.5;
  const pad = 60;
  const k = Math.min((W - pad * 2) / (maxU - minU), (Hc - pad * 2 - 70) / (maxV - minV));
  const ox = (W - (maxU - minU) * k) / 2;
  const oy = pad + 60;
  const P = (x: number, z: number): [number, number] => [ox + (-x - minU) * k, oy + (-z - minV) * k];

  ctx.fillStyle = "#c9a24e";
  ctx.font = "600 34px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.fillText("GALLERY GUIDE", W / 2, 66);

  for (const r of PLAN_ROOMS) {
    const [ax, ay] = P(r.x1, r.z1);
    const [bx, by] = P(r.x0, r.z0);
    ctx.fillStyle = r.fill;
    ctx.fillRect(ax, ay, bx - ax, by - ay);
    ctx.strokeStyle = "#c9a24e";
    ctx.lineWidth = 2;
    ctx.strokeRect(ax, ay, bx - ax, by - ay);
    const cx = (ax + bx) / 2;
    const cy = (ay + by) / 2;
    const narrow = bx - ax < 160;
    ctx.fillStyle = "#efe4cc";
    ctx.font = `600 ${narrow ? 17 : 22}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(r.name, cx, cy - (r.lines ? 6 : -8));
    if (r.lines) {
      ctx.fillStyle = "#b9ab90";
      ctx.font = "italic 16px Georgia, 'Times New Roman', serif";
      r.lines.forEach((l, i) => ctx.fillText(l, cx, cy + 18 + i * 18));
    }
  }

  // You are here (the entrance panel, x=0, z=-1)
  const [hx, hy] = P(0, -1.6);
  ctx.fillStyle = "#e0463c";
  ctx.beginPath();
  ctx.arc(hx, hy, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 16px Helvetica, Arial, sans-serif";
  ctx.fillText("YOU ARE HERE", hx, hy + 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Framed gallery guide (floor plan with "You are here"). */
export function FloorPlan({ position, rotationY = 0, width = 1.1 }: { position: [number, number, number]; rotationY?: number; width?: number }) {
  const tex = useMemo(() => drawFloorPlan(), []);
  useEffect(() => () => tex.dispose(), [tex]);
  const h = width * 0.75;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0, -0.005]}>
        <boxGeometry args={[width + 0.08, h + 0.08, 0.02]} />
        <meshStandardMaterial color={WALNUT} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.008]}>
        <planeGeometry args={[width, h]} />
        <meshStandardMaterial map={tex} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.35} roughness={0.8} />
      </mesh>
    </group>
  );
}

/** Thin walnut pilaster where two differently painted walls meet. */
export function WallSeam({ position, rotationY = 0, height = 3.6 }: { position: [number, number, number]; rotationY?: number; height?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, height / 2, 0.012]}>
        <boxGeometry args={[0.2, height, 0.024]} />
        <meshStandardMaterial color={WALNUT} roughness={0.55} />
      </mesh>
      <mesh position={[0, height / 2, 0.026]}>
        <boxGeometry args={[0.012, height, 0.004]} />
        <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.3} />
      </mesh>
    </group>
  );
}
