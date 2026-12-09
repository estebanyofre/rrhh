import { randomInt } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearRegistrarBajaEmpleado } from "@/application/personal/RegistrarBajaEmpleado";
import { crearCalcularSaldosVacaciones } from "@/application/vacaciones/CalcularSaldosVacaciones";
import { crearConsultarSaldosVacaciones } from "@/application/vacaciones/ConsultarSaldosVacaciones";
import { DrizzleRegistroEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleRegistroEmpleados";
import { DrizzleRegistroSaldosVacaciones } from "@/infrastructure/persistence/drizzle/DrizzleRegistroSaldosVacaciones";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";

it("UC-23 · RN-VAC-02/03/04/12: calcula y consulta los saldos del período y los de una baja", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const periodo = 2031;
  const base = randomInt(10_000_000, 89_000_000);
  const dniCompleto = String(base);
  const dniParcial = String(base + 1);
  const dniBaja = String(base + 2);
  const dnis = [dniCompleto, dniParcial, dniBaja];
  let escalaCreada = false;
  try {
    const [empresa] = await owner`select id from public.empresas order by id limit 1`;
    const [forma] = await owner`select id from public.formas_pago order by id limit 1`;
    if (!empresa || !forma) throw new Error("Faltan los datos locales");
    const [previa] = await owner`select count(*)::int as total from public.escalas_antiguedad where empresa_id = ${empresa.id}`;
    if (!previa) throw new Error("Falta el conteo de la escala");
    if (previa.total === 0) {
      await owner`
        insert into public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
        values (${empresa.id}, 0, 4, 14), (${empresa.id}, 5, 9, 21), (${empresa.id}, 10, null, 28)
      `;
      escalaCreada = true;
    }
    await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      values (${dniCompleto}, 'Completo', 'Prueba T4.2', '2025-01-01', ${forma.id}),
             (${dniParcial}, 'Parcial', 'Prueba T4.2', '2031-07-01', ${forma.id}),
             (${dniBaja}, 'Baja', 'Prueba T4.2', '2031-01-01', ${forma.id})
    `;

    const db = drizzle(app);
    const registro = new DrizzleRegistroSaldosVacaciones(db);
    const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const jefe = unUsuario({ perfil: "JEFE_UNIDAD", id: "00000000-0000-4000-8000-000000000104" });

    await expect(crearCalcularSaldosVacaciones(registro)(jefe, periodo))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await expect(crearConsultarSaldosVacaciones(registro)(jefe, periodo))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });

    const creados = await owner`select id, dni from public.empleados where dni = any(${dnis})`;
    const idPorDni = new Map(creados.map((e) => [e.dni, Number(e.id)]));

    await crearCalcularSaldosVacaciones(registro)(actor, periodo);
    const saldos = await crearConsultarSaldosVacaciones(registro)(actor, periodo);
    const propios = saldos.filter((s) => s.apellido === "Prueba T4.2");
    expect(propios).toHaveLength(3);
    expect(propios.find((s) => s.empleadoId === idPorDni.get(dniCompleto))).toMatchObject({
      diasCorresponden: 21, aniosAntiguedad: 6, diasTrabajados: 365, diasUsados: 0, diasPendientes: 21,
    });
    expect(propios.find((s) => s.empleadoId === idPorDni.get(dniParcial))).toMatchObject({
      diasCorresponden: 9, aniosAntiguedad: 0, diasTrabajados: 184, diasUsados: 0, diasPendientes: 9,
    });

    // Recalcular no duplica y el conteo por empleado/período sigue siendo uno.
    await crearCalcularSaldosVacaciones(registro)(actor, periodo);
    const [conteo] = await owner`
      select count(*)::int as total from public.vacaciones_saldos s
      join public.empleados e on e.id = s.empleado_id
      where e.dni = any(${dnis}) and s.anio_periodo = ${periodo}
    `;
    if (!conteo) throw new Error("Falta el conteo de saldos");
    expect(conteo.total).toBe(3);

    // Con una solicitud aprobada el saldo ya no se recalcula (RN-VAC-12).
    const [parcial] = await owner`select id from public.empleados where dni = ${dniParcial}`;
    if (!parcial) throw new Error("Falta el empleado parcial de prueba");
    await owner`
      insert into public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
      values (${parcial.id}, ${periodo}, '2032-01-05', '2032-01-08', 4, 'APROBADA')
    `;
    await owner`update public.empleados set fecha_egreso = '2031-12-15' where dni = ${dniParcial}`;
    await crearCalcularSaldosVacaciones(registro)(actor, periodo);
    const trasAprobada = await crearConsultarSaldosVacaciones(registro)(actor, periodo);
    expect(trasAprobada.find((s) => s.empleadoId === Number(parcial.id))).toMatchObject({
      diasCorresponden: 9, diasTrabajados: 184, diasUsados: 4, diasPendientes: 5,
    });

    // La baja calcula el saldo del período en curso (181 días → 9).
    const [deBaja] = await owner`select id from public.empleados where dni = ${dniBaja}`;
    if (!deBaja) throw new Error("Falta el empleado de baja de prueba");
    await crearRegistrarBajaEmpleado(new DrizzleRegistroEmpleados(db))(
      actor, idDe<"Empleado">(Number(deBaja.id)), "2031-06-30", "Renuncia de prueba",
    );
    const [saldoBaja] = await owner`
      select dias_corresponden, anios_antiguedad, dias_trabajados
      from public.vacaciones_saldos where empleado_id = ${deBaja.id} and anio_periodo = ${periodo}
    `;
    expect(saldoBaja).toMatchObject({ dias_corresponden: 9, anios_antiguedad: 0, dias_trabajados: 181 });
  } finally {
    await owner`
      delete from public.solicitudes_vacaciones s
      using public.empleados e
      where e.id = s.empleado_id and e.dni = any(${dnis})
    `;
    await owner`delete from public.empleados where dni = any(${dnis})`;
    if (escalaCreada) {
      const [empresa] = await owner`select id from public.empresas order by id limit 1`;
      if (empresa) await owner`delete from public.escalas_antiguedad where empresa_id = ${empresa.id}`;
    }
    await owner.end();
    await app.end();
  }
});
