"use client";

import Image from "next/image";
import { useRef, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TOUR_SECTIONS } from "./tourOrder";
import { STOPS } from "./GalleryRoom";

const STOP_META: Record<string, { thumb: string; type: string }> = {
  "WiggleWoo's Word Quest": { thumb: "/images/ipad-game-view.jpg",        type: "Educational Game / Web App" },
  "The Standard":           { thumb: "/images/goat-statue.png",           type: "Gallery Centerpiece" },
  "Memorial Pendant":       { thumb: "/images/tribute/medallion-front.jpg", type: "Memorial · Spinning Medallion" },
  "Carla's Creation":       { thumb: "/images/carlas-creation.jpg",       type: "Flyer Design" },
  "JB TV":                  { thumb: "/images/jb-tv.jpg",                 type: "Brand Logo / Visual Identity" },
  "Lush Brows":             { thumb: "/images/lush-brows-logo.png",       type: "Logo Design" },
  "RetroRack":              { thumb: "/images/retrorack-web-app.jpg",     type: "Inventory App (Web, iPhone, Android)" },
  "RetroRack Logo":         { thumb: "/images/retro-rack-logo.jpg",       type: "Brand Logo Design" },
  "RetroRack Extension":    { thumb: "/images/retrorack-extension.jpg",   type: "Chrome Extension / Cross Listing Tool" },
  "Bottor Assist":          { thumb: "/images/bottor-assist.jpg",         type: "AI Tool / Web App" },
  "Bottor Technologies":    { thumb: "/images/bottor-technologies.jpg",   type: "Company Website" },
  "By Any Means":           { thumb: "/images/By-any-means-logo.jpg",     type: "Brand Logo Design" },
  "WiggleWoo Character":    { thumb: "/images/Wiggle-Woo-Character.png",  type: "Character Design" },
  "Professor WiggleWoo":    { thumb: "/images/book-cover.jpg",            type: "Children's Book" },
  "Services":               { thumb: "/images/coachb-services.png",       type: "Services & Contact" },
  "Tech Vault":             { thumb: "/images/techvault-logo.png",        type: "Skills & Tech Stack" },
  "Client Reviews":         { thumb: "/images/coachb-services.png",       type: "Client Testimonials" },
  "AI Predictions":         { thumb: "/images/ai-predictions.png",        type: "The Predictions Book" },
  "Screening Room":         { thumb: "/videos/screening/six-demo.jpg",     type: "Now Showing" },
  "Vision Minds Entertainment": { thumb: "/images/silke-vme-website.png", type: "Website Design" },
  "Ladi Luck Loyalty":          { thumb: "/images/loyalty-ladiluck-physical.png", type: "Loyalty Card Design" },
  "RYMA":                       { thumb: "/images/ryma-hero-virtual-studio.png", type: "Virtual Recording Studio (Web App)" },
  // Gallery II (west wing)
  "Kinlo":                      { thumb: "/images/kinlo-app.png",                type: "Mobile App (iPhone and Android)" },
  "Bottor Learning Foundation": { thumb: "/images/bottor-learning-foundation.jpg", type: "Nonprofit Website" },
  "5 Star Craftsmanship":       { thumb: "/images/five-star-craftsmanship.jpg",  type: "Website Design" },
  "SIX Tune":                   { thumb: "/images/six-tune-cover.jpg",           type: "Audio Plugin" },
  "KLARITY":                    { thumb: "/images/klarity-cover.jpg",            type: "Audio Plugin" },
  "SIX":                        { thumb: "/images/six-daw.jpg",                  type: "Digital Audio Workstation" },
};

interface GalleryMapProps {
  open: boolean;
  onClose: () => void;
  onSelectStop: (index: number) => void;
  onContinueTour: () => void;
  currentLabel: string;
  showContinueTour?: boolean;
}

interface MapPiece {
  label: string;
  index: number;
  /** Position on the auto tour (1-based), or null for off-tour rooms. */
  num: number | null;
}
interface MapSection {
  title: string;
  theme: string;
  onTour: boolean;
  /** Stop the section header jumps to (the gallery's entrance view, else its first piece). */
  hubIndex: number;
  pieces: MapPiece[];
  labels: Set<string>;
}

const stopIndex = (label: string) => STOPS.findIndex((s) => s.label === label);

