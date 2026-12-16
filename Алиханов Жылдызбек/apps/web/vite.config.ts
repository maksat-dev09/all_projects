import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // .env файлы долбоордун түбүндө (VITE_GOOGLE_CLIENT_ID ошол жерден окулат)
  envDir: "../../",
  server: {
    port: 5173,
    // Dev'де /api суроолорун бэкендге жөнөтөт — CORS көйгөйү жок
    proxy: { "/api": { target: "http://localhost:4000", changeOrigin: true } },
  },
  build: {
    target: "es2022",
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: { react: ["react", "react-dom", "react-router-dom"], query: ["@tanstack/react-query"] },
      },
    },
  },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
} as never);
