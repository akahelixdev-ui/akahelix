import { createFileRoute } from "@tanstack/react-router";

import {
  Founders,
  GeneticsInPictures,
  HhfHero,
  Leaflets,
  Learn,
  Plans,
  Posters,
  PromiseSection,
  Story,
} from "@/components/hhf/HhfSections";
import { hhf, pageHead } from "@/content/site";

export const Route = createFileRoute("/hhf")({
  head: () => pageHead(hhf, "/hhf"),
  component: HhfPage,
});

function HhfPage() {
  return (
    <>
      <HhfHero />
      <Leaflets />
      <Posters />
      <Story />
      <PromiseSection />
      <Learn />
      <Plans />
      <GeneticsInPictures />
      <Founders />
    </>
  );
}
