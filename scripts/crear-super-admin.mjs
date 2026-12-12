import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { z } from "zod";

/**
 * TK-39: crea la única cuenta de plataforma inicial (super admin), sin
 * membresía en ninguna empresa. Idempotente: si el correo ya es super
 * admin no cambia nada; si ya existe otro super admin, no crea cambios.
 */
const configuracion = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  SUPABASE_SECRET_KEY: z.string().min(1),
  DATABASE_URL_OWNER: z.string().min(1),
  SUPERADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
  SUPERADMIN_PASSWORD: z.string().min(8).refine((valor) => Buffer.byteLength(valor) <= 72),
  SUPERADMIN_NOMBRES: z.string().trim().min(1),
  SUPERADMIN_APELLIDO: z.string().trim().min(1),
}).safeParse(process.env);

async function crearSuperAdmin(config) {
  const {
    NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: clave, DATABASE_URL_OWNER: conexion,
    SUPERADMIN_EMAIL: email, SUPERADMIN_PASSWORD: password,
    SUPERADMIN_NOMBRES: nombres, SUPERADMIN_APELLIDO: apellido,
  } = config;
  const auth = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;
  const catalogo = await readFile(new URL("../supabase/catalogo-identidad.sql", import.meta.url), "utf8");
  const sql = postgres(conexion, { max: 1, prepare: false });
  let revertirId;
  try {
    return await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('rrhh:super-admin'))`;
      const existentes = await tx`
        select u.id, u.email, u.es_super_admin
        from public.usuarios u
        where u.es_super_admin or u.email = ${email}
      `;
      if (existentes.some((usuario) => usuario.email === email && usuario.es_super_admin)) return "existente";
      if (existentes.length) return "ocupado";

      const [catalogoExistente] = await tx`select exists (select 1 from public.perfiles) as existe`;
      if (!catalogoExistente.existe) await tx.unsafe(catalogo);

      const { data, error } = await auth.createUser({ email, password, email_confirm: true });
      if (error || !data.user) throw new Error("auth");

      try {
        await tx`
          insert into public.usuarios (id, email, nombres, apellido, es_super_admin, activo)
          values (${data.user.id}, ${email}, ${nombres}, ${apellido}, true, true)
        `;
      } catch (errorRegistro) {
        revertirId = data.user.id;
        throw errorRegistro;
      }
      return "creado";
    });
  } catch (error) {
    if (revertirId) {
      const { error: errorReversion } = await auth.deleteUser(revertirId);
      if (errorReversion) throw new Error("reversion");
    }
    throw error;
  } finally {
    await sql.end();
  }
}

if (!configuracion.success) {
  console.error(`Revisá estas variables de arranque: ${configuracion.error.issues.map(({ path }) => path.join(".")).join(", ")}.`);
  process.exitCode = 1;
} else {
  try {
    const resultado = await crearSuperAdmin(configuracion.data);
    if (resultado === "creado") console.log("Usuario super admin creado.");
    if (resultado === "existente") console.log("El usuario super admin ya existe. No se hicieron cambios.");
    if (resultado === "ocupado") {
      console.error("Ya existe un super admin o el correo ya está en uso. No se hicieron cambios.");
      process.exitCode = 1;
    }
  } catch (error) {
    const mensajes = {
      auth: "Supabase Auth no creó el usuario. Verificá la configuración y si el correo ya existe en Auth.",
      reversion: "No se pudo revertir la cuenta creada en Auth. Revisá su estado antes de reintentar.",
    };
    console.error(mensajes[error?.message] ?? "No se pudo completar el arranque. Revisá las conexiones y el estado del usuario antes de reintentar.");
    process.exitCode = 1;
  }
}
