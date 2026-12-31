import { CaretDown } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

import strandTall from "@/assets/stages/tall-lit.webp";
import strandWide from "@/assets/stages/wide-lit.webp";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { stagePlace, stagesFilm, type StagesState } from "@/components/scene/stages";
import { SectionHead } from "@/components/site/Section";
import { home } from "@/content/site";
import { cn } from "@/lib/utils";

const WORDS = {
  y: "We run this stage",
  m: "If your test menu needs it",
  n: "Usually not needed",
} as const;
type Mark = keyof typeof WORDS;

/** The visitor picks a goal; the eight stages show which ones it takes. */
export function StageFinder() {
  const w = home.stages;
  const [goal, setGoal] = useState(0);
  const picked = w.goals[goal]?.marks ?? "";
  const marks = w.stages.map((_, i) => (picked[i] ?? "n") as Mark);
  const run = marks.filter((m) => m === "y").length;
  const maybe = marks.filter((m) => m === "m").length;

  return (
    <section
      id="stages"
      className="surface-blue relative scroll-mt-16 overflow-hidden pt-24 md:pt-36"
      aria-labelledby="h-stages"
    >
      <div className="container-x relative z-10">
        <SectionHead n="02" title={w.title} id="h-stages" body={w.text} tone="blue" />
      </div>
      <Strand marks={marks} />
      <div className="container-x relative z-10 pb-24 md:pb-36">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
          <fieldset>
            <legend className="label-mono mb-4 text-on-blue-muted">Your goal</legend>
            <div className="space-y-1.5">
              {w.goals.map((g, i) => (
                <label
                  key={g.label}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-3 rounded-[4px] border px-4 py-3 text-[0.9375rem] leading-snug transition-colors duration-300 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-on-blue",
                    i === goal
                      ? "border-on-blue bg-on-blue text-ink"
                      : "border-on-blue-line hover:bg-on-blue/12",
                  )}
                >
                  <input
                    type="radio"
                    name="stage-goal"
                    checked={i === goal}
                    onChange={() => setGoal(i)}
                    className="size-4 shrink-0 accent-blue"
                  />
                  <span>{g.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <p className="mb-4 text-[1.0625rem]" aria-live="polite">
              <strong className="font-medium">
                {run} {run === 1 ? "stage" : "stages"}
              </strong>
              {maybe > 0 && `, plus ${maybe} if your test menu needs them`}
            </p>
            <ol className="space-y-1.5">
              {w.stages.map((s, i) => {
                const mark = marks[i]!;
                return (
                  <li key={s.name}>
                    <details
                      className={cn(
                        "group/stage rounded-[4px] transition-colors duration-500",
                        mark === "y" && "bg-paper text-ink",
                        mark === "m" &&
                          "bg-blue-deep outline outline-1 -outline-offset-1 outline-on-blue-line",
                        mark === "n" && "outline outline-1 -outline-offset-1 outline-on-blue-line",
                      )}
                    >
                      <summary className="flex cursor-pointer list-none items-center gap-4 rounded-[4px] px-4 py-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-blue md:px-5 [&::-webkit-details-marker]:hidden">
                        <span aria-hidden className="numeral w-6 shrink-0 text-[1.75rem]">
                          {i + 1}
                        </span>
                        <span className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-5">
                          <span className="block">
                            <strong className="block font-medium tracking-[-0.02em]">
                              {s.name}
                            </strong>{" "}
                            <span className="block text-[0.875rem] leading-snug opacity-80">
                              {s.short}
                            </span>
                          </span>
                          <em
                            className={cn(
                              "label-mono mt-2 block not-italic sm:mt-0 sm:text-right",
                              mark === "y" ? "text-blue" : "text-on-blue-muted",
                            )}
                          >
                            {WORDS[mark]}
                          </em>
                        </span>
                        <CaretDown
                          aria-hidden
                          className="size-4 shrink-0 transition-transform duration-300 group-open/stage:rotate-180"
                        />
                      </summary>
                      <dl className="space-y-4 px-4 pb-6 pt-1 text-[0.9375rem] leading-relaxed md:pl-[3.75rem] md:pr-8">
                        <div>
                          <dt className="label-mono mb-1 opacity-75">What we do</dt>
                          <dd>{s.does}</dd>
                        </div>
                        <div>
                          <dt className="label-mono mb-1 opacity-75">You receive</dt>
                          <dd>{s.get}</dd>
                        </div>
                      </dl>
                    </details>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The eight stages as eight stretches of one DNA molecule: the chosen goal switches their lamps. */
function Strand({ marks }: { marks: Mark[] }) {
  const [state] = useState<StagesState>(() => ({ marks }));
  useEffect(() => {
    state.marks = marks;
  });
  return (
    <div className="stage-strand" aria-hidden>
      <SceneCanvas
        className="absolute inset-0"
        signal={marks.join("")}
        make={() => stagesFilm(state)}
        fallback={
          <picture>
            <source media="(width < 48rem)" srcSet={strandTall} />
            <img src={strandWide} alt="" loading="lazy" decoding="async" />
          </picture>
        }
      />
      {marks.map((m, i) => (
        <span
          key={i}
          data-mark={m}
          className="stage-strand-name"
          style={{ left: `${(stagePlace(i) * 100).toFixed(2)}%` }}
        >
          <b>{i + 1}</b>
          <span>{home.stages.stages[i]!.name}</span>
        </span>
      ))}
    </div>
  );
}
