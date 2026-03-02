import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";

// Vite config for the Anren extension.
// - React + TS for the side-panel UI (used by the Chrome side panel and by the injected drawer iframe).
export default defineConfig({
  plugins: [react()],
  root: ".",
  base: "./",
  build: {
    rollupOptions: {
      input: {
        sidePanel: "side-panel.html",
      },
    },
  },
});

