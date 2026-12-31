import { Fragment, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { SmartLink } from "./SmartLink";

const BANGLA = /([\u0980-\u09ff][\u0980-\u09ff\s।,()?৳-]*[\u0980-\u09ff।?)]|[\u0980-\u09ff])/;

/** Marks Bangla words, so that a screen reader changes its voice and the Bangla font is used. */
export function bangla(text: string): ReactNode {
  if (!/[\u0980-\u09ff]/.test(text)) return text;
  return text.split(BANGLA).map((part, i) =>
    /[\u0980-\u09ff]/.test(part) ? (
      <span key={i} lang="bn">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/** Inline marks in the site copy: **bold**, *italic* and [words](address). Never raw HTML. */
export function marks(text: string): ReactNode {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\)|\n)/).map((part, i) => {
    if (part === "\n") return <br key={i} />;
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (/^\*.+\*$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link)
      return (
        <SmartLink
          key={i}
          href={link[2]!}
          className="font-medium underline decoration-1 underline-offset-4"
        >
          {link[1]}
        </SmartLink>
      );
    return <Fragment key={i}>{bangla(part)}</Fragment>;
  });
}

/** Paragraphs: an empty line in the copy starts a new one. */
export function RichText({ children, className }: { children: string; className?: string }) {
  if (!children) return null;
  return children.split(/\n\s*\n/).map((p, i) => (
    <p key={i} className={cn(i > 0 && "mt-4", className)}>
      {marks(p.trim())}
    </p>
  ));
}

/** Short points with a drawn tick. */
export function Points({ items, className }: { items: readonly string[]; className?: string }) {
  if (!items.length) return null;
  return (
    <ul className={cn("space-y-3", className)}>
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-[0.9375rem] leading-relaxed">
          <svg viewBox="0 0 16 16" className="mt-1 size-4 shrink-0" fill="none" aria-hidden>
            <path d="M2.5 8.5 6 12l7.5-8" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          <span>{marks(item)}</span>
        </li>
      ))}
    </ul>
  );
}
