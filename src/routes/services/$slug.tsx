import { createFileRoute, redirect } from "@tanstack/react-router";

/** The eight earlier service pages, and the stage that now holds each subject. */
const STAGE_OF: Record<string, number> = {
  "bring-send-outs-in-house": 1,
  "licensing-and-regulatory-pathway": 2,
  "feasibility-and-laboratory-design": 3,
  "quality-management-system": 4,
  "assay-validation-and-verification": 5,
  "interpretation-and-reporting": 6,
  "staff-training-and-handover": 7,
  "inspection-readiness": 8,
};

export const Route = createFileRoute("/services/$slug")({
  beforeLoad: ({ params }) => {
    const stage = STAGE_OF[params.slug];
    throw redirect({
      to: "/services",
      ...(stage ? { hash: `stage-${stage}` } : {}),
      statusCode: 301,
    });
  },
});
