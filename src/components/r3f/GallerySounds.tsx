"use client";

import { useEffect } from "react";
import type { CharacterOutState } from "./CharacterController";

// Gallery ambience, generated in the browser (no audio files):
//  - footsteps on marble, one per ~0.7m walked, with a long hall echo
//  - a low room hum
//  - soft visitor murmur near the entrance, fading with distance
// Runs only while `enabled` (the gallery's sound is on, and not in the maze
// or a portal room, which have their own audio).

const STEP_EVERY_M = 0.7;
const ENTRANCE: [number, number] = [0, -1];

function noiseBuffer(ctx: AudioContext, seconds: number, brown: boolean): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else d[i] = w;
  }
  return buf;
}

/** Decaying-noise impulse response: a big hard-surfaced room (~2s tail). */
function hallImpulse(ctx: AudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 2.2);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  return buf;
}

function startGalleryAudio(characterStateRef: React.RefObject<CharacterOutState>): () => void {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};
  const ctx = new Ctx();
  // iOS starts contexts suspended until a touch; resume on the next one.
  const resume = () => ctx.state === "suspended" && ctx.resume().catch(() => {});
  resume();
  window.addEventListener("pointerdown", resume);

  const master = ctx.createGain();
  master.gain.value = 0;
  master.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2);
  master.connect(ctx.destination);

  const reverb = ctx.createConvolver();
  reverb.buffer = hallImpulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  reverb.connect(wet).connect(master);

  // Room hum: low brown noise.
  const hum = ctx.createBufferSource();
  hum.buffer = noiseBuffer(ctx, 3, true);
  hum.loop = true;
  const humLp = ctx.createBiquadFilter();
  humLp.type = "lowpass";
  humLp.frequency.value = 160;
  const humGain = ctx.createGain();
  humGain.gain.value = 0.05;
  hum.connect(humLp).connect(humGain).connect(master);
  hum.start();

  // Murmur: voice-band noise with a slow, uneven swell, louder near the entrance.
  const mur = ctx.createBufferSource();
  mur.buffer = noiseBuffer(ctx, 4, false);
  mur.loop = true;
  const murBp = ctx.createBiquadFilter();
  murBp.type = "bandpass";
  murBp.frequency.value = 420;
  murBp.Q.value = 1.4;
  const murSwell = ctx.createGain();
  murSwell.gain.value = 0.5;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.23;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 0.35;
  lfo.connect(lfoDepth).connect(murSwell.gain);
  lfo.start();
  const murGain = ctx.createGain();
  murGain.gain.value = 0;
  mur.connect(murBp).connect(murSwell).connect(murGain);
  murGain.connect(master);
  murGain.connect(reverb);
  mur.start();

  // Footsteps.
  const stepBuf = noiseBuffer(ctx, 0.12, false);
  let left = true;
  const step = () => {
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = stepBuf;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 220;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = left ? 1900 : 1700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(hp).connect(lp).connect(g);
    g.connect(master);
    g.connect(reverb);
    src.start(t);
    src.stop(t + 0.12);
    left = !left;
  };

  let lastX: number | null = null;
  let lastZ = 0;
  let walked = 0;
  const id = setInterval(() => {
    const c = characterStateRef.current;
    if (!c) return;
    const { x, z } = c.position;
    if (lastX !== null) {
      const d = Math.hypot(x - lastX, z - lastZ);
      // Ignore teleports (snaps between rooms).
      if (d < 0.6) walked += d;
      if (walked >= STEP_EVERY_M) {
        walked = 0;
        step();
      }
    }
    lastX = x;
    lastZ = z;
    const dist = Math.hypot(x - ENTRANCE[0], z - ENTRANCE[1]);
    const target = 0.045 * Math.max(0, 1 - (dist - 3) / 9);
    murGain.gain.setTargetAtTime(Math.min(0.045, target), ctx.currentTime, 0.5);
  }, 50);

  return () => {
    clearInterval(id);
    window.removeEventListener("pointerdown", resume);
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
    setTimeout(() => ctx.close().catch(() => {}), 500);
  };
}

export default function GallerySounds({ enabled, characterStateRef }: { enabled: boolean; characterStateRef: React.RefObject<CharacterOutState> }) {
  useEffect(() => (enabled ? startGalleryAudio(characterStateRef) : undefined), [enabled, characterStateRef]);
  return null;
}
