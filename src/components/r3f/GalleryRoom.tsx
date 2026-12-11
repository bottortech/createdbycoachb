"use client";

import { useRef, useMemo, useState, useEffect, type RefObject } from "react";
import { useFrame, useThree, useLoader } from "@react-three/fiber";
import { useTexture, Html, Text } from "@react-three/drei";
import * as THREE from "three";
import { tile } from "./tiledTexture";
import { PooledPointLight } from "./LightPool";
import dynamic from "next/dynamic";
import { TDSLoader } from "three/examples/jsm/loaders/TDSLoader.js";
import { Project } from "../gallery/ProjectModal";
import { getProject } from "@/data/projects";
import { findPath, type XZ } from "@/lib/navPath";
import { guardBlocks, guardOnRoute, guardToAvoid } from "@/lib/guardPatrol";

// Walking pace for scripted moves (auto tour, map jumps), m/s. A touch
// brisker than free walking (1.7) so long stretches don't drag;
// CharacterController scales the walk animation to the actual speed.
const PATH_SPEED = 1.9;
// Ease in over the first / out over the last this many meters.
const PATH_EASE_IN = 0.8;
const PATH_EASE_OUT = 1.2;
// Within this distance of the end, the view turns from "look ahead along
// the route" to the stop's own framing.
const PATH_LOOK_BLEND = 1.6;
import WallArtwork from "./WallArtwork";
import SpotLightWithTarget from "./SpotLightWithTarget";
import DoorwayCulled from "./DoorwayCulled";
import GalleryThree, { G3_X_MIN, G3_X_MAX } from "./GalleryThree";
import WallTrim, { CeilingBeams } from "./WallTrim";
import SafeLoad from "./SafeLoad";
import { Doorway, GrandOpening, HangingSign, PolishedFloorMaterial, ROOM_WALLS } from "./Architecture";
import { TitleWall, Bench, VelvetRope, EntranceTitle, FloorPlan, WallSeam } from "./MuseumPieces";
import GalleryGuard from "./GalleryGuard";
import { GALLERY_TITLES } from "./galleryTitles";
import HiddenLetter from "./HiddenLetter";
import { DiamondPedestal, EnvelopePedestal, PhonePedestal, ConnectPedestal } from  "./ServicePedestal";
import type { CharacterOutState } from "./CharacterController";

// Lazy-loaded — not bundled with initial gallery payload
const MusicRoom = dynamic(() => import("./MusicRoom"), { ssr: false });
const ScreeningRoom = dynamic(() => import("./ScreeningRoom"), { ssr: false });
const FoundersStudy = dynamic(() => import("./FoundersStudy"), { ssr: false });
// TributeRoom is a regular (not dynamic) import: dynamic + Suspense
// sometimes left the room blank on entry while the chunk loaded.
import TributeRoom from "./TributeRoom";
import TributeMedallion from "./TributeMedallion";
import TechVault from "./TechVault";
import { LECTERN, LECTERN_VIEW } from "./predictionsLayout";
import PredictionBookStand from "./PredictionBookStand";
import DoubleDoors from "./DoubleDoors";
import { BENCHES, SEATS, seatStopLabel, seatView } from "@/lib/seats";

/* ------------------------------------------------------------------ */
/*  STOPS — narrative order, spatial positions                         */
/* ------------------------------------------------------------------ */

export interface GalleryStop {
  pos: [number, number, number];
  lookAt: [number, number, number];
  label: string;
  tier: 1 | 2 | 3; // timing tier
  /** Optional walk-mode framing. By default the avatar stands at `pos`
   *  facing `lookAt` and the follow camera sits behind it — which hides
   *  anything low and straight ahead (e.g. the Services pedestals) behind the
   *  avatar's own body. When set, the avatar stands at `avatar` facing
   *  `facing`, and the camera holds `camera`/`look` until the visitor moves. */
  walkView?: {
    avatar: [number, number, number];
    facing: [number, number, number];
    camera: [number, number, number];
    look: [number, number, number];
  };
}

const EW = 3;
const GW = 2.5;
// The tribute room behind the memorial pendant stays closed until it's
// ready to be seen: the pendant shows, but tapping it doesn't enter the room.
const TRIBUTE_ROOM_OPEN = false;
const GZ = -1.5;

// New narrative order:
// 1-3: Hero (WiggleWoo, Goat, Gallery overview)
// 4-6: Client/creative (Carla, JB TV, Lush Brows)
// 7-9: Tools/systems (RetroRack, Extension, Bottor Assist)
// 10-11: Brand/media (By Any Means, RetroRack Logo)
// 12: Character (WiggleWoo Character)
// 13: Closing (Book)

export const STOPS: GalleryStop[] = [
  { pos: [0, 1.7, 1.5],      lookAt: [0, 1.7, -1],           label: "WiggleWoo's Word Quest", tier: 1 },
  { pos: [1.5, 1.7, GZ],      lookAt: [8, 1.7, GZ],           label: "Main Gallery",          tier: 1 },
  // Client Reviews — projector/testimonial view inside the main gallery.
  // x=2.4 (offset from the screen's own x=1.2) keeps the sightline clear of
  // the projector prop at (1.2,-0.8), which sits directly between a
  // dead-center approach and the screen. z=-0.2 (pulled back from the
  // original z=0.8) gives the boom camera real clearance from the entry
  // chamber's accent wall — the original spot left only ~0.1-0.3 units,
  // too tight for any 3rd-person distance to show the screen instead of
  // the character's own body filling the frame.
  { pos: [2.4, 2.2, -0.2],   lookAt: [1.2, 1.72, -3.8],      label: "Client Reviews",        tier: 2 },
  // AI Predictions — the book on its lectern in the Main Gallery aisle
  // (predictionsLayout.ts). Every prediction is read inside the book.
  { pos: [LECTERN_VIEW.avatar[0], 1.7, LECTERN_VIEW.avatar[2]], lookAt: [LECTERN.x, 1.0, LECTERN.z], label: "AI Predictions", tier: 2,
    walkView: LECTERN_VIEW },
  // Screening Room — stand in the aisle just inside the doors; the camera
  // looks through the doorway at the screen, over the avatar's shoulder.
  { pos: [-2.5, 1.7, -4.75], lookAt: [-2.5, 1.9, -9], label: "Screening Room", tier: 2,
    walkView: { avatar: [-2.5, 0, -4.75], facing: [-2.5, 1.9, -9], camera: [-2.0, 2.4, -3.0], look: [-2.5, 1.85, -9] } },
  // Gallery II — west wing
  { pos: [-2, 1.7, GZ],      lookAt: [-16, 1.7, GZ],          label: "Gallery II",            tier: 1 },
  // Tech Vault — side alcove branching off the bottom wall at the x=3..5 doorway.
  // Camera sits in the gallery just north of the widened doorway, elevated (y=2.5)
  // so the sight-line clears the lintel (y=2.6) and frames all 7 vitrines through the opening.
  { pos: [4, 2.5, -3.5],     lookAt: [4, 1.0, -9],           label: "Tech Vault",            tier: 2 },
  // Vision Minds Entertainment — top wall, between the entrance and the
  // Carla's Creation narrative run (matches the ARTWORKS entry's position).
  { pos: [4, 1.7, GZ + GW - 1.6], lookAt: [4, 1.7, GZ + GW],       label: "Vision Minds Entertainment", tier: 3 },
  // Flagship — RYMA, placed next to Vision Minds in the same early open run
  // on the top wall (matches the ARTWORKS entry's position).
  { pos: [7, 1.7, GZ + GW - 1.6], lookAt: [7, 1.7, GZ + GW],     label: "RYMA",                  tier: 2 },
  // Client/creative — top wall
  { pos: [-6, 1.7, GZ - GW + 1.6], lookAt: [-6, 1.7, GZ - GW],      label: "Carla's Creation",      tier: 3 },
  { pos: [-6.5, 1.7, GZ + GW - 1.6], lookAt: [-6.5, 1.7, GZ + GW],      label: "JB TV",                 tier: 3 },
  { pos: [-11, 1.7, GZ + GW - 1.6], lookAt: [-11, 1.7, GZ + GW],      label: "Lush Brows",            tier: 3 },
  // Tools — bottom wall
  { pos: [11.3, 1.7, GZ + GW - 1.6], lookAt: [11, 1.7, GZ + GW],      label: "RetroRack",             tier: 2 },
  // Goat — camera pulls back, raised higher, looking down at the statue
  { pos: [8.5, 2.4, GZ + 1.2], lookAt: [10, 0.6, GZ],        label: "The Standard",          tier: 1 },
  // z pulled north from GZ to -0.5 — the goat statue's footprint (x:9.3..10.7,
  // z:-2..-1) reaches almost exactly to this stop's original position, so
  // literally every approach (including the plain adjacent step from "The
  // Standard") clipped it. -0.5 sits outside the goat's z-range entirely.
  { pos: [-15.5, 1.7, GZ + GW - 1.6], lookAt: [-15.5, 1.7, GZ + GW],   label: "RetroRack Logo",        tier: 2 },
  { pos: [13.75, 1.7, GZ + GW - 1.6], lookAt: [13.75, 1.7, GZ + GW],   label: "Bottor Assist",         tier: 1 },
  // Brand
  { pos: [-11, 1.7, GZ - GW + 1.6], lookAt: [-11, 1.7, GZ - GW],   label: "By Any Means",          tier: 3 },
  { pos: [16.75, 1.7, GZ - GW + 1.6], lookAt: [16.75, 1.7, GZ - GW],     label: "RetroRack Extension",   tier: 3 },
  // Character
  { pos: [-2.15, 1.7, 11], lookAt: [-3.75, 1.7, 11],   label: "WiggleWoo Character",   tier: 3 },
  { pos: [-15.5, 1.7, GZ - GW + 1.6], lookAt: [-15.5, 1.7, GZ - GW],   label: "Ladi Luck Loyalty",     tier: 3 },
  // Closing
  { pos: [16.5, 1.7, GZ],    lookAt: [19, 1.9, GZ],          label: "Professor WiggleWoo",   tier: 1 },
  // Service pedestals — last auto-tour stop
  // Walk mode: the avatar stands well back (x=14.2) with the camera raised
  // behind it and aimed down at the pedestal row, so the avatar's head sits
  // below every sight line to the pedestals instead of blocking the middle
  // two. All four (z = GZ±1.2) fit a portrait phone's ~40° horizontal view.
  { pos: [14, 2.8, GZ],       lookAt: [17.5, 0.5, GZ],        label: "Services",              tier: 2,
    walkView: { avatar: [14.2, 0, GZ], facing: [17.5, 0.8, GZ], camera: [12.8, 2.75, GZ], look: [17.5, 0.8, GZ] } },
  // HIDDEN — portal approach on the east end wall. Reachable only by scrolling past Services.
  { pos: [17, 1.7, 0],        lookAt: [19, 1.85, 0],          label: "",                      tier: 3 },
  // HIDDEN — Tech Vault case stops (reachable only via the Tech Vault map).
  // Back row (z=-10), left → right
  { pos: [2, 1.5, -8.5],      lookAt: [2, 1.3, -10],          label: "__vault_backend",       tier: 3 },
  { pos: [4, 1.5, -8.5],      lookAt: [4, 1.3, -10],          label: "__vault_aicore",        tier: 3 },
  { pos: [6, 1.5, -8.5],      lookAt: [6, 1.3, -10],          label: "__vault_frontend",      tier: 3 },
  // Front row (z=-7.5, pushed back), left → right — camera stays 1.5m in front
  { pos: [1.5, 1.5, -9],      lookAt: [1.5, 1.3, -7.5],       label: "__vault_devtools",      tier: 3 },
  { pos: [3, 1.5, -9],        lookAt: [3, 1.3, -7.5],         label: "__vault_payments",      tier: 3 },
  { pos: [4.5, 1.5, -9],      lookAt: [4.5, 1.3, -7.5],       label: "__vault_gamedev",       tier: 3 },
  { pos: [6, 1.5, -9],        lookAt: [6, 1.3, -7.5],         label: "__vault_automation",    tier: 3 },
  // Gallery II pieces — appended here (not next to the "Gallery II" stop) so
  // no existing stop index shifts; the guided tour visits them as a detour
  // right after "Gallery II", the same way it handles the vault cases.
  // Labels must match the Gallery Map's STOP_META keys.
  { pos: [7, 1.7, GZ - GW + 1.6], lookAt: [7, 1.7, GZ - GW],    label: "Kinlo",                       tier: 2 },
  { pos: [13.5, 1.7, GZ - GW + 1.6], lookAt: [13.5, 1.7, GZ - GW],    label: "Bottor Learning Foundation",  tier: 3 },
  // 0.85m toward its (north) wall: the memorial pendant vitrine stands on
  // the walkway's centerline at x=-9.5, right beside this spot.
  { pos: [10.25, 1.7, GZ - GW + 1.25], lookAt: [10.25, 1.7, GZ - GW],   label: "5 Star Craftsmanship",        tier: 3 },
  { pos: [-2.15, 1.7, 5], lookAt: [-3.75, 1.7, 5],   label: "SIX Tune",                    tier: 2 },
  { pos: [-0.35, 1.7, 8], lookAt: [1.25, 1.7, 8],     label: "KLARITY",                     tier: 2 },
  { pos: [-1.25, 1.7, 14.5], lookAt: [-1.25, 1.9, 17],          label: "SIX",                         tier: 1 },
  { pos: [16.5, 1.7, GZ + GW - 1.6], lookAt: [16.5, 1.7, GZ + GW],   label: "Bottor Technologies",         tier: 1 },
  // Memorial — at the heart of Gallery II (x≈-9.5). The wall frame (portal to
  // the tribute room) hangs on the north wall in the gap between Kinlo and
  // 5 Star Craftsmanship; the pendant vitrine stands at the wing's center,
  // 1m south of the walkway so the tour path and sight lines stay clear.
  // Kept before the bypass stops: BYPASS_*_IDX count back from the end.
  // Both pieces sit lower than the artworks (frame centered at 1.4m,
  // medallion at 1.18m), so a default stop would put the avatar's body
  // between the camera and the piece. walkView stands the avatar beside
  // each one and keeps the camera's sight line ~0.9m clear of it.
  { pos: [-8.2, 1.75, GZ],    lookAt: [-9.5, 1.55, GZ],        label: "Memorial Pendant",            tier: 1,
    walkView: { avatar: [-8.9, 0, GZ + 0.9], facing: [-9.5, 1.5, GZ], camera: [-7.9, 1.8, GZ - 0.4], look: [-9.5, 1.55, GZ] } },
  // Tech Vault overview — the auto tour's single stop inside the vault:
  // east end of the aisle between the two rows of cases, looking west down
  // both rows. (The tour no longer visits each case; visitors click them.)
  // Gallery III — the open wing north off the entrance (map toggle target).
  { pos: [-1.25, 1.7, 1.6],   lookAt: [-1.25, 1.7, 17],          label: "Gallery III",                 tier: 1 },
  { pos: [6.6, 2.2, -8.6],    lookAt: [1.5, 1.0, -8.7],         label: "__vault_overview",            tier: 3,
    walkView: { avatar: [6.65, 0, -8.75], facing: [1.5, 1.0, -8.75], camera: [7.15, 2.15, -8.1], look: [2.2, 0.95, -8.8] } },
  // HIDDEN — routing waypoint only (see getWaypointRoute in GalleryScene.tsx).
  // The Entry Chamber's thin display panel (x:-0.95..0.95, z≈-1) sits between
  // the near-entrance corridor stops and the AI Predictions Wing doorway
  // (which is west, x=-2.5). A straight line from the entrance area technically
  // clears the panel's edge, but only by a sliver — too tight for the
  // character's own width, reading as clipping through the wall. This point
  // sits west of the panel (clear of it with real margin) and south of its
  // z-range, on the actual line toward the doorway, so routing through it
  // first keeps the character visibly walking around the wall instead of
  // grazing past it — and since it's the same side the destination is
  // already on, this adds no detour.
  { pos: [-3, 1.8, -2],       lookAt: [-2.5, 1.7, -3.5],      label: "__bypass_panel_west",   tier: 3 },
  // HIDDEN — routing waypoints only. The goat statue (x:9.3..10.7, z:-2..-1)
  // sits astride the corridor's spine (GZ=-1.5) — a direct jump skipping
  // over it (e.g. Lush Brows → RetroRack Logo) cuts straight through. These
  // sit north of it on either side, at z=0.5 (clear of its z-range
  // entirely), so a west-stop → this → this → east-stop chain never crosses it.
  { pos: [9, 1.8, 0.5],       lookAt: [10, 1.7, 0],           label: "__bypass_goat_west",    tier: 3 },
  { pos: [11.5, 1.8, 0.5],    lookAt: [10, 1.7, 0],           label: "__bypass_goat_east",    tier: 3 },
  // HIDDEN — sitting (src/lib/seats.ts): one stop per seat (each bench
  // side, each theater seat). Tapping a seat walks here; CharacterController
  // then sits him down.
  ...SEATS.map((seat): GalleryStop => {
    const v = seatView(seat);
    return { pos: [v.avatar[0], 1.7, v.avatar[2]], lookAt: v.facing, label: seatStopLabel(seat), tier: 3, walkView: v };
  }),
];

