import { createFileRoute, redirect } from "@tanstack/react-router";

// This page is not in the CEO's preview; the founder's profile is AKA-BIO.
export const Route = createFileRoute("/leadership")({
  beforeLoad: () => {
    throw redirect({ to: "/aka-bio", statusCode: 301 });
  },
});
