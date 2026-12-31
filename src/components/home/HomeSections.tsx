import chipFilm from "@/assets/cover/chip.mp4";
import chipStill from "@/assets/cover/chip.webp";
import sectionStill from "@/assets/cover/section.webp";
import spreadStill from "@/assets/cover/spread.webp";
import bookFilm from "@/assets/doors/book.mp4";
import bookStill from "@/assets/doors/book.webp";
import doorFilm from "@/assets/doors/door.mp4";
import doorStill from "@/assets/doors/door.webp";
import labFilm from "@/assets/doors/lab.mp4";
import labStill from "@/assets/doors/lab.webp";
import personFilm from "@/assets/doors/person.mp4";
import personStill from "@/assets/doors/person.webp";
import binders from "@/assets/lab-binders.webp";
import floorplan from "@/assets/lab-model.webp";
import { Footage } from "@/components/scene/Footage";
import { micrograph } from "@/components/scene/micrograph";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { Cta, TextLink } from "@/components/site/Cta";
import { Figure, Tilt } from "@/components/site/Depth";
import { FadeUp, ImageReveal, RevealText, ScrollFillText } from "@/components/site/motion";
import { marks, Points, RichText } from "@/components/site/RichText";
import { SectionHead } from "@/components/site/Section";
import { SmartLink } from "@/components/site/SmartLink";
import { home } from "@/content/site";
import { cn } from "@/lib/utils";

const DOOR_LOOK: Record<string, string> = {
  blue: "door-blue text-on-blue focus-visible:outline-on-blue",
  ink: "door-ink text-on-blue focus-visible:outline-on-blue",
  yellow: "door-pale text-ink focus-visible:outline-blue",
  green: "door-night text-on-blue focus-visible:outline-on-blue",
};
/** What stands behind each door: a filled test plate, a chromosome, the open book, a lit room. */
const DOOR_FILM: Record<string, { src: string; poster: string; again?: number }> = {
  lab: { src: labFilm, poster: labStill },
  person: { src: personFilm, poster: personStill },
  book: { src: bookFilm, poster: bookStill },
  // opens once, then only the lamp moves
  door: { src: doorFilm, poster: doorStill, again: 3 },
};

/** The four doors: each opens on a short film. */
export function Doors() {
  const { title, items } = home.doors;
  return (
    <section className="container-x py-24 md:py-36" aria-labelledby="h-doors">
      <RevealText id="h-doors" text={title} className="display-xl mb-12 max-w-[14ch] md:mb-20" />
      <ul className="doors">
        {items.map((d, i) => (
          <li key={d.name} className="min-w-0">
            <FadeUp delay={(i % 2) * 0.12} y={60} className="h-full">
              <Tilt strength={4} className="h-full">
                <SmartLink
                  href={d.link}
                  className={cn(
                    "door group focus-visible:outline-2 focus-visible:-outline-offset-8",
                    DOOR_LOOK[d.tone],
                  )}
                >
                  <Footage className="door-film" {...(DOOR_FILM[d.art] ?? DOOR_FILM["lab"]!)} />
                  <span className="label-mono relative">{d.name}</span>
                  <span className="door-text">
                    <span className="block font-display text-[clamp(1.75rem,2.6vw,2.5rem)] leading-[1.04] tracking-[-0.045em]">
                      {d.title}
                    </span>
                    <span className="mt-3 block max-w-[40ch] text-[0.9375rem] leading-relaxed">
                      {d.text}
                    </span>
                    <span className="mt-6 inline-flex items-center gap-2 text-[0.9375rem] font-medium">
                      <span className="link-draw">{d.button}</span>
                      <span
                        aria-hidden
                        className="transition-transform duration-500 group-hover:translate-x-1"
                      >
                        →
                      </span>
                    </span>
                  </span>
                </SmartLink>
              </Tilt>
            </FadeUp>
          </li>
        ))}
      </ul>
    </section>
  );
}

const START_IMAGES = [
  {
    src: floorplan,
    alt: "Scale model of a laboratory floor with rooms in a row along one corridor",
  },
  { src: binders, alt: "A row of white and blue laboratory binders" },
];

export function WaysToStart() {
  const { title, text, items } = home.aim;
  return (
    <section className="container-x pb-24 md:pb-36" aria-labelledby="h-aim">
      <div className="grid-12 gap-y-8 pb-14 md:pb-20">
        <RevealText
          id="h-aim"
          text={title}
          className="display-lg col-span-12 max-w-[18ch] md:col-span-7"
        />
        <ScrollFillText
          text={text}
          className="col-span-12 self-end text-[1.0625rem] leading-relaxed md:col-span-4 md:col-start-9"
        />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {items.map((s, i) => (
          <FadeUp key={s.title} delay={i * 0.1} className="min-w-0">
            <div className="chamfer flex h-full flex-col bg-mist">
              <ImageReveal
                src={START_IMAGES[i]!.src}
                alt={START_IMAGES[i]!.alt}
                width={1600}
                height={960}
                parallax={4}
                className="aspect-[16/9]"
              />
              <div className="flex flex-1 flex-col p-6 md:p-9">
                <h3 className="display-md">{s.title}</h3>
                <p className="mt-4 leading-relaxed text-muted-foreground">{s.text}</p>
                <Points items={s.points} className="mt-7 mb-8 [&_svg]:text-blue" />
                <TextLink href={s.link} className="mt-auto text-blue">
                  {s.button}
                </TextLink>
              </div>
            </div>
          </FadeUp>
        ))}
      </div>
    </section>
  );
}

