import { randomInt, randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { crearBuscarEmpleadosParaSeleccion } from "@/application/personal/BuscarEmpleados";
import { crearRegistrarFalta } from "@/application/disciplina/RegistrarFalta";
import { DrizzleLectorEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleLectorEmpleados";
import { DrizzleRegistroFaltas } from "@/infrastructure/persistence/drizzle/DrizzleRegistroFaltas";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import { idDe, uuidDe } from "@/domain/shared/Ids";

it("M1.1 · RN-AUT-03/04: el buscador respeta permiso y alcance, y guardar con un id ajeno se rechaza", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const local = (url: string) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !local(ownerUrl) || !local(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const apellido = `Buscador-${randomUUID()}`;
  const baseDni = randomInt(10_000_000, 80_000_000);
  const sufijoLegajo = String(randomInt(1000, 9999));
  const jefeId = uuidDe<"Usuario">("00000000-0000-4000-8000-000000000104");
  const rrhhId = uuidDe<"Usuario">("00000000-0000-4000-8000-000000000102");
  try {
    const [unidadJefe] = await owner`
      select unidad_negocio_id as id from public.usuario_unidad_negocio where usuario_id = ${jefeId} limit 1
    `;
    if (!unidadJefe) throw new Error("El jefe de prueba no tiene unidad en el seed local");
    const [unidadAjena] = await owner`
      select id from public.unidades_negocio where id <> ${unidadJefe.id} order by id limit 1
    `;
    if (!unidadAjena) throw new Error("Falta una segunda unidad del seed local");

    const insertar = async (nombres: string, legajo: string, unidad: number, indice: number) => {
      const [empleado] = await owner`
        insert into public.empleados (legajo, apellido, nombres, dni, fecha_ingreso, forma_pago_default_id)
        select ${legajo}, ${apellido}, ${nombres}, ${String(baseDni + indice)}, date '2020-01-01', f.id
        from public.unidades_negocio u join public.formas_pago f on f.empresa_id = u.empresa_id
        where u.id = ${unidad} and f.codigo = 'DEPENDENCIA_100'
        returning id
      `;
      if (!empleado) throw new Error("Falta la unidad local de prueba");
      await owner`
        insert into public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
        values (${empleado.id}, ${unidad}, '2020-01-01')
      `;
      return Number(empleado.id);
    };
    const visible = await insertar("María", `M11-${sufijoLegajo}`, Number(unidadJefe.id), 0);
    const ajeno = await insertar("María", `M11-${sufijoLegajo}-B`, Number(unidadAjena.id), 1);
    await insertar("Uno", `M11-${sufijoLegajo}-C`, Number(unidadJefe.id), 2);
    await insertar("Dos", `M11-${sufijoLegajo}-D`, Number(unidadJefe.id), 3);

    const db = drizzle(app);
    const lectorContexto = new DrizzleLectorContextoUsuario(db);
    const jefe = await lectorContexto.cargar(jefeId, null);
    const rrhh = await lectorContexto.cargar(rrhhId, null);
    if (!jefe || !rrhh) throw new Error("Faltan los usuarios del seed");
    const lector = new DrizzleLectorEmpleados(db);
    const buscar = crearBuscarEmpleadosParaSeleccion(lector);

    // Con tilde y sin tilde, parcial por nombre: el jefe solo ve su unidad.
    for (const termino of ["maria", "MARÍA", apellido.toLowerCase()]) {
      const resultado = await buscar(jefe.contexto, "faltas", termino, 1);
      expect(resultado.resultados.map(({ id }) => id)).toContain(String(visible));
      expect(resultado.resultados.map(({ id }) => id)).not.toContain(String(ajeno));
    }
    // Parcial del número de legajo, conservando el texto tal cual.
    const porLegajo = await buscar(jefe.contexto, "sanciones", sufijoLegajo, 1);
    expect(porLegajo.resultados.map(({ legajo }) => legajo)).toContain(`M11-${sufijoLegajo}`);
    expect(porLegajo.resultados.map(({ id }) => id)).not.toContain(String(ajeno));

    // Paginación en el lector (tamaño fijo lo pone la aplicación: 10).
    const pagina1 = await lector.buscar(jefe.contexto, "faltas", apellido, 1, 2);
    expect(pagina1).toMatchObject({ total: 3, paginas: 2 });
    expect(pagina1.resultados).toHaveLength(2);
    const pagina2 = await lector.buscar(jefe.contexto, "faltas", apellido, 2, 2);
    expect(pagina2.resultados).toHaveLength(1);

    // Invitación: el jefe no tiene el permiso del propósito; RRHH solo ve vinculables.
    await expect(buscar(jefe.contexto, "invitacion", "maria", 1))
      .rejects.toBeInstanceOf(DomainError);
    const invitables = await buscar(rrhh.contexto, "invitacion", "maria", 1);
    expect(invitables.resultados.map(({ id }) => id)).toContain(String(ajeno));

    // Enviar el id ajeno directamente al guardar también se rechaza (segunda barrera).
    const [tipo] = await owner`
      select t.id from public.tipos_falta t where t.activo order by t.id limit 1
    `;
    if (!tipo) throw new Error("Falta un tipo de falta del seed");
    const registrarFalta = crearRegistrarFalta(new DrizzleRegistroFaltas(db), () => "2026-12-10");
    await expect(registrarFalta(jefe.contexto, {
      empleadoId: idDe<"Empleado">(ajeno),
      tipoFaltaId: idDe<"TipoFalta">(Number(tipo.id)),
      desde: "2020-02-01",
      hasta: "2020-02-01",
    })).rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
  } finally {
    try {
      await owner`delete from public.empleados where apellido = ${apellido}`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
