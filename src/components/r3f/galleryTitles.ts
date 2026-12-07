// Title walls: the first wall you see entering each gallery. Curator's notes
// approved by Coach B (Dec 2026) — edit the text here.
// Placement: G3 on its west wall just inside the entrance; Gallery II and
// the Main Gallery on the north wall between Gallery III's pilasters and
// the first artwork.
export const GALLERY_TITLES: {
  title: string;
  theme: string;
  note: string;
  position: [number, number, number];
  rotationY: number;
}[] = [
  {
    title: "GALLERY III",
    theme: "Audio & Characters",
    note: "Sound you can see and characters with a voice. This wing collects the music software and the characters: a full digital audio workstation, plugins built for vocalists and producers, and the creature at the center of the WiggleWoo world.",
    position: [-3.75 + 0.012, 1.55, 2.7],
    rotationY: Math.PI / 2,
  },
  {
    title: "GALLERY II",
    theme: "Brand & Design",
    note: "Every business starts with a mark. These are the logos, identities and printed pieces made for real clients, small brands given the presence of big ones.",
    position: [-4.88, 1.55, 1 - 0.012],
    rotationY: Math.PI,
  },
  {
    title: "MAIN GALLERY",
    theme: "Websites & Apps",
    note: "Ideas made usable. The products, platforms and websites here were designed and built from scratch, from a virtual recording studio to a nonprofit's front door.",
    position: [2.36, 1.55, 1 - 0.012],
    rotationY: Math.PI,
  },
];
