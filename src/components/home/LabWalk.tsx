import { X } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type PointerEvent } from "react";

import { hold } from "@/components/scene/engine";
import { startWalk, type loadModel, type Mark, type Walk } from "@/components/scene/walk";
import { TOUR, type Stop } from "@/content/akahelix/tour";
import { cn } from "@/lib/utils";

/* The finished laboratory at eye level: the visitor walks through its rooms and reads what stands
   there. It opens over the page, starts exactly in the picture of the overview and ends there. */

const STOPS = TOUR.flatMap((room) => room.stops);
/** Room outlines for the small map, in metres. */
const MAP =
  "M-6.4-4.4H6.4V4.4H-6.4V.75M-6.4-4.4V-.95H-3.05M-2.1-.95H4.75M5.75-.95H6.4M-1.55-4.4V-.95M-6.4.75H.15M1.15.75H4.75M5.75.75H6.4M1.75.75V4.4";
const WALK_KEYS = ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"];
const PAGE_KEYS = ["pageup", "pagedown", "home", "end"];

export default function LabWalk({
  model,
  frame,
  calm,
  onClose,
}: {
  model: Awaited<ReturnType<typeof loadModel>>;
  /** where the overview stands in the window */
  frame: () => DOMRect | undefined;
  calm: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const markers = useRef<(HTMLButtonElement | null)[]>([]);
  const arrow = useRef<SVGPathElement>(null);
  const walk = useRef<Walk | null>(null);
  const leaving = useRef(false);
  const [phase, setPhase] = useState<"in" | "walk" | "out">("in");
  const [room, setRoom] = useState(0);
  const [stop, setStop] = useState<Stop | null>(null);
  const [hint, setHint] = useState(true);
  const [list, setList] = useState(false);
  const [touch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const here = TOUR[room]!;

  const close = useRef(onClose);
  close.current = () => {
    dialog.current?.close(); // the page can take the focus again
    onClose();
  };
  const leave = async () => {
    if (leaving.current) return;
    leaving.current = true;
    setPhase("out");
    await walk.current?.leave();
    dialog.current?.setAttribute("data-gone", "");
    window.setTimeout(() => close.current(), 450);
  };
  const exit = useRef(leave);

  useEffect(() => {
    const box = dialog.current!;
    box.showModal();
    hold(true);
    const place = (marks: (Mark | null)[]) => {
      const covers = [
        ...box.querySelectorAll(".lab-walk-panel, .lab-walk-exit, .lab-walk-map"),
      ].map((el) => el.getBoundingClientRect());
      const taken: [number, number, number][] = [];
      const order = marks
        .map((m, i) => ({ m, i }))
        .sort((a, b) => (a.m?.near ?? 99) - (b.m?.near ?? 99));
      for (const { m, i } of order) {
        const el = markers.current[i];
        if (!el) continue;
        const free =
          m &&
          !covers.some(
            (r) =>
              m.x > r.left - 12 && m.x < r.right + 12 && m.y > r.top - 12 && m.y < r.bottom + 40,
          );
        el.style.visibility = free ? "visible" : "hidden";
        if (!m || !free) continue;
        el.style.transform = `translate(-50%, -50%) translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
        // a name is shown where it does not cover the name of something nearer
        const half = (el.lastElementChild as HTMLElement).offsetWidth / 2 + 6;
        const fits =
          m.x > half &&
          m.x < window.innerWidth - half &&
          !covers.some(
            (r) =>
              m.x + half > r.left && m.x - half < r.right && m.y - 40 < r.bottom && m.y > r.top,
          ) &&
          taken.every(([x, y, w]) => Math.abs(x - m.x) > w + half || Math.abs(y - m.y) > 30);
        if (fits) taken.push([m.x, m.y, half]);
        el.toggleAttribute("data-named", fits);
      }
    };
    const w = startWalk(
      canvas.current!,
      model,
      STOPS.map((s) => s.at),
      frame,
      calm,
      {
        seen: (now) => {
          setRoom(now.room);
          place(now.marks);
          arrow.current?.setAttribute(
            "transform",
            `translate(${now.x.toFixed(2)} ${now.z.toFixed(2)}) rotate(${((now.yaw * 180) / Math.PI).toFixed(1)})`,
          );
        },
        arrived: () => setPhase("walk"),
        moved: () => setHint(false),
        lost: () => close.current(),
      },
    );
    if (!w) return close.current();
    walk.current = w;
    w.begin();

    const down = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (PAGE_KEYS.includes(key)) e.preventDefault();
      if (!WALK_KEYS.includes(key) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (key.startsWith("arrow")) e.preventDefault();
      w.key(key, true);
    };
    const up = (e: KeyboardEvent) => w.key(e.key.toLowerCase(), false);
    // the page behind keeps its place
    const wheel = (e: WheelEvent) => {
      if (!(e.target as Element).closest(".lab-walk-panel")) e.preventDefault();
    };
    box.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", w.letGo);
    box.addEventListener("wheel", wheel, { passive: false });
    return () => {
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", w.letGo);
      w.stop();
      hold(false);
    };
    // the walk is set up once, for as long as it is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // an explanation belongs to its room
  useEffect(() => {
    setStop((s) => (s && here.stops.includes(s) ? s : null));
  }, [here]);

  const inspect = (s: Stop) => {
    setStop(s);
    setList(false);
    setHint(false);
    walk.current?.inspect(s.at, s.from);
  };
  const enter = (i: number) => {
    setStop(null);
    setHint(false);
    walk.current?.room(TOUR[i]!.stand);
  };
  const next = stop && here.stops[here.stops.indexOf(stop) + 1];
  const nextRoom = (room + 1) % TOUR.length;

  // one finger or the mouse: a drag looks around, a short press walks there
  const drag = useRef<{ id: number; x: number; y: number; far: number } | null>(null);
  const press = (e: PointerEvent) => {
    if (drag.current || e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
    d.far += Math.abs(dx) + Math.abs(dy);
    [d.x, d.y] = [e.clientX, e.clientY];
    if (d.far > 6) walk.current?.turn(dx, dy);
  };
  const release = (e: PointerEvent) => {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    drag.current = null;
    if (e.type === "pointerup" && d.far <= 6) walk.current?.walkTo(e.clientX, e.clientY);
  };

  // the pad for the thumb
  const knob = useRef<HTMLSpanElement>(null);
  const steer = (e: PointerEvent) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId) && e.type === "pointermove") return;
    const box = e.currentTarget.getBoundingClientRect();
    const on = e.type === "pointerdown" || e.type === "pointermove";
    const half = box.width / 2;
    let x = on ? (e.clientX - box.left - half) / half : 0;
    let y = on ? (e.clientY - box.top - half) / half : 0;
    const long = Math.max(1, Math.hypot(x, y));
    x /= long;
    y /= long;
    walk.current?.push(x, y);
    knob.current!.style.transform = `translate(${x * half * 0.6}px, ${y * half * 0.6}px)`;
  };

  return (
    <dialog
      ref={dialog}
      className="lab-walk"
      data-phase={phase}
      data-lenis-prevent
      aria-label="Walk through the completed laboratory"
      onCancel={(e) => {
        e.preventDefault();
        void exit.current();
      }}
    >
      <canvas
        ref={canvas}
        className="lab-walk-view"
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      />
      <div className="lab-walk-marks" aria-hidden>
        {STOPS.map((s, i) => (
          <button
            key={s.name}
            ref={(el) => {
              markers.current[i] = el;
            }}
            type="button"
            tabIndex={-1}
            className={cn("lab-walk-mark", s === stop && "on")}
            onClick={() => inspect(s)}
          >
            <i />
            <span>{s.name}</span>
          </button>
        ))}
      </div>

      <button type="button" className="lab-walk-exit" onClick={() => void exit.current()}>
        <span>
          Exit<span className="lab-walk-long"> to the overview</span>
        </span>
        <X className="size-4" />
      </button>

      {phase === "walk" && (
        <>
          <div className="lab-walk-room">
            <h2 className="display-md font-normal" aria-live="polite">
              {here.name}
            </h2>
            <button
              type="button"
              className="lab-walk-more"
              aria-expanded={list}
              onClick={() => setList(!list)}
            >
              {list ? "Close" : "About this room"}
            </button>
            <div className={cn("lab-walk-panel lab-walk-list", list && "open")}>
              <p>{here.text}</p>
              <ul aria-label={`In this room: ${here.name}`}>
                {here.stops.map((s) => (
                  <li key={s.name}>
                    <button type="button" aria-pressed={s === stop} onClick={() => inspect(s)}>
                      {s.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {stop && (
            <div className="lab-walk-panel lab-walk-card">
              <div aria-live="polite">
                <h3 className="text-[1.125rem] font-medium leading-snug">{stop.name}</h3>
                <p>{stop.text}</p>
                {stop.tests && <p className="lab-walk-tests">Tests: {stop.tests.join("; ")}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="lab-walk-button"
                  onClick={() => (next ? inspect(next) : enter(nextRoom))}
                >
                  Next: {next ? next.name : TOUR[nextRoom]!.name}
                </button>
                <button type="button" className="lab-walk-button" onClick={() => setStop(null)}>
                  Close
                </button>
              </div>
            </div>
          )}

          {hint && (
            <p className="lab-walk-hint">
              {touch
                ? "Drag to look around. Tap the floor or use the round pad to walk. Tap a marker to read about it."
                : "Drag to look around. Click the floor or use W A S D and the arrow keys to walk. Click a marker to read about it."}
            </p>
          )}

          <nav className="lab-walk-rooms" aria-label="Rooms">
            {TOUR.map((r, i) => (
              <button
                key={r.name}
                type="button"
                aria-current={i === room ? "location" : undefined}
                onClick={() => enter(i)}
              >
                {r.name}
              </button>
            ))}
          </nav>

          <svg className="lab-walk-map" viewBox="-6.7 -4.7 13.4 9.4" aria-hidden>
            <path d={MAP} />
            <path ref={arrow} className="you" d="M0-.62L.42.42 0 .2-.42.42Z" />
          </svg>

          {touch && (
            <div
              className={cn("lab-walk-pad", stop && "away")}
              aria-hidden
              onPointerDown={steer}
              onPointerMove={steer}
              onPointerUp={steer}
              onPointerCancel={steer}
            >
              <span ref={knob} />
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
