import { Pause, Play } from "@phosphor-icons/react";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";

import {
  motionOff,
  motionPaused,
  onMotionChange,
  setMotionPaused,
  startMotion,
} from "@/components/scene/engine";
import { cn } from "@/lib/utils";

import { Counter } from "./motion";

/** True when the visitor's system asks for less motion, or the visitor paused it on this site. */
export const useMotionOff = () => useSyncExternalStore(onMotionChange, motionOff, () => false);

/** Leans towards the pointer like a card held in the hand; a soft light follows. */
export function Tilt({
  children,
  className,
  strength = 7,
}: {
  children: ReactNode;
  className?: string;
  /** degrees */
  strength?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const set = (x: number, y: number) => {
    const s = ref.current?.style;
    s?.setProperty("--rx", `${(-y * strength).toFixed(2)}deg`);
    s?.setProperty("--ry", `${(x * strength).toFixed(2)}deg`);
    s?.setProperty("--lx", `${((x + 1) * 50).toFixed(1)}%`);
    s?.setProperty("--ly", `${((y + 1) * 50).toFixed(1)}%`);
  };
  return (
    <div
      ref={ref}
      className={cn("tilt", className)}
      onPointerMove={(e) => {
        if (e.pointerType === "touch" || motionOff()) return;
        const b = e.currentTarget.getBoundingClientRect();
        set(((e.clientX - b.left) / b.width) * 2 - 1, ((e.clientY - b.top) / b.height) * 2 - 1);
      }}
      onPointerLeave={() => set(0, 0)}
    >
      <div className="tilt-body">
        {children}
        <span aria-hidden className="tilt-light" />
      </div>
    </div>
  );
}

/** A figure from the site copy, such as "14". Quantities count up; years and words stay. */
export function Figure({ children, className }: { children: string; className?: string }) {
  const parts = children.match(/^(\D*)(\d{1,3})(\D*)$/);
  return parts ? (
    <Counter
      prefix={parts[1] ?? ""}
      value={Number(parts[2])}
      suffix={parts[3] ?? ""}
      {...(className ? { className } : {})}
    />
  ) : (
    <span className={className}>{children}</span>
  );
}

/** Stops and starts everything that moves by itself. The choice is remembered on this device. */
export function MotionSwitch() {
  useEffect(startMotion, []);
  const paused = useSyncExternalStore(onMotionChange, motionPaused, () => false);
  const Icon = paused ? Play : Pause;
  return (
    <button
      type="button"
      className="motion-switch"
      aria-label={paused ? "Play motion" : "Pause motion"}
      title={paused ? "Play motion" : "Pause motion"}
      onClick={() => setMotionPaused(!paused)}
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
}
