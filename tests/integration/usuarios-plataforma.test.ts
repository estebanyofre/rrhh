import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import {
  crearCambiarEstadoMembresia,
  crearEditarNombreUsuario,
  crearGenerarRecuperacionPlataforma,
  crearListarUsuariosPlataforma,
  crearModificarMembresia,
} from "@/application/plataforma/UsuariosPlataforma";
import { empresaId as aEmpresaId, idDe, uuidDe, type UsuarioId } from "@/domain/shared/Ids";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { DrizzleUsuariosPlataforma } from "@/infrastructure/persistence/drizzle/DrizzleUsuariosPlataforma";
import { InvitacionesSupabase } from "@/infrastructure/supabase/InvitacionesSupabase";

const SUPER_ADMIN = "00000000-0000-4000-8000-000000000100";
const ADMIN_DEMO = "00000000-0000-4000-8000-000000000101";

it("TK-43 · UC-61 a UC-64 / RN-AUT-11/15: el super admin cruza empresas sin tocar datos de negocio", async () => {
  const {
    SUPABASE_TEST_URL: url, SUPABASE_TEST_KEY: clavePublica, SUPABASE_TEST_ADMIN_KEY: claveAdmin,
    DATABASE_URL_TEST_RRHH: conexion, DATABASE_URL_TEST: propietario,
  } = process.env;
  if (!url || !clavePublica || !claveAdmin || !conexion || !propietario || ![url, conexion, propietario].every(
    (valor) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname),
  )) {
    throw new Error("Se requiere Supabase local");
  }
  const destino = "http://localhost:3000/auth/aceptar";
  const admin = createClient(url, claveAdmin, { auth: { persistSession: false, autoRefreshToken: false } });
  const sql = postgres(conexion, { max: 1, prepare: false });
  const owner = postgres(propietario, { max: 1 });
  const db = drizzle(sql);
  const lector = new DrizzleLectorContextoUsuario(db);
  const proveedor = new InvitacionesSupabase(admin.auth.admin, destino);
  const registro = new DrizzleUsuariosPlataforma(db);
  const listar = crearListarUsuariosPlataforma(registro);
  const email = `${randomUUID()}@example.invalid`;
  let id: UsuarioId | undefined;
  try {
    const sesionSuper = await lector.cargar(uuidDe<"Usuario">(SUPER_ADMIN), null);
    if (!sesionSuper?.contexto.esSuperAdmin) throw new Error("Falta el contexto del super admin del seed");
    const superAdmin = sesionSuper.contexto;

    const [demo1, demo2] = await Promise.all([
      owner`select id from public.empresas where nombre = 'RRHH Demo S.A.'`,
      owner`select id from public.empresas where nombre = 'Segunda Demo S.A.'`,
    ]);
    if (!demo1[0] || !demo2[0]) throw new Error("Faltan las empresas demo del seed");
    const empresa1 = aEmpresaId(Number(demo1[0].id));
    const empresa2 = aEmpresaId(Number(demo2[0].id));
    const [unidadDemo1] = await owner`
      select id from public.unidades_negocio where empresa_id = ${empresa1} order by id limit 1`;
    if (!unidadDemo1) throw new Error("La empresa demo no tiene unidades en el seed");

    ({ id } = await proveedor.invitar(email));
    await owner`
      insert into public.usuarios (id, email, nombres, apellido) values (${id}, ${email}, 'Ana', 'Paz')`;
    await owner`
      insert into public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
      select e.id, ${id}, p.id, true, 'ACTIVA'
      from public.empresas e cross join public.perfiles p
      where e.id in (${empresa1}, ${empresa2}) and p.codigo = 'EMPLEADO'`;

    // UC-61: lista las dos empresas y filtra por una en particular.
    const todas = await listar(superAdmin, null);
    expect(todas.filter((fila) => fila.id === id).map((fila) => fila.empresaId).sort()).toEqual([empresa1, empresa2].sort());
    const soloDemo1 = await listar(superAdmin, empresa1);
    expect(soloDemo1.filter((fila) => fila.id === id)).toHaveLength(1);
    const sesionAdmin = await lector.cargar(uuidDe<"Usuario">(ADMIN_DEMO), empresa1);
    if (!sesionAdmin) throw new Error("Falta el contexto del ADMIN demo");
    await expect(listar(sesionAdmin.contexto, null)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });

    // UC-62: desactivar en una empresa no toca la otra; una unidad ajena se rechaza.
    await crearCambiarEstadoMembresia(registro)(superAdmin, empresa1, id, false);
    const trasDesactivar = await listar(superAdmin, null);
    expect(trasDesactivar.find((fila) => fila.id === id && fila.empresaId === empresa1)?.activo).toBe(false);
    expect(trasDesactivar.find((fila) => fila.id === id && fila.empresaId === empresa2)?.activo).toBe(true);
    await expect(crearModificarMembresia(registro)(
      superAdmin, empresa2, id, "JEFE_UNIDAD", [idDe<"UnidadNegocio">(Number(unidadDemo1.id))],
    )).rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });

    // UC-63: el nombre es global y se ve en ambas filas.
    await crearEditarNombreUsuario(registro)(superAdmin, id, "Ana María", "Paz");
    const trasEditar = await listar(superAdmin, null);
    expect(trasEditar.filter((fila) => fila.id === id).every((fila) => fila.nombre === "Ana María Paz")).toBe(true);

    // UC-64: el enlace del super admin fija la contraseña nueva (RN-AUT-15: no reactiva accesos).
    const enlace = await crearGenerarRecuperacionPlataforma(proveedor, registro)(superAdmin, id);
    const token = new URL(enlace).searchParams.get("token_hash");
    if (!token) throw new Error("El enlace no trae token_hash");
    const porEnlace = createClient(url, clavePublica, { auth: { persistSession: false, autoRefreshToken: false } });
    expect((await porEnlace.auth.verifyOtp({ token_hash: token, type: "recovery" })).error).toBeNull();
    expect((await porEnlace.auth.updateUser({ password: "Nueva.2026!" })).error).toBeNull();
    await porEnlace.auth.signOut();
    const inicio = createClient(url, clavePublica, { auth: { persistSession: false, autoRefreshToken: false } });
    expect((await inicio.auth.signInWithPassword({ email, password: "Nueva.2026!" })).error).toBeNull();
    const trasClave = await listar(superAdmin, null);
    expect(trasClave.find((fila) => fila.id === id && fila.empresaId === empresa1)?.activo).toBe(false);

    // RN-AUT-11: sobre otra cuenta de super admin no hay enlace.
    await expect(crearGenerarRecuperacionPlataforma(proveedor, registro)(
      superAdmin, uuidDe<"Usuario">(SUPER_ADMIN),
    )).rejects.toMatchObject({ codigo: "USR-NO-MIEMBRO" });
  } finally {
    try {
      if (id) {
        const { error } = await admin.auth.admin.deleteUser(id);
        if (error) throw error;
      }
    } finally {
      await Promise.all([sql.end(), owner.end()]);
    }
  }
}, 30_000);