// Last index in STOPS — used only for clamping camera interpolation bounds.
const LAST = STOPS.length - 1;

// Safe z for the character/camera at the entrance stop (STOPS[0], z=1.5) —
// matches GalleryScene's characterSpawn exactly (pz - 1.9) so every route
// into this stop lands at the identical, already-confirmed-good position.
const ENTRANCE_SAFE_Z = STOPS[0].pos[2] - 1.9;
// ...applied only right at the entrance: Gallery III (z 1..17) also has
// stops with |x| < 1 (KLARITY), which were being pulled back to it.
const ENTRANCE_CLAMP_MAX_Z = STOPS[0].pos[2] + 0.5;
// Auto-tour ends at Services; anything after is only reachable via manual
// navigation (scroll past Services, or the map).
export const TOUR_LAST = STOPS.findIndex((s) => s.label === "Services");
export const PORTAL_STOP = TOUR_LAST + 1;
// Vault case stops live further down in STOPS; first case is right after the
// portal approach. Keep these constants in sync with the stops below.
export const VAULT_CASE_START = PORTAL_STOP + 1;
export const VAULT_CASE_COUNT = 7;
// Gallery II piece stops follow the vault cases (see STOPS above).
export const GALLERY_II_ART_START = VAULT_CASE_START + VAULT_CASE_COUNT;
export const GALLERY_II_ART_COUNT = 6;
// Routing waypoints (see getWaypointRoute in GalleryScene.tsx) — appended
// last, in this fixed order, so they never shift the offsets above.
export const BYPASS_PANEL_WEST_IDX = STOPS.length - 3;
export const BYPASS_GOAT_WEST_IDX = STOPS.length - 2;
export const BYPASS_GOAT_EAST_IDX = STOPS.length - 1;

// Portal painting position + music-room camera for the override transition.
// Portal is on the east end wall, right-of-book (z=0). The music room sits
// directly behind the east wall — camera flies through in +x direction.
export const PORTAL_PAINTING_POS: [number, number, number] = [19, 1.85, 0];
export const MUSIC_ROOM_CAMERA = {
  pos: [21, 1.7, 0] as [number, number, number],
  lookAt: [25, 1.7, 0] as [number, number, number],
};

/* ------------------------------------------------------------------ */
/*  ARTWORK DATA — repositioned to match narrative stop order          */
/* ------------------------------------------------------------------ */

interface ArtworkDef {
  position: [number, number, number];
  rotation: [number, number, number];
  width: number;
  frame: "square" | "landscape" | "portrait";
  project: Project;
  isPortal?: boolean;
  /** Tagged true for the left-side.png painting so clicking it opens the
   *  Founder's Study keypad instead of a project modal. */
  isStudyPortal?: boolean;
  noPlaque?: boolean;
  noLight?: boolean;
  noInteraction?: boolean;
}

// ── Gallery layout (rebalanced Dec 2026): one theme per gallery, pieces
// evenly spaced (the Main Gallery's north wall had frames 0.22m apart while
// Gallery II held 5 pieces and Gallery III none).
//   Main Gallery (x 0..19)               Websites & Apps     4 per wall, ~3.4m apart
//   Gallery II   (x -19..0)              Brand & Design      3 per wall, ~4.5m apart
//   Gallery III  (x -3.75..1.25, z 1..17) Audio & Characters  side walls + SIX on the end wall
// Main/II north wall z=GZ+GW faces -z, south wall z=GZ-GW faces +z. Main's
// south pieces start east of the Tech Vault doorway (x 3..5), Gallery II's
// south pieces west of the Predictions doorway (x -3.5..-1.5).
// Wall frames are a fixed 3:2, so those pieces use a 3:2 crop of their
// project image from /images/gallery/wall/ instead of being stretched.
const wallImage = (id: string, file: string): Project => ({
  ...getProject(id),
  image: `/images/gallery/wall/${file}`,
});
const NORTH: [number, number, number] = [0, Math.PI, 0];
const SOUTH: [number, number, number] = [0, 0, 0];

// Main Gallery — Websites & Apps
export const MAIN_GALLERY_ARTWORKS: ArtworkDef[] = [
  { position: [4, 1.9, GZ + GW], rotation: NORTH, width: 1.3, frame: "landscape", project: getProject("vision-minds") },
  { position: [7, 1.9, GZ + GW], rotation: NORTH, width: 1.1, frame: "landscape", project: getProject("ryma") },
  { position: [11, 1.9, GZ + GW], rotation: NORTH, width: 1.1, frame: "landscape", project: getProject("retrorack") },
  { position: [13.75, 1.9, GZ + GW], rotation: NORTH, width: 1.0, frame: "landscape", project: getProject("bottor-assist") },
  // The company behind the products — next to Bottor Assist at the east end.
  { position: [16.5, 1.9, GZ + GW], rotation: NORTH, width: 1.1, frame: "landscape", project: getProject("bottor-technologies") },
  { position: [7, 1.9, GZ - GW], rotation: SOUTH, width: 1.2, frame: "landscape", project: wallImage("kinlo", "kinlo.jpg") },
  { position: [10.25, 1.9, GZ - GW], rotation: SOUTH, width: 1.2, frame: "landscape", project: wallImage("five-star-craftsmanship", "five-star-craftsmanship.jpg") },
  { position: [13.5, 1.9, GZ - GW], rotation: SOUTH, width: 1.2, frame: "landscape", project: wallImage("bottor-learning-foundation", "bottor-learning-foundation.jpg") },
  { position: [16.75, 1.85, GZ - GW], rotation: SOUTH, width: 1.0, frame: "landscape", project: getProject("retrorack-extension") },
];

// Gallery II — Brand & Design
const GALLERY_II_ARTWORKS: ArtworkDef[] = [
  { position: [-6.5, 1.95, GZ + GW], rotation: NORTH, width: 1.2, frame: "square", project: getProject("jb-tv") },
  { position: [-11, 1.85, GZ + GW], rotation: NORTH, width: 0.9, frame: "square", project: getProject("lush-brows") },
  { position: [-15.5, 1.9, GZ + GW], rotation: NORTH, width: 1.0, frame: "square", project: getProject("retrorack-logo") },
  { position: [-6, 1.85, GZ - GW], rotation: SOUTH, width: 0.85, frame: "portrait", project: getProject("carlas-creation") },
  { position: [-11, 1.9, GZ - GW], rotation: SOUTH, width: 1.0, frame: "square", project: getProject("by-any-means") },
  { position: [-15.5, 1.9, GZ - GW], rotation: SOUTH, width: 1.1, frame: "landscape", project: getProject("ladi-luck-loyalty") },
];

// Gallery III — Audio & Characters (west wall x=-3.75 faces +x, east wall
// x=1.25 faces -x, end wall z=17 faces -z)
export const GALLERY_III_ARTWORKS: ArtworkDef[] = [
  { position: [-3.75, 1.9, 5], rotation: [0, Math.PI / 2, 0], width: 1.2, frame: "landscape", project: wallImage("six-tune", "six-tune.jpg") },
  { position: [1.25, 1.9, 8], rotation: [0, -Math.PI / 2, 0], width: 1.2, frame: "landscape", project: wallImage("klarity", "klarity.jpg") },
  { position: [-3.75, 1.85, 11], rotation: [0, Math.PI / 2, 0], width: 0.85, frame: "portrait", project: getProject("wigglewoo-character") },
  // End-wall centerpiece — SIX (was the west end of Gallery II)
  { position: [-1.25, 1.95, 17], rotation: [0, Math.PI, 0], width: 1.6, frame: "landscape", project: wallImage("six", "six.jpg") },
];

