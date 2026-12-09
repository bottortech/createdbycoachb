"use client";

import { Suspense, useEffect, useMemo } from "react";
import { useFBX, useGLTF } from "@react-three/drei";
import { useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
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

export const CAP_MODEL_PATH = "/character-movement/baseball-cap.obj";

// Fit of the cap model ("Baseball cap" by Poly by Google, CC-BY, via Poly
// Pizza) on the Head bone. The OBJ's own units: crown ~1.8 wide, brim
// toward +z, crown base centered near (-0.42, -0.21, -0.72). Tweak these
// to adjust how it sits.
const CAP_FIT = {
  scale: 0.13, // model units → meters (crown ≈ 0.235m across)
  anchor: new THREE.Vector3(-0.42, -0.21, -0.72), // crown-base center, model units
  position: [0, 0.105, 0.01] as [number, number, number], // on the Head bone, meters (checked against the head mesh)
  tiltX: 0, // radians; positive tips the brim down
};

/** Builds Coach B's cap from the loaded OBJ: all black, two-sided (the brim
 *  is a single surface), sized and centered in meters. */
function buildCap(source: THREE.Group): THREE.Group {
  const black = new THREE.MeshStandardMaterial({ color: "#0d0d0f", roughness: 0.85, side: THREE.DoubleSide });
  const model = source.clone(true);
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry = mesh.geometry.clone();
    if (!mesh.geometry.getAttribute("normal")) mesh.geometry.computeVertexNormals();
    mesh.material = black;
    mesh.castShadow = true;
  });
  model.position.copy(CAP_FIT.anchor).multiplyScalar(-1);
  const cap = new THREE.Group();
  cap.name = PLAYER_CAP_NAME;
  const fit = new THREE.Group();
  fit.scale.setScalar(CAP_FIT.scale);
  fit.rotation.x = CAP_FIT.tiltX;
  fit.add(model);
  cap.add(fit);
  return cap;
}

/** Puts the cap on the model's Head bone (in the bone's scaled units);
 *  returns a cleanup that takes it off again. */
function wearCap(model: THREE.Object3D, scale: number, capSource: THREE.Group): () => void {
  const head = model.getObjectByName("Head");
  if (!head || head.getObjectByName(PLAYER_CAP_NAME)) return () => {};
  const cap = buildCap(capSource);
  cap.scale.setScalar(1 / scale);
  cap.position.set(CAP_FIT.position[0] / scale, CAP_FIT.position[1] / scale, CAP_FIT.position[2] / scale);
  head.add(cap);
  return () => {
    head.remove(cap);
    cap.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
  };
}

/** Loads the cap model and keeps it on Coach B's head. Rendered in its own
 *  Suspense so the character never waits on the hat. */
function PlayerCap({ model, scale }: { model: THREE.Object3D; scale: number }) {
  const capSource = useLoader(OBJLoader, CAP_MODEL_PATH);
  useEffect(() => wearCap(model, scale, capSource), [model, scale, capSource]);
  return null;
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

  return (
    <group scale={scale}>
      <primitive object={fbx} />
      {/* Coach B's all-black baseball cap */}
      <Suspense fallback={null}>
        <PlayerCap model={fbx} scale={scale} />
      </Suspense>
    </group>
  );
}
