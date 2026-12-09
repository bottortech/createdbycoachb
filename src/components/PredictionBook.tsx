"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { getPublishedPredictions } from "@/data/predictions";
import { PREDICTION_STATUS_META, type PredictionMeta } from "@/types/prediction";

// The AI Predictions book: the reader that opens from the book on the lectern
// in the gallery's AI Predictions Wing. Spread 0 is the title page and the
// contents; each prediction after that gets one spread (the idea on the left,
// its framework and examples on the right). On a phone the two pages of a
// spread stack into one scrolling page.

const PAPER = "#f3ead7";
const INK = "#2a2118";
const MUTED = "#6f604b";
const GOLD = "#a8822f";
const LEATHER = "#3b2215";
const SERIF = 'Georgia, "Times New Roman", serif';

const fmtDate = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

function Kicker({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase" style={{ color: GOLD, letterSpacing: "0.32em" }}>
      {children}
    </p>
  );
}

function Status({ p }: { p: PredictionMeta }) {
  const meta = PREDICTION_STATUS_META[p.status];
  return (
    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase" style={{ color: meta.color, letterSpacing: "0.16em" }}>
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: meta.color }} />
      {meta.label}
    </span>
  );
}

function Page({ children, side, folio }: { children: ReactNode; side: "left" | "right"; folio?: string }) {
  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col px-6 pb-10 pt-8 md:overflow-y-auto md:px-9"
      style={{
        background: PAPER,
        boxShadow:
          side === "left"
            ? "inset -22px 0 28px -22px rgba(60,40,20,0.45)"
            : "inset 22px 0 28px -22px rgba(60,40,20,0.45)",
      }}
    >
      {children}
      {folio && (
        <p className="absolute bottom-3 left-0 right-0 text-center text-[10px]" style={{ color: MUTED, fontFamily: SERIF }}>
          {folio}
        </p>
      )}
    </div>
  );
}

interface PredictionBookProps {
  /** Spread to show (0 = title + contents, n = the nth prediction), or null when closed. */
  spread: number | null;
  onSpreadChange: (spread: number) => void;
  onClose: () => void;
}

