import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

const SVG_ICON =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#9333ea"/>
          <stop offset="100%" stop-color="#c026d3"/>
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#g)"/>
      <text x="50%" y="56%" text-anchor="middle" dominant-baseline="middle"
            font-family="system-ui,sans-serif" font-weight="800" font-size="240" fill="#ffffff">S</text>
    </svg>`
  );

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Subrat AI Knowledge Studio",
        short_name: "Subrat AI",
        description: "Multimodal AI assistant, document workspace, and visual studio",
        theme_color: "#07060B",
        background_color: "#07060B",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: SVG_ICON,
            sizes: "512x512",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
    }),
  ],
});