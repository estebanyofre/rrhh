import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearInvitarUsuario } from "@/application/identidad/InvitarUsuario";
import { idDe, uuidDe, type UsuarioId } from "@/domain/shared/Ids";
import { DrizzleLectorEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleLectorEmpleados";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { DrizzleRegistroInvitacion } from "@/infrastructure/persistence/drizzle/DrizzleRegistroInvitacion";
import { InvitacionesSupabase } from "@/infrastructure/supabase/InvitacionesSupabase";

it("UC-02 / UC-15 · RN-AUT-08/09: RRHH vincula al invitado y este solo lee su legajo", async () => {
  const { SUPABASE_TEST_URL: url, SUPABASE_TEST_ADMIN_KEY: clave, DATABASE_URL_TEST_RRHH: conexion, DATABASE_URL_TEST: propietario } = process.env;
  if (!url || !clave || !conexion || !propietario || ![url, conexion, propietario].every(
    (valor) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname),
  )) {
    throw new Error("Se requiere Supabase local");
  }
  const cliente = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
  const sql = postgres(conexion, { max: 1, prepare: false });
  const owner = postgres(propietario, { max: 1 });
  const db = drizzle(sql);
  const lector = new DrizzleLectorContextoUsuario(db);
  const email = `${randomUUID()}@example.invalid`;
  let id: UsuarioId | undefined;
  try {
    const rrhh = await lector.cargar(uuidDe<"Usuario">("00000000-0000-4000-8000-000000000102"), null);
    if (!rrhh) throw new Error("Falta el usuario RRHH del seed");
    const registro = new DrizzleRegistroInvitacion(db);
    const invitar = crearInvitarUsuario(
      new InvitacionesSupabase(cliente.auth.admin, "http://localhost:3000/auth/aceptar"),
      registro,
    );
    await expect(invitar(rrhh.contexto, { email, nombres: "Ana", apellido: "Paz", perfil: "ADMIN", unidades: [] }))
      .rejects.toMatchObject({ codigo: "AUT-PERMISO-INSUFICIENTE" });
    const filas = await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      select lpad((floor(random()*90000000)+10000000)::text, 8, '0'), 'Ana', ${email}, '2020-01-01', f.id
      from (select id from public.formas_pago order by id limit 1) f cross join generate_series(1, 2)
      returning id
    `;
    const [propio, ajeno] = filas.map((fila) => idDe<"Empleado">(Number(fila.id)));
    if (!propio || !ajeno) throw new Error("Faltan legajos de prueba");
    expect(await registro.listarLegajosDisponibles(rrhh.contexto)).toContainEqual(expect.objectContaining({ id: String(propio) }));
    const datos = { email, nombres: "Ana", apellido: "Paz", perfil: "EMPLEADO" as const, unidades: [], empleadoId: propio };
    ({ id } = await invitar(rrhh.contexto, datos));
    const auth = await cliente.auth.admin.getUserById(id);
    expect(auth.error).toBeNull();
    expect(auth.data.user).toMatchObject({ id, email });
    expect(await lector.cargar(id, null)).toMatchObject({ activo: true, contexto: { id, email, perfil: "EMPLEADO", nombre: "Ana Paz" } });
    const invitado = await lector.cargar(id, null);
    if (!invitado) throw new Error("Falta el contexto del invitado");
    const empleados = new DrizzleLectorEmpleados(db);
    expect(await empleados.consultar(invitado.contexto, propio)).not.toBeNull();
    expect(await empleados.consultar(invitado.contexto, ajeno)).toBeNull();
    expect(await registro.listarLegajosDisponibles(rrhh.contexto)).not.toContainEqual(expect.objectContaining({ id: String(propio) }));
    expect(await registro.listarLegajosDisponibles(invitado.contexto)).toEqual([]);
    await expect(invitar(rrhh.contexto, { ...datos, email: `otro-${email}` }))
      .rejects.toMatchObject({ codigo: "USR-LEGAJO-YA-VINCULADO" });
    await expect(registro.registrar(rrhh.contexto, id, {
      email, nombres: "Ana", apellido: "Paz", perfil: "ADMIN", unidades: [],
    })).rejects.toMatchObject({ codigo: "AUT-PERMISO-INSUFICIENTE" });
  } finally {
    try {
      await owner`delete from public.empleados where apellido = ${email}`;
      if (id) {
        const { error } = await cliente.auth.admin.deleteUser(id);
        if (error) throw error;
      }
    } finally {
      await Promise.all([sql.end(), owner.end()]);
    }
  }
});
