import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import { motionOff, onMotionChange, startMotion } from "./engine";

/**
 * A short silent film that fills its parent. It loads when it comes near, plays only while it is on
 * screen, and rests when motion is off; without a film yet, or with reduced motion, `poster` shows.
 * With `again` (seconds) the film plays through once and then repeats only what follows that moment.
 * `opening`, the first picture of the film, stands in for `poster` until the film begins, so that a
 * film seen on arrival does not start by giving away its end.
 */
export function Footage({
  src,
  poster,
  opening,
  again = 0,
  className,
}: {
  src: string;
  poster: string;
  opening?: string;
  again?: number;
  className?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    startMotion();
    let seen = false;
    const decide = () => {
      if (motionOff() || !seen) return v.pause();
      if (!v.src) v.src = src;
      v.play().catch(() => {}); // a phone that saves power may refuse: the poster stays
    };
    const repeat = () => {
      v.currentTime = again;
      decide();
    };
    const show = () => (v.dataset["on"] = "true");
    const near = new IntersectionObserver(
      ([e]) => {
        seen = !!e?.isIntersecting;
        decide();
      },
      { rootMargin: "60px" },
    );
    near.observe(v);
    v.addEventListener("ended", repeat);
    v.addEventListener("playing", show);
    const off = onMotionChange(decide);
    return () => {
      off();
      near.disconnect();
      v.removeEventListener("ended", repeat);
      v.removeEventListener("playing", show);
      v.pause();
    };
  }, [src, again]);

  return (
    <span aria-hidden className={cn("footage", className)}>
      <img src={poster} alt="" loading="lazy" decoding="async" />
      {opening && <img src={opening} alt="" className="footage-opening" />}
      <video ref={video} muted playsInline preload="none" tabIndex={-1} disablePictureInPicture />
    </span>
  );
}
