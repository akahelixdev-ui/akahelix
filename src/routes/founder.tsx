import { createFileRoute, redirect } from "@tanstack/react-router";

// The founder's profile is AKA-BIO now.
export const Route = createFileRoute("/founder")({
  beforeLoad: () => {
    throw redirect({ to: "/aka-bio", statusCode: 301 });
  },
});