/** A sequencing chip while it is read, chromosomes with FISH probes, and a stained tissue section. */
function CoverPicture({ art }: { art: (typeof home.cover.items)[number]["art"] }) {
  if (art === "peaks")
    return (
      <div className="cover-scene relative">
        <Footage src={chipFilm} poster={chipStill} />
      </div>
    );
  return (
    <SceneCanvas
      className="cover-scene"
      make={() => micrograph(art)}
      fallback={
        <img
          src={art === "karyotype" ? spreadStill : sectionStill}
          alt=""
          loading="lazy"
          decoding="async"
        />
      }
    />
  );
}

export function Coverage({ n = "03" }: { n?: string }) {
  const { title, items, who } = home.cover;
  return (
    <section className="container-x py-24 md:py-36" aria-labelledby="h-cover">
      <SectionHead n={n} title={title} id="h-cover" />
      <div className="grid gap-3 md:grid-cols-3">
        {items.map((c, i) => (
          <FadeUp key={c.title} delay={i * 0.08} className="min-w-0">
            <div className="group flex h-full flex-col overflow-hidden rounded-[6px] bg-mist">
              <CoverPicture art={c.art} />
              <div className="p-6 md:p-8">
                <h3 className="text-[1.5rem] leading-tight">{c.title}</h3>
                <RichText className="mt-3 text-[0.9375rem] leading-relaxed text-muted-foreground">
                  {c.text}
                </RichText>
              </div>
            </div>
          </FadeUp>
        ))}
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {who.map((w, i) => (
          <FadeUp key={w.title} delay={i * 0.08} className="min-w-0">
            <div className="h-full rounded-[4px] bg-blue-soft p-6 md:p-8">
              <h3 className="text-[1.5rem] leading-tight">{w.title}</h3>
              <p className="mt-3 max-w-[56ch] text-[0.9375rem] leading-relaxed">{w.text}</p>
            </div>
          </FadeUp>
        ))}
      </div>
    </section>
  );
}

export function Standards({ n = "04" }: { n?: string }) {
  const { title, items, ask, text } = home.standards;
  return (
    <section className="bg-mist py-24 md:py-36" aria-labelledby="h-standards">
      <div className="container-x">
        <SectionHead n={n} title={title} id="h-standards" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {items.map((s, i) => (
            <FadeUp key={s.title} delay={i * 0.06} className="min-w-0">
              <Tilt className="h-full">
                <div className="chamfer h-full bg-paper p-6 [--cut:1.75rem]">
                  <h3 className="text-[1.625rem] text-blue">{s.title}</h3>
                  <p className="mt-3 min-h-[4.5em] text-[0.9375rem] leading-relaxed">{s.text}</p>
                  <ul className="mt-6 border-t border-border">
                    {s.points.map((p) => (
                      <li
                        key={p}
                        className="border-b border-border py-2.5 text-[0.875rem] leading-snug"
                      >
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              </Tilt>
            </FadeUp>
          ))}
        </div>
        <FadeUp>
          <p className="mt-10 max-w-[70ch] border-l-2 border-blue pl-5 text-[1.0625rem] leading-relaxed">
            <strong className="font-medium">{ask}</strong> {marks(text)}
          </p>
        </FadeUp>
      </div>
    </section>
  );
}

export function FounderPanel() {
  const f = home.founder;
  return (
    <section className="bg-ink py-24 text-on-blue md:py-36" aria-labelledby="h-founder">
      <div className="container-x grid gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <RevealText id="h-founder" text={f.name} className="display-lg" />
          <p className="label-mono mt-5 text-on-blue-muted">{f.role}</p>
          <p className="mt-8 max-w-[54ch] text-[1.0625rem] leading-relaxed">{f.text}</p>
          <p className="mt-4 max-w-[54ch] text-[1.0625rem] leading-relaxed">{f.promise}</p>
          <div className="mt-10">
            <Cta href={f.link} variant="light">
              {f.button}
            </Cta>
          </div>
        </div>
        <dl className="grid content-start gap-px bg-on-blue/20 sm:grid-cols-2">
          {f.facts.map((x) => (
            <div key={x.n} className="flex flex-col-reverse justify-end gap-6 bg-ink py-7 sm:p-7">
              <dt className="max-w-[28ch] text-[0.875rem] leading-snug text-on-blue-muted">
                {x.text}
              </dt>
              <dd className="numeral text-[clamp(3.5rem,7vw,6.5rem)]">
                <Figure>{x.n}</Figure>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
