"use client";

import Image from "next/image";
import { useRef, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TOUR_LABELS } from "./tourOrder";
import { STOPS } from "./GalleryRoom";

const STOP_META: Record<string, { thumb: string; type: string }> = {
  "WiggleWoo's Word Quest": { thumb: "/images/ipad-game-view.jpg",        type: "Educational Game / Web App" },
  "The Standard":           { thumb: "/images/goat-statue.png",           type: "Gallery Centerpiece" },
  "Memorial Pendant":       { thumb: "/images/tribute/medallion-front.jpg", type: "Memorial · Spinning Medallion" },
  "Carla's Creation":       { thumb: "/images/carlas-creation.jpg",       type: "Flyer Design" },
  "JB TV":                  { thumb: "/images/jb-tv.jpg",                 type: "Brand Logo / Visual Identity" },
  "Lush Brows":             { thumb: "/images/lush-brows-logo.png",       type: "Logo Design" },
  "RetroRack":              { thumb: "/images/retrorack-web-app.jpg",     type: "Inventory Management Web App" },
  "RetroRack Logo":         { thumb: "/images/retro-rack-logo.jpg",       type: "Brand Logo Design" },
  "RetroRack Extension":    { thumb: "/images/retrorack-extension.jpg",   type: "Chrome Extension / Cross Listing Tool" },
  "Bottor Assist":          { thumb: "/images/bottor-assist.jpg",         type: "AI Tool / Web App" },
  "By Any Means":           { thumb: "/images/By-any-means-logo.jpg",     type: "Brand Logo Design" },
  "WiggleWoo Character":    { thumb: "/images/Wiggle-Woo-Character.png",  type: "Character Design" },
  "Professor WiggleWoo":    { thumb: "/images/book-cover.jpg",            type: "Children's Book" },
  "Services":               { thumb: "/images/coachb-services.png",       type: "Services & Contact" },
  "Tech Vault":             { thumb: "/images/techvault-logo.png",        type: "Skills & Tech Stack" },
  "Client Reviews":         { thumb: "/images/coachb-services.png",       type: "Client Testimonials" },
  "AI Predictions Wing":    { thumb: "/images/coachb-services.png",       type: "AI Predictions Exhibit" },
  "Vision Minds Entertainment": { thumb: "/images/silke-vme-website.png", type: "Website Design" },
  "Ladi Luck Loyalty":          { thumb: "/images/loyalty-ladiluck-physical.png", type: "Loyalty Card Design" },
  "RYMA":                       { thumb: "/images/ryma-hero-virtual-studio.png", type: "Virtual Recording Studio (Web App)" },
  // Gallery II (west wing)
  "Kinlo":                      { thumb: "/images/kinlo-app.png",                type: "Mobile App (iPhone)" },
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

export default function GalleryMap({ open, onClose, onSelectStop, onContinueTour, currentLabel, showContinueTour = true }: GalleryMapProps) {
  // "Main Gallery" and "Gallery II" are header toggle buttons — excluded from the piece list
  const pieces = STOPS.map((stop, i) => ({ ...stop, index: i })).filter(
    (s) => s.label !== "Main Gallery" && s.label !== "Gallery II" && s.label !== "Gallery III" && s.label !== "" && !s.label.startsWith("__")
  );
  // List pieces in tour order (tourOrder.ts); anything not on the tour last.
  const tourPos = (label: string) => {
    const i = (TOUR_LABELS as readonly string[]).indexOf(label);
    return i < 0 ? Infinity : i;
  };
  pieces.sort((a, b) => tourPos(a.label) - tourPos(b.label));

  const mainGalleryIdx = STOPS.findIndex((s) => s.label === "Main Gallery");
  const galleryIIIdx   = STOPS.findIndex((s) => s.label === "Gallery II");
  const galleryIIIIdx  = STOPS.findIndex((s) => s.label === "Gallery III");
  const isAtMainGallery = currentLabel === "Main Gallery";
  const isAtGalleryII   = currentLabel === "Gallery II";
  const isAtGalleryIII  = currentLabel === "Gallery III";

  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !stripRef.current) return;
    const active = stripRef.current.querySelector("[data-active=true]");
    if (active) active.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [open, currentLabel]);

  const toggleBtnBase = "flex-1 rounded-lg border py-2 text-[10px] font-medium uppercase tracking-wider transition-all";
  const toggleActive  = "border-gallery-accent/60 bg-gallery-accent/10 text-gallery-accent";
  const toggleIdle    = "border-white/10 bg-white/[0.03] text-gallery-light hover:border-gallery-accent/40 hover:text-gallery-accent";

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
            className="fixed left-0 top-0 bottom-0 z-[75] hidden w-48 overflow-y-auto border-r border-white/[0.06] bg-[#0c0a08]/95 backdrop-blur-xl md:block"
          >
            {/* Sticky header */}
            <div className="sticky top-0 z-10 border-b border-white/[0.06] bg-[#0c0a08]/95 px-3 py-3 backdrop-blur-sm">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[9px] font-medium uppercase tracking-[0.3em] text-gallery-accent">Gallery Map</span>
                  <p className="mt-0.5 text-[10px] text-gallery-muted">
                    {showContinueTour ? "Jump to any piece or continue the tour" : "Jump to any piece"}
                  </p>
                </div>
                <button onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 text-gallery-muted transition-colors hover:border-gallery-accent/40 hover:text-gallery-accent">
                  <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {showContinueTour && (
                <button onClick={onContinueTour} className="mt-3 w-full rounded-lg bg-gallery-accent py-2.5 text-[10px] font-medium uppercase tracking-wider text-gallery-black transition-all hover:bg-gallery-accent/90">
                  Continue Auto Tour
                </button>
              )}

              {/* Gallery toggle — Main Gallery / Gallery II */}
              <div className="mt-2 flex gap-1">
                {mainGalleryIdx >= 0 && (
                  <button onClick={() => onSelectStop(mainGalleryIdx)} className={`${toggleBtnBase} ${isAtMainGallery ? toggleActive : toggleIdle}`}>
                    Main Gallery
                  </button>
                )}
                {galleryIIIdx >= 0 && (
                  <button onClick={() => onSelectStop(galleryIIIdx)} className={`${toggleBtnBase} ${isAtGalleryII ? toggleActive : toggleIdle}`}>
                    Gallery II
                  </button>
                )}
                {galleryIIIIdx >= 0 && (
                  <button onClick={() => onSelectStop(galleryIIIIdx)} className={`${toggleBtnBase} ${isAtGalleryIII ? toggleActive : toggleIdle}`}>
                    Gallery III
                  </button>
                )}
              </div>
            </div>

            {/* Piece list */}
            <div className="p-3 space-y-1">
              {pieces.map((piece) => {
                const meta = STOP_META[piece.label];
                const isActive = currentLabel === piece.label;
                return (
                  <button
                    key={piece.index}
                    onClick={() => onSelectStop(piece.index)}
                    className={`group flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-all ${
                      isActive ? "bg-gallery-accent/10 border border-gallery-accent/30" : "border border-transparent hover:bg-white/[0.04] hover:border-white/[0.06]"
                    }`}
                  >
                    <div className="relative h-8 w-8 flex-shrink-0 overflow-hidden rounded bg-gallery-dark">
                      {meta?.thumb && <Image src={meta.thumb} alt={piece.label} fill sizes="32px" className="object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`text-[10px] font-medium truncate ${isActive ? "text-gallery-accent" : "text-gallery-light group-hover:text-gallery-white"}`}>
                        {meta?.type || piece.label}
                      </p>
                      {isActive && <p className="text-[7px] uppercase tracking-wider text-gallery-accent/40 mt-0.5">Viewing</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>

          {/* ============ MOBILE — Bottom strip ============ */}
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="fixed left-0 right-0 bottom-0 z-[75] md:hidden"
          >
            <div className="flex items-center justify-between gap-2 bg-[#0c0a08]/95 px-3 py-2 backdrop-blur-xl border-t border-white/[0.06]">
              {showContinueTour && (
                <button onClick={onContinueTour} className="rounded-full bg-gallery-accent px-3 py-1.5 text-[9px] font-medium uppercase tracking-wider text-gallery-black">
                  Continue Tour
                </button>
              )}
              {mainGalleryIdx >= 0 && (
                <button
                  onClick={() => onSelectStop(mainGalleryIdx)}
                  className={`rounded-full border px-3 py-1.5 text-[9px] font-medium uppercase tracking-wider transition-colors ${
                    isAtMainGallery ? "border-gallery-accent/60 bg-gallery-accent/10 text-gallery-accent" : "border-white/15 text-gallery-light"
                  }`}
                >
                  Main Gallery
                </button>
              )}
              {galleryIIIdx >= 0 && (
                <button
                  onClick={() => onSelectStop(galleryIIIdx)}
                  className={`rounded-full border px-3 py-1.5 text-[9px] font-medium uppercase tracking-wider transition-colors ${
                    isAtGalleryII ? "border-gallery-accent/60 bg-gallery-accent/10 text-gallery-accent" : "border-white/15 text-gallery-light"
                  }`}
                >
                  Gallery II
                </button>
              )}
              <button onClick={onClose} className="flex h-6 w-6 items-center justify-center rounded-full border border-white/10 text-gallery-muted">
                <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Scrollable thumbnail strip */}
            <div ref={stripRef} className="flex gap-2 overflow-x-auto bg-[#0c0a08]/95 px-3 pb-6 pt-2 backdrop-blur-xl no-scrollbar" style={{ WebkitOverflowScrolling: "touch" }}>
              {pieces.map((piece) => {
                const meta = STOP_META[piece.label];
                const isActive = currentLabel === piece.label;
                return (
                  <button
                    key={piece.index}
                    data-active={isActive}
                    onClick={() => onSelectStop(piece.index)}
                    className={`flex-shrink-0 rounded-lg transition-all ${isActive ? "ring-2 ring-gallery-accent" : "ring-1 ring-white/10"}`}
                    style={{ width: "70px" }}
                  >
                    <div className="relative h-14 w-full overflow-hidden rounded-t-lg bg-gallery-dark">
                      {meta?.thumb && <Image src={meta.thumb} alt={piece.label} fill sizes="70px" className="object-cover" />}
                    </div>
                    <div className={`rounded-b-lg px-1 py-1 ${isActive ? "bg-gallery-accent/20" : "bg-black/60"}`}>
                      <p className={`text-[6px] font-medium leading-tight truncate ${isActive ? "text-gallery-accent" : "text-gallery-light"}`}>
                        {meta?.type || piece.label}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
