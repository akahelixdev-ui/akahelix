import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { filterTests } from "@/components/home/TestMenu";
import { COURSES, hhf, home, imprint, TESTS } from "@/content/site";
import { buildAssistantPrompt } from "@/lib/assistant/prompt";
import { routeTree } from "@/routeTree.gen";

describe("Site content", () => {
  it.each(["/aka-bio", "/aka-imprint", "/hhf", "/services", "/contact"])(
    "has a page for %s",
    (path) => {
      const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
      expect(router.matchRoutes(path).at(-1)?.routeId).not.toBe(rootRouteId);
    },
  );

  it("keeps the whole menu, with a unique id for each test", () => {
    expect(TESTS).toHaveLength(36);
    expect(new Set(TESTS.map((t) => t.id)).size).toBe(36);
    expect(COURSES).toHaveLength(3);
    expect(imprint.invitation.topics).toHaveLength(8);
    expect(hhf.leaflets.items).toHaveLength(14);
  });

  it("filters the menu by words, area and state", () => {
    expect(filterTests(TESTS, { query: "", area: "", state: "" })).toHaveLength(36);
    expect(filterTests(TESTS, { query: "SMN1", area: "", state: "" }).length).toBeGreaterThan(0);
    expect(filterTests(TESTS, { query: "no such test", area: "", state: "" })).toHaveLength(0);
    for (const area of new Set(TESTS.map((t) => t.area))) {
      const found = filterTests(TESTS, { query: "", area, state: "ready" });
      expect(found.every((t) => t.area === area && t.status === "ready")).toBe(true);
    }
  });

  it("shows no billing codes", () => {
    expect(JSON.stringify([TESTS, home, imprint])).not.toMatch(/\bCPT\b|\b8[0-9]{4}\b|\b\d{4}U\b/);
  });

  it("gives the assistant every test in the menu", () => {
    const prompt = buildAssistantPrompt();
    for (const test of TESTS) expect(prompt).toContain(test.name);
  });
});
