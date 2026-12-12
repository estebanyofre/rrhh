import { randomInt, randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleRegistroFaltas } from "@/infrastructure/persistence/drizzle/DrizzleRegistroFaltas";
import { unUsuario } from "@/testing/usuario";

it("TK-45 · UC-19: ADMIN ve el detalle de una falta; RRHH tambien y FINANZAS no", async () => {
  const { DATABASE_URL_TEST: ownerUrl, DATABASE_URL_TEST_RRHH: appUrl } = process.env;
  if (!ownerUrl || !appUrl || ![ownerUrl, appUrl].every(
    (valor) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname),
  ) || new URL(appUrl).username !== "rrhh_app") throw new Error("Se requiere Supabase local");

  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const marca = `TK45-${randomUUID()}`;
  const dni = String(randomInt(10_000_000, 89_999_999));
  try {
    const [forma] = await owner`
      select f.id, f.empresa_id from public.formas_pago f
      where f.empresa_id = (select id from public.empresas where nombre = 'RRHH Demo S.A.')
        and f.codigo = 'DEPENDENCIA_100' limit 1`;
    if (!forma) throw new Error("Falta la forma de pago de la empresa demo.");
    const empresaId = Number(forma.empresa_id);
    const [tipo] = await owner`
      select id from public.tipos_falta where empresa_id = ${empresaId} and codigo = 'INJUSTIFICADA' limit 1`;
    if (!tipo) throw new Error("Falta el tipo de falta de la empresa demo.");
    const [empleado] = await owner`
      insert into public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      values (${empresaId}, ${dni}, 'Titular TK45', ${marca}, '2020-01-01', ${forma.id}) returning id`;
    if (!empleado) throw new Error("No se creó el empleado de prueba.");
    const [falta] = await owner`
      insert into public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta)
      values (${empleado.id}, ${tipo.id}, '2020-02-01', '2020-02-02') returning id`;
    if (!falta) throw new Error("No se creó la falta de prueba.");
    const faltaId = idDe<"Falta">(Number(falta.id));

    const registro = new DrizzleRegistroFaltas(drizzle(app));
    const admin = unUsuario({ perfil: "ADMIN", id: "00000000-0000-4000-8000-000000000101", empresaId });
    const detalleAdmin = await registro.detalleRevision(admin, faltaId);
    expect(detalleAdmin).toMatchObject({
      estado: "SIN_JUSTIFICAR", empleado: `${marca} Titular TK45`, desde: "2020-02-01", hasta: "2020-02-02",
    });

    const rrhh = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102", empresaId });
    expect(await registro.detalleRevision(rrhh, faltaId)).toMatchObject({ estado: "SIN_JUSTIFICAR" });

    const finanzas = unUsuario({ perfil: "FINANZAS", id: "00000000-0000-4000-8000-000000000103", empresaId });
    await expect(registro.detalleRevision(finanzas, faltaId))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  } finally {
    try {
      await owner`delete from public.faltas where empleado_id in (select id from public.empleados where apellido = ${marca})`;
      await owner`delete from public.empleados where apellido = ${marca}`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
