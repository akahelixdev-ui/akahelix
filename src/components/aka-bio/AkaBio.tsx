import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { clamp, damp, motionOff, onMotionChange } from "@/components/scene/engine";
import { benchFilm } from "@/components/scene/photo";
import { routeScene, place, type RouteState, type Stop } from "@/components/scene/route";
import { SceneCanvas } from "@/components/scene/SceneCanvas";

import body from "./aka-bio-body.html?raw";
import "./aka-bio.css";

declare global {
  interface Window {
    AKX_MANUAL?: boolean;
    AKABio?: { run: () => void };
    AKXCitations?: { run: () => void };
  }
}

const html = { __html: body };

/**
 * The AKA-BIO profile: finished text, drawings and research pages, exactly as in the preview.
 * The two scripts draw the route map, open the research pages and refresh the citation figures.
 */
export function AkaBio() {
  const [spots, setSpots] = useState<{ bench: HTMLElement; map: RouteMap } | null>(null);
  useEffect(() => {
    let alive = true;
    window.AKX_MANUAL = true; // the scripts wait until the page is on screen
    void Promise.all([import("./aka-bio.js"), import("./akx-citations.js")]).then(() => {
      if (!alive) return;
      window.AKABio?.run();
      window.AKXCitations?.run();
      const bench = document.querySelector<HTMLElement>(".aka-bench");
      const map = document.querySelector<RouteMap>(".aka-map");
      if (bench && map) setSpots({ bench, map });
    });
    const stops = [rise(), unfold()];
    return () => {
      alive = false;
      stops.forEach((stop) => stop());
    };
  }, []);

  // The text stays one finished piece of HTML; only the two scenes are placed into it.
  const text = useMemo(() => <div className="pt-14 md:pt-16" dangerouslySetInnerHTML={html} />, []);
  return (
    <>
      {text}
      {spots &&
        createPortal(<SceneCanvas className="absolute inset-0" make={benchFilm} />, spots.bench)}
      {spots && createPortal(<RouteScene map={spots.map} />, spots.map)}
    </>
  );
}

type RouteMap = HTMLElement & { land?: Uint8Array };

/** The route on a map of light. The links to the ten places light up their stop, as before. */
function RouteScene({ map }: { map: RouteMap }) {
  const [state] = useState<RouteState>(() => ({ hot: -1 }));
  const [hot, setHot] = useState(-1);

  useEffect(() => {
    const over = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.<HTMLElement>(".aka-stops a");
      state.hot = a && !/out|leave/.test(e.type) ? Number(a.dataset["stop"]) : -1;
      setHot(state.hot);
    };
    const kinds = ["mouseover", "mouseout", "focusin", "focusout"];
    const root = map.closest(".aka");
    kinds.forEach((k) => root?.addEventListener(k, over));
    return () => kinds.forEach((k) => root?.removeEventListener(k, over));
  }, [map, state]);

  return (
    <SceneCanvas
      className="absolute inset-0"
      signal={hot}
      onReady={() => map.classList.add("is-3d")}
      make={() => {
        const stops = (JSON.parse(map.dataset["stops"] ?? "[]") as [number, number, string][]).map(
          ([lon, lat, name]): Stop => ({ lon, lat, name }),
        );
        const pins = [...map.querySelectorAll<HTMLElement>(".aka-pins span")].map((el) => ({
          el,
          stop: stops.find((s) => s.name === el.textContent),
        }));
        return routeScene(map.land ?? new Uint8Array(), stops, state, (project) => {
          if (!map.classList.contains("is-3d")) return;
          for (const { el, stop } of pins) {
            if (!stop) continue;
            const p = project(place(stop.lon, stop.lat));
            el.style.left = `${Math.min(p.x, map.clientWidth - 44).toFixed(1)}px`;
            el.style.top = `${p.y.toFixed(1)}px`;
          }
        });
      }}
    />
  );
}

/** Headings and the map rise as they come into the window. Without motion they simply stand. */
function rise() {
  if (motionOff() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const cards = document.querySelectorAll(".aka .aka-sec h2, .aka .aka-map");
  const seen = new IntersectionObserver(
    (list) => {
      for (const e of list)
        if (e.isIntersecting) {
          e.target.classList.add("aka-risen");
          seen.unobserve(e.target);
        }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  cards.forEach((c) => {
    if (c.getBoundingClientRect().top < window.innerHeight) return;
    c.classList.add("aka-rise");
    seen.observe(c);
  });
  return () => seen.disconnect();
}

/**
 * The cards of the timeline unfold with the scrolling: `--in` runs from 0, below the window, to 1,
 * where the card is ready to read. An unfolded card stays. Links, the keyboard and printing never
 * wait for it, and without motion or without this script the cards simply stand.
 */
function unfold() {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cards = [...document.querySelectorAll<HTMLElement>(".aka .aka-step")];
  const open = new Map<HTMLElement, number>();
  if (!calm && !motionOff())
    for (const c of cards)
      if (c.getBoundingClientRect().top > window.innerHeight * 0.9) {
        open.set(c, 0);
        c.classList.add("aka-folded");
      }

  const done = (c: HTMLElement) => {
    open.delete(c);
    c.classList.remove("aka-folded");
    c.style.removeProperty("--in");
  };
  const all = () => [...open.keys()].forEach(done);
  let frame = 0;
  let last = 0;
  const step = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame = 0;
    let moving = false;
    for (const [c, v] of open) {
      // the place of the card in the page, whatever its own movement does to it
      const box = c.parentElement!.getBoundingClientRect();
      if (!box.height) continue; // a research page is open instead
      const goal = clamp((window.innerHeight * 0.96 - box.top - c.offsetTop) / reach());
      const next = damp(v, goal, 9, dt);
      if (next > 0.995) done(c);
      else {
        open.set(c, next);
        c.style.setProperty("--in", next.toFixed(4));
        moving ||= Math.abs(goal - next) > 0.002;
      }
    }
    if (moving) wake();
  };
  const reach = () => Math.min(window.innerHeight * 0.38, 360);
  const wake = () => {
    if (frame || !open.size) return;
    if (performance.now() - last > 100) last = performance.now() - 16;
    frame = requestAnimationFrame(step);
  };
  const focus = (e: FocusEvent) => {
    const c = (e.target as Element | null)?.closest<HTMLElement>(".aka-folded");
    if (c) done(c);
  };
  window.addEventListener("scroll", wake, { passive: true });
  window.addEventListener("resize", wake);
  window.addEventListener("beforeprint", all);
  document.addEventListener("focusin", focus);
  const quiet = onMotionChange(() => motionOff() && all());
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", wake);
    window.removeEventListener("resize", wake);
    window.removeEventListener("beforeprint", all);
    document.removeEventListener("focusin", focus);
    quiet();
    all();
  };
}
