import { createFileRoute } from "@tanstack/react-router";

import { AkaBio } from "@/components/aka-bio/AkaBio";
import { bio, pageHead } from "@/content/site";

export const Route = createFileRoute("/aka-bio")({
  head: () => pageHead(bio, "/aka-bio"),
  component: AkaBio,
});
