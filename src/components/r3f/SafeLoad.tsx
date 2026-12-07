"use client";

import { Component, Suspense, type ReactNode } from "react";

interface BoundaryProps {
  label: string;
  onError?: (label: string) => void;
  children: ReactNode;
}

class LoadBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn(`[gallery] "${this.props.label}" failed to load — continuing without it.`, error);
    this.props.onError?.(this.props.label);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Wraps one independently loaded 3D piece (a model, artwork, sign, room).
 * If its download fails, that piece is simply left out and the rest of the
 * gallery keeps working — before, one failed file (e.g. the goat statue
 * model on a weak connection) bubbled up and replaced the whole page with
 * "This page couldn't load". While it's loading, it renders nothing, so a
 * slow piece just appears when ready instead of holding up its neighbours.
 */
export default function SafeLoad({ label, onError, children }: BoundaryProps) {
  return (
    <LoadBoundary label={label} onError={onError}>
      <Suspense fallback={null}>{children}</Suspense>
    </LoadBoundary>
  );
}
