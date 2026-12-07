"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { useCharacterObject } from "./CharacterModel";
import { ACTIVE_CHARACTER, prepareCharacter } from "./characters";
import { ANIMATIONS_PATH, retargetClip } from "./AnimationController";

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

/**
 * A gallery guard standing quietly by a doorway: the gallery's character
 * model in a navy uniform and cap, playing the idle (breathing) loop. Solid —
 * his footprint is in collision.ts.
 */
export default function GalleryGuard({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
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

  // Idle loop, retargeted exactly like the player's (AnimationController).
  const mixer = useMemo(() => new THREE.AnimationMixer(guard.g), [guard]);
  const mixerRef = useRef(mixer);
  useEffect(() => {
    mixerRef.current = mixer;
    const src = animations.find((a) => a.name === "idle");
    if (!src) return;
    const idleHips = src.tracks.find((t) => /Hips\.position$/.test(t.name));
    const sourceHips = idleHips ? idleHips.values[1] : hipsHeight;
    const raw = sourceHips > 0 ? hipsHeight / sourceHips : 1;
    const clip = retargetClip(src, Math.abs(raw - 1) < 0.03 ? 1 : raw);
    const action = mixer.clipAction(clip);
    action.time = 1.3; // out of step with the player's idle
    action.play();
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(guard.g);
    };
  }, [mixer, animations, hipsHeight, guard]);

  useFrame((_, dt) => mixerRef.current.update(Math.min(dt, 0.1)));

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group scale={scale}>
        <primitive object={guard.g} />
      </group>
    </group>
  );
}
