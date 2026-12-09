import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components queda desactivado a propósito: la aplicación es privada y
  // casi todos los datos dependen del usuario que los pide. Ver
  // docs/01-arquitectura.md, sección 9.
  cacheComponents: false,
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
