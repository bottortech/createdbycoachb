// The Screening Room's program, played in this order on a loop. Files are
// 720p web encodes in public/videos/screening/ (originals stay on the
// Backup Plus drive). Captions show on each film's title card — edit here.
export interface Film {
  id: string;
  title: string;
  caption: string;
  src: string;
  poster: string;
}

const f = (id: string, title: string, caption: string): Film => ({
  id,
  title,
  caption,
  src: `/videos/screening/${id}.mp4`,
  poster: `/videos/screening/${id}.jpg`,
});

export const FILMS: Film[] = [
  f("ryma-pitch", "RYMA", "A multiplayer 3D recording studio where musicians anywhere record together."),
  f("with-my-wolves", "With My Wolves", "A song played back from a RYMA recording booth."),
  f("six-demo", "SIX", "A full digital audio workstation, built on its own C++ audio engine."),
  f("six-tune-promo", "SIX Tune", "Real-time vocal pitch correction, from robotic to natural."),
  f("klarity-promo", "KLARITY", "A tone shaper with three controls and no EQ jargon."),
];
