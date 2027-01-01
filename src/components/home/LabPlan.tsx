import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";

import { LabView } from "@/components/scene/LabView";
import type { loadModel } from "@/components/scene/walk";
import { CtaArrows, ctaVariants } from "@/components/site/Cta";
import { useMotionOff } from "@/components/site/Depth";
import { home } from "@/content/site";
import { cn } from "@/lib/utils";

/* A genetics laboratory that is built stage by stage, in three dimensions, while the visitor
   scrolls or picks a stage. Below: the same laboratory as a flat drawing, for browsers without 3D. */

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const Doc = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 213)`}>
    <rect width="23" height="29" rx="1.5" />
    <path d="M5 7h13M5 12h13M5 17h7" />
    <circle className="f" cx="17" cy="22" r="3" />
  </g>
);
const Person = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <ellipse className="b" rx="17" ry="9" />
    <circle className="f" r="7" />
  </g>
);
const Tick = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle className="f" r="13" />
    <path className="t" d="M-6 0l4 5 8-9" />
  </g>
);
const Plate = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect className="b" width="44" height="30" rx="3" />
    {range(6).map((c) =>
      range(4).map((r) => (
        <circle key={`${c}-${r}`} className="f" cx={7 + c * 6} cy={6 + r * 6} r="1.7" />
      )),
    )}
  </g>
);
const Scope = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 356)`}>
    <rect className="b" width="34" height="34" rx="3" />
    <circle cx="17" cy="17" r="10" />
    <circle className="f" cx="17" cy="17" r="3.5" />
  </g>
);

const LAYERS: ReactNode[] = [
  // 1 Assess: measure the empty room
  <>
    <path className="dash" d="M40 40H560V400H40Z" />
    <path d="M40 14v12M560 14v12M40 20H560M586 40h-12M586 400h-12M580 40V400" />
  </>,
  // 2 License: certificate and permit files at the entrance
  <>
    <Doc x={64} />
    <Doc x={94} />
    <Doc x={124} />
  </>,
  // 3 Plan: walls, doors, one-way flow
  <>
    <path
      className="w"
      d="M40 212V40H560V400H40V244M40 205H180M216 205H450M486 205H560M250 40V205M40 250H268M304 250H498M534 250H560M330 250V400"
    />
    <path d="M180 205V169A36 36 0 0 1 216 205M450 205V169A36 36 0 0 1 486 205M268 250V286A36 36 0 0 0 304 250M498 250V286A36 36 0 0 0 534 250" />
    <rect className="p" x="243" y="104" width="14" height="30" />
    <path className="flow" d="M204 119H284M276 111l9 8-9 8" />
    <text x="56" y="192">
      Pre-PCR
    </text>
    <text x="268" y="192">
      Post-PCR
    </text>
    <text x="56" y="280">
      Cytogenetics
    </text>
    <text x="346" y="280">
      Records
    </text>
  </>,
  // 4 Quality: the binders
  <>
    <path d="M346 392H544" />
    {range(14).map((i) => (
      <rect
        key={i}
        className={i % 4 === 1 ? "f" : "b"}
        x={350 + i * 13.6}
        y={i % 3 ? 358 : 352}
        width="10"
        height={i % 3 ? 34 : 40}
        rx="1"
      />
    ))}
  </>,
  // 5 Molecular: hood and plate before PCR, cyclers and sequencer after
  <>
    <rect className="b" x="54" y="54" width="74" height="38" rx="2" />
    <path d="M60 84h62M66 62h50" />
    <Plate x={146} y={58} />
    {[270, 318].map((x) => (
      <g key={x}>
        <rect className="b" x={x} y="54" width="38" height="46" rx="4" />
        <rect x={x + 7} y="61" width="24" height="18" rx="2" />
        <path d={`M${x + 9} 91h20`} />
      </g>
    ))}
    <Plate x={370} y={60} />
    <rect className="b" x="430" y="54" width="112" height="56" rx="4" />
    <rect className="f" x="440" y="64" width="44" height="28" rx="2" />
    <path d="M496 68h36M496 78h36M496 88h22" />
    <path className="t" d="M444 85l6-12 5 9 6-14 6 16 5-8 6 6" />
  </>,
  // 6 Cytogenetics: incubator, microscopes, karyotype screen
  <>
    <rect className="b" x="54" y="346" width="58" height="44" rx="3" />
    <path d="M83 346v44M77 364v8M89 364v8" />
    <Scope x={126} />
    <Scope x={172} />
    <rect className="b" x="222" y="352" width="94" height="38" rx="3" />
    {range(6).map((i) => (
      <path
        key={i}
        className="chr"
        d={`M${232 + i * 13.5} ${358 + (i % 3) * 3}V384M${236.5 + i * 13.5} ${358 + (i % 3) * 3}V384`}
      />
    ))}
  </>,
  // 7 People
  <>
    <Person x={104} y={134} />
    <Person x={352} y={138} />
    <Person x={490} y={146} />
    <Person x={166} y={320} />
    <Person x={440} y={318} />
  </>,
  // 8 Inspect
  <>
    <Tick x={230} y={184} />
    <Tick x={538} y={184} />
    <Tick x={308} y={286} />
    <Tick x={538} y={288} />
  </>,
];

