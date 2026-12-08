CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
CREATE TYPE "public"."estado_justificacion" AS ENUM('SIN_JUSTIFICAR', 'PENDIENTE_REVISION', 'JUSTIFICADA', 'RECHAZADA');--> statement-breakpoint
CREATE TYPE "public"."estado_linea" AS ENUM('OK', 'ADVERTENCIA', 'BLOQUEADA');--> statement-breakpoint
CREATE TYPE "public"."estado_planilla" AS ENUM('BORRADOR', 'ENVIADA_A_FINANZAS', 'PAGADA');--> statement-breakpoint
CREATE TYPE "public"."estado_sancion" AS ENUM('VIGENTE', 'ANULADA');--> statement-breakpoint
CREATE TYPE "public"."estado_solicitud" AS ENUM('SOLICITADA', 'APROBADA', 'RECHAZADA', 'CANCELADA');--> statement-breakpoint
CREATE TYPE "public"."modalidad_categoria" AS ENUM('MENSUAL', 'HORARIA');--> statement-breakpoint
CREATE TYPE "public"."tipo_concepto" AS ENUM('APORTE', 'CONTRIBUCION');--> statement-breakpoint
CREATE TYPE "public"."tipo_detalle" AS ENUM('APORTE', 'CONTRIBUCION', 'BONIFICACION', 'DESCUENTO');