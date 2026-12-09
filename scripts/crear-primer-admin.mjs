import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { z } from "zod";

const configuracion = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  SUPABASE_SECRET_KEY: z.string().min(1),
  DATABASE_URL_OWNER: z.string().min(1),
  ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
  ADMIN_PASSWORD: z.string().min(8).refine((valor) => Buffer.byteLength(valor) <= 72),
  ADMIN_NOMBRES: z.string().trim().min(1),
  ADMIN_APELLIDO: z.string().trim().min(1),
}).safeParse(process.env);

async function crearPrimerAdmin(config) {
  const {
    NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: clave, DATABASE_URL_OWNER: conexion,
    ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NOMBRES: nombres, ADMIN_APELLIDO: apellido,
  } = config;
  const auth = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;
  const catalogo = await readFile(new URL("../supabase/catalogo-identidad.sql", import.meta.url), "utf8");
  const sql = postgres(conexion, { max: 1, prepare: false });
  let revertirId;
  try {
    return await sql.begin(async (tx) => {
      // Serializa ejecuciones simultáneas del script, incluso con correos distintos.
      await tx`select pg_advisory_xact_lock(hashtext('rrhh:primer-admin'))`;
      const existentes = await tx`
        select u.email, u.activo and p.activo as activo
        from public.usuarios u join public.perfiles p on p.id = u.perfil_id
        where p.codigo = 'ADMIN'
      `;
      if (existentes.some((usuario) => usuario.email === email && usuario.activo)) return "existente";
      if (existentes.length) return "ocupado";

      const [catalogoExistente] = await tx`select exists (select 1 from public.perfiles) as existe`;
      if (!catalogoExistente.existe) await tx.unsafe(catalogo);
      const [perfil] = await tx`
        select id from public.perfiles
        where codigo = 'ADMIN' and activo
          and exists (
            select 1 from public.perfil_permisos pp join public.permisos pm on pm.id = pp.permiso_id
            where pp.perfil_id = perfiles.id and pm.codigo = 'usuarios:administrar'
          )
      `;
      if (!perfil) throw new Error("catalogo");

      const { data, error } = await auth.createUser({ email, password, email_confirm: true });
      if (error || !data.user) throw new Error("auth");

      try {
        await tx`
          insert into public.usuarios (id, email, nombres, apellido, perfil_id)
          values (${data.user.id}, ${email}, ${nombres}, ${apellido}, ${perfil.id})
        `;
      } catch (errorRegistro) {
        // Solo se revierte un fallo conocido del INSERT, no un COMMIT de resultado incierto.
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
    const resultado = await crearPrimerAdmin(configuracion.data);
    if (resultado === "creado") console.log("Primer usuario ADMIN creado.");
    if (resultado === "existente") console.log("El usuario ADMIN ya existe. No se hicieron cambios.");
    if (resultado === "ocupado") {
      console.error("Ya existe un usuario con perfil ADMIN. No se hicieron cambios.");
      process.exitCode = 1;
    }
  } catch (error) {
    const mensajes = {
      catalogo: "El catálogo existente no habilita la administración de usuarios para ADMIN.",
      auth: "Supabase Auth no creó el usuario. Verificá la configuración y si el correo ya existe en Auth.",
      reversion: "No se pudo revertir la cuenta creada en Auth. Revisá su estado antes de reintentar.",
    };
    console.error(mensajes[error?.message] ?? "No se pudo completar el arranque. Revisá las conexiones y el estado del usuario antes de reintentar.");
    process.exitCode = 1;
  }
}