/** The flat drawing after a number of stages. */
export function LabDrawing({ at }: { at: number }) {
  return (
    <div className="lab-plan">
      <svg viewBox="0 0 600 414" aria-hidden>
        {LAYERS.map((layer, i) => (
          <g key={i} className={`l${i + 1}${i + 1 > at ? " off" : ""}`}>
            {layer}
          </g>
        ))}
      </svg>
    </div>
  );
}

// The walk and its model are large, so they come only when somebody asks for them.
const LabWalk = lazy(() => import("./LabWalk"));
type Model = Awaited<ReturnType<typeof loadModel>>;

/** Opens the walk through the finished laboratory. */
function WalkButton({ calm }: { calm: boolean }) {
  const button = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<"ready" | "coming" | "failed" | "never">("ready");
  const [model, setModel] = useState<Model | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const open = async () => {
    if (state === "coming") return;
    setState("coming");
    try {
      const { canWalk, loadModel } = await import("@/components/scene/walk");
      if (!canWalk()) return setState("never");
      const [data] = await Promise.all([loadModel(), import("./LabWalk")]);
      if (alive.current) setModel(data);
      setState("ready");
    } catch {
      setState("failed");
    }
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className={cn(ctaVariants({ variant: "light" }), "lab-build-walk")}
        onClick={() => void open()}
        aria-busy={state === "coming"}
      >
        {state === "coming" ? "Opening the laboratory" : "Click here to view in 3D"}
        <span className="relative flex size-9 items-center justify-center overflow-hidden rounded-full bg-blue text-on-blue">
          <CtaArrows />
        </span>
      </button>
      <span role="status" className="mt-2 block text-sm">
        {state === "failed" && "The 3D view did not load. Please try again."}
        {state === "never" && "This browser cannot show the 3D view."}
      </span>
      {model && (
        <Suspense fallback={null}>
          <LabWalk
            model={model}
            calm={calm}
            frame={() =>
              button.current
                ?.closest(".lab-build")
                ?.querySelector(".lab-build-view")
                ?.getBoundingClientRect()
            }
            onClose={() => {
              setModel(null);
              button.current?.focus({ preventScroll: true });
            }}
          />
        </Suspense>
      )}
    </>
  );
}

const STAGES = home.stages.stages;
const COUNT = STAGES.length;

/** The section stays in the window while its eight stages are scrolled through. */
export function LabBuild() {
  const section = useRef<HTMLElement>(null);
  const off = useMotionOff();
  const [scrolled, setScrolled] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [asked, setAsked] = useState(false);
  // With motion off the section has its natural height and only the buttons change the stage.
  const at = off ? (picked ?? COUNT) : scrolled;
  const hint = off ? picked === null : scrolled === 0;
  const stage = STAGES[Math.max(at, 1) - 1]!;

  useEffect(() => {
    if (off) return;
    const read = () => {
      const el = section.current;
      if (!el) return;
      const room = el.offsetHeight - window.innerHeight;
      const p = -el.getBoundingClientRect().top / room;
      setScrolled(Math.max(0, Math.min(COUNT, Math.floor(p * (COUNT + 1)))));
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, [off]);

  const go = (n: number) => {
    setAsked(true);
    setPicked(n);
    const el = section.current;
    if (off || !el) return;
    const room = el.offsetHeight - window.innerHeight;
    const top = window.scrollY + el.getBoundingClientRect().top;
    window.scrollTo({ top: top + (room * (n + 0.5)) / (COUNT + 1), behavior: "smooth" });
  };

  return (
    <section ref={section} className="lab-build" aria-label="The laboratory, stage by stage">
      <div className="lab-build-pin">
        <div
          role="img"
          className="absolute inset-0"
          aria-label={
            at
              ? `Floor plan of a genetics laboratory after stage ${at} of 8, ${stage.name}`
              : "Floor plan of a genetics laboratory before the first stage"
          }
        >
          <LabView stage={at} className="lab-build-view" fallback={<LabDrawing at={at} />} />
        </div>
        <div className="container-x lab-build-text">
          <div className="lab-build-now">
            <span aria-hidden className="numeral lab-build-number">
              <span
                className="lab-build-roll"
                style={{ transform: `translateY(${(-100 * at) / (COUNT + 1)}%)` }}
              >
                {range(COUNT + 1).map((n) => (
                  <span key={n}>{n}</span>
                ))}
              </span>
            </span>
            <p
              className="min-h-[4.5em] max-w-[26rem] text-[1.0625rem] leading-relaxed"
              aria-live={asked ? "polite" : "off"}
            >
              {hint ? (
                "Pick a stage to see what it adds to the laboratory."
              ) : (
                <span key={at} className="lab-build-line">
                  <b className="display-md mb-2 block font-normal">
                    <span className="sr-only">Stage {at}, </span>
                    {stage.name}
                    <span className="sr-only">.</span>
                  </b>{" "}
                  {stage.short}
                </span>
              )}
            </p>
            {at === COUNT && <WalkButton calm={off} />}
          </div>
          <div
            className="lab-build-stages"
            role="group"
            aria-label="Show the laboratory after each stage"
          >
            {STAGES.map((s, i) => (
              <button
                key={s.name}
                type="button"
                aria-pressed={i + 1 === at}
                onClick={() => go(i + 1)}
                className={cn("lab-build-stage", i + 1 <= at && "done")}
              >
                <b className="font-mono text-[0.6875rem] font-medium">{i + 1}</b> {s.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
