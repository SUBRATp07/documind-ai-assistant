import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import zlib from "node:zlib";

function createBrandedPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const pad = Math.floor(size * 0.22);
  const stroke = Math.max(4, Math.floor(size * 0.11));

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    const t = y / size;
    // Purple (#9333ea) -> Fuchsia (#c026d3) gradient
    const bgR = Math.round(147 + (192 - 147) * t);
    const bgG = Math.round(51 + (38 - 51) * t);
    const bgB = Math.round(234 + (211 - 234) * t);

    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const inBox = x >= pad && x <= size - pad && y >= pad && y <= size - pad;
      const topBar = inBox && y <= pad + stroke;
      const midBar =
        inBox &&
        Math.abs(y - size / 2) <= stroke / 2;
      const botBar = inBox && y >= size - pad - stroke;
      const upperLeft =
        inBox && y <= size / 2 && x <= pad + stroke;
      const lowerRight =
        inBox && y >= size / 2 && x >= size - pad - stroke;

      const isLetter = topBar || midBar || botBar || upperLeft || lowerRight;
      raw[idx] = isLetter ? 255 : bgR;
      raw[idx + 1] = isLetter ? 255 : bgG;
      raw[idx + 2] = isLetter ? 255 : bgB;
      raw[idx + 3] = 255;
    }
  }

  const crcTable = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return c >>> 0;
  });

  function makeChunk(type, data) {
    const typeBuf = Buffer.from(type);
    const full = Buffer.concat([typeBuf, data]);
    let crc = 0xffffffff;
    for (const byte of full) {
      crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    }
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 0);
    return Buffer.concat([lenBuf, full, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA

  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", zlib.deflateSync(raw)),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function pwaPngIconsPlugin() {
  return {
    name: "generate-pwa-png-icons",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "icon-192.png",
        source: createBrandedPng(192),
      });
      this.emitFile({
        type: "asset",
        fileName: "icon-512.png",
        source: createBrandedPng(512),
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    pwaPngIconsPlugin(),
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
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ],
});