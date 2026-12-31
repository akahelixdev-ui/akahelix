import { CaretDown, Plus } from "@phosphor-icons/react";
import { useRef, useState } from "react";

import molecules from "@/assets/cta-molecules.jpg";
import { bandScene } from "@/components/scene/chromosome";
import { motionOff } from "@/components/scene/engine";
import { helixScene } from "@/components/scene/helix";
import { moleculeScene } from "@/components/scene/molecules";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { Cta, TextLink } from "@/components/site/Cta";
import { Tilt } from "@/components/site/Depth";
import { FadeUp, RevealText, introDelay } from "@/components/site/motion";
import { bangla, marks, Points, RichText } from "@/components/site/RichText";
import { Chip, SectionHead } from "@/components/site/Section";
import { SmartLink } from "@/components/site/SmartLink";
import { COURSES, imprint } from "@/content/site";
import { cn } from "@/lib/utils";

/** Widths of the eleven bands on the drawn cover. */
const BANDS = [5, 3, 6, 3, 5, 3, 4, 4, 6, 4, 3];

const PAGES = [0, 1, 2, 3, 4];

/** The book, standing in space: it leans with the pointer and its cover lifts. */
function BookDrawing() {
  const b = imprint.top;
  const ref = useRef<HTMLElement>(null);
  return (
    <figure
      ref={ref}
      className="book3d-stand"
      onPointerMove={(e) => {
        if (e.pointerType === "touch" || motionOff()) return;
        const r = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        ref.current?.style.setProperty("--by", `${(x * 34).toFixed(1)}deg`);
        ref.current?.style.setProperty("--bx", `${(-y * 18).toFixed(1)}deg`);
      }}
      onPointerLeave={() => {
        ref.current?.style.setProperty("--by", "0deg");
        ref.current?.style.setProperty("--bx", "0deg");
      }}
    >
      <div className="book3d moves">
        <span aria-hidden className="book3d-back" />
        <span aria-hidden className="book3d-block" />
        {PAGES.map((n) => (
          <span key={n} aria-hidden className="book3d-page" style={{ ["--n" as string]: n }} />
        ))}
        <span aria-hidden className="book3d-spine" />
        <div className="book3d-cover">
          <strong className="font-display text-[2.35rem] font-medium leading-[0.98] tracking-[-0.045em]">
            {b.book}
          </strong>
          <span className="mt-4 text-[0.9375rem] leading-snug text-on-blue-muted">
            {b.subtitle}
          </span>
          <span className="my-auto flex h-8 overflow-hidden rounded-full bg-on-blue" aria-hidden>
            {BANDS.map((n, i) => (
              <span
                key={i}
                style={{ flexGrow: n, animationDelay: `${i * 0.22}s` }}
                className={cn("book3d-band moves", i % 2 ? "bg-blue" : "bg-[var(--art-pale)]")}
              />
            ))}
          </span>
          <span className="font-medium">{b.author}</span>
        </div>
      </div>
      <figcaption className="mt-12 text-center text-[0.8125rem] text-on-blue-muted">
        {b.caption}
      </figcaption>
    </figure>
  );
}

export function ImprintHero() {
  const h = imprint.top;
  return (
    <section className="imprint-hero">
      <SceneCanvas
        className="absolute inset-0"
        make={() => helixScene({ wide: [3.4, 0, -7], narrow: [0, -3.4, -8], tilt: 0.95 })}
      />
      <div aria-hidden className="hero-3d-veil" />
      <div className="container-x imprint-hero-text">
        <div>
          <FadeUp onMount delay={introDelay(0)} y={10}>
            <Chip tone="blue" className="mb-8">
              AKA-Imprint
            </Chip>
          </FadeUp>
          <RevealText
            as="h1"
            onMount
            delay={introDelay(0.05)}
            text={h.title}
            className="display-xl max-w-[12ch]"
          />
          <FadeUp onMount delay={introDelay(0.45)}>
            <p className="lede mt-8 max-w-[46ch]">{h.text}</p>
            <nav aria-label="On this page" className="mt-10 flex flex-wrap gap-2">
              {h.jumps.map((j) => (
                <SmartLink
                  key={j.link}
                  href={j.link}
                  className="inline-flex min-h-11 items-center rounded-full border border-on-blue bg-blue-deep/60 px-5 text-[0.9375rem] font-medium text-on-blue transition-colors duration-300 hover:bg-on-blue hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-on-blue"
                >
                  {j.label}
                </SmartLink>
              ))}
            </nav>
          </FadeUp>
        </div>
        <FadeUp onMount delay={introDelay(0.3)} y={70} className="grid">
          <BookDrawing />
        </FadeUp>
      </div>
    </section>
  );
}

