import { randomInt, randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it, vi } from "vitest";
import { crearBorrarDocumento } from "@/application/shared/BorrarDocumento";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleBorradoDocumento } from "@/infrastructure/persistence/drizzle/DrizzleBorradoDocumento";
import { DrizzleConservacionDocumentos } from "@/infrastructure/persistence/drizzle/DrizzleConservacionDocumentos";
import { unUsuario } from "@/testing/usuario";

it("UC-80 · RN-DOC-02: bloquea el borrado, lo levanta con motivo y tramita la solicitud del titular", async () => {
  const ownerUrl = process.env.DATABASE_URL_TEST;
  const appUrl = process.env.DATABASE_URL_TEST_RRHH;
  const esLocal = (url: string) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
  if (!ownerUrl || !appUrl || !esLocal(ownerUrl) || !esLocal(appUrl) || new URL(appUrl).username !== "rrhh_app") {
    throw new Error("Se requiere Supabase local con rrhh_app");
  }
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const dni = String(randomInt(10_000_000, 89_000_000));
  const marca = randomUUID();
  let crearEmpleado = false;
  let empleadoIdPrueba: number | null = null;
  let documentoIdPrueba: number | null = null;
  let faltaIdPrueba: number | null = null;
  try {
    const [forma] = await owner`
      select id, empresa_id from public.formas_pago order by id limit 1`;
    if (!forma) throw new Error("Falta la forma de pago local");
    const [tipoFalta] = await owner`
      select id from public.tipos_falta where empresa_id = ${forma.empresa_id} order by id limit 1`;
    if (!tipoFalta) throw new Error("Falta un tipo de falta local");
    if (!forma || !tipoFalta) throw new Error("Faltan datos locales de prueba");
    const [vinculado] = await owner`
      select id from public.empleados
      where usuario_id = '00000000-0000-4000-8000-000000000105' and empresa_id = ${forma.empresa_id}
      order by id limit 1`;
    crearEmpleado = !vinculado;
    const [empleado] = vinculado ? [vinculado] : await owner`
      insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      values (${dni}, 'Conservable', ${marca}, '2020-01-01', ${forma.id}) returning id`;
    if (!empleado) throw new Error("No se creó el empleado de prueba");
    const empleadoId = idDe<"Empleado">(Number(empleado.id));
    empleadoIdPrueba = Number(empleado.id);
    const [documento] = await owner`
      insert into public.empleado_documentos
        (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por)
      values (${empleado.id}, 'Contrato', ${`${empleado.id}/${randomUUID()}`},
        'contrato.pdf', 'application/pdf', 8, '00000000-0000-4000-8000-000000000102') returning id`;
    const [falta] = await owner`
      insert into public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta)
      select e.id, ${tipoFalta.id},
        coalesce((select max(f.fecha_hasta) + 1 from public.faltas f where f.empleado_id = e.id), e.fecha_ingreso),
        coalesce((select max(f.fecha_hasta) + 1 from public.faltas f where f.empleado_id = e.id), e.fecha_ingreso)
      from public.empleados e where e.id = ${empleado.id} returning id`;
    if (!falta) throw new Error("No se creó la falta de prueba");
    const [certificado] = await owner`
      insert into public.falta_adjuntos (falta_id, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por)
      values (${falta.id}, ${`${falta.id}/${randomUUID()}`},
        'certificado.pdf', 'application/pdf', 8, '00000000-0000-4000-8000-000000000102') returning id`;
    if (!documento || !falta || !certificado) throw new Error("Faltan adjuntos de prueba");
    documentoIdPrueba = Number(documento.id);
    faltaIdPrueba = Number(falta.id);

    const db = drizzle(app);
    const conservacion = new DrizzleConservacionDocumentos(db);
    const rrhh = unUsuario({
      perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102", empresaId: Number(forma.empresa_id),
    });
    const eliminarArchivo = vi.fn(async () => undefined);
    const borrar = crearBorrarDocumento(new DrizzleBorradoDocumento(db), eliminarArchivo);

    const bloqueoLegajo = await conservacion.registrarBloqueo(
      rrhh, "LEGAJO", Number(documento.id), "Auditoría laboral vigente",
    );
    await expect(borrar(rrhh, { tipo: "LEGAJO", objetivo: empleadoId, documento: String(documento.id) }, "Duplicado"))
      .rejects.toMatchObject({ codigo: "DOC-CONSERVACION" });
    expect(eliminarArchivo).not.toHaveBeenCalled();
    expect((await conservacion.listarBloqueos(rrhh)).find((bloqueo) => bloqueo.id === bloqueoLegajo))
      .toMatchObject({
        tipo: "LEGAJO", documentoId: Number(documento.id),
        documentoNombre: "contrato.pdf", motivo: "Auditoría laboral vigente", levantadoEn: null,
      });

    const bloqueoCertificado = await conservacion.registrarBloqueo(
      rrhh, "CERTIFICADO", Number(certificado.id), "Reclamo en curso",
    );
    await expect(borrar(
      rrhh,
      { tipo: "CERTIFICADO", objetivo: Number(falta.id), documento: String(certificado.id) },
      "Duplicado",
    )).rejects.toMatchObject({ codigo: "DOC-CONSERVACION" });
    expect(eliminarArchivo).not.toHaveBeenCalled();
    expect((await conservacion.listarBloqueos(rrhh)).find((bloqueo) => bloqueo.id === bloqueoCertificado))
      .toMatchObject({
        tipo: "CERTIFICADO", documentoId: Number(certificado.id),
        documentoNombre: "certificado.pdf", motivo: "Reclamo en curso", levantadoEn: null,
      });

    await conservacion.levantarBloqueo(rrhh, bloqueoLegajo, "Auditoría cerrada");
    await conservacion.levantarBloqueo(rrhh, bloqueoCertificado, "Reclamo cerrado");

    if (crearEmpleado) {
      await owner`
        update public.empleados set usuario_id = '00000000-0000-4000-8000-000000000105' where id = ${empleado.id}`;
    }
    const titular = {
      ...unUsuario({
        perfil: "EMPLEADO",
        id: "00000000-0000-4000-8000-000000000105",
        empresaId: Number(forma.empresa_id),
      }),
      empleadoId,
    };
    const solicitudId = await conservacion.crearSolicitud(titular, "SUPRESION", "LEGAJO", Number(documento.id));
    expect((await conservacion.listarSolicitudes(titular)).find((solicitud) => solicitud.id === solicitudId))
      .toMatchObject({ tipo: "SUPRESION", estado: "PENDIENTE" });

    await borrar(rrhh, { tipo: "LEGAJO", objetivo: empleadoId, documento: String(documento.id) }, "Duplicado");
    expect(eliminarArchivo).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(String(empleado.id)));
    await conservacion.atenderSolicitud(rrhh, solicitudId);
    expect((await conservacion.listarSolicitudes(rrhh)).find((solicitud) => solicitud.id === solicitudId))
      .toMatchObject({ estado: "ATENDIDA", empleadoId: Number(empleado.id) });
  } finally {
    try {
      if (faltaIdPrueba !== null) {
        await owner`delete from public.falta_adjuntos where falta_id = ${faltaIdPrueba}`;
        await owner`delete from public.faltas where id = ${faltaIdPrueba}`;
      }
      if (documentoIdPrueba !== null) {
        await owner`delete from public.empleado_documentos where id = ${documentoIdPrueba}`;
      }
      if (crearEmpleado && empleadoIdPrueba !== null) {
        await owner`delete from public.empleados where id = ${empleadoIdPrueba}`;
      }
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