const ARTWORKS: ArtworkDef[] = [
  ...MAIN_GALLERY_ARTWORKS,
  ...GALLERY_II_ARTWORKS,
  ...GALLERY_III_ARTWORKS,
  // Entry — WiggleWoo. Category overridden to "Featured Exhibit" for the
  // opening plaque; every other field comes from the shared project data.
  { position: [0, 1.95, -1], rotation: [0, 0, 0], width: 1.7, frame: "landscape",
    project: { ...getProject("wigglewoo"), category: "Featured Exhibit" }},

  // === East end wall cluster: left image + book + portal (evenly spaced) ===
  // Wall spans z from -4 to +1 (width 5m, centered at z = GZ = -1.5).
  // Centers at z = -3, -1.5, 0 → 1.5m between each.

  // Left image — Founder's Study scavenger-hunt portal (click opens keypad)
  { position: [19, 1.85, -3], rotation: [0, -Math.PI / 2, 0], width: 0.8, frame: "portrait",
    noPlaque: true,
    noLight: true,
    isStudyPortal: true,
    project: { title: "__leftImage", category: "", image: "/images/left-side.png",
      description: "", tags: [] }},

  // Book — centered on end wall
  { position: [19, 2.0, GZ], rotation: [0, -Math.PI / 2, 0], width: 1.2, frame: "portrait",
    project: getProject("professor-wigglewoo") },

  // Portal — the maze painting, right of book. Press E / click to enter the
  // hedge maze room (was the chess king → music room).
  { position: PORTAL_PAINTING_POS, rotation: [0, -Math.PI / 2, 0], width: 0.8, frame: "portrait",
    isPortal: true,
    noPlaque: true,
    noLight: true,
    project: { title: "__portal", category: "", image: "/images/maze-portal.jpg", description: "", tags: [] }},
];

/* ------------------------------------------------------------------ */
/*  PROJECTOR + TESTIMONIAL SCREEN                                     */
/* ------------------------------------------------------------------ */

// Projector in the corridor at x=2, rotation [0, PI/2, 0].
// R_y(PI/2) maps local +x → world -z, so the lens (local +x) faces the bottom wall at z=-4.
// Ceiling-mounted on a gold rod (was on a pole in the walkway at chest
// height, which read as a dark block and could be walked through).
const CEIL = 3.6; // ceiling height
const PROJ: [number, number, number] = [1.2, 3.05, -0.8];
const SCREEN_CENTER: [number, number, number] = [1.2, 1.78, GZ - GW + 0.002]; // bottom wall z≈-3.998
const SW = 2.3;
const SH = 1.28;
// Aim: the body's local +x (lens side) points from the projector to the
// screen center; the beam and spotlight run from the lens to the screen.
const _projDir = new THREE.Vector3(SCREEN_CENTER[0] - PROJ[0], SCREEN_CENTER[1] - PROJ[1], SCREEN_CENTER[2] - PROJ[2]).normalize();
const PROJ_YAW = Math.atan2(-_projDir.z, _projDir.x);
const PROJ_PITCH = Math.atan2(_projDir.y, Math.hypot(_projDir.x, _projDir.z));
const LENS: [number, number, number] = [PROJ[0] + _projDir.x * 0.24, PROJ[1] + _projDir.y * 0.24, PROJ[2] + _projDir.z * 0.24];
const BEAM_LEN = Math.hypot(SCREEN_CENTER[0] - LENS[0], SCREEN_CENTER[1] - LENS[1], SCREEN_CENTER[2] - LENS[2]);
const BEAM_MID: [number, number, number] = [(LENS[0] + SCREEN_CENTER[0]) / 2, (LENS[1] + SCREEN_CENTER[1]) / 2, (LENS[2] + SCREEN_CENTER[2]) / 2];
const BEAM_QUAT = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), _projDir);

function ProjectorDisplay() {
  const [slide, setSlide] = useState(0);
  const lensRef    = useRef<THREE.Mesh>(null);
  const flashingIn = useRef(false);

  useEffect(() => {
    const tick = () => {
      flashingIn.current = true;
      setTimeout(() => {
        flashingIn.current = false;
        setSlide((s) => (s + 1) % 6);
      }, 80);
    };
    const id = setInterval(tick, 6000);
    return () => clearInterval(id);
  }, []);

  useFrame((_, dt) => {
    if (lensRef.current) {
      const mat = lensRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = flashingIn.current
        ? Math.min(3.5, mat.emissiveIntensity + dt * 20)
        : Math.max(1.2, mat.emissiveIntensity - dt * 6);
    }
  });

  return (
    <>
      {/* ── Projector, hung from the ceiling on a gold rod ───────── */}
      <group position={PROJ} rotation={[0, PROJ_YAW, 0]}>
        <mesh position={[0, (CEIL - PROJ[1]) / 2 + 0.05, 0]}>
          <cylinderGeometry args={[0.012, 0.012, CEIL - PROJ[1] - 0.1, 8]} />
          <meshStandardMaterial color="#b89248" metalness={0.85} roughness={0.3} />
        </mesh>
        <mesh position={[0, CEIL - PROJ[1] - 0.01, 0]}>
          <cylinderGeometry args={[0.07, 0.07, 0.02, 20]} />
          <meshStandardMaterial color="#b89248" metalness={0.85} roughness={0.3} />
        </mesh>
        <group rotation={[0, 0, PROJ_PITCH]}>
        <mesh>
          <boxGeometry args={[0.36, 0.2, 0.24]} />
          <meshStandardMaterial color="#1f1710" metalness={0.35} roughness={0.5} />
        </mesh>
        {/* gold trim band around the body */}
        <mesh>
          <boxGeometry args={[0.362, 0.018, 0.242]} />
          <meshStandardMaterial color="#b89248" metalness={0.85} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.1, 0]}>
          <boxGeometry args={[0.36, 0.007, 0.24]} />
          <meshStandardMaterial color="#1e1e32" metalness={0.6} roughness={0.4} />
        </mesh>
        {[-0.06, 0.0, 0.06].map((oz, i) => (
          <mesh key={i} position={[0.04, 0.098, oz]}>
            <boxGeometry args={[0.1, 0.004, 0.009]} />
            <meshStandardMaterial color="#2a2a45" />
          </mesh>
        ))}
        <mesh position={[-0.13, 0.05, 0.1]}>
          <sphereGeometry args={[0.011, 8, 8]} />
          <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={2.5} />
        </mesh>
        <mesh position={[0.2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.066, 0.015, 12, 24]} />
          <meshStandardMaterial color="#2a2a40" metalness={0.85} roughness={0.15} />
        </mesh>
        <mesh position={[0.205, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.074, 0.007, 8, 24]} />
          <meshStandardMaterial color="#1a1a2e" metalness={0.9} roughness={0.1} />
        </mesh>
        <mesh ref={lensRef} position={[0.222, 0, 0]}>
          <sphereGeometry args={[0.054, 20, 20]} />
          <meshStandardMaterial color="#c0a8ff" emissive="#7a45e8" emissiveIntensity={1.2} metalness={0.95} roughness={0.05} transparent opacity={0.9} />
        </mesh>
        <mesh position={[0.225, 0.01, -0.01]}>
          <sphereGeometry args={[0.016, 8, 8]} />
          <meshStandardMaterial color="white" emissive="white" emissiveIntensity={2} transparent opacity={0.75} />
        </mesh>
        </group>
      </group>

      {/* ── Beam ────────────────────────────────────────────────── */}
      <group position={BEAM_MID} quaternion={BEAM_QUAT}>
        <mesh>
          <cylinderGeometry args={[SW / 2 + 0.12, 0.06, BEAM_LEN, 16, 1, true]} />
          <meshBasicMaterial color="#9070e0" transparent opacity={0.032} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[SW / 3, 0.025, BEAM_LEN, 12, 1, true]} />
          <meshBasicMaterial color="#b090ff" transparent opacity={0.055} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      </group>


      <SpotLightWithTarget position={LENS} targetPosition={SCREEN_CENTER} intensity={10} angle={0.46} penumbra={0.45} distance={6} castShadow={false} />

      {/* ── Metallic plaque above the screen ───────────────────── */}
      <group position={[SCREEN_CENTER[0], SCREEN_CENTER[1] + SH / 2 + 0.11, SCREEN_CENTER[2] + 0.003]}>
        <mesh>
          <boxGeometry args={[0.72, 0.072, 0.014]} />
          <meshStandardMaterial color="#c9a84c" metalness={0.92} roughness={0.12} />
        </mesh>
        <Text position={[0, 0, 0.008]} fontSize={0.032} color="#fff8e0" letterSpacing={0.38} anchorX="center" anchorY="middle">
          CLIENT REVIEWS
        </Text>
      </group>

      {/* ── Wall screen ─────────────────────────────────────────── */}
      <group position={SCREEN_CENTER} rotation={[0, 0, 0]}>
        {/* Gold frame */}
        <mesh position={[0, 0, -0.018]}>
          <boxGeometry args={[SW + 0.08, SH + 0.08, 0.018]} />
          <meshStandardMaterial color="#c9a84c" metalness={0.82} roughness={0.18} />
        </mesh>
        {/* Screen surface */}
        <mesh>
          <planeGeometry args={[SW, SH]} />
          <meshStandardMaterial color="#05061a" emissive="#0c0d2c" emissiveIntensity={0.55} />
        </mesh>
        <PooledPointLight position={[0, 0, 0.4]} intensity={1.4} distance={3} color="#a090dd" />

        {/* ── Slide 0: Title ───────────────────────────────────── */}
        <group visible={slide === 0}>
          <Text position={[0, 0.24, 0.005]} fontSize={0.042} color="#b49aff" letterSpacing={0.5} textAlign="center" anchorX="center" anchorY="middle">
            CLIENT TESTIMONIALS
          </Text>
          <mesh position={[0, 0.1, 0.004]}>
            <planeGeometry args={[SW - 0.4, 0.002]} />
            <meshBasicMaterial color="#5a4acc" transparent opacity={0.6} />
          </mesh>
          <Text position={[0, -0.06, 0.005]} fontSize={0.11} color="#dde0ff" letterSpacing={0.18} textAlign="center" anchorX="center" anchorY="middle">
            What Clients Say
          </Text>
          <Text position={[0, -0.34, 0.005]} fontSize={0.036} color="#4a4a72" letterSpacing={0.32} textAlign="center" anchorX="center" anchorY="middle">
            VERIFIED CLIENT REVIEWS
          </Text>
        </group>

        {/* ── Slide 1: Maria ───────────────────────────────────── */}
        <group visible={slide === 1}>
          <Text position={[-SW / 2 + 0.14, SH / 2 - 0.1, 0.005]} fontSize={0.048} color="#7a5acc" letterSpacing={0.35} anchorX="left" anchorY="middle">
            01 / MARIA
          </Text>
          <Text position={[0, 0.08, 0.005]} fontSize={0.065} color="#dae1f8" maxWidth={SW - 0.18} textAlign="left" anchorX="center" anchorY="middle" lineHeight={1.55}>
            {`"Returning client for years! Byron achieved everything I was looking for in website design and I'm very pleased. He goes above and beyond, is very engaging when asking questions, and presents multiple designs. Highly recommend for any design, logo, or website project!"`}
          </Text>
          <mesh position={[0, -(SH / 2 - 0.24), 0.004]}>
            <planeGeometry args={[SW - 0.2, 0.002]} />
            <meshBasicMaterial color="#5a4acc" transparent opacity={0.5} />
          </mesh>
          <Text position={[0, -(SH / 2 - 0.1), 0.005]} fontSize={0.068} color="#c8c2ff" anchorX="center" anchorY="middle">
            Maria  ·  Owner, Lush Brows
          </Text>
        </group>

        {/* ── Slide 2: JonnyBeeTV ──────────────────────────────── */}
        <group visible={slide === 2}>
          <Text position={[-SW / 2 + 0.14, SH / 2 - 0.1, 0.005]} fontSize={0.048} color="#7a5acc" letterSpacing={0.35} anchorX="left" anchorY="middle">
            02 / JONNYBEETV
          </Text>
          <Text position={[0, 0.08, 0.005]} fontSize={0.065} color="#dae1f8" maxWidth={SW - 0.18} textAlign="left" anchorX="center" anchorY="middle" lineHeight={1.55}>
            {`"Byron helped tremendously with logos and graphic designs for JonnyBeeTV. He creatively put together my first logo and improved my latest. Very helpful with ideas and advice on planning to advance the platform. Highly recommend his work!"`}
          </Text>
          <mesh position={[0, -(SH / 2 - 0.24), 0.004]}>
            <planeGeometry args={[SW - 0.2, 0.002]} />
            <meshBasicMaterial color="#5a4acc" transparent opacity={0.5} />
          </mesh>
          <Text position={[0, -(SH / 2 - 0.1), 0.005]} fontSize={0.068} color="#c8c2ff" anchorX="center" anchorY="middle">
            JonnyBeeTV  ·  Media Platform
          </Text>
        </group>

        {/* ── Slide 3: Gigi / Ladi Luck ────────────────────────── */}
        <group visible={slide === 3}>
          <Text position={[-SW / 2 + 0.14, SH / 2 - 0.1, 0.005]} fontSize={0.048} color="#7a5acc" letterSpacing={0.35} anchorX="left" anchorY="middle">
            03 / GIGI
          </Text>
          <Text position={[0, 0.08, 0.005]} fontSize={0.065} color="#dae1f8" maxWidth={SW - 0.18} textAlign="left" anchorX="center" anchorY="middle" lineHeight={1.55}>
            {`"I had a great experience working with Byron! He was professional and really took the time to understand exactly what I was looking for. I would definitely recommend him to anyone looking for high-quality service. The final design was exactly what I pictured."`}
          </Text>
          <mesh position={[0, -(SH / 2 - 0.24), 0.004]}>
            <planeGeometry args={[SW - 0.2, 0.002]} />
            <meshBasicMaterial color="#5a4acc" transparent opacity={0.5} />
          </mesh>
          <Text position={[0, -(SH / 2 - 0.1), 0.005]} fontSize={0.068} color="#c8c2ff" anchorX="center" anchorY="middle">
            Gigi  ·  Ladi Luck Pet Apparel & Grooming
          </Text>
        </group>

        {/* ── Slide 4: SilkE dot / Vision Minds Entertainment ─────── */}
        <group visible={slide === 4}>
          <Text position={[-SW / 2 + 0.14, SH / 2 - 0.1, 0.005]} fontSize={0.048} color="#7a5acc" letterSpacing={0.35} anchorX="left" anchorY="middle">
            04 / SILKE DOT
          </Text>
          <Text position={[0, 0.08, 0.005]} fontSize={0.065} color="#dae1f8" maxWidth={SW - 0.18} textAlign="left" anchorX="center" anchorY="middle" lineHeight={1.55}>
            {`"Byron of Bottor Technologies has been excellent across multiple projects — consistent and reliable running our Demo Dat Discography event, and prompt, clear, and precise building my website. Professionalism, quality, and innovation throughout. Highly recommend for tech, hip-hop, and community development!"`}
          </Text>
          <mesh position={[0, -(SH / 2 - 0.24), 0.004]}>
            <planeGeometry args={[SW - 0.2, 0.002]} />
            <meshBasicMaterial color="#5a4acc" transparent opacity={0.5} />
          </mesh>
          <Text position={[0, -(SH / 2 - 0.1), 0.005]} fontSize={0.068} color="#c8c2ff" anchorX="center" anchorY="middle">
            SilkE dot  ·  CEO, Vision Minds Entertainment
          </Text>
        </group>

        {/* ── Slide 5: Cory Wiggins / 5 Star Craftsmanship ─────── */}
        <group visible={slide === 5}>
          <Text position={[-SW / 2 + 0.14, SH / 2 - 0.1, 0.005]} fontSize={0.048} color="#7a5acc" letterSpacing={0.35} anchorX="left" anchorY="middle">
            05 / CORY WIGGINS
          </Text>
          <Text position={[0, 0.08, 0.005]} fontSize={0.07} color="#dae1f8" maxWidth={SW - 0.18} textAlign="left" anchorX="center" anchorY="middle" lineHeight={1.55}>
            {`"Byron is such a kind gentleman. He got my website running without bugs at a very affordable rate. I will be back for another website for my other companies."`}
          </Text>
          <mesh position={[0, -(SH / 2 - 0.24), 0.004]}>
            <planeGeometry args={[SW - 0.2, 0.002]} />
            <meshBasicMaterial color="#5a4acc" transparent opacity={0.5} />
          </mesh>
          <Text position={[0, -(SH / 2 - 0.1), 0.005]} fontSize={0.068} color="#c8c2ff" anchorX="center" anchorY="middle">
            Cory Wiggins  ·  5 Star Craftsmanship
          </Text>
        </group>

        {/* Slide dot indicators */}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} position={[(i - 2.5) * 0.09, -(SH / 2 + 0.065), 0.004]}>
            <circleGeometry args={[0.013, 12]} />
            <meshBasicMaterial color={slide === i ? "#c8c2ff" : "#2e2e50"} transparent opacity={slide === i ? 0.9 : 0.5} />
          </mesh>
        ))}
      </group>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  VAULT PULSE — ambient breathing light in the Tech Vault hub        */
