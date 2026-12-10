// The gallery, section by section, by stop label (STOPS in GalleryRoom.tsx).
// Drives both the auto tour (sections with onTour) and the Gallery Map,
// which lists the same sections in the same order.
//   entrance → Client Reviews
//   → Gallery III, Audio & Characters (north wing, in and back out)
//   → Gallery II, Brand & Design (west, memorial pendant on the way)
//   → Main Gallery, Websites & Apps (east, the goat centerpiece on the way)
//   → Professor WiggleWoo → Services.
// The side rooms (Screening Room, Tech Vault) are off the tour — the
// tour stays in the galleries; visitors open the rooms from the map.
// Pieces within a gallery are ordered by where they hang along the walk.
export interface TourSection {
  /** Section name shown on the map. */
  title: string;
  /** Theme line under the title. */
  theme: string;
  /** Stop label of the gallery's entrance view (map header jumps here), if any. */
  hub?: string;
  /** Piece stop labels, in walking order. */
  labels: readonly string[];
  /** Included in the auto tour. */
  onTour: boolean;
}

export const TOUR_SECTIONS: readonly TourSection[] = [
  {
    title: "Entrance",
    theme: "Featured exhibit & reviews",
    labels: ["WiggleWoo's Word Quest", "Client Reviews"],
    onTour: true,
  },
  {
    title: "Gallery III",
    theme: "Audio & Characters",
    hub: "Gallery III",
    labels: ["SIX Tune", "KLARITY", "WiggleWoo Character", "SIX"],
    onTour: true,
  },
  {
    title: "Gallery II",
    theme: "Brand & Design",
    hub: "Gallery II",
    labels: ["Carla's Creation", "JB TV", "Memorial Pendant", "Lush Brows", "By Any Means", "RetroRack Logo", "Ladi Luck Loyalty"],
    onTour: true,
  },
  {
    title: "Main Gallery",
    theme: "Websites & Apps",
    hub: "Main Gallery",
    labels: [
      "Vision Minds Entertainment",
      "AI Predictions",
      "Kinlo",
      "RYMA",
      "The Standard",
      "5 Star Craftsmanship",
      "RetroRack",
      "Bottor Assist",
      "Bottor Learning Foundation",
      "Bottor Technologies",
      "RetroRack Extension",
      "Professor WiggleWoo",
      "Services",
    ],
    onTour: true,
  },
  {
    title: "Side Rooms",
    theme: "Step inside on your own",
    labels: ["Screening Room", "Tech Vault"],
    onTour: false,
  },
];

/** The auto tour, in order: each on-tour section's entrance view, then its pieces. */
export const TOUR_LABELS: readonly string[] = TOUR_SECTIONS.filter((s) => s.onTour).flatMap((s) => [
  ...(s.hub ? [s.hub] : []),
  ...s.labels,
]);
