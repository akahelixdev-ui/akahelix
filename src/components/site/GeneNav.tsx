import { Link } from "@tanstack/react-router";

import { nav } from "@/content/site";
import { cn } from "@/lib/utils";

const exonClass =
  "relative z-10 flex h-8 items-center justify-center whitespace-nowrap rounded-[7px] border border-foreground/20 bg-background px-3.5 text-[0.875rem] font-medium text-foreground/80 transition-colors duration-300 hover:border-foreground/40 hover:bg-mist hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[status=active]:border-blue/35 data-[status=active]:bg-blue-soft data-[status=active]:text-foreground xl:px-3.5";

/** Narrow splice-site joint: a short backbone, a vertical tick, and a small exon cap. */
export function Splice() {
  return (
    <span className="flex items-center" aria-hidden>
      <span className="h-px w-1.5 bg-foreground/35 xl:w-2" />
      <span className="relative h-8 w-2.5">
        <span className="absolute left-1/2 top-1/2 h-[1.7rem] w-px -translate-x-1/2 -translate-y-1/2 bg-foreground/30" />
        <span className="absolute left-1/2 top-1/2 h-[1.35rem] w-2 -translate-x-1/2 -translate-y-1/2 rounded-[3px] border border-foreground/25 bg-background" />
      </span>
      <span className="h-px w-1.5 bg-foreground/35 xl:w-2" />
    </span>
  );
}

/** The gene runs on at both sides. The ends hang outside the list, so the four pages stay centred. */
function Ends() {
  return (
    <>
      <span
        className="absolute right-full top-1/2 flex -translate-y-1/2 items-center gap-2"
        aria-hidden
      >
        <span className="hidden whitespace-nowrap text-[0.6875rem] leading-none tracking-[0.12em] text-muted-foreground xl:block">
          5′ UTR
        </span>
        <span className="h-px w-5 bg-foreground/35 xl:w-8" />
      </span>
      <span
        className="absolute left-full top-1/2 h-px w-5 -translate-y-1/2 bg-linear-to-r from-foreground/35 to-transparent xl:w-8"
        aria-hidden
      />
    </>
  );
}

export function Exon({
  to,
  label,
  className,
}: {
  to: (typeof nav)[number]["to"];
  label: string;
  className?: string;
}) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: true, includeHash: false }}
      className={cn(exonClass, className)}
    >
      {label}
    </Link>
  );
}

/** Desktop gene map. Each exon is a page link; the ends and splices are diagram chrome. */
export function GeneNav() {
  return (
    <nav className="relative flex items-center" aria-label="Main">
      <Ends />
      <ol className="flex items-center">
        {nav.map((item) => (
          <li key={item.to} className="flex items-center">
            <Splice />
            <Exon to={item.to} label={item.label} />
          </li>
        ))}
      </ol>
      <Splice />
    </nav>
  );
}

/** Same strand, turned vertical so the exons stay readable on a phone. */
export function GeneNavMobile() {
  return (
    <nav className="flex max-w-sm flex-col" aria-label="Mobile">
      <p className="text-[0.6875rem] tracking-[0.14em] text-muted-foreground">5′ UTR</p>
      <span className="block h-4 w-px bg-foreground/30" aria-hidden />
      <ol className="relative border-l border-foreground/25">
        {nav.map((item) => (
          <li key={item.to} className="relative py-1.5 pl-5">
            <span className="absolute top-1/2 left-0 h-px w-5 bg-foreground/30" aria-hidden />
            <Exon to={item.to} label={item.label} className="h-11 w-full px-4" />
          </li>
        ))}
      </ol>
      <span className="block h-6 w-px border-l border-dashed border-foreground/35" aria-hidden />
    </nav>
  );
}
