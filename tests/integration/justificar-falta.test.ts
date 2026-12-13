import { randomInt, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { expect, it } from "vitest";
import { crearJustificarFalta } from "@/application/disciplina/JustificarFalta";
import { crearBorrarDocumento } from "@/application/shared/BorrarDocumento";
import { idDe } from "@/domain/shared/Ids";
import { DrizzleBorradoDocumento } from "@/infrastructure/persistence/drizzle/DrizzleBorradoDocumento";
import { DrizzleJustificacionFalta } from "@/infrastructure/persistence/drizzle/DrizzleJustificacionFalta";
import { DrizzleRegistroFaltas } from "@/infrastructure/persistence/drizzle/DrizzleRegistroFaltas";
import { CertificadosFaltasSupabase } from "@/infrastructure/storage/CertificadosFaltasSupabase";
import { unUsuario } from "@/testing/usuario";

it("UC-18 · RN-FAL-14: el titular puede adjuntar; solo Admin y RRHH acceden al certificado de su empresa", async () => {
  const { DATABASE_URL_TEST: ownerUrl, DATABASE_URL_TEST_RRHH: appUrl, SUPABASE_TEST_URL: url,
    SUPABASE_TEST_ADMIN_KEY: clave } = process.env;
  if (!ownerUrl || !appUrl || !url || !clave || ![ownerUrl, appUrl, url].every(
    (valor) => ["127.0.0.1", "localhost", "[::1]"].includes(new URL(valor).hostname),
  ) || new URL(appUrl).username !== "rrhh_app") throw new Error("Se requiere Supabase local");
  const owner = postgres(ownerUrl, { max: 1 });
  const app = postgres(appUrl, { max: 1, prepare: false });
  const cliente = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
  const certificados = new CertificadosFaltasSupabase(cliente.storage);
  const actor = unUsuario({ perfil: "EMPLEADO", id: "00000000-0000-4000-8000-000000000105" });
  const marca = `UC18-${randomUUID()}`;
  const rutas: string[] = [];
  try {
    const faltas = await owner.begin(async (tx) => {
      const [forma] = await tx`select id, empresa_id from public.formas_pago where codigo = 'DEPENDENCIA_100' limit 1`;
      if (!forma) throw new Error("Falta una forma de pago de prueba");
      const [tipo] = await tx`insert into public.tipos_falta (empresa_id, codigo, nombre, descuenta_sueldo, exige_certificado)
        values (${forma.empresa_id}, ${marca}, 'Prueba UC-18', false, true) returning id`;
      const [empleado] = await tx`insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
        values (${String(randomInt(10000000, 90000000))}, 'Titular', ${marca}, '2020-01-01', ${forma.id}, ${actor.id}) returning id`;
      if (!tipo || !empleado) throw new Error("Faltan datos de prueba");
      return tx`insert into public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta)
        values (${empleado.id}, ${tipo.id}, '2020-02-01', '2020-02-01'),
               (${empleado.id}, ${tipo.id}, '2020-03-01', '2020-03-01') returning id`;
    });
    const [primera, segunda] = faltas;
    if (!primera || !segunda) throw new Error("Faltan las dos faltas de prueba");
    const subir = async (falta: number, archivo: File) => {
      const ruta = await certificados.subir(idDe<"Falta">(falta), archivo);
      rutas.push(ruta);
      return ruta;
    };
    const borrar = (ruta: string) => certificados.borrar(ruta);
    const pdf = new File(["%PDF-1.7"], "certificado.pdf", { type: "application/pdf" });
    const registro = new DrizzleJustificacionFalta(drizzle(app), { subir, borrar });
    await crearJustificarFalta(registro)(actor, idDe<"Falta">(Number(primera.id)), "Consulta", pdf);
    expect([...await owner`select storage_path, nombre_archivo from public.falta_adjuntos where falta_id = ${primera.id}`])
      .toEqual([{ storage_path: rutas[0], nombre_archivo: pdf.name }]);
    const guardado = await cliente.storage.from("certificados-faltas").download(rutas[0]!);
    expect(await guardado.data?.text()).toBe("%PDF-1.7");
    const faltaId = idDe<"Falta">(Number(primera.id));
    const [adjunto] = await owner`select id from public.falta_adjuntos where falta_id = ${primera.id}`;
    if (!adjunto) throw new Error("Falta el adjunto de prueba");
    const rrhh = unUsuario({ perfil: "RRHH", id: "00000000-0000-4000-8000-000000000102" });
    const admin = unUsuario({ perfil: "ADMIN", id: "00000000-0000-4000-8000-000000000101" });
    const jefe = unUsuario({ perfil: "JEFE_UNIDAD", id: "00000000-0000-4000-8000-000000000104" });
    for (const usuario of [actor, jefe]) {
      expect(await registro.certificados(usuario, faltaId)).toBeNull();
      expect(await registro.certificado(usuario, faltaId, String(adjunto.id))).toBeNull();
    }
    for (const usuario of [admin, rrhh]) {
      const datos = await registro.certificados(usuario, faltaId);
      expect(datos?.archivos).toEqual([{ id: String(adjunto.id), nombre: pdf.name }]);
      for (const descargar of [false, true]) {
        const archivo = await registro.certificado(usuario, faltaId, String(adjunto.id), descargar);
        if (!archivo) throw new Error("No se autorizó el certificado");
        const respuesta = await fetch(await certificados.firmar(archivo.ruta, archivo.nombre, descargar));
        expect(respuesta.ok).toBe(true);
        expect(respuesta.headers.get("content-disposition")?.startsWith("attachment") ?? false).toBe(descargar);
        expect(await respuesta.text()).toBe("%PDF-1.7");
      }
    }
    const accesos = await owner`
      select usuario_id, datos_nuevos from public.auditoria_eventos
      where entidad = 'falta_adjuntos' and entidad_id = ${adjunto.id} and accion = 'SOLICITAR_ACCESO'
      order by id`;
    expect([...accesos]).toEqual([admin, rrhh].flatMap((usuario) =>
      ["VISTA_PREVIA", "DESCARGA"].map((modo) => ({
        usuario_id: usuario.id,
        datos_nuevos: { modo, empresa_id: usuario.empresaId },
      })),
    ));

    // TK-47 · UC-18: RRHH presenta la justificación de una falta de otro
    // empleado de su empresa; un empleado no titular queda fuera de alcance
    // ya en la consulta previa y no guarda nada.
    const [formaAjeno] = await owner`select id from public.formas_pago where codigo = 'DEPENDENCIA_100' limit 1`;
    if (!formaAjeno) throw new Error("Falta la forma de pago de la falta ajena de prueba");
    const [empleadoAjeno] = await owner`insert into public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
      values (${String(randomInt(10000000, 90000000))}, 'Ajeno', ${marca}, '2020-01-01', ${formaAjeno.id}) returning id`;
    if (!empleadoAjeno) throw new Error("Falta el empleado ajeno de prueba");
    const [faltaAjena] = await owner`insert into public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
      select ${empleadoAjeno.id}, t.id, '2020-04-01', '2020-04-01', false, true from public.tipos_falta t
      where t.codigo = ${marca} returning id`;
    if (!formaAjeno || !empleadoAjeno || !faltaAjena) throw new Error("Faltan los datos de la falta ajena de prueba");
    const faltaAjenoId = idDe<"Falta">(Number(faltaAjena.id));
    expect(await registro.consultarParaJustificar(actor, faltaAjenoId)).toBeNull();
    expect(await registro.consultarParaJustificar(rrhh, faltaAjenoId))
      .toEqual({ exigeCertificado: true, estado: "SIN_JUSTIFICAR" });
    await expect(crearJustificarFalta(registro)(actor, faltaAjenoId, "Consulta", pdf))
      .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
    expect((await cliente.storage.from("certificados-faltas").list(String(faltaAjena.id))).data).toEqual([]);
    await crearJustificarFalta(registro)(rrhh, faltaAjenoId, "Consulta cargada por RRHH", pdf);
    const [adjuntoAjeno] = await owner`select id, storage_path, nombre_archivo, subido_por from public.falta_adjuntos where falta_id = ${faltaAjena.id}`;
    expect(adjuntoAjeno).toMatchObject({ nombre_archivo: pdf.name, subido_por: rrhh.id });
    if (!adjuntoAjeno) throw new Error("Falta el certificado de la falta ajena");
    rutas.push(adjuntoAjeno.storage_path);
    await crearBorrarDocumento(new DrizzleBorradoDocumento(drizzle(app)), borrar)(
      rrhh, { tipo: "CERTIFICADO", objetivo: faltaAjenoId, documento: String(adjuntoAjeno.id) }, "Duplicado",
    );
    expect(await owner`select id from public.falta_adjuntos where id = ${adjuntoAjeno.id}`).toHaveLength(0);
    expect((await cliente.storage.from("certificados-faltas").list(String(faltaAjena.id))).data).toEqual([]);
    const [estadoAjeno] = await owner`select estado_justificacion, justificacion from public.faltas where id = ${faltaAjena.id}`;
    expect(estadoAjeno).toEqual({ estado_justificacion: "PENDIENTE_REVISION", justificacion: "Consulta cargada por RRHH" });

    const registroConFallo = new DrizzleJustificacionFalta(drizzle(app), {
      subir: async (falta, archivo) => {
        const ruta = await subir(falta, archivo);
        await owner`update public.faltas set estado_justificacion = 'PENDIENTE_REVISION', justificacion = 'Otro envío'
          where id = ${falta}`;
        return ruta;
      },
      borrar,
    });
    await expect(crearJustificarFalta(registroConFallo)(actor, idDe<"Falta">(Number(segunda.id)), "Consulta", pdf))
      .rejects.toMatchObject({ codigo: "FAL-TRANSICION-INVALIDA" });
    const resultado = await cliente.storage.from("certificados-faltas").list(String(segunda.id));
    expect(resultado.error).toBeNull();
    expect(resultado.data).toEqual([]);
    expect(await owner`select id from public.falta_adjuntos where falta_id = ${segunda.id}`).toHaveLength(0);
    const registroFaltas = new DrizzleRegistroFaltas(drizzle(app));
    await expect(registroFaltas.borrar(rrhh, faltaId)).rejects.toMatchObject({ codigo: "FAL-CON-CERTIFICADOS" });
    await crearBorrarDocumento(new DrizzleBorradoDocumento(drizzle(app)), borrar)(
      rrhh, { tipo: "CERTIFICADO", objetivo: faltaId, documento: String(adjunto.id) }, "Duplicado",
    );
    expect(await registroFaltas.borrar(rrhh, faltaId)).toEqual([]);
    expect(await owner`select id from public.falta_adjuntos where falta_id = ${primera.id}`).toHaveLength(0);
    const carpetaBorrada = await cliente.storage.from("certificados-faltas").list(String(primera.id));
    expect(carpetaBorrada.error).toBeNull();
    expect(carpetaBorrada.data).toEqual([]);
  } finally {
    try {
      await Promise.all(rutas.map((ruta) => certificados.borrar(ruta)));
      await owner`delete from public.faltas where empleado_id in (select id from public.empleados where apellido = ${marca})`;
      await owner`delete from public.empleados where apellido = ${marca}`;
      await owner`delete from public.tipos_falta where codigo = ${marca}`;
    } finally {
      await Promise.all([owner.end(), app.end()]);
    }
  }
});
