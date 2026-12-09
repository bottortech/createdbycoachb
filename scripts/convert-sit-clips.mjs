// Mixamo sitting clips (FBX) → public/character-movement/sit.glb
//
//   node scripts/convert-sit-clips.mjs
//
// Kept separate from convert-characters.mjs because it only needs three.js
// (no gltf-transform/meshoptimizer installs). Clips are named to match
// AnimationController's MovementState keys and resampled to 20 fps.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public/character-movement");

// Minimal browser shims so three.js loaders/exporters run in Node.
globalThis.self = globalThis;
globalThis.window = globalThis;
const fakeEl = () => ({ addEventListener() {}, style: {}, getContext: () => null });
globalThis.document = { createElementNS: fakeEl, createElement: fakeEl };
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); this.onload?.({ target: this }); });
  }
};

const THREE = await import("three");
const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");

const loadFbx = (name) => {
  const b = fs.readFileSync(path.join(dir, name));
  return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
};
const stripPrefix = (n) => n.replace(/^mixamorig\d*:?/, "");

const CLIPS = {
  standToSit: "stand-to-sit.fbx",
  sitIdle: "sitting-idle.fbx",
  sitToStand: "sit-to-stand.fbx",
};
const FPS = 20;

const skeleton = loadFbx("breathing-idle.fbx"); // same Mixamo rig, bones only
const boneByBareName = new Map();
skeleton.traverse((o) => { if (o.isBone) boneByBareName.set(stripPrefix(o.name), o.name); });

/** Resamples a track to FPS (linear for positions, slerp for quaternions). */
function resampleTrack(t, duration) {
  const n = Math.max(2, Math.round(duration * FPS) + 1);
  const times = new Float32Array(n);
  const size = t.getValueSize();
  const values = new Float32Array(n * size);
  const interp = t.createInterpolant();
  for (let i = 0; i < n; i++) {
    const time = Math.min(duration, i / FPS);
    times[i] = time;
    values.set(interp.evaluate(time), i * size);
  }
  return new t.constructor(t.name, times, values);
}

const clips = Object.entries(CLIPS).map(([name, file]) => {
  const src = loadFbx(file).animations[0];
  const tracks = src.tracks
    .filter((t) => !t.name.endsWith(".scale"))
    .map((t) => {
      const dot = t.name.indexOf(".");
      const bone = boneByBareName.get(stripPrefix(t.name.slice(0, dot)));
      if (!bone) throw new Error(`${file}: no bone for track ${t.name}`);
      const r = resampleTrack(t, src.duration);
      r.name = bone + t.name.slice(dot);
      return r;
    });
  return new THREE.AnimationClip(name, src.duration, tracks);
});

const glb = await new Promise((resolve, reject) =>
  new GLTFExporter().parse(skeleton, (r) => resolve(Buffer.from(r)), reject, { binary: true, animations: clips, onlyVisible: false })
);
fs.writeFileSync(path.join(dir, "sit.glb"), glb);
console.log("sit.glb", (glb.length / 1024).toFixed(0) + " KB", clips.map((c) => `${c.name} ${c.duration.toFixed(2)}s`).join(", "));
