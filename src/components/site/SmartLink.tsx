import { Link } from "@tanstack/react-router";
import type { AnchorHTMLAttributes, ReactNode } from "react";

type SmartLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  children: ReactNode;
};

/** Our own pages: a path without a file ending, with or without a place on the page. */
const PAGE = /^\/[^.]*$/;

/**
 * One link for every address used in the site copy: a page ("/hhf", "/aka-imprint#courses"),
 * a place on this page ("#tests"), a file in public/, an e-mail or another website.
 */
export function SmartLink({ href, children, ...rest }: SmartLinkProps) {
  if (PAGE.test(href)) {
    const [to = "/", hash] = href.split("#");
    return (
      <Link {...(rest as object)} to={to as any} {...(hash ? { hash } : {})}>
        {children}
      </Link>
    );
  }
  const opensOutside = /^https?:/.test(href) || /\.(pdf|docx)$/.test(href);
  return (
    <a
      href={href}
      {...(opensOutside ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...rest}
    >
      {children}
    </a>
  );
}
