import doorTallShut from "@/assets/hhf/door-tall-shut.webp";
import doorTall from "@/assets/hhf/door-tall.mp4";
import doorTallStill from "@/assets/hhf/door-tall.webp";
import doorWideShut from "@/assets/hhf/door-wide-shut.webp";
import doorWide from "@/assets/hhf/door-wide.mp4";
import doorWideStill from "@/assets/hhf/door-wide.webp";
import { Footage } from "@/components/scene/Footage";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { Cta, TextLink } from "@/components/site/Cta";
import { Tilt } from "@/components/site/Depth";
import { Gene, Person } from "@/components/site/Drawings";
import { DrawLine, DrawRule, FadeUp, RevealText, introDelay } from "@/components/site/motion";
import { bangla, marks, RichText } from "@/components/site/RichText";
import { SectionHead } from "@/components/site/Section";
import { SmartLink } from "@/components/site/SmartLink";
import { FOUNDATION, hhf } from "@/content/site";
import { cn } from "@/lib/utils";

/** Seconds until the door stands open; from there the film repeats. */
const OPEN = 3.6;

export function HhfHero() {
  const h = hhf.top;
  return (
    <section className="hhf-hero">
      <Footage
        className="hhf-film hhf-film-wide"
        src={doorWide}
        poster={doorWideStill}
        opening={doorWideShut}
        again={OPEN}
      />
      <Footage
        className="hhf-film hhf-film-tall"
        src={doorTall}
        poster={doorTallStill}
        opening={doorTallShut}
        again={OPEN}
      />
      <div aria-hidden className="hhf-hero-veil" />
      <div className="container-x hhf-hero-text">
        <FadeUp onMount delay={introDelay(0)} y={10}>
          <p className="mb-8 text-[1.25rem] tracking-[-0.02em] text-[var(--art-glow)]">{h.name}</p>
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
          <p className="mt-7 max-w-[50ch] border-l-2 border-[var(--art-glow)] pl-4 text-[0.9375rem] leading-relaxed text-on-blue-muted">
            {h.status}
          </p>
        </FadeUp>
      </div>
    </section>
  );
}

type Paper = (typeof hhf.leaflets.items)[number];

/** A title in two languages: Bangla large, English below. */
function TwoLineTitle({ id, text }: { id: string; text: string }) {
  const [first = "", second] = text.split("\n");
  return (
    <h2 id={id} className="display-lg leading-[1.2]">
      {bangla(first)}
      {second && <span className="display-md mt-3 block text-blue">{second}</span>}
    </h2>
  );
}

function Papers({ items, wide }: { items: Paper[]; wide?: boolean }) {
  return (
    <ul
      className={cn(
        "grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6",
        wide ? "lg:grid-cols-4" : "md:grid-cols-3 lg:grid-cols-5",
      )}
    >
      {items.map((x, i) => (
        <li key={x.file} className="flex min-w-0 flex-col">
          <FadeUp delay={(i % 5) * 0.07} y={44} className="flex flex-1 flex-col">
            <SmartLink
              href={x.file}
              className="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              <Tilt strength={11} className="leaflet">
                <img
                  src={x.picture}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-auto w-full bg-paper"
                />
              </Tilt>
              <strong className="mt-4 block text-[1.0625rem] font-semibold leading-snug">
                {bangla(x.title)}
              </strong>
            </SmartLink>
            <span className="mt-1.5 block text-[0.9375rem] leading-snug">{x.english}</span>
            {x.text && (
              <span className="mt-1.5 block text-[0.875rem] leading-snug text-muted-foreground">
                {bangla(x.text)}
              </span>
            )}
            <span className="mt-auto flex flex-wrap gap-2 pt-4">
              {[
                { href: x.file, label: hhf.leaflets.readText },
                { href: x.print, label: hhf.leaflets.printText },
              ].map((l) => (
                <SmartLink
                  key={l.href}
                  href={l.href}
                  className="inline-flex min-h-11 items-center rounded-full border border-blue px-4 text-[0.875rem] font-medium text-blue transition-colors hover:bg-blue hover:text-on-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {bangla(l.label)}
                  <span className="sr-only">: {x.english}</span>
                </SmartLink>
              ))}
            </span>
          </FadeUp>
        </li>
      ))}
    </ul>
  );
}

