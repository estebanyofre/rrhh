import { randomInt } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearCargarHoras, crearConsultarHorariosPeriodo } from "@/application/liquidacion/CargarHoras";
import { DrizzleCargasHorarias } from "@/infrastructure/persistence/drizzle/DrizzleCargasHorarias";
import { randomUUID } from "node:crypto";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

it("UC-29 · RN-LIQ-03: carga y consulta las horas de un empleado horario, jefe solo su unidad", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const dni = String(randomInt(10_000_000, 89_000_000));
  const codigo = `T52-${randomUUID().slice(0, 8)}`;
  try {
    const [empresa] = await owner`select id from public.empresas order by id limit 1`;
    const [forma] = await owner`select id from public.formas_pago order by id limit 1`;
    if (!empresa || !forma) throw new Error("Faltan los datos locales");
    const [categoria] = await owner`
      insert into public.categorias (empresa_id, codigo, nombre, modalidad)
      values (${empresa.id}, ${codigo}, 'Horaria de prueba', 'HORARIA') returning id
    `;
    const [empleado] = await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      values (${dni}, 'Horario', 'Prueba T5.2', '2020-01-01', ${forma.id}) returning id
    `;
    if (!categoria || !empleado) throw new Error("No se creó la categoría o el empleado de prueba");
    await owner`
      insert into public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
      values (${empleado.id}, ${categoria.id}, '2020-01-01')
    `;

    const registro = new DrizzleCargasHorarias(drizzle(app));
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const empleadoId = idDe<"Empleado">(Number(empleado.id));

    await crearCargarHoras(registro)(actor, empleadoId, 2099, 1, 160, null);
    await crearCargarHoras(registro)(actor, empleadoId, 2099, 1, 155.5, "Reposo");

    const lista = await crearConsultarHorariosPeriodo(registro)(actor, 2099, 1);
    expect(lista.find((e) => e.empleadoId === Number(empleado.id))).toMatchObject({
      nombres: "Horario", categoria: "Horaria de prueba", horas: 155.5, observaciones: "Reposo",
    });

    const jefe = unUsuario({ perfil: "JEFE_UNIDAD", id: "00000000-0000-4000-8000-000000000104", unidades: [999] });
    await expect(crearCargarHoras(registro)(jefe, empleadoId, 2099, 1, 10, null))
      .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
  } finally {
    await owner`delete from public.empleados where dni = ${dni}`;
    await owner`delete from public.categorias where codigo = ${codigo}`;
    await owner.end();
    await app.end();
  }
});
