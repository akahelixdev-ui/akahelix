import { createFileRoute, redirect } from "@tanstack/react-router";

// The book is a section of AKA-Imprint now.
export const Route = createFileRoute("/book")({
  beforeLoad: () => {
    throw redirect({ to: "/aka-imprint", hash: "book", statusCode: 301 });
  },
});
