// One-time converter: Mixamo FBX character + animation clips → compressed GLB.
//
//   node scripts/convert-characters.mjs
//
// Needs these dev tools installed locally (deliberately NOT in package.json —
// installing them rewrote package-lock.json and dropped Next's Linux compiler
// binaries that Vercel builds need):
//   npm install --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//
// Writes public/character-movement/coachb.glb and animations.glb, and prints
// the FBX material settings that CharacterModel re-creates at load time.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public/character-movement");

// --- Minimal browser shims so three.js loaders/exporters run in Node. ---
globalThis.self = globalThis;
globalThis.window = globalThis;
const fakeEl = () => ({ addEventListener() {}, style: {}, getContext: () => null });
globalThis.document = { createElementNS: fakeEl, createElement: fakeEl };
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); this.onload?.({ target: this }); });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((r) => {
      this.result = `data:${blob.type || "application/octet-stream"};base64,${Buffer.from(r).toString("base64")}`;
      this.onloadend?.(); this.onload?.({ target: this });
    });
  }
};

const THREE = await import("three");
const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
const { NodeIO } = await import("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTTextureWebP } = await import("@gltf-transform/extensions");
const { dedup, prune, resample, meshopt } = await import("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = await import("meshoptimizer");
const sharp = (await import("sharp")).default;

const loadFbx = (name) => {
  const b = fs.readFileSync(path.join(dir, name));
  return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
};
const exportGlb = (object, animations = []) =>
  new Promise((resolve, reject) =>
    new GLTFExporter().parse(object, (r) => resolve(new Uint8Array(r)), reject, { binary: true, animations, onlyVisible: false })
  );
const stripPrefix = (n) => n.replace(/^mixamorig\d*:?/, "");

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

// ---------------------------------------------------------------- clips ---
// Names match AnimationController's MovementState keys.
const CLIPS = {
  idle: "breathing-idle.fbx",
  walk: "walking.fbx",
  walkBack: "walking-backwards.fbx",
  turnLeft: "left-turn.fbx",
  turnRight: "right-turn.fbx",
};
const skeleton = loadFbx(CLIPS.idle); // bones only — the clip files carry no mesh
const boneByBareName = new Map();
skeleton.traverse((o) => { if (o.isBone) boneByBareName.set(stripPrefix(o.name), o.name); });
const clips = Object.entries(CLIPS).map(([name, file]) => {
  const clip = loadFbx(file).animations[0].clone();
  clip.name = name;
  // Point every track at the shared skeleton's bone names.
  clip.tracks.forEach((t) => {
    const dot = t.name.indexOf(".");
    const bone = boneByBareName.get(stripPrefix(t.name.slice(0, dot)));
    if (!bone) throw new Error(`${file}: no bone for track ${t.name}`);
    t.name = bone + t.name.slice(dot);
  });
  return clip;
});
const animDoc = await io.readBinary(await exportGlb(skeleton, clips));
await animDoc.transform(resample(), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
fs.writeFileSync(path.join(dir, "animations.glb"), await io.writeBinary(animDoc));

// ------------------------------------------------------------ character ---
const character = loadFbx("coachb.fbx");
let fbxMaterial;
character.traverse((o) => {
  if (!o.isMesh) return;
  fbxMaterial = Array.isArray(o.material) ? o.material[0] : o.material;
  // Texture is added below with gltf-transform (no canvas in Node).
  o.material = new THREE.MeshStandardMaterial({ name: "coachb" });
});
const charDoc = await io.readBinary(await exportGlb(character)); // no clips: only the rig + mesh

// Texture: the FBX's embedded diffuse map, at the 1024px CharacterModel
// already downscales it to at runtime. Flipped vertically: three.js FBX
// textures use flipY=true, glTF textures flipY=false.
const fbxBytes = fs.readFileSync(path.join(dir, "coachb.fbx"));
const jpegStart = fbxBytes.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
const pngStart = fbxBytes.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
const imgStart = [jpegStart, pngStart].filter((i) => i >= 0).sort((a, b) => a - b)[0];
if (imgStart === undefined) throw new Error("no embedded texture found in coachb.fbx");
const srcMeta = await sharp(fbxBytes.subarray(imgStart)).metadata(); // throws if not a real image
console.log(`embedded texture: ${srcMeta.format} ${srcMeta.width}x${srcMeta.height} at byte ${imgStart}`);
const webp = await sharp(fbxBytes.subarray(imgStart))
  .flip()
  .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
  .webp({ quality: 90, effort: 6 })
  .toBuffer();
charDoc.createExtension(EXTTextureWebP).setRequired(true);
const tex = charDoc.createTexture("coachb_diffuse").setImage(webp).setMimeType("image/webp");
for (const m of charDoc.getRoot().listMaterials()) m.setBaseColorTexture(tex);
await charDoc.transform(dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
fs.writeFileSync(path.join(dir, "coachb.glb"), await io.writeBinary(charDoc));

const kb = (f) => (fs.statSync(path.join(dir, f)).size / 1024).toFixed(0) + " KB";
console.log("animations.glb", kb("animations.glb"), "| coachb.glb", kb("coachb.glb"));
console.log("FBX material:", JSON.stringify({
  type: fbxMaterial.type,
  color: "#" + fbxMaterial.color.getHexString(),
  specular: fbxMaterial.specular && "#" + fbxMaterial.specular.getHexString(),
  shininess: fbxMaterial.shininess,
  emissive: fbxMaterial.emissive && "#" + fbxMaterial.emissive.getHexString(),
  opacity: fbxMaterial.opacity,
  transparent: fbxMaterial.transparent,
  side: fbxMaterial.side,
  maps: ["map", "normalMap", "specularMap", "bumpMap", "emissiveMap", "alphaMap"].filter((k) => fbxMaterial[k]),
}));
