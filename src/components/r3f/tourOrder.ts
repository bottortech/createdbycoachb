// The auto tour, in order, by stop label (STOPS in GalleryRoom.tsx). Also
// the order the Gallery Map lists pieces in. One loop:
//   entrance → Client Reviews
//   → Gallery III, Audio & Characters (north wing, in and back out)
//   → Gallery II, Brand & Design (west, memorial pendant on the way)
//   → AI Predictions Wing → Tech Vault
//   → Main Gallery, Websites & Apps (east, the goat centerpiece on the way)
//   → Professor WiggleWoo → Services.
// Pieces within a gallery are ordered by where they hang along the walk.
export const TOUR_LABELS = [
  "WiggleWoo's Word Quest",
  "Client Reviews",
  // Gallery III — Audio & Characters
  "Gallery III",
  "SIX Tune",
  "KLARITY",
  "WiggleWoo Character",
  "SIX",
  // Gallery II — Brand & Design
  "Gallery II",
  "Carla's Creation",
  "JB TV",
  "Memorial Pendant",
  "Lush Brows",
  "By Any Means",
  "RetroRack Logo",
  "Ladi Luck Loyalty",
  // Side rooms
  "AI Predictions Wing",
  "__predictions_alcove",
  "Tech Vault",
  "__vault_overview",
  // Main Gallery — Websites & Apps
  "Vision Minds Entertainment",
  "Kinlo",
  "RYMA",
  "The Standard",
  "5 Star Craftsmanship",
  "RetroRack",
  "Bottor Learning Foundation",
  "Bottor Assist",
  "RetroRack Extension",
  "Professor WiggleWoo",
  "Services",
] as const;
