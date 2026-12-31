import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";

import planTallStill from "@/assets/plan/tall-lit.webp";
import planWideStill from "@/assets/plan/wide-lit.webp";
import { company, frame, home, LINKS, nav } from "@/content/site";

import { planFilm } from "@/components/scene/photo";
import { SceneCanvas } from "@/components/scene/SceneCanvas";

import { Cta } from "./Cta";
import { MotionSwitch } from "./Depth";
import { EASE, FadeUp, RevealText } from "./motion";
import { SmartLink } from "./SmartLink";
import { Wordmark } from "./Wordmark";

function ClosingPanel() {
  // the finished drawing, until the light moves and in a browser that cannot move it
  const still = (
    <picture>
      <source media="(width < 48rem)" srcSet={planTallStill} />
      <img src={planWideStill} alt="" className="h-full w-full object-cover" />
    </picture>
  );
  return (
    <div className="container-x">
      <div className="closing surface-blue relative overflow-hidden rounded-[6px]">
        <SceneCanvas className="absolute inset-0" make={planFilm} poster={still} fallback={still} />
        <div className="relative flex min-h-[46rem] flex-col items-center justify-center px-6 py-24 text-center md:min-h-[36rem]">
          <RevealText as="h2" text={home.call.title} className="display-xl mx-auto max-w-[14ch]" />
          <FadeUp delay={0.2}>
            <p className="mx-auto mt-6 max-w-[48ch] text-on-blue">{home.call.text}</p>
          </FadeUp>
          <FadeUp delay={0.3} className="mt-10">
            <Cta href={home.call.link} variant="light" size="lg">
              {home.call.button}
            </Cta>
          </FadeUp>
        </div>
      </div>
    </div>
  );
}

export function Footer({ hideCta = false }: { hideCta?: boolean }) {
  return (
    <footer className="relative overflow-hidden pt-8 md:pt-12">
      {!hideCta && <ClosingPanel />}

      <div
        className={
          hideCta
            ? "container-x pt-10 md:pt-14 border-t border-border"
            : "container-x pt-20 md:pt-28"
        }
      >
        <div className="grid-12 gap-y-12">
          <div className="col-span-12 md:col-span-5">
            <Link
              to="/"
              className="inline-block transition-opacity hover:opacity-85"
              aria-label="AKAHELIX home"
            >
              <Wordmark />
            </Link>
            <p className="mt-6 max-w-[52ch] text-[0.875rem] leading-relaxed text-muted-foreground">
              {frame.independence}
            </p>
          </div>
          <nav aria-label="Footer" className="col-span-12 md:col-span-3 md:col-start-7">
            <ul className="grid grid-cols-2 gap-x-6 text-[0.9375rem]">
              {[
                ...nav.map((n) => ({ href: n.to as string, label: n.label as string })),
                { href: LINKS.portal, label: "Client portal" },
                { href: LINKS.services, label: "Services" },
                { href: LINKS.contact, label: "Contact" },
              ].map((l) => (
                <li key={l.href}>
                  <SmartLink href={l.href} className="inline-flex min-h-9 items-center">
                    <span className="link-draw">{l.label}</span>
                  </SmartLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="col-span-12 md:col-span-3 md:text-right">
            <p className="text-[0.9375rem] font-medium">{company.legal}</p>
            <p className="text-[0.9375rem] text-muted-foreground">{company.city}</p>
            <p className="mt-3">
              <a href={`mailto:${company.email}`} className="link-draw text-[0.9375rem] text-blue">
                {company.email}
              </a>
            </p>
            <p className="mt-2">
              <a href={company.phoneHref} className="link-draw text-[0.9375rem] text-blue">
                {company.phone}
              </a>
            </p>
          </div>
        </div>
      </div>

      <div className="container-x mt-16 overflow-hidden">
        <motion.p
          initial={{ y: "40%" }}
          whileInView={{ y: "0%" }}
          viewport={{ once: true }}
          transition={{ duration: 1.6, ease: EASE }}
          className="select-none whitespace-nowrap text-center font-sans font-medium leading-[0.78] tracking-[-0.06em] text-mist-deep truncate max-w-full"
          style={{ fontSize: "clamp(3rem, 16vw, 19rem)" }}
          aria-hidden
        >
          AKAHELIX
        </motion.p>
      </div>
      <div className="container-x">
        <div className="label-mono flex flex-col justify-between gap-2 border-t border-border py-6 text-muted-foreground md:flex-row">
          <span>{frame.rights}</span>
          <MotionSwitch />
        </div>
      </div>
    </footer>
  );
}