export function Leaflets() {
  const l = hhf.leaflets;
  return (
    <section
      id="leaflets"
      className="container-x scroll-mt-16 py-24 md:py-36"
      aria-labelledby="h-leaflets"
    >
      <div className="mb-14 grid gap-7 lg:grid-cols-2 lg:items-end lg:gap-20">
        <TwoLineTitle id="h-leaflets" text={l.title} />
        <p className="max-w-[58ch] leading-relaxed">{l.text}</p>
      </div>
      <Papers items={l.items} />
      <p className="mt-14 max-w-[90ch] border-t border-border pt-5 text-[0.875rem] leading-relaxed text-muted-foreground">
        {l.note}
      </p>
    </section>
  );
}

export function Posters() {
  const p = hhf.posters;
  return (
    <section
      id="posters"
      className="scroll-mt-16 bg-mist py-24 md:py-32"
      aria-labelledby="h-posters"
    >
      <div className="container-x">
        <div className="mb-14 grid gap-7 lg:grid-cols-2 lg:items-end lg:gap-20">
          <TwoLineTitle id="h-posters" text={p.title} />
          <p className="leading-relaxed">{p.text}</p>
        </div>
        <Papers items={p.items} wide />
      </div>
    </section>
  );
}

/** Where each name stands under its photo; the picture is 1240 by 850. */
const PLACES = [
  [475, 215],
  [775, 215],
  [318, 544],
  [540, 544],
  [925, 544],
] as const;

export function Story() {
  const s = hhf.story;
  return (
    <section
      id="story"
      className="container-x scroll-mt-16 py-24 md:py-36"
      aria-labelledby="h-story"
    >
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <RevealText id="h-story" text={s.title} className="display-lg max-w-[14ch]" />
        <div className="max-w-[64ch] text-[1.0625rem] leading-relaxed">
          <RichText>{s.text}</RichText>
          <p className="mt-5 font-medium">{s.sign}</p>
        </div>
      </div>
      <div className="mt-20">
        <h2 className="display-md">{s.familyTitle}</h2>
        <figure className="mt-7">
          <FadeUp y={60}>
            <svg
              viewBox="0 0 1240 850"
              role="img"
              aria-label={FOUNDATION.familyAlt}
              className="block h-auto w-full rounded-[6px]"
            >
              <image href="/hhf/family-tree.webp" width="1240" height="850" />
              {s.family.map((p, i) => {
                const [x, y] = PLACES[i] ?? PLACES[0];
                return (
                  <text
                    key={p.name}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    className="hidden fill-ink sm:block"
                  >
                    <tspan className="text-[24px] font-semibold">{p.name}</tspan>
                    <tspan x={x} dy="1.2em" className="text-[19px]">
                      {p.titles}
                    </tspan>
                  </text>
                );
              })}
            </svg>
          </FadeUp>
          {/* On a phone the names are too small inside the picture. */}
          <ul className="mt-5 grid gap-2 sm:hidden">
            {s.family.map((p) => (
              <li key={p.name}>
                <strong className="font-medium">{p.name}</strong>{" "}
                <span className="text-muted-foreground">{p.titles}</span>
              </li>
            ))}
          </ul>
        </figure>
      </div>
    </section>
  );
}

