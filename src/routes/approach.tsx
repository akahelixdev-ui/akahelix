import { createFileRoute, redirect } from "@tanstack/react-router";

// The way of working is the list of eight stages now.
export const Route = createFileRoute("/approach")({
  beforeLoad: () => {
    throw redirect({ to: "/services", statusCode: 301 });
  },
});
