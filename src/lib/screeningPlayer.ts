// The Screening Room's projector: one <video> element that plays FILMS in
// order on a loop. The room's screen shows it as a VideoTexture; it plays
// muted, and its sound is turned up only while Coach B sits in a theater
// seat (GalleryScene decides when, see setSound). Browser-only.
//
// Sound goes through Web Audio (video → gain → speakers) rather than the
// element's own volume: phones only allow a video's sound to start inside a
// tap, and iOS ignores video.volume. So the tap on a seat calls enableAudio()
// (unmutes, gain 0), and sitting down later just fades the gain up.
import { FILMS } from "@/data/screening";

type Listener = () => void;

class ScreeningPlayer {
  private video: HTMLVideoElement | null = null;
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private active = false;
  private held = false;
  private sound = false;
  private listeners = new Set<Listener>();
  index = 0;

  /** The shared video element (created on first use). */
  element(): HTMLVideoElement {
    if (this.video) return this.video;
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.setAttribute("playsinline", "");
    v.crossOrigin = "anonymous";
    v.preload = "auto";
    v.src = FILMS[0].src;
    v.addEventListener("ended", () => this.go(this.index + 1));
    this.video = v;
    return v;
  }

  /** Jump to film `i` (wraps around). */
  go(i: number) {
    const v = this.element();
    this.index = ((i % FILMS.length) + FILMS.length) % FILMS.length;
    v.src = FILMS[this.index].src;
    v.currentTime = 0;
    this.sync();
    this.emit();
  }

  /** Plays while the visitor is in or near the room; paused otherwise. */
  setActive(on: boolean) {
    if (on === this.active) return;
    this.active = on;
    this.sync();
  }

  /** Paused while the full-screen player is open. */
  setHeld(on: boolean) {
    this.held = on;
    this.sync();
  }

  /** Call from inside a tap: lets the film's sound play later. */
  enableAudio() {
    const v = this.element();
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx();
        this.gain = this.ctx.createGain();
        this.gain.gain.value = 0;
        this.ctx.createMediaElementSource(v).connect(this.gain).connect(this.ctx.destination);
      }
      this.ctx.resume().catch(() => {});
      v.muted = false;
    } catch {
      // No Web Audio: the room stays silent, the full-screen player still has sound.
    }
  }

  /** Fades the film's sound in (seated) or out. */
  setSound(on: boolean) {
    if (on === this.sound) return;
    this.sound = on;
    if (this.ctx && this.gain) this.gain.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.35);
    this.emit();
  }

  get soundOn() {
    return this.sound && !!this.gain;
  }

  get currentTime() {
    return this.video?.currentTime ?? 0;
  }

  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  private sync() {
    const v = this.element();
    if (this.active && !this.held) v.play().catch(() => {});
    else v.pause();
  }
}

export const screeningPlayer = new ScreeningPlayer();
