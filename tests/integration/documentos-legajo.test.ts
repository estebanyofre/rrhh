import { randomInt, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearAdjuntarDocumentoLegajo } from "@/application/personal/AdjuntarDocumentoLegajo";
import { crearBorrarDocumento } from "@/application/shared/BorrarDocumento";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleBorradoDocumento } from "@/infrastructure/persistence/drizzle/DrizzleBorradoDocumento";
import { DrizzleRegistroDocumentosLegajo } from "@/infrastructure/persistence/drizzle/DrizzleRegistroDocumentosLegajo";
import { ArchivosLegajoSupabase } from "@/infrastructure/storage/ArchivosLegajoSupabase";
import { unUsuario } from "@/testing/usuario";

it("UC-14 / UC-79: guarda, clasifica y elimina el documento del legajo", async () => {
  const { DATABASE_URL_TEST: propietario, DATABASE_URL_TEST_RRHH: aplicacion,
    SUPABASE_TEST_URL: url, SUPABASE_TEST_ADMIN_KEY: clave } = process.env;
  const local = (valor: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname);
  if (!propietario || !aplicacion || !url || !clave || ![propietario, aplicacion, url].every(local) ||
      new URL(aplicacion).username !== "rrhh_app") throw new Error("Se requiere Supabase local con rrhh_app");
  const owner = postgres(propietario, { max: 1 });
  const app = postgres(aplicacion, { max: 1, prepare: false });
  const cliente = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
  const archivos = new ArchivosLegajoSupabase(cliente.storage);
  const registro = new DrizzleRegistroDocumentosLegajo(drizzle(app));
  const actor = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
  const marca = randomUUID();
  const rutas: string[] = [];
  try {
    const [fila] = await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      select ${String(randomInt(10_000_000, 90_000_000))}, 'Ana', ${marca}, '2020-01-01', id
      from public.formas_pago where codigo = 'DEPENDENCIA_100' order by id limit 1 returning id
    `;
    if (!fila) throw new Error("Falta una forma de pago de prueba");
    const empleado = idDe<"Empleado">(Number(fila.id));
    const pdf = new File(["%PDF-1.7"], "contrato.pdf", { type: "application/pdf" });
    const subir = async () => {
      const ruta = await archivos.subir(empleado, pdf);
      rutas.push(ruta);
      return ruta;
    };
    const borrar = (ruta: string) => archivos.borrar(ruta);
    await crearAdjuntarDocumentoLegajo(registro, { subir, borrar })(actor, empleado, pdf);
    expect([...await owner`
      select storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por, clasificacion
      from public.empleado_documentos where empleado_id = ${empleado}
    `]).toEqual([{
      storage_path: rutas[0], nombre_archivo: pdf.name, mime_type: pdf.type, tamano_bytes: pdf.size, subido_por: actor.id,
      clasificacion: "PENDIENTE",
    }]);
    const [documento] = await owner`select id from public.empleado_documentos where empleado_id = ${empleado}`;
    if (!documento) throw new Error("No se guardó el documento");
    const idDocumento = String(documento.id);
    expect(await registro.listar(actor, empleado)).toEqual([{
      id: String(idDocumento), nombre: pdf.name, clasificacion: "PENDIENTE",
    }]);
    const titular = unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" });
    await owner`update public.empleados set usuario_id = ${titular.id}
      where id = ${empleado} and not exists (select 1 from public.empleados where usuario_id = ${titular.id})`;
    // TK-72: PENDIENTE es sensible hasta clasificar; el titular no lo ve.
    expect(await registro.listar(titular, empleado)).toEqual([]);
    expect(await registro.buscarParaDescarga(titular, empleado, idDocumento)).toBeNull();
    expect(await registro.listar(unUsuario({
      perfil: "JEFE_UNIDAD", id: "00000000-0000-4000-8000-000000000104",
    }), empleado)).toBeNull();
    const lectura = await registro.buscarParaDescarga(actor, empleado, idDocumento);
    expect(lectura).toEqual({ ruta: rutas[0], nombre: pdf.name });
    if (!lectura) throw new Error("RRHH no pudo consultar el documento");
    const enlace = await archivos.firmar(lectura.ruta, lectura.nombre);
    const descarga = await fetch(enlace);
    expect(descarga.ok).toBe(true);
    expect(await descarga.text()).toBe("%PDF-1.7");
    expect(await registro.buscarParaDescarga(unUsuario({
      perfil: "JEFE_UNIDAD", id: "00000000-0000-4000-8000-000000000104",
    }), empleado, idDocumento)).toBeNull();
    // TK-72: RRHH lo clasifica NO_SENSIBLE; el titular pasa a verlo y bajarlo.
    expect(await registro.clasificar(titular, empleado, idDocumento, false)).toBe(false);
    expect(await registro.clasificar(actor, empleado, idDocumento, false)).toBe(true);
    expect(await registro.listar(titular, empleado)).toEqual([{
      id: idDocumento, nombre: pdf.name, clasificacion: "NO_SENSIBLE",
    }]);
    expect(await registro.buscarParaDescarga(titular, empleado, idDocumento)).toEqual({ ruta: rutas[0], nombre: pdf.name });
    const clasificaciones = await owner`
      select datos_anteriores, datos_nuevos from public.auditoria_eventos
      where entidad = 'empleado_documentos' and entidad_id = ${idDocumento} and accion = 'CAMBIAR_CLASIFICACION'`;
    expect([...clasificaciones]).toEqual([{
      datos_anteriores: { clasificacion: "PENDIENTE", empresa_id: actor.empresaId },
      datos_nuevos: { clasificacion: "NO_SENSIBLE", empresa_id: actor.empresaId },
    }]);
    // Recambio redundante: autorizado y true, pero sin auditoria nueva.
    expect(await registro.clasificar(actor, empleado, idDocumento, false)).toBe(true);
    expect((await owner`
      select count(*)::int as cantidad from public.auditoria_eventos
      where entidad = 'empleado_documentos' and entidad_id = ${idDocumento} and accion = 'CAMBIAR_CLASIFICACION'`)[0])
      .toMatchObject({ cantidad: 1 });
    const accesos = await owner`
      select usuario_id, datos_nuevos from public.auditoria_eventos
      where entidad = 'empleado_documentos' and entidad_id = ${idDocumento} and accion = 'SOLICITAR_ACCESO'
      order by id`;
    expect([...accesos]).toEqual([actor, titular].map((usuario) => ({
      usuario_id: usuario.id, datos_nuevos: { modo: "DESCARGA", empresa_id: usuario.empresaId },
    })));
    const registroBorrado = new DrizzleBorradoDocumento(drizzle(app));
    const destino = { tipo: "LEGAJO", objetivo: empleado, documento: idDocumento } as const;
    const borradoSinRespuesta = crearBorrarDocumento(registroBorrado, async (ruta) => {
      await borrar(ruta);
      throw new Error("Se perdió la respuesta de Storage");
    });
    await expect(borradoSinRespuesta(actor, destino, "Duplicado")).rejects.toMatchObject({
      codigo: "DOC-BORRADO-PENDIENTE",
    });
    expect(await registro.listar(titular, empleado)).toEqual([]);
    expect(await registro.buscarParaDescarga(actor, empleado, idDocumento)).toBeNull();
    await crearBorrarDocumento(registroBorrado, borrar)(actor, destino, "");
    expect(await registro.listar(actor, empleado)).toEqual([]);
    expect(await owner`select id from public.empleado_documentos where id = ${idDocumento}`).toHaveLength(0);
    await expect(crearAdjuntarDocumentoLegajo(registro, {
      subir: async () => {
        const ruta = await subir();
        await owner`delete from public.empleados where id = ${empleado}`;
        return ruta;
      },
      borrar,
    })(actor, empleado, pdf)).rejects.toMatchObject({ codigo: "EMP-NO-ENCONTRADO" });
    const { data, error } = await cliente.storage.from("legajo-documentos").list(String(empleado));
    expect(error).toBeNull();
    expect(data).toEqual([]);
  } finally {
    try {
      await Promise.all(rutas.map((ruta) => archivos.borrar(ruta)));
      await owner`delete from public.empleados where apellido = ${marca}`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
