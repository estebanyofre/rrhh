import { timestamp } from "drizzle-orm/pg-core";

/** Columnas comunes. Ver docs/03-der.md, sección 1. */
export const creadoEn = () => timestamp("creado_en", { withTimezone: true }).notNull().defaultNow();
export const actualizadoEn = () => timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow();
