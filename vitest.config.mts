import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/**
 * Tests unitarios, en dos proyectos:
 * - `node`: dominio, aplicación y arquitectura. Sin DOM, para garantizar que
 *   esas capas no dependen del navegador.
 * - `ui`: componentes y páginas, con jsdom y Testing Library.
 *
 * Los tests de integración contra Supabase local tienen su propia
 * configuración en `vitest.integration.config.mts`.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: [
            "src/domain/**/*.test.ts",
            "src/application/**/*.test.ts",
            "src/infrastructure/**/*.test.ts",
            "src/app/**/*.test.ts",
            "src/proxy.test.ts",
            "tests/arquitectura/**/*.test.ts",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "ui",
          environment: "jsdom",
          setupFiles: ["./tests/setup-ui.ts"],
          include: ["src/app/**/*.test.tsx", "src/components/**/*.test.tsx"],
        },
      },
    ],
  },
});
