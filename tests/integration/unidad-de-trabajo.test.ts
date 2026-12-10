import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import { unUsuario } from "@/testing/usuario";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/DrizzleUnitOfWork";

const url = process.env.DATABASE_URL_TEST;
if (!url) throw new Error("DATABASE_URL_TEST es obligatoria para los tests de integración");

// max: 1 permite comprobar que el contexto no se filtra al reutilizar conexión.
const cliente = postgres(url, { max: 1, prepare: false });
const db = drizzle(cliente);

beforeAll(async () => {
  await cliente`CREATE TEMP TABLE prueba_uow (valor text NOT NULL)`;
});

afterAll(async () => {
  await cliente.end();
});

describe("unidad de trabajo PostgreSQL", () => {
  it("fija el usuario solo durante la transacción y confirma el trabajo", async () => {
    let contexto: unknown;
    const uow = new DrizzleUnitOfWork(db, (tx) => ({
      organizacion: {
        async registrarUnidad() { throw new Error("Operación no usada en esta prueba"); },
        async obtenerEmpresaUnica() { throw new Error("Operación no usada en esta prueba"); },
        async renombrarUnidad() { throw new Error("Operación no usada en esta prueba"); },
        async desactivarUnidad() { throw new Error("Operación no usada en esta prueba"); },
        async obtenerEmpresa() { throw new Error("Operación no usada en esta prueba"); },
        async registrarEmpresa() { throw new Error("Operación no usada en esta prueba"); },
        async editarEmpresa() { throw new Error("Operación no usada en esta prueba"); },
        async fijarLogo() { throw new Error("Operación no usada en esta prueba"); },
        async listarUnidades() {
          const resultado = await tx.execute(sql`select current_setting('app.usuario_id', true) as usuario`);
          contexto = resultado[0]?.usuario;
          await tx.execute(sql`insert into prueba_uow (valor) values ('confirmado')`);
          return [];
        },
      },
    }));
    const usuario = unUsuario();
    await uow.ejecutar(usuario, (repos) => repos.organizacion.listarUnidades());
    expect(contexto).toBe(usuario.id);
    const filas = await cliente`SELECT valor FROM prueba_uow WHERE valor = 'confirmado'`;
    expect(filas).toHaveLength(1);
    const sesion = await cliente`SELECT nullif(current_setting('app.usuario_id', true), '') AS usuario`;
    expect(sesion[0]?.usuario).toBeNull();
  });

  it("revierte el trabajo y limpia el contexto si ocurre un error", async () => {
    const uow = new DrizzleUnitOfWork(db, (tx) => ({
      organizacion: {
        async registrarUnidad() { throw new Error("Operación no usada en esta prueba"); },
        async obtenerEmpresaUnica() { throw new Error("Operación no usada en esta prueba"); },
        async renombrarUnidad() { throw new Error("Operación no usada en esta prueba"); },
        async desactivarUnidad() { throw new Error("Operación no usada en esta prueba"); },
        async obtenerEmpresa() { throw new Error("Operación no usada en esta prueba"); },
        async registrarEmpresa() { throw new Error("Operación no usada en esta prueba"); },
        async editarEmpresa() { throw new Error("Operación no usada en esta prueba"); },
        async fijarLogo() { throw new Error("Operación no usada en esta prueba"); },
        async listarUnidades() {
          await tx.execute(sql`insert into prueba_uow (valor) values ('revertido')`);
          throw new Error("fallo de prueba");
        },
      },
    }));
    await expect(uow.ejecutar(unUsuario(), (repos) => repos.organizacion.listarUnidades())).rejects.toThrow("fallo de prueba");
    expect(await cliente`SELECT valor FROM prueba_uow WHERE valor = 'revertido'`).toHaveLength(0);
    const sesion = await cliente`SELECT nullif(current_setting('app.usuario_id', true), '') AS usuario`;
    expect(sesion[0]?.usuario).toBeNull();
  });
});