export default function PredictionBook({ spread, onSpreadChange, onClose }: PredictionBookProps) {
  const open = spread !== null;
  const predictions = getPublishedPredictions();
  const last = predictions.length;
  const [dir, setDir] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (to: number) => {
      if (spread === null || to < 0 || to > last || to === spread) return;
      setDir(to > spread ? 1 : -1);
      onSpreadChange(to);
      scroller.current?.scrollTo({ top: 0 });
    },
    [spread, last, onSpreadChange]
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go((spread ?? 0) + 1);
      else if (e.key === "ArrowLeft") go((spread ?? 0) - 1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    // Capture phase so the gallery's own arrow-key walking doesn't also fire.
    window.addEventListener("keydown", onKey, true);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = "";
    };
  }, [open, spread, go, onClose]);

  // Swipe between spreads on touch screens.
  const touch = useRef<{ x: number; y: number } | null>(null);

  const p = spread && spread > 0 ? predictions[spread - 1] : null;

  const left = p ? (
    <Page side="left" folio={`${(spread ?? 0) * 2 + 1}`}>
      <div className="flex flex-wrap items-center gap-3">
        <Kicker>AI Prediction {p.number}</Kicker>
        <Status p={p} />
      </div>
      <h2 className="mt-4 text-[28px] leading-tight md:text-[32px]" style={{ color: INK, fontFamily: SERIF }}>
        {p.title}
      </h2>
      <p className="mt-2 text-xs" style={{ color: MUTED }}>
        {fmtDate(p.date)} · {p.category}
        {p.lastUpdated && p.lastUpdated !== p.date && <> · Updated {fmtDate(p.lastUpdated)}</>}
      </p>
      <div className="my-6 h-px w-16" style={{ background: GOLD }} />
      <Kicker>The Prediction</Kicker>
      <p className="mt-3 text-[17px] leading-relaxed" style={{ color: INK, fontFamily: SERIF }}>
        {p.coreIdea}
      </p>
      {p.tags.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-2">
          {p.tags.map((t) => (
            <span key={t} className="rounded-full border px-3 py-1 text-[10px] font-medium" style={{ borderColor: "rgba(168,130,47,0.4)", color: GOLD }}>
              {t}
            </span>
          ))}
        </div>
      )}
    </Page>
  ) : (
    <Page side="left" folio="i">
      <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
        <Kicker>Created by Coach B</Kicker>
        <h2 className="mt-5 text-[40px] leading-none md:text-[48px]" style={{ color: INK, fontFamily: SERIF }}>
          AI Predictions
        </h2>
        <p className="mt-3 text-sm italic" style={{ color: MUTED, fontFamily: SERIF }}>
          A living archive
        </p>
        <div className="my-6 h-px w-16" style={{ background: GOLD }} />
        <p className="max-w-[300px] text-sm leading-relaxed" style={{ color: INK, fontFamily: SERIF }}>
          Where AI is taking us, written down and dated so it can be checked. Each prediction is tracked as the
          evidence comes in, from watching to confirmed.
        </p>
        <p className="mt-6 text-[10px] uppercase" style={{ color: MUTED, letterSpacing: "0.2em" }}>
          A new entry on the 27th of every month
        </p>
      </div>
    </Page>
  );

  const right = p ? (
    <Page side="right" folio={`${(spread ?? 0) * 2 + 2}`}>
      {p.framework.length > 0 && (
        <>
          <Kicker>The Framework</Kicker>
          <ol className="mt-4 space-y-4">
            {p.framework.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px]"
                  style={{ borderColor: GOLD, color: GOLD, fontFamily: SERIF }}
                >
                  {i + 1}
                </span>
                <div>
                  <p className="text-sm font-semibold" style={{ color: INK }}>{step.stage}</p>
                  <p className="mt-1 text-[13px] leading-relaxed" style={{ color: MUTED }}>{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
      {p.examples.length > 0 && (
        <>
          <div className="mt-7"><Kicker>Examples</Kicker></div>
          <ul className="mt-3 space-y-2">
            {p.examples.map((ex, i) => (
              <li key={i} className="flex gap-3 text-[13px] leading-relaxed" style={{ color: MUTED }}>
                <span style={{ color: GOLD }}>—</span>
                <span>{ex}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-8">
        <Link
          href={`/predictions/${p.slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium transition-opacity hover:opacity-90"
          style={{ background: LEATHER, color: PAPER }}
        >
          Read the full article
          <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
          </svg>
        </Link>
      </div>
    </Page>
  ) : (
    <Page side="right" folio="ii">
      <Kicker>Contents</Kicker>
      {predictions.length === 0 ? (
        <p className="mt-4 text-sm" style={{ color: MUTED }}>The first entry is on its way.</p>
      ) : (
        <ol className="mt-4">
          {predictions.map((q, i) => (
            <li key={q.slug}>
              <button
                type="button"
                onClick={() => go(i + 1)}
                className="group flex w-full items-baseline gap-3 border-b py-3 text-left"
                style={{ borderColor: "rgba(111,96,75,0.2)" }}
              >
                <span className="w-9 shrink-0 text-xs" style={{ color: GOLD, fontFamily: SERIF }}>{q.id}</span>
                <span className="flex-1 text-[15px] group-hover:underline" style={{ color: INK, fontFamily: SERIF }}>
                  {q.title}
                </span>
                <span
                  className="h-2 w-2 shrink-0 self-center rounded-full"
                  style={{ background: PREDICTION_STATUS_META[q.status].color }}
                  title={PREDICTION_STATUS_META[q.status].label}
                />
              </button>
            </li>
          ))}
        </ol>
      )}
    </Page>
  );

  const navBtn =
    "flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md transition-colors hover:border-[#c9a84c]/60 hover:text-[#c9a84c] disabled:opacity-25 disabled:hover:border-white/15 disabled:hover:text-white";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="AI Predictions book"
        >
          <motion.div
            initial={{ scale: 0.94, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, y: 12, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
            onTouchEnd={(e) => {
              const t = touch.current;
              touch.current = null;
              if (!t) return;
              const dx = e.changedTouches[0].clientX - t.x;
              const dy = e.changedTouches[0].clientY - t.y;
              if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go((spread ?? 0) + (dx < 0 ? 1 : -1));
            }}
            className="relative w-full max-w-[1040px] rounded-xl p-2 shadow-[0_60px_120px_-30px_rgba(0,0,0,0.95)] md:p-3"
            style={{ background: LEATHER, perspective: 1600 }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close the book"
              className="absolute -top-3 -right-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/80 text-white transition-colors hover:text-[#c9a84c]"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <div
              ref={scroller}
              className="relative h-[min(78vh,640px)] overflow-y-auto overscroll-contain rounded-md md:overflow-hidden"
            >
              <AnimatePresence mode="wait" initial={false} custom={dir}>
                <motion.div
                  key={spread}
                  custom={dir}
                  variants={{
                    enter: (d: number) => ({ rotateY: d * -14, x: d * 40, opacity: 0 }),
                    center: { rotateY: 0, x: 0, opacity: 1 },
                    exit: (d: number) => ({ rotateY: d * 14, x: d * -40, opacity: 0 }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="flex min-h-full flex-col md:h-full md:flex-row"
                >
                  {left}
                  <div className="hidden w-px md:block" style={{ background: "rgba(60,40,20,0.35)" }} />
                  {right}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>

          <div className="mt-4 flex items-center gap-4" onClick={(e) => e.stopPropagation()}>
            <button type="button" className={navBtn} onClick={() => go((spread ?? 0) - 1)} disabled={!spread} aria-label="Previous page">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => go(0)}
              className="min-w-[120px] text-center text-[10px] font-medium uppercase text-white/70 hover:text-[#c9a84c]"
              style={{ letterSpacing: "0.22em" }}
            >
              {p ? `${spread} of ${last} · Contents` : "Contents"}
            </button>
            <button type="button" className={navBtn} onClick={() => go((spread ?? 0) + 1)} disabled={spread === last} aria-label="Next page">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