/** The parts of the book are the bands of one chromosome; a part lights up its band. */
function Parts() {
  const b = imprint.book;
  const [state] = useState(() => ({ at: -1 }));
  const [at, setAt] = useState(-1);
  const pick = (i: number) => {
    state.at = i;
    setAt(i);
  };
  return (
    <div className="book-parts">
      <SceneCanvas className="book-parts-scene" signal={at} make={() => bandScene(BANDS, state)} />
      <ol onPointerLeave={() => pick(-1)}>
        {b.parts.map((p, i) => (
          <li key={p} data-now={at === i || undefined} onPointerEnter={() => pick(i)}>
            <span aria-hidden className="label-mono w-5 text-blue">
              {i + 1}
            </span>
            <span className="text-[1.0625rem] tracking-[-0.015em]">{p}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Book() {
  const b = imprint.book;
  return (
    <section id="book" className="container-x scroll-mt-16 py-24 md:py-36" aria-labelledby="h-book">
      <SectionHead n="01" title={b.title} id="h-book" />
      <div className="grid gap-14 lg:grid-cols-2 lg:gap-20">
        <FadeUp>
          <p className="display-md">{b.about}</p>
          <h3 className="mt-12 text-[1.375rem]">{b.readersTitle}</h3>
          <p className="mt-3 max-w-[58ch] leading-relaxed text-muted-foreground">{b.readers}</p>
          <h3 className="mt-10 text-[1.375rem]">{b.statusTitle}</h3>
          <p className="mt-3 max-w-[58ch] leading-relaxed text-muted-foreground">{b.status}</p>
          <div className="mt-10">
            <Cta href={b.link}>{b.button}</Cta>
          </div>
        </FadeUp>
        <FadeUp delay={0.1}>
          <h3 className="text-[1.375rem]">{b.partsTitle}</h3>
          <Parts />
          <p className="mt-4 text-[0.875rem] text-muted-foreground">{b.partsNote}</p>
        </FadeUp>
      </div>
      <p className="mt-14 border-t border-border pt-5 text-[0.875rem] text-muted-foreground">
        {b.note}
      </p>
    </section>
  );
}

export function Courses() {
  const c = imprint.courses;
  const [at, setAt] = useState(0);
  const course = COURSES[at]!;
  const before = COURSES.slice(0, at).reduce((n, x) => n + x.modules.length, 0);

  return (
    <section
      id="courses"
      className="surface-blue scroll-mt-16 py-24 md:py-36"
      aria-labelledby="h-courses"
    >
      <div className="container-x">
        <SectionHead n="02" title={c.title} id="h-courses" tone="blue">
          <p className="text-[0.9375rem] leading-relaxed">{c.text}</p>
          <p className="mt-4 text-[0.9375rem] leading-relaxed text-on-blue-muted">{c.first}</p>
        </SectionHead>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div role="group" aria-label="Courses" className="grid content-start gap-1.5">
            {COURSES.map((x, i) => (
              <button
                key={x.title}
                type="button"
                aria-pressed={i === at}
                onClick={() => setAt(i)}
                className={cn(
                  "rounded-[4px] border p-5 text-left transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-blue",
                  i === at
                    ? "border-on-blue bg-on-blue text-ink"
                    : "border-on-blue-line hover:bg-on-blue/12",
                )}
              >
                <span className="label-mono block opacity-80">Course {i + 1}</span>{" "}
                <strong className="mt-3 block font-display text-[1.375rem] font-normal leading-tight tracking-[-0.03em]">
                  {x.title}
                </strong>
              </button>
            ))}
          </div>

          <div key={at} className="course-sheet chamfer bg-paper p-6 text-ink md:p-10">
            <div aria-hidden className="course-track">
              {COURSES.flatMap((x, c) =>
                x.modules.map((m, i) => (
                  <span
                    key={m.title}
                    data-now={c === at || undefined}
                    style={{ transitionDelay: `${i * 60}ms`, animationDelay: `${i * 90}ms` }}
                  />
                )),
              )}
            </div>
            <p className="display-md max-w-[30ch]">{course.text}</p>
            <p className="mt-5 max-w-[66ch] leading-relaxed text-muted-foreground">
              <strong className="font-medium text-ink">For</strong> {course.who}
            </p>

            {course.runTitle && (
              <div className="mt-9 rounded-[4px] bg-blue-soft p-5 md:p-7">
                <h3 className="text-[1.375rem]">{course.runTitle}</h3>
                <dl className="mt-4">
                  {course.run.map((r) => (
                    <div
                      key={r.name}
                      className="grid gap-x-6 gap-y-1 border-t border-ink/15 py-3 sm:grid-cols-[8.5rem_minmax(0,1fr)]"
                    >
                      <dt className="text-[0.9375rem] font-medium">{r.name}</dt>
                      <dd className="text-[0.9375rem] leading-relaxed">{r.text}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            <ol start={before + 1} className="mt-9 border-t border-border">
              {course.modules.map((m, i) => (
                <li key={m.title} className="border-b border-border">
                  <details className="group/mod">
                    <summary className="flex cursor-pointer list-none items-center gap-5 py-5 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                      <span aria-hidden className="numeral w-10 text-[2rem] text-blue">
                        {before + i + 1}
                      </span>
                      <strong className="flex-1 text-[1.125rem] font-medium leading-snug tracking-[-0.02em]">
                        {m.title}
                      </strong>
                      <CaretDown
                        aria-hidden
                        className="size-4 shrink-0 text-blue transition-transform duration-300 group-open/mod:rotate-180"
                      />
                    </summary>
                    <div className="pb-7 sm:pl-[3.75rem]">
                      <p className="max-w-[64ch] leading-relaxed">{m.text}</p>
                      <Points items={m.topics} className="mt-5 [&_svg]:text-blue" />
                      <p className="mt-5 text-[0.875rem] text-muted-foreground">For: {m.who}</p>
                    </div>
                  </details>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="mt-10 grid gap-6 text-[0.875rem] leading-relaxed text-on-blue-muted md:grid-cols-2">
          <p>{c.limits}</p>
          <p>{c.independence}</p>
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-7">
          <Cta href={c.link} variant="light">
            {c.button}
          </Cta>
          <TextLink href={c.file} className="text-on-blue">
            {c.fileButton}
          </TextLink>
        </div>
      </div>
    </section>
  );
}

export function Invitations() {
  const n = imprint.invitation;
  return (
    <section
      id="invitation"
      className="container-x scroll-mt-16 py-24 md:py-36"
      aria-labelledby="h-invitation"
    >
      <SectionHead n="03" kicker={n.label} title={n.title} id="h-invitation" body={n.text} />
      <div className="border-t border-border">
        {n.topics.map((t, i) => (
          <FadeUp key={t.title} delay={Math.min(i, 4) * 0.06}>
            <details open={i === 0} className="group/inv border-b border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <span className="font-display text-[clamp(1.375rem,2.4vw,2.125rem)] leading-tight tracking-[-0.035em] transition-colors group-hover/inv:text-blue group-open/inv:text-blue">
                  {t.title}
                </span>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border transition-all duration-500 group-open/inv:rotate-45 group-open/inv:border-blue group-open/inv:bg-blue group-open/inv:text-on-blue">
                  <Plus aria-hidden className="size-4" />
                </span>
              </summary>
              <div className="grid gap-x-14 gap-y-7 pb-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <div>
                  <p className="text-[1.0625rem] leading-relaxed">{t.text}</p>
                  {t.record && (
                    <p className="mt-5 border-l-2 border-blue pl-4 text-[0.875rem] leading-relaxed text-muted-foreground">
                      {t.record}
                    </p>
                  )}
                </div>
                <div>
                  <Points items={t.points} className="[&_svg]:text-blue" />
                  <div className="mt-8">
                    <Cta href={t.link} variant="outline" magnetic={false}>
                      {t.button}
                    </Cta>
                  </div>
                </div>
              </div>
            </details>
          </FadeUp>
        ))}
      </div>
      <dl className="mt-14 grid gap-px border border-border bg-border md:grid-cols-2">
        {n.rows.map((r) => (
          <div key={r.name} className="bg-paper p-6 md:p-8">
            <dt className="text-[1.25rem] tracking-[-0.03em]">{r.name}</dt>
            <dd className="mt-3 max-w-[60ch] text-[0.9375rem] leading-relaxed text-muted-foreground">
              {r.text}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-6">
        <TextLink href={n.link2} className="text-blue">
          {n.button2}
        </TextLink>
        <p className="max-w-[60ch] text-[0.875rem] text-muted-foreground">{n.note}</p>
      </div>
    </section>
  );
}

export function Birol() {
  const b = imprint.birol;
  return (
    <section id="birol" className="scroll-mt-16 bg-mist py-24 md:py-36" aria-labelledby="h-birol">
      <div className="container-x grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <Tilt strength={8} className="self-start lg:sticky lg:top-24">
          <div className="chamfer birol-panel bg-ink p-8 text-on-blue md:p-12">
            <p
              lang="bn"
              aria-hidden
              className="text-[clamp(5.5rem,11vw,9.5rem)] font-bold leading-[1.15]"
            >
              {b.bangla}
            </p>
            <p className="mt-5 font-display text-[2.5rem] leading-none tracking-[-0.02em]">
              {b.name}
            </p>
            <p className="mt-4 max-w-[26ch] text-[1.0625rem] leading-snug text-on-blue-muted">
              {b.meaning}
            </p>
          </div>
        </Tilt>
        <div>
          <RevealText id="h-birol" text={b.title} className="display-lg" />
          <p className="mt-7 max-w-[62ch] text-[1.0625rem] leading-relaxed">{b.text}</p>
          <dl className="mt-10 border-t border-rule">
            {b.items.map((x) => (
              <div
                key={x.name}
                className="grid gap-x-8 gap-y-1.5 border-b border-rule py-5 sm:grid-cols-[11rem_minmax(0,1fr)]"
              >
                <dt className="font-medium">{x.name}</dt>
                <dd className="leading-relaxed text-muted-foreground">{marks(x.text)}</dd>
              </div>
            ))}
          </dl>
          <table className="mt-10 w-full border-collapse bg-paper text-left text-[0.9375rem]">
            <caption className="pb-3 text-left font-medium">{b.tableTitle}</caption>
            <thead>
              <tr className="bg-blue text-on-blue">
                {["Type", "Gene", "OMIM"].map((x) => (
                  <th key={x} scope="col" className="px-4 py-2.5 font-medium">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.genes.map((g) => (
                <tr key={g.type} className="border-b border-border">
                  <th scope="row" className="px-4 py-3 font-medium">
                    {g.type}
                  </th>
                  <td className="px-4 py-3 italic">{g.gene}</td>
                  <td className="px-4 py-3">
                    <SmartLink
                      href={`https://omim.org/entry/${g.omim}`}
                      className="text-blue underline underline-offset-4"
                    >
                      {g.omim}
                    </SmartLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-8 border-l-2 border-blue pl-5 font-medium leading-relaxed">{b.note}</p>
          <RichText className="mt-5 text-[0.9375rem] leading-relaxed text-muted-foreground">
            {b.credit}
          </RichText>
        </div>
      </div>
    </section>
  );
}

/** How paying works. Nothing is on sale here: the page only explains the steps. */
export function BookAndPay() {
  const p = imprint.pay;
  return (
    <section
      id="pay"
      className="surface-blue relative scroll-mt-16 overflow-hidden"
      aria-labelledby="h-pay"
    >
      <SceneCanvas
        className="absolute inset-0 opacity-25"
        make={moleculeScene}
        fallback={<img src={molecules} alt="" className="h-full w-full object-cover opacity-25" />}
      />
      <div className="container-x relative py-24 md:py-32">
        <SectionHead n="04" title={p.title} id="h-pay" tone="blue">
          <p className="text-[1.0625rem] leading-relaxed">{p.text}</p>
        </SectionHead>
        <ol className="grid gap-3 md:grid-cols-3">
          {p.steps.map((s, i) => (
            <li
              key={s}
              className="rounded-[4px] border border-on-blue-line bg-blue-deep/90 p-6 md:p-7"
            >
              <span aria-hidden className="numeral block text-[4rem]">
                {i + 1}
              </span>
              <span className="mt-8 block leading-relaxed">{s}</span>
            </li>
          ))}
        </ol>
        <ul aria-label="Cards we take" className="mt-8 flex flex-wrap gap-2">
          {["American Express", "Visa", "Mastercard", "US dollars"].map((x) => (
            <li
              key={x}
              className="rounded-[4px] bg-on-blue px-4 py-2 text-[0.875rem] font-medium text-ink"
            >
              {x}
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-[70ch] text-[0.875rem] text-on-blue">{bangla(p.note)}</p>
      </div>
    </section>
  );
}
