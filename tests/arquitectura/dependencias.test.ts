import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { extraerImports, importsFueraDe, importsProhibidos } from "./imports";

/**
 * Reglas de dependencia de docs/01-arquitectura.md, sección 6.
 *
 * Capa            Regla
 * domain          lista de permitidos: solo src/domain
 * application     lista de permitidos: src/domain y src/application
 * app, components lista de prohibidos: infraestructura, frameworks de datos y dominio (salvo shared)
 */
const raiz = process.cwd();

function archivosTs(carpeta: string): string[] {
  const absoluta = join(raiz, carpeta);
  if (!existsSync(absoluta)) return [];
  let archivos: string[] = [];
  for (const nombre of readdirSync(absoluta)) {
    const ruta = join(absoluta, nombre);
    if (statSync(ruta).isDirectory()) {
      if (nombre !== "node_modules") archivos = archivos.concat(archivosTs(join(carpeta, nombre)));
    } else if (/\.(ts|tsx)$/.test(nombre) && !/\.test\.tsx?$/.test(nombre)) {
      archivos.push(ruta);
    }
  }
  return archivos;
}

const empiezaPor =
  (...prefijos: string[]) =>
  (o: string) =>
    prefijos.some((p) => o.startsWith(p));
const esRelativo = (o: string) => o.startsWith("./") || o.startsWith("../");

describe("extraerImports", () => {
  it("encuentra el import estático, el de solo tipo, el dinámico y la reexportación", () => {
    const fuente = [
      'import { cookies } from "next/headers";',
      'import type { Empleado } from "@/domain/personal/Empleado";',
      'export * from "./otro";',
      'const x = await import("drizzle-orm");',
      'import "drizzle-orm/pg-core";',
      '// import { falso } from "react"',
      '// const tambienFalso = import("@supabase/ssr")',
    ].join("\n");

    expect(extraerImports(fuente)).toEqual([
      "next/headers",
      "@/domain/personal/Empleado",
      "./otro",
      "drizzle-orm",
      "drizzle-orm/pg-core",
    ]);
  });
});

describe("importsFueraDe", () => {
  it("devuelve solo los imports que ninguna regla permitida acepta", () => {
    const fuente = [
      'import { Dinero } from "../shared/Dinero";',
      'import type { X } from "@/domain/shared";',
      'import { drizzle } from "drizzle-orm";',
      'import React from "react";',
    ].join("\n");

    const invalidos = importsFueraDe(fuente, [esRelativo, empiezaPor("@/domain/")]);

    expect(invalidos).toEqual(["drizzle-orm", "react"]);
  });
});

describe("importsProhibidos", () => {
  it("devuelve solo los imports que alguna regla prohibida acepta", () => {
    const fuente = [
      'import { Button } from "@/components/ui/button";',
      'import type { Dinero } from "@/domain/shared/Dinero";',
      'import { Empleado } from "@/domain/personal/Empleado";',
      'import { drizzle } from "@/infrastructure/persistence/drizzle/client";',
    ].join("\n");
    const dominioFueraDeShared = (o: string) => o.startsWith("@/domain/") && !o.startsWith("@/domain/shared/");

    const prohibidos = importsProhibidos(fuente, [empiezaPor("@/infrastructure/"), dominioFueraDeShared]);

    expect(prohibidos).toEqual(["@/domain/personal/Empleado", "@/infrastructure/persistence/drizzle/client"]);
  });
});

describe("reglas de dependencia entre capas", () => {
  it("RN-ARQ-01: src/domain solo importa de src/domain", () => {
    const reglas = [esRelativo, empiezaPor("@/domain/")];
    for (const archivo of archivosTs("src/domain")) {
      const invalidos = importsFueraDe(readFileSync(archivo, "utf8"), reglas);
      expect(invalidos, `${archivo} importa ${invalidos.join(", ")}`).toEqual([]);
    }
  });

  it("RN-ARQ-02: src/application no importa frameworks ni infraestructura", () => {
    const reglas = [esRelativo, empiezaPor("@/domain/", "@/application/")];
    for (const archivo of archivosTs("src/application")) {
      const invalidos = importsFueraDe(readFileSync(archivo, "utf8"), reglas);
      expect(invalidos, `${archivo} importa ${invalidos.join(", ")}`).toEqual([]);
    }
  });

  it("RN-ARQ-03: la interfaz no importa infraestructura ni dominio (salvo shared)", () => {
    const dominioFueraDeShared = (o: string) => o.startsWith("@/domain/") && !o.startsWith("@/domain/shared/");
    const reglas = [
      empiezaPor("@/infrastructure/", "drizzle-orm", "postgres", "@supabase/"),
      dominioFueraDeShared,
    ];
    for (const archivo of [...archivosTs("src/app"), ...archivosTs("src/components")]) {
      const prohibidos = importsProhibidos(readFileSync(archivo, "utf8"), reglas);
      expect(prohibidos, `${archivo} importa ${prohibidos.join(", ")}`).toEqual([]);
    }
  });
});
