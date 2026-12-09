"use client";

import { useEffect, useMemo } from "react";
import { useFBX, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { ACTIVE_CHARACTER, prepareCharacter } from "./characters";

// The source FBX embeds its Diffuse/Normal/Specular/Glossiness maps at
// 4096x4096 each (Mixamo's default export) — ~250MB+ of GPU memory for a
// character that never fills more than a fraction of the screen. That's
// what was collapsing FPS the instant the character became visible.
// Downscaling here (post-load, pre-GPU-upload) avoids needing to re-export
// the source asset from Mixamo/Blender.
const MAX_TEXTURE_SIZE = 1024;

function downscaleTexture(texture: THREE.Texture) {
  const apply = () => {
    const image = texture.image as HTMLImageElement | undefined;
    if (!image || !image.width || image.width <= MAX_TEXTURE_SIZE) return;
    const scale = MAX_TEXTURE_SIZE / Math.max(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    texture.image = canvas;
    texture.needsUpdate = true;
  };

  const image = texture.image as HTMLImageElement | undefined;
  if (image && "complete" in image && !image.complete) {
    image.addEventListener("load", apply, { once: true });
  } else {
    apply();
  }
}

/** The active character's loaded scene (mesh + skeleton). GLB or FBX is
 *  decided once from the file type, so each variant calls one hook
 *  unconditionally. Loads are cached: CharacterModel and AnimationController
 *  get the same object. */
export const useCharacterObject: () => THREE.Group = ACTIVE_CHARACTER.path.endsWith(".glb")
  ? function useGlbCharacter() {
      return useGLTF(ACTIVE_CHARACTER.path).scene;
    }
  : function useFbxCharacter() {
      return useFBX(ACTIVE_CHARACTER.path);
    };

/** Name of Coach B's cap on the head bone. The gallery guard clones this
 *  same model and wears his own cap, so he removes this one by name. */
export const PLAYER_CAP_NAME = "PlayerCap";

/** All-black baseball cap, built in meters with the brim toward +z (the
 *  face), matching the guard's cap placement on the Head bone. */
function makeBaseballCap(): THREE.Group {
  const black = new THREE.MeshStandardMaterial({ color: "#0d0d0f", roughness: 0.85 });
  const cap = new THREE.Group();
  cap.name = PLAYER_CAP_NAME;
  // Crown: a slightly flattened dome.
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.118, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), black);
  crown.scale.set(1, 0.82, 1.06);
  // Band around the base so the dome's edge reads as fabric, not a shell.
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.119, 0.12, 0.022, 28, 1, true), black);
  band.position.y = -0.008;
  // Brim: a flattened half-disc out front, tipped down a little.
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.008, 24, 1, false, -Math.PI / 2, Math.PI), black);
  brim.scale.set(1.05, 1, 0.95);
  brim.position.set(0, -0.014, 0.07);
  brim.rotation.x = 0.12;
  // Button on top.
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 6), black);
  button.position.y = 0.118 * 0.82;
  cap.add(crown, band, brim, button);
  cap.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return cap;
}

/** Puts the cap on the model's Head bone (in the bone's scaled units);
 *  returns a cleanup that takes it off again. */
function wearCap(model: THREE.Object3D, scale: number): () => void {
  const head = model.getObjectByName("Head");
  if (!head || head.getObjectByName(PLAYER_CAP_NAME)) return () => {};
  const cap = makeBaseballCap();
  cap.scale.setScalar(1 / scale);
  cap.position.set(0, 0.16 / scale, 0.004 / scale);
  head.add(cap);
  return () => {
    head.remove(cap);
    cap.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    ((cap.children[0] as THREE.Mesh).material as THREE.Material).dispose();
  };
}

/** Loads the active Mixamo character mesh + skeleton, scaled to its
 *  configured height. Purely visual — no position/animation logic. */
export default function CharacterModel() {
  const fbx = useCharacterObject();
  const { scale } = useMemo(() => prepareCharacter(fbx, ACTIVE_CHARACTER), [fbx]);

  useEffect(() => {
    fbx.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        // GLB characters: swap glTF's PBR material back to the Phong material
        // the source FBX used, so shading matches the original exactly.
        const phong = ACTIVE_CHARACTER.phong;
        if (phong && (mesh.material as THREE.Material).type === "MeshStandardMaterial") {
          const std = mesh.material as THREE.MeshStandardMaterial;
          mesh.material = new THREE.MeshPhongMaterial({
            name: std.name,
            map: std.map,
            color: std.color,
            specular: new THREE.Color(phong.specular),
            shininess: phong.shininess,
          });
          std.dispose();
        }

        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((mat) => {
          const m = mat as THREE.MeshPhongMaterial;
          [m.map, m.normalMap, m.specularMap].forEach((tex) => {
            if (tex) downscaleTexture(tex);
          });
        });
      }
    });
  }, [fbx]);

  // Coach B's all-black baseball cap.
  useEffect(() => wearCap(fbx, scale), [fbx, scale]);

  return (
    <group scale={scale}>
      <primitive object={fbx} />
    </group>
  );
}
