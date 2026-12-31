import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";

import heroDna from "@/assets/hero-dna.jpg";
import { dnaFilm } from "@/components/scene/dna";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { Cta } from "@/components/site/Cta";
import { FadeUp, RevealText, introDelay } from "@/components/site/motion";
import { Chip } from "@/components/site/Section";
import { company, home } from "@/content/site";

/** A living DNA molecule fills the first screen; the words stand in front of it. */
export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "-18%"]);
  const opacity = useTransform(scrollYProgress, [0, 0.75], [1, 0]);

  return (
    <section ref={ref} className="hero-3d">
      <SceneCanvas
        make={dnaFilm}
        className="absolute inset-0"
        fallback={
          <img src={heroDna} alt="" className="h-full w-full object-cover object-[72%_50%]" />
        }
      />
      <div aria-hidden className="hero-3d-veil" />
      <motion.div style={{ y, opacity }} className="container-x hero-3d-text">
        <FadeUp onMount delay={introDelay(0.3)} y={10}>
          <Chip tone="blue">
            {company.legal} · {company.city}
          </Chip>
        </FadeUp>
        <RevealText
          as="h1"
          onMount
          delay={introDelay(0.35)}
          stagger={0.05}
          text={home.top.title}
          className="display-xl max-w-[12ch]"
        />
        <FadeUp onMount delay={introDelay(0.8)}>
          <p className="lede max-w-[44ch] text-on-blue">{home.top.text}</p>
        </FadeUp>
        <FadeUp onMount delay={introDelay(0.95)} className="hero-3d-call">
          <Cta href={home.top.link} variant="light" size="lg">
            {home.top.button}
          </Cta>
        </FadeUp>
      </motion.div>
      <span aria-hidden className="hero-3d-cue" />
    </section>
  );
}
