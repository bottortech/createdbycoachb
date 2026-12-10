"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { FILMS } from "@/data/screening";

// Full-screen player for the Screening Room: the current film with sound and
// normal controls, plus the program to pick from. The room's own screen
// pauses while this is open (GalleryScene holds the projector).

interface ScreeningModalProps {
  /** Film index to show, or null when closed. */
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

export default function ScreeningModal({ index, onIndexChange, onClose }: ScreeningModalProps) {
  const open = index !== null;
  const video = useRef<HTMLVideoElement>(null);
  const film = index !== null ? FILMS[index] : null;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && film && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/92 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Screening Room"
        >
          <div className="w-full max-w-[1100px]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-gallery-accent">Now Showing</p>
                <h2 className="mt-1 text-xl font-light text-gallery-white sm:text-2xl">{film.title}</h2>
                <p className="mt-1 text-xs text-gallery-muted sm:text-sm">{film.caption}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white transition-colors hover:text-gallery-accent"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <video
              ref={video}
              key={film.id}
              src={film.src}
              poster={film.poster}
              controls
              autoPlay
              playsInline
              onEnded={() => onIndexChange(((index ?? 0) + 1) % FILMS.length)}
              className="aspect-video w-full rounded-lg bg-black"
            />
            <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar">
              {FILMS.map((f, i) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onIndexChange(i)}
                  className={`flex flex-shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] transition-colors ${
                    i === index
                      ? "border-gallery-accent/60 bg-gallery-accent/15 text-gallery-accent"
                      : "border-white/10 text-gallery-light hover:border-gallery-accent/40 hover:text-gallery-accent"
                  }`}
                >
                  <span className="text-gallery-muted">{i + 1}</span>
                  {f.title}
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
