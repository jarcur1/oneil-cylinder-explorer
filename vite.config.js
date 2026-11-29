import { defineConfig } from "vite";

export default defineConfig({
  server: {
    // Local tool folders can link back to the repo root; watching them loops forever.
    watch: { ignored: ["**/.omgui/**"] },
  },
});