/* ------------------------------------------------------------------ */

function VaultPulse() {
  const lightRef = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (lightRef.current) {
      lightRef.current.intensity = 1.8 + Math.sin(clock.getElapsedTime() * 0.7) * 0.9;
    }
  });
  return <pointLight ref={lightRef} position={[4, 2.2, -5]} color="#6040ff" intensity={1.8} distance={9} />;
}

/* ------------------------------------------------------------------ */
/*  PLACEHOLDER FRAMES — top wall x=1.5..5, awaiting real artwork     */
/* ------------------------------------------------------------------ */

function PlaceholderFrame({
  position,
  rotation,
  width = 1.0,
  height = 0.78,
  label = "In Development",
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  width?: number;
  height?: number;
  label?: string;
}) {
  const pad = 0.048;
  return (
    <group position={position} rotation={rotation}>
      {/* Gold frame */}
      <mesh position={[0, 0, -0.014]}>
        <boxGeometry args={[width + pad * 2, height + pad * 2, 0.014]} />
        <meshStandardMaterial color="#c9a84c" metalness={0.82} roughness={0.2} />
      </mesh>
      {/* Dark canvas */}
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color="#080810" />
      </mesh>
      {/* Subtle inner border */}
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[width - 0.04, height - 0.04]} />
        <meshBasicMaterial color="#0e0e18" transparent opacity={0.0} />
      </mesh>
      <Text
        position={[0, 0.06, 0.003]}
        fontSize={0.055}
        color="rgba(201,168,76,0.35)"
        letterSpacing={0.28}
        textAlign="center"
        anchorX="center"
        anchorY="middle"
      >
        COMING SOON
      </Text>
      <Text
        position={[0, -0.07, 0.003]}
        fontSize={0.038}
        color="rgba(160,160,190,0.22)"
        letterSpacing={0.12}
        textAlign="center"
        anchorX="center"
        anchorY="middle"
      >
        {label}
      </Text>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  GOAT STATUE                                                        */
/* ------------------------------------------------------------------ */

function GoatStatue({ position, onClick }: { position: [number, number, number]; onClick: () => void }) {
  const originalModel = useLoader(TDSLoader, "/images/r--goat.3ds");
  const marbleTex = useTexture("/images/gallery/floor.jpg");
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const model = useMemo(() => {
    const clone = originalModel.clone(true);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.material = new THREE.MeshStandardMaterial({
          color: "#c9a84c",
          metalness: 0.85,
          roughness: 0.2,
        });
      }
    });
    return clone;
  }, [originalModel]);

  const scale = useMemo(() => {
    const box = new THREE.Box3().setFromObject(originalModel);
    const size = new THREE.Vector3();
    box.getSize(size);
    const bodyLength = Math.max(size.x, size.z);
    return 0.55 / bodyLength;
  }, [originalModel]);

  return (
    <group position={position}>
      <SpotLightWithTarget position={[0, 3.4, 0]} targetPosition={[position[0], 0.8, position[2]]} intensity={45} angle={0.5} penumbra={0.45} distance={10} castShadow />
      <PooledPointLight position={[0.3, 2.2, 0.6]} intensity={2.5} distance={4} color="#ffe0a0" />
      <PooledPointLight position={[-0.3, 1.5, -0.4]} intensity={1} distance={3} color="#ffd88a" />

      <mesh position={[0, 0.01, 0]} receiveShadow><boxGeometry args={[1.4, 0.02, 1.0]} /><meshStandardMaterial map={marbleTex} color="#908478" metalness={0.35} roughness={0.6} /></mesh>
      <mesh position={[0, 0.25, 0]} receiveShadow><boxGeometry args={[1.25, 0.5, 0.85]} /><meshStandardMaterial map={marbleTex} color="#908478" metalness={0.35} roughness={0.6} /></mesh>
      <mesh position={[0, 0.51, 0]}><boxGeometry args={[1.32, 0.02, 0.92]} /><meshStandardMaterial map={marbleTex} color="#a09488" metalness={0.4} roughness={0.5} /></mesh>

      <group ref={groupRef} position={[0, 0.75, 0]}>
        <primitive object={model} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} scale={hovered ? scale * 1.02 : scale} />
        <mesh position={[0, 0, 0]} onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setHovered(false); document.body.style.cursor = "default"; }} onClick={(e) => { e.stopPropagation(); onClick(); }}>
          <boxGeometry args={[0.8, 0.8, 0.8]} /><meshBasicMaterial transparent opacity={0.001} depthWrite={false} />
        </mesh>
      </group>

      {/* Hover glow */}
      {hovered && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.007, 0]}>
          <circleGeometry args={[0.7, 32]} />
          <meshBasicMaterial color="#c9a84c" transparent opacity={0.25} />
        </mesh>
      )}

      {/* Hover label */}
      {hovered && (
        <Html position={[0, 1.8, 0]} center style={{ pointerEvents: "none" }}>
          <div style={{
            background: "rgba(12,10,8,0.9)",
            border: "1px solid rgba(201,168,76,0.4)",
            borderRadius: "6px",
            padding: "6px 12px",
            textAlign: "center",
            whiteSpace: "nowrap",
          }}>
            <div style={{ color: "#c9a84c", fontSize: "11px", fontWeight: 600, letterSpacing: "0.05em" }}>
              The Standard
            </div>
            <div style={{ color: "rgba(255,255,255,0.5)", fontSize: "9px", marginTop: "2px" }}>
              Gallery Centerpiece
            </div>
          </div>
        </Html>
      )}

      <mesh position={[0, 0.5, 0]} onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setHovered(false); document.body.style.cursor = "default"; }} onClick={(e) => { e.stopPropagation(); onClick(); }}>
        <boxGeometry args={[0.9, 1.2, 0.9]} /><meshBasicMaterial transparent opacity={0.001} depthWrite={false} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow><circleGeometry args={[0.8, 32]} /><meshStandardMaterial color="#000000" transparent opacity={0.35} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}><circleGeometry args={[0.5, 32]} /><meshBasicMaterial color="#c9a84c" transparent opacity={0.06} /></mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  HELPERS                                                            */
/* ------------------------------------------------------------------ */

const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3c = new THREE.Vector3();

/** Puts the scripted-move proxy on the character's floor position
 *  (outside the component: it mutates the proxy every frame). */
function syncProxyToCharacter(proxy: THREE.Object3D, character: { position: THREE.Vector3 }) {
  proxy.position.x = character.position.x;
  proxy.position.z = character.position.z;
}
// Temp scratch for look-at → yaw/pitch math used by the music-room remote.
const _lookMat = new THREE.Matrix4();
const _lookQuat = new THREE.Quaternion();
const _lookEuler = new THREE.Euler(0, 0, 0, "YXZ");
const _upVec = new THREE.Vector3(0, 1, 0);

