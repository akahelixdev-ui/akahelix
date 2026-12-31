import logo from "@/assets/akahelix-logo.png";
import { cn } from "@/lib/utils";

/** Small square mark for places too small or too dark for the full logo. */
export function Mark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex size-7 items-center justify-center rounded-[4px] bg-blue text-on-blue",
        className,
      )}
      aria-hidden
    >
      <svg
        viewBox="0 0 20 20"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      >
        <path d="M4 3 C 4 9, 16 11, 16 17" />
        <path d="M16 3 C 16 9, 4 11, 4 17" />
        <line x1="5.5" y1="5" x2="14.5" y2="5" />
        <line x1="8" y1="8" x2="12" y2="8" />
        <line x1="8" y1="12" x2="12" y2="12" />
        <line x1="5.5" y1="15" x2="14.5" y2="15" />
      </svg>
    </span>
  );
}

/** The AKAHELIX logo in its own colours. It needs a light background. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <img
      src={logo}
      alt="AKAHELIX"
      width={576}
      height={166}
      className={cn("block h-9 w-auto max-w-none md:h-10", className)}
    />
  );
}
