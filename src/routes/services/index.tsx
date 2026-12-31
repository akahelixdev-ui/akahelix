import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import metaphase from "@/assets/metaphase-spread.jpg";
import { Coverage, Standards } from "@/components/home/HomeSections";
import { LabDrawing } from "@/components/home/LabPlan";
import { LabView } from "@/components/scene/LabView";
import { TextLink } from "@/components/site/Cta";
import { FadeUp } from "@/components/site/motion";
import { PageHero } from "@/components/site/Section";
import { home, pageHead } from "@/content/site";

export const Route = createFileRoute("/services/")({
  head: () => pageHead({ title: "Services | AKAHELIX", description: home.aim.text }, "/services"),
  component: ServicesPage,
});

const STAGES = home.stages.stages;

/** The eight stages in full. Beside them the laboratory grows with the stage being read. */
function Stages() {
  const list = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(1);

  useEffect(() => {
    const read = () => {
      const middle = window.innerHeight * 0.6;
      const passed = [...(list.current?.children ?? [])].filter(
        (li) => li.getBoundingClientRect().top < middle,
      ).length;
      setAt(Math.max(1, passed));
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);

  return (
    <div className="service-stages">
      <div className="service-lab" aria-hidden>
        <LabView stage={at} className="absolute inset-0" fallback={<LabDrawing at={at} />} />
        <span className="numeral service-lab-number">{at}</span>
      </div>
      <ol ref={list} className="border-t border-border">
        {STAGES.map((s, i) => (
          <li
            key={s.name}
            id={`stage-${i + 1}`}
            data-now={at === i + 1 || undefined}
            className="service-stage"
          >
            <FadeUp className="py-10 md:py-16">
              <span aria-hidden className="numeral block text-[clamp(3.5rem,6vw,5.5rem)] text-blue">
                {i + 1}
              </span>
              <h2 className="display-lg mt-5">{s.name}</h2>
              <p className="mt-2 text-[1.0625rem] text-muted-foreground">{s.short}</p>
              <dl className="mt-8 grid gap-6">
                <div>
                  <dt className="label-mono mb-1.5 text-muted-foreground">What we do</dt>
                  <dd className="leading-relaxed">{s.does}</dd>
                </div>
                <div>
                  <dt className="label-mono mb-1.5 text-muted-foreground">You receive</dt>
                  <dd className="leading-relaxed">{s.get}</dd>
                </div>
              </dl>
            </FadeUp>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The eight stages, then what we cover and the bodies that inspect. */
function ServicesPage() {
  return (
    <>
      <PageHero label="Services" title={home.aim.title} lede={home.aim.text} image={metaphase} />
      <section className="container-x pb-24 md:pb-36" aria-label="The eight stages">
        <p className="mb-12 max-w-[60ch] text-[1.0625rem] leading-relaxed">{home.stages.text}</p>
        <Stages />
        <p className="mt-10 flex flex-wrap gap-8">
          <TextLink href="/#stages" className="text-blue">
            {home.aim.items[1]!.button}
          </TextLink>
          <TextLink href="/#tests" className="text-blue">
            {home.doors.items[0]!.button}
          </TextLink>
        </p>
      </section>
      <Coverage n="01" />
      <Standards n="02" />
    </>
  );
}
