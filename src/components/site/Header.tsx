import { List, X } from "@phosphor-icons/react";
import { Link, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { useEffect, useState } from "react";

import { company, frame, LINKS } from "@/content/site";
import { cn } from "@/lib/utils";

import { Cta } from "./Cta";
import { GeneNav, GeneNavMobile } from "./GeneNav";
import { EASE } from "./motion";
import { Wordmark } from "./Wordmark";

const linkClass =
  "whitespace-nowrap font-medium tracking-[-0.005em] text-foreground/75 transition-colors duration-300 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

export function Header() {
  const { scrollY } = useScroll();
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useMotionValueEvent(scrollY, "change", (v) => {
    const prev = scrollY.getPrevious() ?? 0;
    const isGenomics = pathname.startsWith("/genomics");
    setScrolled(v > 24);
    setHidden(!isGenomics && v > 320 && v > prev && !open);
  });

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // the menu belongs to narrow screens: turning a tablet must not leave the page locked behind it
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 64rem)");
    const onWide = () => wide.matches && setOpen(false);
    wide.addEventListener("change", onWide);
    return () => wide.removeEventListener("change", onWide);
  }, []);

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[70] focus:rounded-[4px] focus:bg-ink focus:px-5 focus:py-3 focus:text-on-blue"
      >
        Skip to the content
      </a>
      <motion.header
        className={cn(
          "fixed inset-x-0 top-0 z-50 border-b bg-background transition-colors duration-500",
          scrolled && !open ? "border-border" : "border-transparent",
        )}
        onFocusCapture={() => setHidden(false)}
        animate={{ y: hidden ? "-100%" : "0%" }}
        transition={{ duration: 0.6, ease: EASE }}
      >
        <div className="container-x flex h-14 items-center gap-x-3 md:h-16 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-x-10">
          <Link
            to="/"
            className="w-fit shrink-0 text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            aria-label="AKAHELIX home"
          >
            <Wordmark />
          </Link>

          <div className="hidden lg:block">
            <GeneNav />
          </div>

          <div className="ml-auto flex items-center gap-3 lg:ml-0 lg:gap-5 lg:justify-self-end xl:gap-7">
            <a href={LINKS.portal} className={cn(linkClass, "hidden text-[0.875rem] lg:block")}>
              Client portal
            </a>
            <div className="hidden sm:block">
              <Cta
                to="/contact"
                variant="primary"
                size="md"
                magnetic={false}
                className="h-10 gap-2.5 whitespace-nowrap pl-[1.125rem] pr-1 text-[0.875rem] [&>span:last-child]:size-8"
              >
                {frame.button}
              </Cta>
            </div>
            <button
              type="button"
              className="flex size-11 items-center justify-center rounded-full border border-foreground/15 text-foreground transition-colors hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:size-10 lg:hidden"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
            >
              {open ? <X className="size-4" /> : <List className="size-4" />}
            </button>
          </div>
        </div>
      </motion.header>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-40 overflow-y-auto bg-background pb-24 pt-20 lg:hidden"
            initial={{ clipPath: "inset(0% 0% 100% 0%)" }}
            animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
            exit={{ clipPath: "inset(0% 0% 100% 0%)" }}
            transition={{ duration: 0.8, ease: [0.76, 0, 0.24, 1] }}
          >
            <div className="container-x grid gap-8 sm:grid-cols-2 sm:gap-12">
              <GeneNavMobile />
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.35 }}
                className="flex flex-col items-start gap-5 border-t border-border pt-6 sm:border-t-0 sm:pt-8"
              >
                <a
                  href={LINKS.portal}
                  className={cn(linkClass, "flex min-h-11 items-center text-[1.0625rem]")}
                >
                  Client portal
                </a>
                <Cta
                  to="/contact"
                  variant="primary"
                  size="md"
                  magnetic={false}
                  className="w-full justify-between text-[1rem] sm:hidden"
                >
                  {frame.button}
                </Cta>
                <div className="label-mono flex flex-col gap-2 pt-1 text-muted-foreground">
                  <span>{company.city}</span>
                  <a href={`mailto:${company.email}`}>{company.email}</a>
                </div>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
