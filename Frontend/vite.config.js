import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          // Only Leaflet itself: the heat/cluster plugins read a global L
          // and must load after leafletSetup sets it, in the map chunk.
          maps: ["leaflet"],
          charts: ["recharts"],
          network: ["axios", "react-hot-toast"],
        },
      },
    },
  },
});