function lerpStops(a: GalleryStop, b: GalleryStop, t: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
  _v3a.set(...a.pos); _v3b.set(...b.pos); outPos.lerpVectors(_v3a, _v3b, t);
  _v3a.set(...a.lookAt); _v3b.set(...b.lookAt); outLook.lerpVectors(_v3a, _v3b, t);
}

function getCamera(progress: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
  const clamped = Math.max(0, Math.min(LAST, progress));
  const i = Math.floor(clamped);
  const frac = clamped - i;
  if (i >= LAST) { outPos.set(...STOPS[LAST].pos); outLook.set(...STOPS[LAST].lookAt); return; }
  lerpStops(STOPS[i], STOPS[i + 1], frac, outPos, outLook);
}

function getLabel(progress: number): string {
  if (progress >= LAST - 0.6) return STOPS[LAST].label;
  const i = Math.round(Math.max(0, Math.min(LAST, progress)));
  return STOPS[i].label;
}

/** Eased interpolation — cubic ease in-out */
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/* ------------------------------------------------------------------ */
/*  COMPONENT                                                          */
/* ------------------------------------------------------------------ */

interface GalleryRoomProps {
  onSelectProject: (p: Project) => void;
  modalOpen: boolean;
  targetProgress: number;
  targetRef: { current: number };
  autoTour: boolean;
  cameraDisabled?: boolean;
  /** Live "a STOPS-axis snap is in flight" flag, read every frame. A ref
   *  (not a prop value) so the camera sees changes immediately instead of
   *  waiting for GalleryScene to happen to re-render. */
  snappingRef?: RefObject<boolean>;
  onSnapDone?: () => void;
  onProgressChange: (p: number) => void;
  onLabelChange: (label: string) => void;
  onOpenPanel?: (panel: string) => void;
  onRestartLoop?: () => void;
  onPortalEnter?: () => void;
  portalActive?: boolean;
  portalOverride?: { pos: [number, number, number]; lookAt: [number, number, number] } | null;
  /** Direct A→B camera lerp that bypasses STOPS-axis interpolation. Used for
   * vault-to-vault jumps so the camera doesn't swing through intermediate
   * gallery stops. Target idx is used to sync smoothProgress when the lerp
   * finishes, so the STOPS path resumes cleanly at the new stop. */
  directSnap?: { pos: [number, number, number]; lookAt: [number, number, number]; targetIdx: number } | null;
  /** Same move, updated synchronously by the caller — read every frame so a
   *  new move applies before React re-renders (see GalleryScene). */
  directSnapRef?: React.RefObject<{ pos: [number, number, number]; lookAt: [number, number, number]; targetIdx: number } | null>;
  onDirectSnapDone?: () => void;
  onPortalProximityChange?: (ready: boolean) => void;
  freeLook?: boolean;
  /** World point the free-look camera should smoothly rotate to face. Used by
   *  the music-room remote to steer between pieces. Null = free-drag only. */
  musicRoomTargetLookAt?: [number, number, number] | null;
  /** Power state forwarded to MusicRoom. */
  musicRoomPower?: boolean;
  /** Currently selected piece index forwarded to MusicRoom. */
  musicRoomPieceIdx?: number;
  /** Hidden-letter placements for the Founder's Study scavenger hunt. */
  hiddenLetters?: ReadonlyArray<{
    char: string;
    position: [number, number, number];
    rotation?: [number, number, number];
    size?: number;
  }>;
  /** Characters the user has already collected (hides those letters in 3D). */
  foundLetters?: ReadonlyArray<string>;
  /** Fires when a hidden letter is clicked/tapped. */
  onLetterCollect?: (char: string) => void;
  /** Fires when the user taps the left-side.png (Founder's Study) painting. */
  onStudyPortalClick?: () => void;
  /** Fires when the Founder's Study desk chair is tapped. */
  onStudyChairClick?: () => void;
  /** Which hidden portal is currently active (drives which room to mount). */
  activePortal?: "music" | "study" | "tribute" | null;
  /** Fires when the in-study HIRE ME sign is clicked. */
  onHireMe?: () => void;
  /** Currently selected study piece idx (drives lerp reactivation). */
  studyPieceIdx?: number;
  /** Index of the currently-highlighted book on the shelf (-1 = none). */
  studyHighlightedBookIdx?: number;
  /** Fires when the floating tribute lantern hidden in the gallery is tapped. */
  onTributePortalClick?: () => void;
  /** Fires when the wooden bench inside the tribute room is clicked. Parent
   *  toggles between standing-entry and seated camera views. */
  onTributeBenchClick?: () => void;
  /** Fires when a bench or theater seat is tapped: sit Coach B on it
   *  (index into BENCHES or THEATER_SEATS, src/lib/seats.ts). */
  onSit?: (kind: "bench" | "theater", index: number) => void;
  /** Fires when the AI Predictions book on its lectern is clicked. */
  onOpenPredictionBook?: () => void;
  /** "balanced" swaps the reflective floor's real-time planar reflection
   *  (a full second scene render pass every frame — very expensive on
   *  integrated GPUs) for a plain material. */
  quality?: "high" | "balanced";
  /** When set (and cameraDisabled is false), all of this component's camera
   *  writes (STOPS lerp, portal override, direct snap) target this proxy
   *  object instead of the real render camera — used so the third-person
   *  character can be driven by the exact same tour/portal choreography. */
  navTarget?: THREE.Object3D | null;
  /** Live character position/yaw — used for the portal-proximity check below
   *  when cameraDisabled is true (freely walking). The real camera trails
   *  the character by a couple meters in that mode (ThirdPersonCamera's
   *  boom offset), so checking camera.position against the portal painting
   *  requires standing almost inside the wall before it registers as
   *  "close enough." Checking the character's own position instead measures
   *  what the user actually sees themselves standing next to. */
  characterStateRef?: RefObject<CharacterOutState>;
}

