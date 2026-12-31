import { createFileRoute } from "@tanstack/react-router";

import {
  Birol,
  Book,
  BookAndPay,
  Courses,
  ImprintHero,
  Invitations,
} from "@/components/imprint/ImprintSections";
import { imprint, pageHead } from "@/content/site";

export const Route = createFileRoute("/aka-imprint")({
  head: () => pageHead(imprint, "/aka-imprint"),
  component: ImprintPage,
});

function ImprintPage() {
  return (
    <>
      <ImprintHero />
      <Book />
      <Courses />
      <Invitations />
      <Birol />
      <BookAndPay />
    </>
  );
}
