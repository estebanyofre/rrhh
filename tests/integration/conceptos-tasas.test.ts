import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearCargarTasaConcepto } from "@/application/liquidacion/GestionarConceptos";
import { DrizzleConceptos } from "@/infrastructure/persistence/drizzle/DrizzleConceptos";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

it("UC-28 · RN-LIQ-04: carga una tasa, cierra la anterior y consulta el historial", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const codigo = `TEST-TASA-${randomUUID()}`;
  let conceptoId: number | undefined;
  try {
    const [concepto] = await owner`
      insert into public.conceptos (empresa_id, codigo, nombre, tipo, orden)
      select id, ${codigo}, 'Tasa de prueba', 'APORTE', 999
      from public.empresas order by id limit 1 returning id
    `;
    if (!concepto) throw new Error("Falta una empresa de prueba");
    conceptoId = Number(concepto.id);
    const actor = unUsuario({ perfil: "FINANZAS", id: "00000000-0000-4000-8000-000000000103" });
    const registro = new DrizzleConceptos(drizzle(app));
    const cargar = crearCargarTasaConcepto(registro);
    const id = idDe<"Concepto">(Number(concepto.id));

    await cargar(actor, id, 11000, "2099-01-01");
    await cargar(actor, id, 11500, "2099-03-01");
    await expect(cargar(actor, id, 12000, "2099-02-01")).rejects.toMatchObject({ codigo: "TASA-VIGENCIA-SOLAPADA" });

    const conceptos = await registro.consultar(actor);
    const cargado = conceptos.find((c) => c.id === Number(concepto.id));
    expect(cargado?.valores).toEqual([
      { id: expect.any(Number), tasa: 11000, vigenteDesde: "2099-01-01", vigenteHasta: "2099-02-28", etapa: null, base: null, forma: null, montoCentavos: null, ordenAplicacion: null },
      { id: expect.any(Number), tasa: 11500, vigenteDesde: "2099-03-01", vigenteHasta: null, etapa: null, base: null, forma: null, montoCentavos: null, ordenAplicacion: null },
    ]);

    const empleado = unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" });
    await expect(cargar(empleado, id, 12, "2099-04-01")).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  } finally {
    try {
      if (conceptoId !== undefined) {
        const idParaLimpiar = conceptoId;
        await owner.begin(async (tx) => {
          // Solo esta transacción omite el trigger de historial inmutable.
          await tx`set local session_replication_role = replica`;
          await tx`delete from public.conceptos_valores where concepto_id = ${idParaLimpiar}`;
          await tx`delete from public.conceptos where id = ${idParaLimpiar} and codigo = ${codigo}`;
        });
      }
    } finally {
      await owner.end();
      await app.end();
    }
  }
});
