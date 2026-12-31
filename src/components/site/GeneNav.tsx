import { Link } from "@tanstack/react-router";

import { nav } from "@/content/site";
import { cn } from "@/lib/utils";

/** An exon: a solid block that covers the strand behind it. The open page is the darkest one. */
const exonClass =
  "relative flex h-9 items-center whitespace-nowrap rounded-[6px] bg-mist px-3.5 text-[0.875rem] font-medium tracking-[-0.005em] text-foreground/75 transition-colors duration-300 hover:bg-mist-deep hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[status=active]:bg-ink data-[status=active]:text-on-blue xl:px-4";

/** Desktop gene map: one strand, and each exon on it is a page link. */
export function GeneNav() {
  return (
    <nav className="relative" aria-label="Main">
      {/* the ends hang outside the list, so the four pages stay centred */}
      <span
        className="absolute right-full top-1/2 mr-8 hidden -translate-y-1/2 whitespace-nowrap pr-2.5 text-[0.6875rem] leading-none tracking-[0.1em] text-muted-foreground xl:block"
        aria-hidden
      >
        5′ UTR
      </span>
      <span
        className="absolute -left-6 right-0 top-1/2 h-px bg-foreground/30 xl:-left-8"
        aria-hidden
      />
      <span
        className="absolute left-full top-1/2 h-px w-6 bg-linear-to-r from-foreground/30 to-transparent xl:w-8"
        aria-hidden
      />
      <ol className="relative flex items-center gap-x-3.5 xl:gap-x-5">
        {nav.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              activeOptions={{ exact: true, includeHash: false }}
              className={exonClass}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Same strand, turned vertical: large names, and the exon beside the open page is filled. */
export function GeneNavMobile({ className }: { className?: string }) {
  return (
    <nav className={cn("relative", className)} aria-label="Mobile">
      <p className="pb-3 text-[0.6875rem] leading-none tracking-[0.1em] text-muted-foreground">
        5′ UTR
      </p>
      <span className="absolute bottom-7 left-[5px] top-6 w-px bg-foreground/30" aria-hidden />
      <span
        className="absolute left-[5px] top-full -mt-7 h-12 w-px bg-linear-to-b from-foreground/30 to-transparent"
        aria-hidden
      />
      <ol className="relative">
        {nav.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              activeOptions={{ exact: true, includeHash: false }}
              className="group/exon flex h-14 items-center gap-5 text-[1.625rem] font-medium leading-none tracking-[-0.03em] text-foreground/70 transition-colors duration-300 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[status=active]:text-foreground [&[data-status=active]>span]:border-blue [&[data-status=active]>span]:bg-blue"
            >
              <span
                className="h-7 w-[11px] shrink-0 rounded-[3px] border border-foreground/30 bg-background transition-colors duration-300 group-hover/exon:border-foreground/60"
                aria-hidden
              />
              {item.label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
