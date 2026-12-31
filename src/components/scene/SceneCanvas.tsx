import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { show, type Film, type Handle, type Scene } from "./engine";

/**
 * A living 3D drawing. It decorates, or repeats what the text beside it says, so it is hidden from
 * screen readers. `poster` (a picture) shows until the drawing is ready; `fallback` shows only in
 * a browser that cannot draw in 3D.
 */
export function SceneCanvas({
  make,
  signal,
  className,
  poster,
  fallback,
  onReady,
}: {
  /** builds the scene, once */
  make: () => Scene | Film;
  /** when this changes, a scene at rest is drawn again */
  signal?: unknown;
  className?: string;
  poster?: ReactNode;
  fallback?: ReactNode;
  onReady?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<Handle | null>(null);
  const first = useRef({ make, onReady });
  const [state, setState] = useState<"wait" | "ready" | "off">("wait");

  useEffect(() => {
    if (!canvas.current) return;
    handle.current = show(canvas.current, first.current.make(), () => {
      setState("ready");
      first.current.onReady?.();
    });
    if (!handle.current) setState("off");
    return () => handle.current?.stop();
  }, []);

  useEffect(() => handle.current?.redraw(), [signal]);

  return (
    <div className={cn("scene", className)} data-scene={state} aria-hidden>
      {poster && <div className="scene-poster">{poster}</div>}
      {state === "off" && fallback && <div className="scene-fallback">{fallback}</div>}
      <canvas ref={canvas} />
    </div>
  );
}
