import { bigint, boolean, index, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { empresas, unidadesNegocio } from "./organizacion";
import { actualizadoEn, creadoEn } from "./comunes";
import { estadoMembresia } from "./enums";

export const perfiles = pgTable(
  "perfiles",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    codigo: text("codigo").notNull(),
    nombre: text("nombre").notNull(),
    descripcion: text("descripcion"),
    // Los perfiles del sistema no se borran ni cambian de código (RN-AUT-07).
    esSistema: boolean("es_sistema").notNull().default(false),
    activo: boolean("activo").notNull().default(true),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [uniqueIndex("perfiles_codigo_unico").on(t.codigo)],
);

export const permisos = pgTable(
  "permisos",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    codigo: text("codigo").notNull(),
    modulo: text("modulo").notNull(),
    nombre: text("nombre").notNull(),
    descripcion: text("descripcion"),
    creadoEn: creadoEn(),
  },
  (t) => [uniqueIndex("permisos_codigo_unico").on(t.codigo)],
);

export const perfilPermisos = pgTable(
  "perfil_permisos",
  {
    perfilId: bigint("perfil_id", { mode: "number" })
      .notNull()
      .references(() => perfiles.id, { onDelete: "cascade" }),
    permisoId: bigint("permiso_id", { mode: "number" })
      .notNull()
      .references(() => permisos.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.perfilId, t.permisoId], name: "perfil_permisos_pk" }),
    index("perfil_permisos_permiso_idx").on(t.permisoId),
  ],
);

/**
 * La clave foránea hacia `auth.users(id)` se agrega a mano en la migración:
 * Drizzle no puede declarar tablas de otros esquemas sin querer gestionarlas.
 */
export const usuarios = pgTable(
  "usuarios",
  {
    id: uuid("id").primaryKey(),
    apellido: text("apellido").notNull().default(""),
    nombres: text("nombres").notNull().default(""),
    email: text("email").notNull(),
    // TK-39: el perfil vive en la membresia (empresa_usuarios); esta es la bandera de plataforma.
    esSuperAdmin: boolean("es_super_admin").notNull().default(false),
    activo: boolean("activo").notNull().default(true),
    ultimoAccesoEn: timestamp("ultimo_acceso_en", { withTimezone: true }),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [uniqueIndex("usuarios_email_unico").on(t.email)],
);

/** TK-39: membresia de un usuario en una empresa (perfil y alcance por empresa). */
export const empresaUsuarios = pgTable(
  "empresa_usuarios",
  {
    empresaId: bigint("empresa_id", { mode: "number" })
      .notNull()
      .references(() => empresas.id, { onDelete: "restrict" }),
    usuarioId: uuid("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    perfilId: bigint("perfil_id", { mode: "number" })
      .notNull()
      .references(() => perfiles.id, { onDelete: "restrict" }),
    activo: boolean("activo").notNull().default(true),
    estado: estadoMembresia("estado").notNull().default("ACTIVA"),
    ultimoAccesoEn: timestamp("ultimo_acceso_en", { withTimezone: true }),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.usuarioId], name: "empresa_usuarios_pk" }),
    index("empresa_usuarios_usuario_idx").on(t.usuarioId),
    index("empresa_usuarios_perfil_idx").on(t.perfilId),
  ],
);

export const usuarioUnidadNegocio = pgTable(
  "usuario_unidad_negocio",
  {
    empresaId: bigint("empresa_id", { mode: "number" })
      .notNull()
      .references(() => empresas.id, { onDelete: "restrict" }),
    usuarioId: uuid("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    unidadNegocioId: bigint("unidad_negocio_id", { mode: "number" })
      .notNull()
      .references(() => unidadesNegocio.id, { onDelete: "restrict" }),
  },
  (t) => [
    primaryKey({ columns: [t.empresaId, t.usuarioId, t.unidadNegocioId], name: "usuario_unidad_negocio_pk" }),
    index("usuario_unidad_negocio_unidad_idx").on(t.unidadNegocioId),
  ],
);
