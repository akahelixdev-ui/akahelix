import { useEffect, useRef, useState, type ReactNode } from "react";

import { labFilm, ROOMS, type LabState } from "./lab";
import { SceneCanvas } from "./SceneCanvas";

/** The laboratory after a number of stages (0 to 8), with the names of its rooms. */
export function LabView({
  stage,
  className,
  fallback,
}: {
  stage: number;
  className?: string;
  fallback: ReactNode;
}) {
  const [state] = useState<LabState>(() => ({ stage }));
  const names = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    state.stage = stage;
  }, [state, stage]);

  return (
    <div className={className} aria-hidden>
      <SceneCanvas
        signal={stage}
        className="absolute inset-0"
        fallback={fallback}
        make={() =>
          labFilm(state, (project, shown) =>
            ROOMS.forEach((room, i) => {
              const el = names.current[i];
              if (!el) return;
              const p = project(room.at);
              el.style.transform = `translate(-50%, -50%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
              const box = el.parentElement!;
              const half = el.offsetWidth / 2;
              const inside =
                p.x > half && p.x < box.clientWidth - half && p.y > 0 && p.y < box.clientHeight;
              el.style.opacity = shown > 0.9 && inside ? "1" : "0";
            }),
          )
        }
      />
      {ROOMS.map((room, i) => (
        <span
          key={room.name}
          ref={(el) => {
            names.current[i] = el;
          }}
          className="lab-room"
        >
          {room.name}
        </span>
      ))}
    </div>
  );
}