// Built once: the sections from tourOrder.ts, resolved to STOPS indices, with
// pieces numbered in tour order.
const SECTIONS: MapSection[] = (() => {
  let n = 0;
  return TOUR_SECTIONS.map((sec) => {
    const pieces = sec.labels
      .map((label) => ({ label, index: stopIndex(label) }))
      .filter((p) => p.index >= 0)
      .map((p) => ({ ...p, num: sec.onTour ? ++n : null }));
    const hub = sec.hub ? stopIndex(sec.hub) : -1;
    return {
      title: sec.title,
      theme: sec.theme,
      onTour: sec.onTour,
      hubIndex: hub >= 0 ? hub : pieces[0]?.index ?? 0,
      pieces,
      labels: new Set([...(sec.hub ? [sec.hub] : []), ...sec.labels]),
    };
  }).filter((sec) => sec.pieces.length > 0);
})();

const CloseIcon = () => (
  <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

/**
 * Gallery Map — the gallery's sections (Entrance, Gallery III, Gallery II,
 * Main Gallery, Side Rooms) in tour order, each with its pieces in walking
 * order. Desktop: a sidebar. Mobile: a bottom sheet with section chips over
 * a thumbnail strip.
 */
export default function GalleryMap({ open, onClose, onSelectStop, onContinueTour, currentLabel, showContinueTour = true }: GalleryMapProps) {
  const activeSection = SECTIONS.findIndex((s) => s.labels.has(currentLabel));

  const stripRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    for (const el of [stripRef.current, listRef.current]) {
      const active = el?.querySelector("[data-active=true]");
      if (active) active.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [open, currentLabel]);

  // Mobile chips scroll the strip to a section (tapping its card jumps there).
  const scrollStripTo = (i: number) => {
    const el = stripRef.current?.querySelector(`[data-section="${i}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* ============ DESKTOP — Sidebar ============ */}
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="fixed left-0 top-0 bottom-0 z-[75] hidden w-60 flex-col border-r border-white/[0.06] bg-[#0c0a08]/95 backdrop-blur-xl md:flex"
          >
            <div className="border-b border-white/[0.06] px-4 py-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[9px] font-medium uppercase tracking-[0.3em] text-gallery-accent">Gallery Map</span>
                  <p className="mt-0.5 text-[10px] text-gallery-muted">
                    {showContinueTour ? "Jump to any piece or continue the tour" : "Jump to any piece"}
                  </p>
                </div>
                <button onClick={onClose} aria-label="Close map" className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 text-gallery-muted transition-colors hover:border-gallery-accent/40 hover:text-gallery-accent">
                  <CloseIcon />
                </button>
              </div>
              {showContinueTour && (
                <button onClick={onContinueTour} className="mt-3 w-full rounded-lg bg-gallery-accent py-2.5 text-[10px] font-medium uppercase tracking-wider text-gallery-black transition-all hover:bg-gallery-accent/90">
                  Continue Auto Tour
                </button>
              )}
            </div>

            <div ref={listRef} className="flex-1 overflow-y-auto px-3 pb-6">
              {SECTIONS.map((sec, si) => {
                const here = si === activeSection;
                return (
                  <section key={sec.title} className="pt-4">
                    <button
                      onClick={() => onSelectStop(sec.hubIndex)}
                      className={`group mb-1.5 flex w-full items-end justify-between border-b pb-1.5 text-left transition-colors ${here ? "border-gallery-accent/50" : "border-white/[0.08] hover:border-gallery-accent/30"}`}
                    >
                      <span>
                        <span className={`block text-[11px] font-semibold uppercase tracking-[0.18em] ${here ? "text-gallery-accent" : "text-gallery-white group-hover:text-gallery-accent"}`}>{sec.title}</span>
                        <span className="block text-[9px] text-gallery-muted">{sec.theme}</span>
                      </span>
                      <span className="text-[9px] text-gallery-muted">{sec.onTour ? `${sec.pieces.length} pieces` : "Off tour"}</span>
                    </button>
                    <div className="space-y-0.5">
                      {sec.pieces.map((piece) => {
                        const meta = STOP_META[piece.label];
                        const isActive = currentLabel === piece.label;
                        return (
                          <button
                            key={piece.index}
                            data-active={isActive}
                            onClick={() => onSelectStop(piece.index)}
                            className={`group flex w-full items-center gap-2 rounded-lg border px-1.5 py-1.5 text-left transition-all ${
                              isActive ? "border-gallery-accent/30 bg-gallery-accent/10" : "border-transparent hover:border-white/[0.06] hover:bg-white/[0.04]"
                            }`}
                          >
                            <span className={`w-4 flex-shrink-0 text-right font-mono text-[9px] ${isActive ? "text-gallery-accent" : "text-gallery-muted"}`}>{piece.num ?? "·"}</span>
                            <div className="relative h-8 w-8 flex-shrink-0 overflow-hidden rounded bg-gallery-dark">
                              {meta?.thumb && <Image src={meta.thumb} alt="" fill sizes="32px" className="object-cover" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className={`truncate text-[10px] font-medium ${isActive ? "text-gallery-accent" : "text-gallery-light group-hover:text-gallery-white"}`}>{piece.label}</p>
                              <p className="truncate text-[8px] text-gallery-muted">{isActive ? "Viewing now" : meta?.type ?? ""}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </motion.div>

          {/* ============ MOBILE — Bottom sheet ============ */}
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="fixed left-0 right-0 bottom-0 z-[75] border-t border-white/[0.08] bg-[#0c0a08]/95 backdrop-blur-xl md:hidden"
          >
            <div className="flex items-center justify-between gap-2 px-3 pt-2.5">
              <span className="text-[9px] font-medium uppercase tracking-[0.3em] text-gallery-accent">Gallery Map</span>
              <div className="flex items-center gap-2">
                {showContinueTour && (
                  <button onClick={onContinueTour} className="rounded-full bg-gallery-accent px-3 py-1.5 text-[9px] font-medium uppercase tracking-wider text-gallery-black">
                    Continue Tour
                  </button>
                )}
                <button onClick={onClose} aria-label="Close map" className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 text-gallery-muted">
                  <CloseIcon />
                </button>
              </div>
            </div>

            {/* Section chips — scroll the strip to that gallery */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 pt-2">
              {SECTIONS.map((sec, si) => (
                <button
                  key={sec.title}
                  onClick={() => scrollStripTo(si)}
                  className={`flex-shrink-0 rounded-full border px-3 py-1 text-[9px] font-medium uppercase tracking-wider ${
                    si === activeSection ? "border-gallery-accent/60 bg-gallery-accent/10 text-gallery-accent" : "border-white/15 text-gallery-light"
                  }`}
                >
                  {sec.title}
                </button>
              ))}
            </div>

            {/* Thumbnail strip, grouped by section */}
            <div ref={stripRef} className="no-scrollbar flex gap-2 overflow-x-auto px-3 pb-6 pt-2" style={{ WebkitOverflowScrolling: "touch" }}>
              {SECTIONS.map((sec, si) => (
                <div key={sec.title} data-section={si} className="flex flex-shrink-0 gap-2">
                  <button
                    onClick={() => onSelectStop(sec.hubIndex)}
                    className={`flex w-[62px] flex-shrink-0 flex-col justify-center rounded-lg border px-1.5 text-left ${si === activeSection ? "border-gallery-accent/50 bg-gallery-accent/10" : "border-white/10 bg-white/[0.03]"}`}
                  >
                    <span className="text-[8px] font-semibold uppercase leading-tight tracking-wider text-gallery-accent">{sec.title}</span>
                    <span className="mt-0.5 text-[7px] leading-tight text-gallery-muted">{sec.theme}</span>
                  </button>
                  {sec.pieces.map((piece) => {
                    const meta = STOP_META[piece.label];
                    const isActive = currentLabel === piece.label;
                    return (
                      <button
                        key={piece.index}
                        data-active={isActive}
                        onClick={() => onSelectStop(piece.index)}
                        className={`relative flex-shrink-0 rounded-lg transition-all ${isActive ? "ring-2 ring-gallery-accent" : "ring-1 ring-white/10"}`}
                        style={{ width: "76px" }}
                      >
                        <div className="relative h-14 w-full overflow-hidden rounded-t-lg bg-gallery-dark">
                          {meta?.thumb && <Image src={meta.thumb} alt="" fill sizes="76px" className="object-cover" />}
                          {piece.num !== null && (
                            <span className="absolute left-1 top-1 rounded bg-black/70 px-1 font-mono text-[7px] text-gallery-accent">{piece.num}</span>
                          )}
                        </div>
                        <div className={`rounded-b-lg px-1 py-1 ${isActive ? "bg-gallery-accent/20" : "bg-black/60"}`}>
                          <p className={`truncate text-[7px] font-medium leading-tight ${isActive ? "text-gallery-accent" : "text-gallery-light"}`}>{piece.label}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
