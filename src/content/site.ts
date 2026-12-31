// The one door to the site copy: pages and components import their words from here.
// The words themselves are in src/content/akahelix/, taken from the CEO's private preview
// of 30 December 2026. Nothing from the earlier live-site copy is used.
import { FAQ, FOUNDER, LINKS } from "./akahelix/company";
import { frame } from "./akahelix/pages";

export * from "./akahelix/company";
export * from "./akahelix/courses";
export * from "./akahelix/foundation";
export * from "./akahelix/pages";
export * from "./akahelix/tests";

export const SITE_URL = "https://www.akahelix.com";

export const company = {
  name: "AKAHELIX",
  legal: frame.company,
  city: frame.place,
  email: frame.email,
  phone: frame.phone,
  phoneHref: frame.phoneHref,
  founder: FOUNDER.name,
  founderCreds: "MBBS, MSc, PhD",
};

export const nav = [
  { to: "/", label: "Home" },
  { to: "/aka-bio", label: "AKA-BIO" },
  { to: "/aka-imprint", label: "AKA-Imprint" },
  { to: "/hhf", label: "HHF" },
] as const;

export const faqs = FAQ;

/** Title, description and sharing tags of a page, from one place. */
export function pageHead(
  page: { title: string; description: string },
  path: string,
  facts?: Record<string, unknown>,
) {
  const url = `${SITE_URL}${path}`;
  const image = `${SITE_URL}/share.png`;
  return {
    meta: [
      { title: page.title },
      { name: "description", content: page.description },
      { property: "og:title", content: page.title },
      { property: "og:description", content: page.description },
      { property: "og:url", content: url },
      { property: "og:type", content: path === LINKS.bio ? "profile" : "website" },
      { property: "og:image", content: image },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: page.title },
      { name: "twitter:description", content: page.description },
      { name: "twitter:image", content: image },
    ],
    links: [{ rel: "canonical", href: url }],
    scripts: facts
      ? [
          {
            type: "application/ld+json",
            children: JSON.stringify(facts).replace(/</g, "\\u003c"),
          },
        ]
      : [],
  };
}

// Help desk widget (bottom-right on every page).
export const assistant = {
  greeting: "Hello.",
  question: "How can we help with your laboratory?",
  suggestions: FAQ.filter((f) => !/priced/.test(f.q)).map((f) => f.q),
  updates: [
    {
      tag: "Courses",
      date: "2027",
      title: "Foundations of Medical Genetics",
      body: "First run: 3 April to 5 June 2027",
      to: LINKS.imprint,
    },
    {
      tag: "AKA-Imprint",
      date: "Open invitations",
      title: "Eight invitations to work together",
      body: "For physicians and scientists in South and Southeast Asia who have the patients, the question and the will, and want an experienced partner in genetics.",
      to: LINKS.imprint,
    },
    {
      tag: "HHF",
      date: "2026",
      title: "Genetics in simple pictures",
      body: "Free leaflets for families, in Bangla and in English.",
      to: LINKS.foundation,
    },
  ],
};
