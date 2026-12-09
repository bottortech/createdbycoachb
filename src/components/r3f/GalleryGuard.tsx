"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { PLAYER_CAP_NAME, useCharacterObject } from "./CharacterModel";
import { ACTIVE_CHARACTER, prepareCharacter } from "./characters";
import { ANIMATIONS_PATH, retargetClip, stripHipsRootMotion } from "./AnimationController";
import type { CharacterOutState } from "./CharacterController";
import { createGuard, setActiveGuard, updateGuard, type GuardState } from "@/lib/guardPatrol";

/** Recolors the character's texture into a navy guard uniform: low-
 *  saturation pixels (the grey hoodie, black trousers, white shoes) become
 *  navy at their own brightness; skin and hair (warm, saturated) are kept.
 *  Done once on a canvas (outside the component: it builds a texture). */
function uniformTexture(src: THREE.Texture): THREE.Texture {
  const img = src.image as CanvasImageSource & { width: number; height: number };
  if (!img?.width) return src;
  const size = Math.min(1024, img.width);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return src;
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
    if (s < 0.2 && l > 0.06) {
      const v = 0.35 + l * 0.9; // keep folds and shading
      d[i] = Math.round(30 * v);
      d[i + 1] = Math.round(44 * v);
      d[i + 2] = Math.round(78 * v);
    }
  }
  ctx.putImageData(data, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = src.flipY;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = src.wrapS;
  tex.wrapT = src.wrapT;
  return tex;
}

/** Peaked guard cap with a gold badge, built in meters (caller scales it
 *  into the head bone's units). */
function makeCap(): THREE.Group {
  const navy = new THREE.MeshStandardMaterial({ color: "#1b2540", roughness: 0.6 });
  const black = new THREE.MeshStandardMaterial({ color: "#0c0c10", roughness: 0.4 });
  const gold = new THREE.MeshStandardMaterial({ color: "#c9a24e", metalness: 0.85, roughness: 0.3 });
  const cap = new THREE.Group();
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.105, 0.085, 24), navy);
  crown.position.y = 0.04;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.107, 0.107, 0.03, 24), black);
  band.position.y = 0.005;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.01, 20, 1, false, -Math.PI / 2, Math.PI), black);
  brim.scale.set(1.3, 1, 1);
  brim.position.set(0, -0.004, 0.08);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.018, 6), gold);
  badge.position.set(0, 0.04, 0.115);
  cap.add(crown, band, brim, badge);
  return cap;
}

// Ground speed the walk clip looks natural at (CharacterController's pace).
const WALK_CLIP_SPEED = 1.7;
const GUARD_WALK_SPEED = 1.0; // guardPatrol's pace

/**
 * The gallery guard: the gallery's character model in a navy uniform and cap,
 * walking the patrol in src/lib/guardPatrol.ts. He and the visitor route
 * around each other, never through.
 */
export default function GalleryGuard({ characterStateRef }: { characterStateRef?: RefObject<CharacterOutState> }) {
  const source = useCharacterObject();
  const { animations } = useGLTF(ANIMATIONS_PATH);
  const { scale, hipsHeight } = useMemo(() => prepareCharacter(source, ACTIVE_CHARACTER), [source]);

  const guard = useMemo(() => {
    const g = SkeletonUtils.clone(source) as THREE.Group;
    const made: THREE.Texture[] = [];
    g.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      const m = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      const mat = m.clone();
      if (m.map) {
        mat.map = uniformTexture(m.map);
        made.push(mat.map);
      }
      mesh.material = mat;
    });
    const head = g.getObjectByName("Head");
    // The clone may have copied Coach B's own cap; the guard wears his.
    const playerCap = head?.getObjectByName(PLAYER_CAP_NAME);
    playerCap?.parent?.remove(playerCap);
    if (head) {
      const cap = makeCap();
      cap.scale.setScalar(1 / scale);
      cap.position.set(0, 0.165 / scale, 0.012 / scale);
      head.add(cap);
    }
    return { g, made };
  }, [source, scale]);

  useEffect(
    () => () => {
      guard.made.forEach((t) => t.dispose());
      guard.g.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) (mesh.material as THREE.Material).dispose();
      });
    },
    [guard]
  );

  // Idle + walk loops, retargeted exactly like the player's (AnimationController).
  const mixer = useMemo(() => new THREE.AnimationMixer(guard.g), [guard]);
  const actions = useRef<{ idle?: THREE.AnimationAction; walk?: THREE.AnimationAction }>({});
  useEffect(() => {
    const idleSrc = animations.find((a) => a.name === "idle");
    const walkSrc = animations.find((a) => a.name === "walk");
    const idleHips = idleSrc?.tracks.find((t) => /Hips\.position$/.test(t.name));
    const sourceHips = idleHips ? idleHips.values[1] : hipsHeight;
    const raw = sourceHips > 0 ? hipsHeight / sourceHips : 1;
    const ratio = Math.abs(raw - 1) < 0.03 ? 1 : raw;
    const idle = idleSrc && mixer.clipAction(retargetClip(idleSrc, ratio));
    const walk = walkSrc && mixer.clipAction(stripHipsRootMotion(retargetClip(walkSrc, ratio)));
    idle?.play();
    walk?.play().setEffectiveWeight(0).setEffectiveTimeScale(GUARD_WALK_SPEED / WALK_CLIP_SPEED);
    actions.current = { idle, walk };
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(guard.g);
    };
  }, [mixer, animations, hipsHeight, guard]);

  const group = useRef<THREE.Group>(null);
  const patrol = useRef<GuardState | null>(null);
  const walkBlend = useRef(0);
  useEffect(() => {
    patrol.current ??= createGuard();
    setActiveGuard(patrol.current);
    return () => setActiveGuard(null);
  }, []);

  useFrame((_, delta) => {
    const g = patrol.current;
    if (!g || !group.current) return;
    const dt = Math.min(delta, 0.1);
    const visitor = characterStateRef?.current?.position;
    updateGuard(g, dt, visitor?.x ?? 1e3, visitor?.z ?? 1e3);
    group.current.position.set(g.x, 0, g.z);
    group.current.rotation.y = g.yaw;
    // Crossfade between standing and walking (~0.3s).
    walkBlend.current += ((g.walking ? 1 : 0) - walkBlend.current) * (1 - Math.exp(-9 * dt));
    actions.current.walk?.setEffectiveWeight(walkBlend.current);
    actions.current.idle?.setEffectiveWeight(1 - walkBlend.current);
    mixer.update(dt);
  });

  return (
    <group ref={group}>
      <group scale={scale}>
        <primitive object={guard.g} />
      </group>
    </group>
  );
}