export function PromiseSection() {
  const p = hhf.promise;
  return (
    <section
      id="promise"
      className="surface-blue scroll-mt-16 py-24 md:py-32"
      aria-labelledby="h-promise"
    >
      <div className="container-x">
        <RevealText id="h-promise" text={p.title} className="display-lg" />
        <dl className="mt-14 grid gap-10 md:grid-cols-2 md:gap-20">
          {p.items.map((x, i) => (
            <FadeUp key={x.name} delay={i * 0.15} className="border-t border-on-blue-line pt-6">
              <dt className="display-lg">{x.name}</dt>
              <dd className="mt-4 max-w-[46ch] text-[1.0625rem] leading-relaxed">{x.text}</dd>
            </FadeUp>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function Learn() {
  const l = hhf.learn;
  return (
    <section
      id="learn"
      className="container-x scroll-mt-16 py-24 md:py-36"
      aria-labelledby="h-learn"
    >
      <SectionHead n="01" title={l.title} id="h-learn" body={l.text} />
      <div className="grid gap-3 md:grid-cols-2">
        {l.items.map((c) => (
          <Tilt key={c.title} strength={4}>
            <div className="chamfer flex h-full flex-col bg-blue-soft p-7 md:p-10">
              <h3 className="display-md">{c.title}</h3>
              <p className="mb-9 mt-4 max-w-[50ch] leading-relaxed">{c.text}</p>
              <TextLink href={c.link} className="mt-auto text-blue">
                {c.button}
              </TextLink>
            </div>
          </Tilt>
        ))}
      </div>
    </section>
  );
}

export function Plans() {
  const p = hhf.plans;
  return (
    <section
      id="plans"
      className="container-x scroll-mt-16 pb-24 md:pb-36"
      aria-labelledby="h-plans"
    >
      <SectionHead n="02" title={p.title} id="h-plans" body={p.text} />
      <div className="grid gap-12 md:grid-cols-2 md:gap-16">
        {p.items.map((g) => (
          <div key={g.name}>
            <h3 className="display-md text-blue">{g.name}</h3>
            <dl className="mt-5">
              {g.plans.map((x) => (
                <div key={x.need} className="border-t border-border py-6">
                  <dt className="text-[0.9375rem] text-muted-foreground">{x.need}</dt>
                  <dd className="mt-2 text-[1.1875rem] leading-snug tracking-[-0.015em]">
                    {x.plan}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <p className="mt-6 border-l-2 border-blue pl-5 font-medium">{p.note}</p>
    </section>
  );
}

export function GeneticsInPictures() {
  const e = hhf.pictures;
  return (
    <section
      id="pictures"
      className="scroll-mt-16 bg-mist py-24 md:py-36"
      aria-labelledby="h-pictures"
    >
      <div className="container-x grid gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <RevealText id="h-pictures" text={e.title} className="display-lg" />
          <p className="mt-7 max-w-[56ch] leading-relaxed">{e.text}</p>
          <ul className="mt-9 space-y-4">
            {[e.key1, e.key2].map((k, i) => (
              <li key={k} className="flex items-center gap-4">
                <svg viewBox="0 0 16 36" className="h-10 w-auto" aria-hidden>
                  <Gene x={8} y={18} changed={i === 1} />
                </svg>
                {k}
              </li>
            ))}
          </ul>
          <p className="mt-9 max-w-[56ch] text-[0.875rem] leading-relaxed text-muted-foreground">
            {e.note}
          </p>
        </div>
        <figure className="family chamfer bg-paper p-6 md:p-10">
          <div className="flex justify-center gap-10">
            <Person genes={[false, true]} />
            <Person genes={[true, false]} />
          </div>
          <p className="mt-4 text-center font-medium">{e.parents}</p>
          <DrawLine className="mx-auto mt-5 h-10 bg-blue" delay={0.4} />
          <DrawRule className="origin-center bg-blue" delay={1} />
          <ol className="grid grid-cols-3 gap-3 pt-7 text-center">
            {e.children.map((c, i) => (
              <li key={c.text} className="min-w-0">
                <FadeUp delay={1.5 + i * 0.35} y={-28}>
                  <div className="flex justify-center gap-1.5">
                    {i === 1 ? (
                      <>
                        <Person genes={[false, true]} small />
                        <Person genes={[true, false]} small />
                      </>
                    ) : (
                      <Person genes={[i === 2, i === 2]} small />
                    )}
                  </div>
                  <strong className="mt-4 block font-display text-[clamp(1.25rem,2.4vw,1.875rem)] font-normal tracking-[-0.04em] text-blue">
                    {c.n}
                  </strong>
                  <span className="mt-1 block text-[0.875rem] leading-snug">{c.text}</span>
                </FadeUp>
              </li>
            ))}
          </ol>
        </figure>
      </div>
    </section>
  );
}

export function Founders() {
  const f = hhf.founders;
  return (
    <section
      id="founders"
      className="container-x scroll-mt-16 py-24 md:py-36"
      aria-labelledby="h-founders"
    >
      <SectionHead n="03" title={f.title} id="h-founders" />
      <ul className="grid gap-3 lg:grid-cols-3">
        {f.items.map((p) => (
          <li key={p.name} className="flex flex-col rounded-[4px] border border-border p-7 md:p-8">
            <h3 className="text-[1.75rem] leading-tight">{p.name}</h3>
            <p className="label-mono mt-3 text-blue">{p.titles}</p>
            <p className="mt-7 text-[1.0625rem] leading-snug">{p.role}</p>
            <p className="mb-7 mt-4 text-[0.9375rem] leading-relaxed text-muted-foreground">
              {marks(p.work)}
            </p>
            <p className="mt-auto border-t border-border pt-4 text-[0.8125rem] leading-relaxed text-muted-foreground">
              {p.study}
            </p>
          </li>
        ))}
      </ul>
      <div className="mt-12 flex flex-wrap items-center justify-between gap-7">
        <Cta href={f.link}>{f.button}</Cta>
        <p className="max-w-[56ch] text-[0.875rem] text-muted-foreground">{f.note}</p>
      </div>
    </section>
  );
}
