import { createFileRoute } from "@tanstack/react-router";

import { Hero } from "@/components/home/Hero";
import { LabBuild } from "@/components/home/LabPlan";
import {
  Coverage,
  Doors,
  FounderPanel,
  Standards,
  WaysToStart,
} from "@/components/home/HomeSections";
import { StageFinder } from "@/components/home/StageFinder";
import { TestMenu } from "@/components/home/TestMenu";
import { Faq } from "@/components/site/Faq";
import { SectionHead } from "@/components/site/Section";
import { company, home, pageHead, SITE_URL } from "@/content/site";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(home, "/", {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: company.name,
      legalName: company.legal,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/logos/akahelix.png`,
      email: company.email,
      telephone: "+1-914-510-3312",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Port Chester",
        addressRegion: "NY",
        addressCountry: "US",
      },
    }),
  component: HomePage,
});

function HomePage() {
  return (
    <>
      <Hero />
      <LabBuild />
      <Doors />
      <WaysToStart />
      <TestMenu />
      <StageFinder />
      <Coverage />
      <Standards />
      <FounderPanel />
      <section id="questions" className="container-x scroll-mt-16 py-24 md:py-36">
        <SectionHead n="05" title={home.questions.title} />
        <Faq />
      </section>
    </>
  );
}
