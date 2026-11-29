import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (SSR error wrapper)
    server: { entry: "server" },
  },
});
