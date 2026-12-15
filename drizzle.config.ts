import { defineConfig } from "drizzle-kit";

/**
 * El esquema de tablas se declara una sola vez, en TypeScript, dentro de
 * `src/infrastructure/persistence/drizzle/schema/`. De ahí salen las
 * migraciones, con el nombre que exige la CLI de Supabase:
 *
 *   npx drizzle-kit generate --name <nombre>
 *
 * RLS y revocaciones se agregan a la misma migración que crea cada tabla;
 * los demás triggers y funciones pueden ir en migraciones propias.
 * Ninguna de las dos herramientas aplica los cambios: eso lo hace
 * `supabase db reset` en local y `supabase db push` en la nube.
 */
export default defineConfig({
  dialect: "postgresql",
  // Los demás esquemas aún están en desarrollo y no deben migrarse sin RLS.
  schema: [
    "./src/infrastructure/persistence/drizzle/schema/enums.ts",
    "./src/infrastructure/persistence/drizzle/schema/organizacion.ts",
    "./src/infrastructure/persistence/drizzle/schema/identidad.ts",
    "./src/infrastructure/persistence/drizzle/schema/auditoria.ts",
    "./src/infrastructure/persistence/drizzle/schema/logsAplicacion.ts",
    "./src/infrastructure/persistence/drizzle/schema/categorias.ts",
    "./src/infrastructure/persistence/drizzle/schema/formasPago.ts",
    "./src/infrastructure/persistence/drizzle/schema/empleados.ts",
    "./src/infrastructure/persistence/drizzle/schema/horarios.ts",
    "./src/infrastructure/persistence/drizzle/schema/horasAdicionales.ts",
    "./src/infrastructure/persistence/drizzle/schema/recargosHoras.ts",
    "./src/infrastructure/persistence/drizzle/schema/vacacionesCobertura.ts",
    "./src/infrastructure/persistence/drizzle/schema/escalasAntiguedad.ts",
    "./src/infrastructure/persistence/drizzle/schema/documentosLegajo.ts",
    "./src/infrastructure/persistence/drizzle/schema/disciplina.ts",
    "./src/infrastructure/persistence/drizzle/schema/vacacionesSaldos.ts",
    "./src/infrastructure/persistence/drizzle/schema/solicitudesVacaciones.ts",
    "./src/infrastructure/persistence/drizzle/schema/conceptos.ts",
    "./src/infrastructure/persistence/drizzle/schema/liquidacion.ts",
    "./src/infrastructure/persistence/drizzle/schema/lineasPlanilla.ts",
    "./src/infrastructure/persistence/drizzle/schema/presentismos.ts",
    "./src/infrastructure/persistence/drizzle/schema/horasExtraCategoria.ts",
    "./src/infrastructure/persistence/drizzle/schema/feriados.ts",
    "./src/infrastructure/persistence/drizzle/schema/pagosDiasEspeciales.ts",
    "./src/infrastructure/persistence/drizzle/schema/franjaNocturnaCategoria.ts",
    "./src/infrastructure/persistence/drizzle/schema/asignacionLaboral.ts",
    "./src/infrastructure/persistence/drizzle/schema/licencias.ts",
    "./src/infrastructure/persistence/drizzle/schema/recibos.ts",
    "./src/infrastructure/persistence/drizzle/schema/serviciosIndependientes.ts",
    "./src/infrastructure/persistence/drizzle/schema/conciliacion.ts",
    "./src/infrastructure/persistence/drizzle/schema/vinculoLaboral.ts",
  ],
  out: "./supabase/migrations",
  migrations: { prefix: "supabase" },
  dbCredentials: {
    url: process.env.DATABASE_URL_OWNER ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  },
});