export default function GalleryRoom({
  onSelectProject,
  modalOpen,
  targetProgress,
  targetRef,
  autoTour,
  onProgressChange,
  onLabelChange,
  onOpenPanel,
  cameraDisabled = false,
  snappingRef,
  onSnapDone,
  onRestartLoop,
  onPortalEnter,
  portalActive = false,
  portalOverride = null,
  directSnap: directSnapProp = null,
  directSnapRef,
  onDirectSnapDone,
  onPortalProximityChange,
  freeLook = false,
  musicRoomTargetLookAt = null,
  musicRoomPower = false,
  musicRoomPieceIdx = 3,
  hiddenLetters = [],
  foundLetters = [],
  onLetterCollect,
  onStudyPortalClick,
  onStudyChairClick,
  activePortal = null,
  onHireMe,
  studyPieceIdx = 0,
  studyHighlightedBookIdx = -1,
  onTributePortalClick,
  onTributeBenchClick,
  onOpenPredictionBook,
  onSit,
  navTarget = null,
  characterStateRef,
}: GalleryRoomProps) {
  const { camera: renderCamera } = useThree();
  const camera = navTarget ?? renderCamera;

  const smoothProgress = useRef(0);
  const camPos = useRef(new THREE.Vector3(0, 1.7, 0.5));
  const camLook = useRef(new THREE.Vector3(-1.6, 1.7, -1));
  const tempPos = useRef(new THREE.Vector3());
  const [focusedLabel, setFocusedLabel] = useState("");
  const smoothLook = useRef(0);
  // Visibility state for the floating "Press E" hint that lives in 3D
  // beside the portal painting. Mirrors the proximity ref below — kept
  // as React state because <Html> only mounts on a true → false flip.
  const [portalHintVisible, setPortalHintVisible] = useState(false);

  // Distance-aware map-snap state — rate is computed once per snap so the
  // duration scales with how far the click jumps.
  const wasSnapping = useRef(false);
  const snapPosRate = useRef(8);
  const snapLookRate = useRef(10);

  // Portal override — smooth lerp state (initialized from live camera on first use)
  const overrideSmoothPos = useRef(new THREE.Vector3());
  const overrideSmoothLook = useRef(new THREE.Vector3());
  const overrideInitialized = useRef(false);
  const overrideTargetPos = useRef(new THREE.Vector3());
  const overrideTargetLook = useRef(new THREE.Vector3());

  // Direct-snap override — one-shot A→B lerp seeded from live camera, released
  // when the camera reaches the target.
  const directSmoothPos = useRef(new THREE.Vector3());
  const directSmoothLook = useRef(new THREE.Vector3());
  const directInitialized = useRef(false);
  // Walkable route for the current directSnap (see navPath.ts): polyline
  // from where the move started, cumulative lengths, distance walked so far.
  const pathFor = useRef<typeof directSnapProp>(null);
  const pathPts = useRef<XZ[]>([]);
  const pathCum = useRef<number[]>([]);
  const pathDist = useRef(0);
  const pathStartY = useRef(0);
  const pathReplanAt = useRef(0); // earliest time to re-route around the guard
  // Tracks which directSnap object instance onDirectSnapDone has already
  // fired for. GalleryScene's setDirectSnap is a React state update, so a
  // new target isn't visible to this closure until the next render commits
  // — but this useFrame loop keeps running every rAF tick in the meantime.
  // Once "arrived" at the old target, directInitialized resets and the very
  // next tick re-seeds the lerp from the (already-there) camera position
  // toward the SAME stale directSnap.pos, which reads as "arrived" again
  // instantly — firing the callback repeatedly for one real arrival. For a
  // caller that advances a queue synchronously on each call (as
  // handleDirectSnapDone's waypoint chain does), that drains multiple
  // waypoints in a single burst before React ever paints an intermediate
  // frame. Firing at most once per distinct directSnap object closes that.
  const directSnapFiredFor = useRef<typeof directSnapProp>(null);

  // Portal proximity — computed each frame, reported up when it crosses the threshold
  const portalPaintingVec = useRef(new THREE.Vector3(...PORTAL_PAINTING_POS));
  const portalReadyState = useRef(false);

  // Mobile detection — used only to tweak the Services stop framing so all 4
  // pedestals fit on narrow viewports. Desktop behavior is untouched.
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const servicesIdx = useMemo(
    () => STOPS.findIndex((s) => s.label === "Services"),
    []
  );

  // Free-look (music room) — yaw/pitch driven by mouse drag
  const yawRef = useRef(Math.PI); // Math.PI = facing +z by default (music-room start orientation)
  const pitchRef = useRef(0);
  const freeLookSeeded = useRef(false);
  const freeLookEuler = useRef(new THREE.Euler(0, 0, 0, "YXZ"));

  // Music-room remote: true while we should be lerping yaw/pitch toward
  // musicRoomTargetLookAt. Reset to true whenever the user clicks a new
  // piece (pieceIdx changes), turned off the moment the user starts a
  // manual drag so their input isn't fighting the lerp.
  const remoteLerpActive = useRef(false);
  const draggingRef = useRef(false);
  useEffect(() => {
    remoteLerpActive.current = true;
  }, [musicRoomPieceIdx, studyPieceIdx]);

  const wallTex = useTexture("/images/gallery/wall.jpg");
  const floorTex = useTexture("/images/gallery/floor.jpg");
  const ceilingTex = useTexture("/images/gallery/ceiling.jpg");

  useMemo(() => {
    [wallTex, ceilingTex, floorTex].forEach((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
    wallTex.repeat.set(2, 1); ceilingTex.repeat.set(3, 1); floorTex.repeat.set(4, 2);
  }, [wallTex, ceilingTex, floorTex]);

  // Free-look drag — active only inside the music room. Horizontal drag → yaw, vertical → pitch.
  useEffect(() => {
    if (!freeLook) {
      freeLookSeeded.current = false;
      document.body.style.cursor = "default";
      return;
    }
    document.body.style.cursor = "grab";
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const SENS = 0.0035;
    const MAX_PITCH = Math.PI / 2 - 0.15;

    const onDown = (e: PointerEvent) => {
      // Ignore drags that originate on iframes/links inside the media board
      const target = e.target as HTMLElement;
      if (target.closest("iframe") || target.closest("a")) return;
      dragging = true;
      draggingRef.current = true;
      // Manual drag takes over — stop lerping toward the remote's target
      // until the user picks a new piece.
      remoteLerpActive.current = false;
      lastX = e.clientX;
      lastY = e.clientY;
      document.body.style.cursor = "grabbing";
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      yawRef.current -= dx * SENS;
      pitchRef.current = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitchRef.current - dy * SENS));
    };
    const onUp = () => {
      dragging = false;
      draggingRef.current = false;
      document.body.style.cursor = "grab";
    };

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.body.style.cursor = "default";
    };
  }, [freeLook]);

  useFrame(({ clock }, delta) => {
    const directSnap = directSnapRef ? directSnapRef.current : directSnapProp;
    const snapping = snappingRef?.current ?? false;
    // Portal proximity + "Press E" hint — evaluated every frame regardless of
    // cameraDisabled. While freely walking (the default mode now that the
    // character replaced the free-roam camera), cameraDisabled is true and
    // everything below this block is skipped — that used to silently skip
    // this check too, so 'E' near a portal painting did nothing and the
    // hint never appeared while walking (it only worked mid-scripted-jump).
    // The real camera trails the character by ~2.8m in that mode (see
    // ThirdPersonCamera's BACK_DISTANCE), so even a proximity check that DID
    // run against camera.position would need the character almost inside
    // the wall to register — using the character's own live position (via
    // characterStateRef) instead measures what the user actually sees
    // themselves standing next to. Horizontal-only (x/z) so the painting's
    // wall-mounted height doesn't add irrelevant distance.
    {
      const posSource =
        cameraDisabled && characterStateRef?.current
          ? characterStateRef.current.position
          : camera.position;
      const dx = posSource.x - portalPaintingVec.current.x;
      const dz = posSource.z - portalPaintingVec.current.z;
      const ready = Math.sqrt(dx * dx + dz * dz) < 3.5 && !portalActive;
      if (ready !== portalReadyState.current) {
        portalReadyState.current = ready;
        onPortalProximityChange?.(ready);
        setPortalHintVisible(ready);
      }
    }

    if (cameraDisabled) {
      // Free walking: keep the scripted-move proxy on the character, so the
      // next tour step / map jump plans its walkable route from where the
      // character actually is — not from the last stop it visited (which
      // made the character cut a straight line back to it first).
      if (navTarget && characterStateRef?.current) syncProxyToCharacter(navTarget, characterStateRef.current);
      return;
    }

    const dt = Math.min(delta, 0.1); // clamp for tab-refocus safety

    // --- Portal override path: direct lerp, bypasses STOPS ---
    if (portalOverride) {
      if (!overrideInitialized.current) {
        overrideInitialized.current = true;
        overrideSmoothPos.current.copy(camera.position);
        // Seed look from current lookAt proxy
        camera.getWorldDirection(_v3a);
        overrideSmoothLook.current.copy(camera.position).add(_v3a.multiplyScalar(2));
      }
      overrideTargetPos.current.set(...portalOverride.pos);
      overrideTargetLook.current.set(...portalOverride.lookAt);
      const rate = 2.0;
      const k = 1 - Math.exp(-rate * dt);
      overrideSmoothPos.current.lerp(overrideTargetPos.current, k);
      camera.position.copy(overrideSmoothPos.current);

      if (freeLook) {
        // Seed yaw/pitch from the entry lookAt on the first inside frame. Use
        // camera.lookAt → extract YXZ euler so the math always matches three's
        // own convention (custom atan2 formulas are easy to get wrong).
        if (!freeLookSeeded.current) {
          freeLookSeeded.current = true;
          camera.lookAt(overrideTargetLook.current);
          freeLookEuler.current.setFromQuaternion(camera.quaternion, "YXZ");
          yawRef.current = freeLookEuler.current.y;
          pitchRef.current = freeLookEuler.current.x;
        }

        // Music-room remote: lerp toward the selected piece's look-at while
        // the user isn't actively dragging and hasn't dragged since the last
        // arrow click.
        if (
          musicRoomTargetLookAt &&
          remoteLerpActive.current &&
          !draggingRef.current
        ) {
          _v3a.set(...musicRoomTargetLookAt);
          _lookMat.lookAt(camera.position, _v3a, _upVec);
          _lookQuat.setFromRotationMatrix(_lookMat);
          _lookEuler.setFromQuaternion(_lookQuat, "YXZ");
          const targetYaw = _lookEuler.y;
          const targetPitch = _lookEuler.x;
          // Shortest-path yaw delta so the camera never spins the long way.
          let dYaw = targetYaw - yawRef.current;
          while (dYaw > Math.PI) dYaw -= 2 * Math.PI;
          while (dYaw < -Math.PI) dYaw += 2 * Math.PI;
          const rate = 5;
          const k = 1 - Math.exp(-rate * dt);
          yawRef.current += dYaw * k;
          pitchRef.current += (targetPitch - pitchRef.current) * k;
        }

        freeLookEuler.current.set(pitchRef.current, yawRef.current, 0, "YXZ");
        camera.quaternion.setFromEuler(freeLookEuler.current);
      } else {
        // Cinematic entry / exit — classic lookAt lerp
        overrideSmoothLook.current.lerp(overrideTargetLook.current, k * 1.2);
        camera.lookAt(overrideSmoothLook.current);
      }
      // Keep smoothProgress frozen at wherever the user was — so on exit, STOPS resumes cleanly.
      onLabelChange("");
      return;
    }
    overrideInitialized.current = false;

    // --- Direct-snap override: one-shot direct A→B lerp (vault-to-vault jumps)
    if (directSnap) {
      if (!directInitialized.current) {
        directInitialized.current = true;
        directSmoothPos.current.copy(camera.position);
        camera.getWorldDirection(_v3a);
        directSmoothLook.current.copy(camera.position).add(_v3a.multiplyScalar(2));
      }
      _v3a.set(...directSnap.pos);
      _v3b.set(...directSnap.lookAt);
      // Mobile framing adjustment for Services — pull camera back + up so
      // all 4 pedestals fit the narrow viewport (lookAt stays the same).
      if (isMobile && directSnap.targetIdx === servicesIdx) {
        _v3a.x -= 1.5;
        _v3a.y += 0.4;
      }
      // Same entry-chamber wall clearance as the main STOPS-lerp path below —
      // map jumps of more than 1 stop take this direct A→B path instead, so
      // without this the character lands right up against the front wall
      // whenever the destination is the entrance stop, regardless of which
      // path got it there. Matches characterSpawn's exact z (GalleryScene.tsx)
      // so every route to this stop lands at the same, already-confirmed-good
      // position instead of each path independently approximating "far enough."
      if (navTarget && Math.abs(_v3a.x) < 1 && _v3a.z > ENTRANCE_SAFE_Z && _v3a.z < ENTRANCE_CLAMP_MAX_Z) {
        _v3a.z = ENTRANCE_SAFE_Z;
      }
      // Walk a route around every wall and object instead of a straight
      // line (planned once per move, from wherever we are right now).
      // Re-planned mid-walk if the guard's patrol brings him into the way.
      const now = clock.elapsedTime;
      const here: XZ = [camera.position.x, camera.position.z];
      const nextCorner = pathCum.current.findIndex((d) => d > pathDist.current);
      const guardInWay = now >= pathReplanAt.current && nextCorner > 0 && guardOnRoute(here, pathPts.current.slice(nextCorner));
      if (pathFor.current !== directSnap || guardInWay) {
        pathFor.current = directSnap;
        pathReplanAt.current = now + 0.5;
        const pts: XZ[] = [here, ...findPath(here, [_v3a.x, _v3a.z], guardToAvoid())];
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        pathPts.current = pts;
        pathCum.current = cum;
        pathDist.current = 0;
        pathStartY.current = camera.position.y;
      }
      const cum = pathCum.current;
      const total = cum[cum.length - 1];
      if (pathDist.current < total - 1e-3) {
        const remaining = total - pathDist.current;
        const ease = Math.min(1, 0.3 + pathDist.current / PATH_EASE_IN) * Math.min(1, 0.15 + remaining / PATH_EASE_OUT);
        const walkedBefore = pathDist.current;
        pathDist.current = Math.min(total, pathDist.current + PATH_SPEED * ease * dt);
        const at = (d: number, out: THREE.Vector3) => {
          const pts = pathPts.current;
          let i = 1;
          while (i < cum.length - 1 && cum[i] < d) i++;
          const seg = cum[i] - cum[i - 1] || 1;
          const t = Math.min(1, Math.max(0, (d - cum[i - 1]) / seg));
          return out.set(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, 0, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t);
        };
        const progress = total > 0 ? pathDist.current / total : 1;
        at(pathDist.current, _v3c);
        // Still too close to the guard to pass: wait for him.
        if (guardBlocks(here[0], here[1], _v3c.x, _v3c.z)) pathDist.current = walkedBefore;
        at(pathDist.current, camera.position);
        camera.position.y = pathStartY.current + (_v3a.y - pathStartY.current) * progress;
        // Look ahead along the route, turning to the stop's framing near the end.
        const ahead = at(Math.min(total, pathDist.current + 1.5), _v3c);
        ahead.y = camera.position.y;
        if (ahead.distanceToSquared(camera.position) < 1e-4) ahead.copy(_v3b);
        const blend = Math.min(1, Math.max(0, 1 - (total - pathDist.current) / PATH_LOOK_BLEND));
        ahead.lerp(_v3b, blend);
        directSmoothLook.current.lerp(ahead, 1 - Math.exp(-6 * dt));
        camera.lookAt(directSmoothLook.current);
        directSmoothPos.current.copy(camera.position);
        onProgressChange(Math.min(1, directSnap.targetIdx / TOUR_LAST));
        onLabelChange(STOPS[directSnap.targetIdx]?.label ?? "");
        return;
      }

      // The guard is passing over the stop itself: let him clear it first.
      if (guardBlocks(camera.position.x, camera.position.z, _v3a.x, _v3a.z)) return;

      // Route walked: settle onto the stop's exact position and framing.
      const rate = 4.5;
      const k = 1 - Math.exp(-rate * dt);
      directSmoothPos.current.lerp(_v3a, k);
      directSmoothLook.current.lerp(_v3b, k * 1.2);
      camera.position.copy(directSmoothPos.current);
      camera.lookAt(directSmoothLook.current);

      if (camera.position.distanceTo(_v3a) < 0.015) {
        // Sync STOPS-space to the landing idx so the main path resumes here
        // without a second jump.
        smoothProgress.current = directSnap.targetIdx;
        smoothLook.current = directSnap.targetIdx;
        directInitialized.current = false;
        if (directSnapFiredFor.current !== directSnap) {
          directSnapFiredFor.current = directSnap;
          onDirectSnapDone?.();
        }
      }
      onProgressChange(Math.min(1, directSnap.targetIdx / TOUR_LAST));
      onLabelChange(STOPS[directSnap.targetIdx]?.label ?? "");
      return;
    }
    directInitialized.current = false;

    const target = targetRef.current;

    // Loop reset detection
    if (smoothProgress.current - target > 2) {
      smoothProgress.current = target;
      smoothLook.current = target;
    }

    // Frame-rate independent exponential lerp
    const atStop = Math.abs(target - Math.round(target)) < 0.02;

    // Distance-aware snap rate — computed once when a snap starts and held
    // for the whole transition. Short jumps lerp quickly, long jumps take
    // proportionally more time so they read as smooth cinematic pans.
    if (snapping && !wasSnapping.current) {
      const d = Math.abs(target - smoothProgress.current);
      snapPosRate.current = Math.max(2.2, 7 - d * 0.5);
      snapLookRate.current = Math.max(3.0, 9 - d * 0.6);
      wasSnapping.current = true;
    } else if (!snapping) {
      wasSnapping.current = false;
    }

    const posRate = snapping ? snapPosRate.current : (atStop ? 8 : 25);
    const posLerp = 1 - Math.exp(-posRate * dt);
    smoothProgress.current += (target - smoothProgress.current) * posLerp;
    if (Math.abs(smoothProgress.current - target) < 0.005) {
      smoothProgress.current = target;
      if (snapping) onSnapDone?.();
    }

    // Look lerp — slightly faster than position for natural look-ahead
    const lookRate = snapping ? snapLookRate.current : (atStop ? 10 : 30);
    const lookLerp = 1 - Math.exp(-lookRate * dt);
    smoothLook.current += (target - smoothLook.current) * lookLerp;
    if (Math.abs(smoothLook.current - target) < 0.005) smoothLook.current = target;

    // Camera position
    getCamera(smoothProgress.current, camPos.current, camLook.current);

    // When driving the character proxy (not the real camera), pull the
    // target back from the entry chamber's back wall — STOPS[0] sits at
    // z=1.5, only 0.5 units from the wall (z=2), which is fine for the
    // first-person eye camera but embeds the 3rd-person boom (~1.4 units
    // behind the character) inside the wall, reading as a black screen.
    // Scoped tightly to the entrance doorway's x range so no other stop's
    // framing is affected. Matches GalleryScene's characterSpawn exactly, so
    // every route to this stop (initial spawn, this path, the direct-snap
    // path above) lands at the identical, already-confirmed-good position.
    if (navTarget && Math.abs(camPos.current.x) < 1 && camPos.current.z > ENTRANCE_SAFE_Z && camPos.current.z < ENTRANCE_CLAMP_MAX_Z) {
      camPos.current.z = ENTRANCE_SAFE_Z;
    }

    camera.position.copy(camPos.current);

    // Mobile framing adjustment for Services — blend a pull-back + rise as the
    // camera approaches the stop so all 4 pedestals fit on narrow viewports.
    // Desktop path is skipped entirely.
    if (isMobile && servicesIdx >= 0) {
      const d = Math.abs(smoothProgress.current - servicesIdx);
      if (d < 1) {
        const weight = 1 - d;
        camera.position.x -= 1.5 * weight;
        camera.position.y += 0.4 * weight;
      }
    }

    // Micro drift during hold — very subtle breathing motion
    const moveDelta = Math.abs(target - smoothProgress.current);
    if (moveDelta < 0.05 && !snapping) {
      const t = clock.getElapsedTime();
      camera.position.x += Math.sin(t * 0.2) * 0.008;
      camera.position.y += Math.cos(t * 0.15) * 0.004;
    }

    // LookAt
    getCamera(smoothLook.current, tempPos.current, camLook.current);
    camera.lookAt(camLook.current);

    onProgressChange(Math.min(1, smoothProgress.current / TOUR_LAST));
    const label = getLabel(smoothLook.current);
    onLabelChange(label);
    setFocusedLabel(moveDelta < 0.2 ? label : "");
  });

  const wc = "#a8a4a0";
  const H = 3.6;

  return (
    <>
      <ambientLight intensity={1.5} color="#fff0dd" />
      <hemisphereLight intensity={0.9} color="#ffe8cc" groundColor="#3a2a18" />
      {/* Warm walnut fog (was flat grey from 8–25m): the corridor ends now
          read as atmosphere matching the walls. */}
      <fog attach="fog" args={["#1d1610", 9, 30]} />

      {/* Main Gallery floor — reflective, scoped to corridor (x=0..19, z=-4..+1).
          Shrunk from the old 35×15 plane to prevent Z-fighting with Gallery II floor. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[9.5, 0, GZ]} receiveShadow>
        <planeGeometry args={[19, GW * 2]} />
        <PolishedFloorMaterial map={tile(floorTex, 19, GW * 2, "surface")} />
      </mesh>

      {/* Main Gallery ceiling — scoped to corridor only, matches floor */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[9.5, H, GZ]}>
        <planeGeometry args={[19, GW * 2]} />
        <meshStandardMaterial map={tile(ceilingTex, 19, GW * 2, "surface")} color="#807468" />
      </mesh>
      {/* The old entry-chamber strip behind the north wall (its floor,
          ceiling, front wall and right accent wall) is now the mouth of
          Gallery III — see <GalleryThree /> below. */}
      {/* Display panel — centered on artwork (x=0, width=1.7). Width=1.9m
          gives 0.1m backing on each side: reads as a focused panel not a wall. */}
      <mesh position={[0, H / 2, -1]} receiveShadow><planeGeometry args={[1.9, H]} /><meshStandardMaterial map={tile(wallTex, 1.9, H, "wall")} color={wc} /></mesh>
      <mesh position={[0, H / 2, -1]} rotation={[0, Math.PI, 0]}><planeGeometry args={[1.9, H]} /><meshStandardMaterial map={tile(wallTex, 1.9, H, "wall")} color={wc} /></mesh>

      {/* Main gallery top wall — starts at Gallery III's east wall (x=G3_X_MAX) */}
      <mesh position={[(G3_X_MAX + 20) / 2, H / 2, GZ + GW]} rotation={[0, Math.PI, 0]}><planeGeometry args={[20 - G3_X_MAX, H]} /><meshStandardMaterial map={tile(wallTex, 20 - G3_X_MAX, H, "wall")} color={ROOM_WALLS.main} /></mesh>

      {/* Gallery III — open wing north off the entrance (x=G3_X_MIN..G3_X_MAX) */}
      <GalleryThree wallTex={wallTex} floorTex={floorTex} ceilingTex={ceilingTex} artPositions={GALLERY_III_ARTWORKS.map((a) => a.position)} />

      {/* Baseboards + ceiling shadow line along every wall (3 draw calls) */}
      <WallTrim />
      {/* Shallow walnut ceiling beams every 3m (1 draw call) */}
      <CeilingBeams />

      {/* ── Museum Pass: title walls, furniture, guard, entrance guide ── */}
      {GALLERY_TITLES.map((t) => (
        <TitleWall key={t.title} position={t.position} rotationY={t.rotationY} title={t.title} theme={t.theme} note={t.note} width={1.35} />
      ))}
      {/* Walnut seam where Gallery II's oxblood meets the Main Gallery's navy */}
      <WallSeam position={[0, 0, GZ - GW]} />
      <EntranceTitle position={[0, 2.93, -1 + 0.012]} />
      {/* 3cm behind the panel: the panel has no thickness, and any closer the
          plan's 2cm backing board pokes through the Word Quest artwork. */}
      <FloorPlan position={[0, 1.55, -1 - 0.03]} rotationY={Math.PI} width={1.1} />
      {/* Benches facing each gallery's walls / SIX at the end of Gallery III */}
      {BENCHES.map((b, i) => (
        <Bench key={i} position={[b.x, b.z]} onSit={onSit ? () => onSit("bench", i) : undefined} />
      ))}
      {/* The AI Predictions book on its lectern, Main Gallery aisle */}
      <SafeLoad label="predictions book"><PredictionBookStand onOpen={onOpenPredictionBook ?? (() => {})} /></SafeLoad>
      {/* Velvet rope around the goat (footprint in collision.ts) */}
      <VelvetRope x0={9.15} x1={10.85} z0={GZ - 0.65} z1={GZ + 0.65} />
      {/* A guard on patrol, stopping in front of each gallery and side room
          (route and posts in src/lib/guardPatrol.ts) */}
      <SafeLoad label="guard">
        <GalleryGuard characterStateRef={characterStateRef} />
      </SafeLoad>

      {/* Visual audit phase 2: finished doorways, Gallery III's grand
          opening, and matching wing signs. */}
      <Doorway x0={-3.5} x1={-1.5} z={GZ - GW} wallTex={wallTex} color={ROOM_WALLS.galleryII} />
      <Doorway x0={3} x1={5} z={GZ - GW} wallTex={wallTex} color={ROOM_WALLS.main} />
      {/* Double doors into the two side rooms; they open as the visitor walks up */}
      <DoubleDoors x0={-3.5} x1={-1.5} z={GZ - GW} characterStateRef={characterStateRef} />
      <DoubleDoors x0={3} x1={5} z={GZ - GW} characterStateRef={characterStateRef} />
      <GrandOpening x0={G3_X_MIN} x1={G3_X_MAX} z={GZ + GW} />
      <SafeLoad label="sign gallery-iii"><HangingSign src="/images/signs/gallery-iii.png" position={[(G3_X_MIN + G3_X_MAX) / 2, 2.98, GZ + GW]} rotationY={Math.PI} width={1.5} /></SafeLoad>
      <SafeLoad label="sign gallery-ii"><HangingSign src="/images/signs/gallery-ii.png" position={[-4.6, 3.05, GZ]} rotationY={Math.PI / 2} width={1.5} /></SafeLoad>
      <SafeLoad label="sign tech-vault"><HangingSign src="/images/signs/tech-vault.png" position={[4, 3.05, GZ - GW + 0.16]} width={1.5} /></SafeLoad>
      <SafeLoad label="sign screening-room"><HangingSign src="/images/signs/screening-room.png" position={[-2.5, 3.05, GZ - GW + 0.16]} width={1.5} /></SafeLoad>
      <SafeLoad label="sign main-gallery"><HangingSign src="/images/signs/main-gallery.png" position={[2.4, 3.05, GZ]} rotationY={-Math.PI / 2} width={1.5} /></SafeLoad>

      {/* ── Gallery II — west wing, x=-19..0, same corridor as Main Gallery ────────
          North wall z=+1, South wall z=-4, runs in -X direction from entry.
          Bird's eye: [Gallery II x=-19..0] [entry] [Main Gallery x=0..19]      */}
      {/* North wall (z=+1, faces -z) — ends at Gallery III's west wall (x=G3_X_MIN) */}
      <mesh position={[(-19 + G3_X_MIN) / 2, H / 2, GZ + GW]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[G3_X_MIN + 19, H]} /><meshStandardMaterial map={tile(wallTex, G3_X_MIN + 19, H, "wall")} color={ROOM_WALLS.galleryII} />
      </mesh>
      {/* South wall (z=-4) — split by AI Predictions Wing doorway at x=-3.5..-1.5 */}
      {/* Left of doorway: x=-19 to x=-3.5 */}
      <mesh position={[-11.25, H / 2, GZ - GW]}>
        <planeGeometry args={[15.5, H]} /><meshStandardMaterial map={tile(wallTex, 15.5, H, "wall")} color={ROOM_WALLS.galleryII} />
      </mesh>
      {/* Right of doorway: x=-1.5 to x=0 */}
      <mesh position={[-0.75, H / 2, GZ - GW]} receiveShadow>
        <planeGeometry args={[1.5, H]} /><meshStandardMaterial map={tile(wallTex, 1.5, H, "wall")} color={ROOM_WALLS.galleryII} />
      </mesh>
      {/* West end wall of Gallery II — restored now that PredictionsWing is a separate south alcove */}
      <mesh position={[-19, H / 2, GZ]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[GW * 2, H]} /><meshStandardMaterial map={tile(wallTex, GW * 2, H, "wall")} color={ROOM_WALLS.galleryII} />
      </mesh>
      <mesh position={[-19, H / 2, GZ]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[GW * 2, H]} /><meshStandardMaterial map={tile(wallTex, GW * 2, H, "wall")} color={ROOM_WALLS.galleryII} />
      </mesh>
      {/* Floor extension */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-9.5, 0, GZ]} receiveShadow>
        <planeGeometry args={[19, GW * 2]} /><PolishedFloorMaterial map={tile(floorTex, 19, GW * 2, "surface")} />
      </mesh>
      {/* Ceiling extension */}
      <mesh position={[-9.5, H, GZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[19, GW * 2]} /><meshStandardMaterial map={tile(ceilingTex, 19, GW * 2, "surface")} color="#807468" />
      </mesh>
      {/* Ceiling track rail */}
      <mesh position={[-9.5, H - 0.08, GZ]}>
        <boxGeometry args={[19, 0.025, 0.025]} /><meshStandardMaterial color="#222" metalness={0.7} roughness={0.4} />
      </mesh>
      {/* Gallery II — open wing. Warm track lights matching the main gallery,
          each aimed at the piece on its wall (see GALLERY_II_ARTWORKS). */}
      {GALLERY_II_ARTWORKS.filter((a) => a.rotation[1] !== Math.PI / 2).map((art, i) => (
        <group key={`g2-sp-${i}`}>
          <mesh position={[art.position[0], H - 0.15, GZ]} rotation={[0, 0, (i % 3 - 1) * 0.04]}>
            <cylinderGeometry args={[0.04, 0.06, 0.1, 8]} /><meshStandardMaterial color="#333" metalness={0.8} roughness={0.3} />
          </mesh>
          <SpotLightWithTarget
            position={[art.position[0], H - 0.2, GZ]}
            targetPosition={[art.position[0], 1.5, art.position[2] > GZ ? GZ + GW - 0.3 : GZ - GW + 0.3]}
            intensity={20} angle={0.65} penumbra={0.7} distance={10} castShadow={false}
          />
        </group>
      ))}
      {/* (The west end wall's centerpiece, SIX, moved to Gallery III's end wall.) */}

      {/* Soft fill so the wing reads as part of the warm main gallery */}
      <PooledPointLight position={[-9.5, 2.2, GZ]} intensity={0.6} distance={20} color="#ffe8cc" />

      {/* Bottom gallery wall — split around the Tech Vault doorway (x=3..5, 2m wide) */}
      <mesh position={[1.5, H / 2, GZ - GW]} receiveShadow><planeGeometry args={[3, H]} /><meshStandardMaterial map={tile(wallTex, 3, H, "wall")} color={ROOM_WALLS.main} /></mesh>
      <mesh position={[12.5, H / 2, GZ - GW]}><planeGeometry args={[15, H]} /><meshStandardMaterial map={tile(wallTex, 15, H, "wall")} color={ROOM_WALLS.main} /></mesh>
      <mesh position={[19, H / 2, GZ]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[GW * 2, H]} /><meshStandardMaterial map={tile(wallTex, GW * 2, H, "wall")} color={ROOM_WALLS.main} /></mesh>

      {/* Track rails */}
      <mesh position={[0, H - 0.08, 0.5]}><boxGeometry args={[0.025, 0.025, 3.5]} /><meshStandardMaterial color="#222" metalness={0.7} roughness={0.4} /></mesh>
      <mesh position={[10, H - 0.08, GZ]}><boxGeometry args={[20, 0.025, 0.025]} /><meshStandardMaterial color="#222" metalness={0.7} roughness={0.4} /></mesh>

      {/* Spotlights — entry */}
      <group>
        <mesh position={[0, H - 0.15, 0.8]}><cylinderGeometry args={[0.04, 0.06, 0.1, 8]} /><meshStandardMaterial color="#333" metalness={0.8} roughness={0.3} /></mesh>
        {/* Point light removed — spotlight sufficient */}
        {/* One of only two shadow-casting lights (with the goat's): the
            character spawns right under it, so its shadow reads here. */}
        <SpotLightWithTarget position={[0, H - 0.2, 0.8]} targetPosition={[0, 1.8, -1]} intensity={25} angle={0.55} penumbra={0.65} distance={8} castShadow />
      </group>
      <SpotLightWithTarget position={[0, H - 0.2, 0.3]} targetPosition={[-EW + 0.2, 1.6, 0.8]} intensity={18} angle={0.6} penumbra={0.7} distance={8} castShadow={false} />
      <SpotLightWithTarget position={[0, H - 0.2, 0.3]} targetPosition={[EW - 0.2, 1.6, 0.8]} intensity={18} angle={0.6} penumbra={0.7} distance={8} castShadow={false} />

      {/* Spotlights — one per Main Gallery piece, aimed at its wall (slight
          random rotation on the fixtures for realism) */}
      {MAIN_GALLERY_ARTWORKS.map((art, i) => (
        <group key={`lg-${i}`}>
          <mesh position={[art.position[0], H - 0.15, GZ]} rotation={[0, 0, (i % 3 - 1) * 0.04]}>
            <cylinderGeometry args={[0.04, 0.06, 0.1, 8]} /><meshStandardMaterial color="#333" metalness={0.8} roughness={0.3} />
          </mesh>
          <SpotLightWithTarget position={[art.position[0], H - 0.2, GZ]} targetPosition={[art.position[0], 1.5, art.position[2] > GZ ? GZ + GW - 0.3 : GZ - GW + 0.3]} intensity={20} angle={0.65} penumbra={0.7} distance={10} castShadow={false} />
        </group>
      ))}
      <SpotLightWithTarget position={[17, H - 0.2, GZ]} targetPosition={[18.9, 1.5, GZ]} intensity={28} angle={0.45} penumbra={0.6} />
      {/* Point light removed — end wall spotlight sufficient */}

      {/* Goat statue — centered in the middle of the gallery corridor */}
      <SafeLoad label="goat statue"><GoatStatue position={[10, 0, GZ]} onClick={() => onOpenPanel?.("studio")} /></SafeLoad>

      {/* Service pedestals — row across end of gallery */}
      <SafeLoad label="connect pedestal"><ConnectPedestal position={[17.5, 0, GZ + 1.2]} onClick={() => onOpenPanel?.("connect")} /></SafeLoad>
      <SafeLoad label="enterprise pedestal"><DiamondPedestal position={[17.5, 0, GZ + 0.4]} onClick={() => onOpenPanel?.("enterprise")} /></SafeLoad>
      <SafeLoad label="commission pedestal"><EnvelopePedestal position={[17.5, 0, GZ - 0.4]} onClick={() => onOpenPanel?.("commission")} /></SafeLoad>
      <SafeLoad label="appointments pedestal"><PhonePedestal position={[17.5, 0, GZ - 1.2]} onClick={() => onOpenPanel?.("appointments")} /></SafeLoad>


      {/* Projector + testimonial screen — right gallery wall, x=3 */}
      <ProjectorDisplay />

      {/* Artworks */}
      {ARTWORKS.map((art) => {
        const isFocused = !cameraDisabled && focusedLabel === art.project.title;
        return (
          <SafeLoad key={art.project.title} label={`artwork ${art.project.title}`}>
          <WallArtwork
            position={art.position}
            rotation={art.rotation}
            width={art.width}
            frameType={art.frame}
            project={art.project}
            onClick={() => {
              if (art.noInteraction) return;
              if (art.isPortal) onPortalEnter?.();
              else if (art.isStudyPortal) onStudyPortalClick?.();
              else onSelectProject(art.project);
            }}
            isActive={isFocused}
            isPortal={art.isPortal}
            noPlaque={art.noPlaque}
            noLight={art.noLight}
            characterStateRef={characterStateRef}
          />
          </SafeLoad>
        );
      })}

      {/* Hidden letters for the Founder's Study scavenger hunt — removed
          once collected. Skipped entirely once the study is already unlocked.
          Not gated on cameraDisabled/scriptedNavActive: the hunt is meant to
          be found during free-roam exploration, not just the guided tour. */}
      {hiddenLetters.map((l) => (
          <HiddenLetter
            key={l.char}
            char={l.char}
            position={l.position}
            rotation={l.rotation}
            size={l.size}
            found={foundLetters.includes(l.char)}
            onCollect={(c) => onLetterCollect?.(c)}
          />
        ))}

      {/* Hidden rooms — only the portal that was activated mounts its room. */}
      {portalActive && activePortal === "music" && (
        <SafeLoad label="music room">
        <MusicRoom
          onOpenPanel={onOpenPanel}
          powerOn={musicRoomPower}
          currentPieceIdx={musicRoomPieceIdx}
          onAlbumClick={(idx) => {
            const albums: Project[] = [
              {
                title: "Album I — Burgundy",
                category: "Music · Manny Baby",
                image: "/images/Wiggle-Woo-Character.png",
                description:
                  "First in the rotation. A mood piece — warm, late-night, conversational. The deep burgundy on the wall is the sound: heavy bass, soft synths, slow tempo.",
                tags: ["Music", "Manny Baby"],
              },
              {
                title: "Album II — Deep Blue",
                category: "Music · Manny Baby",
                image: "/images/Wiggle-Woo-Character.png",
                description:
                  "Cooler, more reflective. Pulled apart and put back together — the kind of album that sounds different the third time you hear it.",
                tags: ["Music", "Manny Baby"],
              },
              {
                title: "Album III — Warm Brown",
                category: "Music · Manny Baby",
                image: "/images/Wiggle-Woo-Character.png",
                description:
                  "Richer, denser. Studio-leaning. Live drums where you'd expect samples, vocals layered for warmth.",
                tags: ["Music", "Manny Baby"],
              },
              {
                title: "Album IV — Forest Green",
                category: "Music · Manny Baby",
                image: "/images/Wiggle-Woo-Character.png",
                description:
                  "The newest. Looser, riskier, more confident. Listen end-to-end — the sequencing is the point.",
                tags: ["Music", "Manny Baby"],
              },
            ];
            const album = albums[idx];
            if (album) onSelectProject(album);
          }}
        />
        </SafeLoad>
      )}
      {portalActive && activePortal === "study" && (
        <SafeLoad label="founder's study"><FoundersStudy onHireMe={onHireMe} highlightedBookIdx={studyHighlightedBookIdx} onChairClick={onStudyChairClick} /></SafeLoad>
      )}
      {portalActive && activePortal === "tribute" && (
        <SafeLoad label="tribute room">
        <TributeRoom
          onPhotoClick={() =>
            onSelectProject({
              title: "Jamal Brown",
              category: "1997 — 2021",
              image: "/images/brother.jpg",
              description:
                "A quiet place in his memory — built into a corner of this gallery. He loved anime, and the soft worlds it carried him to. This room borrows that calm. He's still here in the work.",
              tags: ["In Memory", "Forever Loved"],
            })
          }
          onBenchClick={onTributeBenchClick}
        />
        </SafeLoad>
      )}


      {/* Memorial pendant — glass-domed vitrine standing in the exact center
          of Gallery II's walkway (x=-9.5, z=GZ), shown 1.4x so it reads from
          down the corridor. rotationY=π/2 faces its placard east, toward the
          entrance visitors walk in from. Clicking it enters the tribute room,
          same as the memorial frame. Scripted moves route around it
          (navPath), and its collider blocks free walking. */}
      <SafeLoad label="memorial pendant"><TributeMedallion position={[-9.5, 0, GZ]} rotationY={Math.PI / 2} scale={1.4} onClick={TRIBUTE_ROOM_OPEN ? onTributePortalClick : undefined} /></SafeLoad>
      <SpotLightWithTarget position={[-9.5, H - 0.2, GZ + 0.6]} targetPosition={[-9.5, 1.55, GZ]} intensity={22} angle={0.3} penumbra={0.7} distance={6} color="#ffe2b8" />

      {/* "Press E" hint — anchored in 3D space just above and slightly
          in front of the chess-king portal painting on the east wall.
          Renders only when the camera is close enough (portalHintVisible
          flips edge-only via the proximity ref above). The painting sits
          at PORTAL_PAINTING_POS (19, 1.85, 0) facing -X, so the hint
          floats at slightly lower x (toward the viewer) and higher y. */}
      {portalHintVisible && (
        <Html
          position={[18.6, 2.65, 0]}
          center
          distanceFactor={6}
          zIndexRange={[40, 50]}
          style={{ pointerEvents: "none" }}
        >
          <div className="flex items-center gap-2 whitespace-nowrap rounded-full border border-gallery-accent/40 bg-black/70 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.25em] text-gallery-accent backdrop-blur-sm">
            <span className="rounded border border-gallery-accent/60 px-1.5 py-0.5 font-mono text-[10px] leading-none text-gallery-accent">
              E
            </span>
            <span>Press or tap to enter the maze</span>
          </div>
        </Html>
      )}

      {/* The two alcoves' ambient lights, kept outside the culled groups
          below: ambient light brightens the whole scene, not just its room. */}
      <ambientLight intensity={0.35} color="#fff3e0" />
      <ambientLight intensity={0.28} color="#fff3e0" />

      {/* Tech Vault — dedicated alcove branching off the top wall at x=3..4.
          Hidden whenever its doorway (x=3..5 on the z=-4 wall) is out of view. */}
      <DoorwayCulled room={{ min: [0.5, 0, -11], max: [7.5, 3.6, -4] }} doorway={{ min: [3, 0, -4.2], max: [5, 3.6, -3.8] }}>
        <SafeLoad label="tech vault"><TechVault /></SafeLoad>
      </DoorwayCulled>
      <VaultPulse />

      {/* Screening Room — alcove at x=-5..0, z=-9..-4, doorway at x=-3.5..-1.5 */}
      <DoorwayCulled room={{ min: [-5, 0, -9], max: [0, 3.6, -4] }} doorway={{ min: [-3.5, 0, -4.2], max: [-1.5, 3.6, -3.8] }}>
        <SafeLoad label="screening room"><ScreeningRoom onSitSeat={onSit ? (i) => onSit("theater", i) : undefined} /></SafeLoad>
      </DoorwayCulled>

    </>
  );
}
