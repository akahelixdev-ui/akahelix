import { createFileRoute, redirect } from "@tanstack/react-router";

// The record of work, papers and tests is on AKA-BIO now.
export const Route = createFileRoute("/track-record")({
  beforeLoad: () => {
    throw redirect({ to: "/aka-bio", statusCode: 301 });
  },
});
