import { createClient } from "@supabase/supabase-js";
import { crearInvitarUsuario, type DatosInvitacion } from "@/application/identidad/InvitarUsuario";
import {
  crearAceptarInvitacion,
  crearElegirEmpresa,
  crearListarMisEmpresas,
  crearRechazarInvitacion,
} from "@/application/identidad/Membresias";
import {
  crearCambiarActivaEmpresa,
  crearCancelarInvitacionPlataforma,
  crearCrearEmpresaPlataforma,
  crearInvitarPrimerAdminPlataforma,
  crearListarPlataforma,
  type DatosEmpresaPlataforma,
  type DatosPrimerAdmin,
} from "@/application/plataforma/Plataforma";
import {
  crearCambiarEstadoMembresia,
  crearEditarNombreUsuario,
  crearGenerarRecuperacionPlataforma,
  crearListarUnidadesEmpresa,
  crearListarUsuariosPlataforma,
  crearModificarMembresia,
} from "@/application/plataforma/UsuariosPlataforma";
import { crearListarUsuarios } from "@/application/identidad/ListarUsuarios";
import {
  crearConfirmarActivacionDobleFactor,
  crearConsultarSeguridadPropia,
  crearDesactivarDobleFactor,
  crearIniciarActivacionDobleFactor,
  crearRegenerarCodigosRespaldo,
  crearRestablecerDobleFactorEmpresa,
  crearRestablecerDobleFactorPlataforma,
  crearRevocarDatosAlCambiarClave,
  crearRevocarDispositivoRecordado,
  crearUsarCodigoRespaldo,
  crearVerificarCodigoAlIniciarSesion,
} from "@/application/identidad/DobleFactor";
import { crearGenerarRecuperacion } from "@/application/identidad/GenerarRecuperacion";
import { crearSolicitarRecuperacion } from "@/application/shared/SolicitarRecuperacion";
import { crearCambiarEstadoUsuario } from "@/application/identidad/CambiarEstadoUsuario";
import { crearModificarPerfilYAlcance, exigirAdministrarPerfil } from "@/application/identidad/ModificarPerfilYAlcance";
import type { EmpresaId, UsuarioId } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { crearIniciarSesion } from "@/application/shared/IniciarSesion";
import { crearListarUnidades } from "@/application/organizacion/ListarUnidades";
import { crearRegistrarUnidad } from "@/application/organizacion/RegistrarUnidad";
import { crearRenombrarUnidad } from "@/application/organizacion/RenombrarUnidad";
import { crearDesactivarUnidad } from "@/application/organizacion/DesactivarUnidad";
import { crearConsultarEmpresa } from "@/application/organizacion/ConsultarEmpresa";
import { crearRegistrarEmpresa } from "@/application/organizacion/RegistrarEmpresa";
import { crearEditarEmpresa } from "@/application/organizacion/EditarEmpresa";
import { crearCambiarLogoEmpresa } from "@/application/organizacion/CambiarLogoEmpresa";
import { crearQuitarLogoEmpresa } from "@/application/organizacion/QuitarLogoEmpresa";
import { LogoEmpresaSupabase } from "@/infrastructure/storage/LogoEmpresaSupabase";
import { DrizzleLectorEmpresa } from "@/infrastructure/persistence/drizzle/DrizzleLectorEmpresa";
import { crearAltaCategoria } from "@/application/personal/CrearCategoria";
import { crearEditarCategoria } from "@/application/personal/EditarCategoria";
import { crearDesactivarCategoria } from "@/application/personal/DesactivarCategoria";
import { crearAltaEmpleado, crearAltaEmpleadoMcp } from "@/application/personal/CrearEmpleado";
import { crearEditarEmpleado, crearEditarEmpleadoMcp } from "@/application/personal/EditarEmpleado";
import { crearCambiarUnidadEmpleado, crearCambiarUnidadEmpleadoMcp } from "@/application/personal/CambiarUnidadEmpleado";
import { crearCambiarCategoriaEmpleado, crearCambiarCategoriaEmpleadoMcp } from "@/application/personal/CambiarCategoriaEmpleado";
import { crearRegistrarBajaEmpleado } from "@/application/personal/RegistrarBajaEmpleado";
import { crearAsignarRegimenLaboral } from "@/application/personal/AsignarRegimenLaboral";
import {
  crearDesactivarEstablecimiento, crearEstablecimiento, crearListarEstablecimientos,
} from "@/application/personal/GestionarEstablecimientos";
import { DrizzleAsignacionLaboral } from "@/infrastructure/persistence/drizzle/DrizzleAsignacionLaboral";
import {
  crearConsultarPendientesLegajo, crearGuardarConstanciaRegistracion,
  crearRegistrarEntregaCertificado, crearRegistrarReingreso,
} from "@/application/personal/GestionarVinculoLaboral";
import { DrizzleVinculoLaboral } from "@/infrastructure/persistence/drizzle/DrizzleVinculoLaboral";
import { DrizzleCatalogosDisciplina } from "@/infrastructure/persistence/drizzle/DrizzleCatalogosDisciplina";
import { crearRegistrarFalta, crearRegistrarFaltaMcp } from "@/application/disciplina/RegistrarFalta";
import { crearRevisarJustificacionMcp } from "@/application/disciplina/RevisarJustificacion";
import {
  crearPrepararAnulacionSancionMcp, crearPrepararRegistroSancionMcp,
  crearAnularSancionMcp, crearRegistrarSancionMcp,
} from "@/application/disciplina/GestionarSancionesMcp";
import {
  crearListarConfirmacionesMcp, crearConfirmarConfirmacionMcp, crearRechazarConfirmacionMcp,
} from "@/application/shared/GestionarConfirmacionesMcp";
import {
  crearPrepararBajaEmpleadoMcp, crearRegistrarBajaEmpleadoMcp,
} from "@/application/personal/RegistrarBajaEmpleado";
import { DrizzleRegistroFaltas } from "@/infrastructure/persistence/drizzle/DrizzleRegistroFaltas";
import { DrizzleRegistroSanciones } from "@/infrastructure/persistence/drizzle/DrizzleRegistroSanciones";
import { crearJustificarFalta, crearJustificarFaltaMcp } from "@/application/disciplina/JustificarFalta";
import { DrizzleJustificacionFalta } from "@/infrastructure/persistence/drizzle/DrizzleJustificacionFalta";
import { CertificadosFaltasSupabase } from "@/infrastructure/storage/CertificadosFaltasSupabase";
import { crearAdjuntarDocumentoLegajo } from "@/application/personal/AdjuntarDocumentoLegajo";
import { crearBorrarDocumento } from "@/application/shared/BorrarDocumento";
import { DrizzleBorradoDocumento } from "@/infrastructure/persistence/drizzle/DrizzleBorradoDocumento";
import { DrizzleRegistroDocumentosLegajo } from "@/infrastructure/persistence/drizzle/DrizzleRegistroDocumentosLegajo";
import { ArchivosLegajoSupabase } from "@/infrastructure/storage/ArchivosLegajoSupabase";
import { crearGuardarEscalaAntiguedad } from "@/application/vacaciones/GestionarEscalaAntiguedad";
import { crearCalcularSaldosVacaciones } from "@/application/vacaciones/CalcularSaldosVacaciones";
import { crearConsultarSaldosVacaciones } from "@/application/vacaciones/ConsultarSaldosVacaciones";
import { crearSolicitarVacaciones, crearSolicitarVacacionesMcp } from "@/application/vacaciones/SolicitarVacaciones";
import { crearConsultarNovedadesInicio } from "@/application/vacaciones/ConsultarNovedadesInicio";
import {
  crearAprobarSolicitudVacaciones, crearAprobarSolicitudVacacionesMcp, crearCancelarSolicitudVacaciones,
  crearCancelarSolicitudVacacionesMcp, crearConsultarSolicitudesRevision,
  crearRechazarSolicitudVacaciones, crearRechazarSolicitudVacacionesMcp,
} from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import { crearConsultarVacacionesEmpleado } from "@/application/vacaciones/ConsultarVacacionesEmpleado";
import { crearConsultarCalendarioVacaciones } from "@/application/vacaciones/ConsultarCalendarioVacaciones";
import { DrizzleRegistroEscalasAntiguedad } from "@/infrastructure/persistence/drizzle/DrizzleRegistroEscalasAntiguedad";
import { DrizzleRegistroSaldosVacaciones } from "@/infrastructure/persistence/drizzle/DrizzleRegistroSaldosVacaciones";
import { DrizzleSolicitudesVacaciones } from "@/infrastructure/persistence/drizzle/DrizzleSolicitudesVacaciones";
import { DrizzleGruposCobertura } from "@/infrastructure/persistence/drizzle/DrizzleGruposCobertura";
import {
  crearGuardarGrupoCobertura, crearConsultarGruposCobertura,
  crearDesactivarGrupoCobertura, crearConsultarConflictosCobertura,
} from "@/application/vacaciones/GestionarGruposCobertura";
import { crearConsultarAdvertenciaCobertura } from "@/application/vacaciones/AdvertenciaCobertura";
import { crearCargarLicenciaAutorizada, crearSolicitarLicencia } from "@/application/licencias/SolicitarLicencia";
import {
  crearAprobarLicencia, crearCancelarLicencia, crearConsultarLicenciasPropias,
  crearConsultarLicenciasRevision, crearRechazarLicencia,
} from "@/application/licencias/ResolverLicencias";
import {
  crearDesactivarTipoLicencia, crearGuardarTipoLicencia, crearListarTiposLicencia,
} from "@/application/licencias/GestionarTiposLicencia";
import { crearConsultarNovedadesInicioLicencias } from "@/application/licencias/ConsultarNovedadesLicencias";
import { DrizzleLicencias } from "@/infrastructure/persistence/drizzle/DrizzleLicencias";
import { crearCargarTasaConcepto } from "@/application/liquidacion/GestionarConceptos";
import {
  crearAsignarConcepto, crearCargarVigenciaConcepto, crearCrearConcepto,
} from "@/application/liquidacion/GestionarConceptosM41";
import { crearConsultarResumenHoras, crearConsultarDetalleHoras, crearGuardarHoras, crearGuardarHorasMcp } from "@/application/liquidacion/HorasTrabajadas";
import { crearGuardarRecargo, crearConsultarRecargos } from "@/application/liquidacion/ConfigurarRecargos";
import {
  crearConfirmarImportacionFeriados, crearConsultarPorcentajesDiasEspeciales,
  crearGuardarPorcentajeDiaEspecial, crearPrevisualizarImportacionFeriados,
} from "@/application/liquidacion/PagoDiasEspeciales";
import { DrizzlePorcentajesDiasEspeciales } from "@/infrastructure/persistence/drizzle/DrizzlePorcentajesDiasEspeciales";
import { ApiArgentinaDatosFeriados } from "@/infrastructure/feriados/ApiArgentinaDatosFeriados";
import { DrizzleHorasTrabajadas, DrizzleRecargosHoras } from "@/infrastructure/persistence/drizzle/DrizzleHorasTrabajadas";
import {
  crearConfigurarPresentismo, crearConsultarPresentismos, crearDecidirPresentismo,
  crearRegistrarIncidenciaPresentismo,
} from "@/application/liquidacion/GestionarPresentismo";
import { crearGenerarPlanilla } from "@/application/liquidacion/GenerarPlanilla";
import { crearEditarLineaPlanilla } from "@/application/liquidacion/EditarLineaPlanilla";
import { crearTransicionarPlanilla } from "@/application/liquidacion/TransicionarPlanilla";
import { crearConfirmarPagoPlanilla } from "@/application/liquidacion/ConfirmarPagoPlanilla";
import { crearConsultarMisRecibos, crearObtenerMiRecibo } from "@/application/liquidacion/ConsultarMisRecibos";
import { DrizzleMisRecibos } from "@/infrastructure/persistence/drizzle/DrizzleMisRecibos";
import {
  crearEmitirRecibo, crearListarLineasEmitibles, crearRegistrarEntregaManual, crearRegistrarEntregaWeb,
} from "@/application/liquidacion/EmitirRecibo";
import { DrizzleRecibos } from "@/infrastructure/persistence/drizzle/DrizzleRecibos";
import {
  crearGuardarValidacionServicio, crearListarPagosServicio, crearRegistrarPagoServicio,
} from "@/application/liquidacion/GestionarServiciosIndependientes";
import { DrizzleServiciosIndependientes } from "@/infrastructure/persistence/drizzle/DrizzleServiciosIndependientes";
import {
  crearConsultarConciliacion, crearExportarConciliacion, crearImportarResultadosEstudio, crearRegistrarRectificativa,
} from "@/application/liquidacion/ConciliacionEstudio";
import { DrizzleConciliacion } from "@/infrastructure/persistence/drizzle/DrizzleConciliacion";
import { correoVacacionesDesdeEntorno } from "@/infrastructure/correo/CorreoSmtpVacaciones";
import type { ProveedorCorreoVacaciones } from "@/application/vacaciones/ResolverSolicitudesVacaciones";
import { DrizzleInicio } from "@/infrastructure/persistence/drizzle/DrizzleInicio";
import { crearConsultarIndicadores } from "@/application/indicadores/ConsultarIndicadores";
import { crearExportarIndicadores } from "@/application/indicadores/ExportarIndicadores";
import { DrizzleIndicadores } from "@/infrastructure/persistence/drizzle/DrizzleIndicadores";
import { DrizzleGeneracionPlanilla } from "@/infrastructure/persistence/drizzle/DrizzleGeneracionPlanilla";
import { DrizzleConceptos } from "@/infrastructure/persistence/drizzle/DrizzleConceptos";
import { DrizzlePresentismo } from "@/infrastructure/persistence/drizzle/DrizzlePresentismo";
import { crearConfigurarHorasExtraCategoria, crearConsultarHorasExtraCategoria } from "@/application/liquidacion/GestionarHorasExtraCategoria";
import { DrizzleHorasExtraCategoria } from "@/infrastructure/persistence/drizzle/DrizzleHorasExtraCategoria";
import {
  crearConfirmarMasivamenteJornada,
  crearConsultarCalendario, crearConsultarConfirmacionFeriado, crearConsultarConfirmacionesFeriado,
  crearCorregirDiaCalendario, crearCorregirDiaCalendarioMcp, crearEjecutarConfirmacionFeriadoMcp,
  crearEliminarDiaCalendario, crearEliminarDiaCalendarioMcp, crearGuardarConfirmacionFeriado,
  crearPrepararConfirmacionFeriadoMcp,
  crearGuardarDiaCalendario, crearGuardarDiaCalendarioMcp,
} from "@/application/liquidacion/CalendarioFeriados";
import { DrizzleCalendarioFeriados } from "@/infrastructure/persistence/drizzle/DrizzleCalendarioFeriados";
import { crearConfigurarFranjaNocturnaCategoria, crearConsultarFranjaNocturnaCategoria } from "@/application/liquidacion/GestionarFranjaNocturnaCategoria";
import { DrizzleFranjaNocturnaCategoria } from "@/infrastructure/persistence/drizzle/DrizzleFranjaNocturnaCategoria";
import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { EmpleadoId, IdDe } from "@/domain/shared/Ids";
import { crearConsultarFiltrosEmpleados, crearListarEmpleados } from "@/application/personal/ListarEmpleados";
import { crearBuscarEmpleadosParaSeleccion } from "@/application/personal/BuscarEmpleados";
import { crearConsultarLegajo } from "@/application/personal/ConsultarLegajo";
import { DrizzleLectorEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleLectorEmpleados";
import { crearConsultarOpcionesAlta } from "@/application/personal/ConsultarOpcionesAlta";
import { DrizzleRegistroEmpleados } from "@/infrastructure/persistence/drizzle/DrizzleRegistroEmpleados";
import { crearConfigurarHorario, crearConfigurarHorarioMcp } from "@/application/personal/ConfigurarHorario";
import {
  crearAgregarExcepcionHorario, crearAgregarExcepcionHorarioMcp,
  crearQuitarExcepcionHorario, crearQuitarExcepcionHorarioMcp,
} from "@/application/personal/GestionarExcepcionHorario";
import { crearConsultarHorario } from "@/application/personal/ConsultarHorario";
import { crearPrevisualizarJornadas, crearPrevisualizarDefinicion } from "@/application/personal/PrevisualizarJornadas";
import { crearCargarHorasAdicionales, crearCargarHorasAdicionalesMcp } from "@/application/liquidacion/CargarHorasAdicionales";
import { crearConsultarHorasAdicionales } from "@/application/liquidacion/ConsultarHorasAdicionales";
import { crearCruceDeFalta } from "@/application/disciplina/CruceDeFalta";
import { DrizzleRegistroHorasAdicionales } from "@/infrastructure/persistence/drizzle/DrizzleRegistroHorasAdicionales";
import { DrizzleLectorHorasAdicionales } from "@/infrastructure/persistence/drizzle/DrizzleLectorHorasAdicionales";
import { DrizzleLectorCruceFalta } from "@/infrastructure/persistence/drizzle/DrizzleLectorCruceFalta";
import { DrizzleRegistroHorarios } from "@/infrastructure/persistence/drizzle/DrizzleRegistroHorarios";
import { DrizzleLectorHorarios } from "@/infrastructure/persistence/drizzle/DrizzleLectorHorarios";
import { crearCambioPrecioCategoria } from "@/application/personal/CambiarPrecioCategoria";
import { crearConsultarHistorialCategoria } from "@/application/personal/ConsultarHistorialCategoria";
import { DrizzleCambiosPrecio } from "@/infrastructure/persistence/drizzle/DrizzleCambiosPrecio";
import { crearListarCategorias } from "@/application/personal/ListarCategorias";
import { DrizzleRegistroCategorias } from "@/infrastructure/persistence/drizzle/DrizzleRegistroCategorias";
import { DrizzleLectorContextoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleLectorContextoUsuario";
import { crearAutenticarPeticionMcp } from "@/infrastructure/mcp/autenticarPeticionMcp";
import { resolverConfiguracionMcp } from "@/infrastructure/mcp/configuracionMcp";
import {
  crearManejadorMetadataMcp,
  crearManejadorMcp,
  type DependenciasManejadorMcp,
} from "@/infrastructure/mcp/manejadorMcp";
import { VerificadorTokenOAuthMcp } from "@/infrastructure/mcp/tokenOAuthMcp";
import { DrizzleLectorConexionMcp } from "@/infrastructure/persistence/drizzle/DrizzleLectorConexionMcp";
import { registrarLecturasDisciplinaVacacionesMcp } from "@/infrastructure/mcp/lecturasDisciplinaVacacionesMcp";
import { registrarLecturasPersonalHorasMcp } from "@/infrastructure/mcp/lecturasPersonalHorasMcp";
import { DrizzleActividadMcp } from "@/infrastructure/persistence/drizzle/DrizzleActividadMcp";
import { DrizzleGestionConexionesMcp } from "@/infrastructure/persistence/drizzle/DrizzleGestionConexionesMcp";
import { DrizzleConservacionDocumentos } from "@/infrastructure/persistence/drizzle/DrizzleConservacionDocumentos";
import {
  crearRegistrarBloqueoConservacion, crearLevantarBloqueoConservacion, crearListarBloqueosConservacion,
  crearSolicitudTitularDocumento, crearListarSolicitudesTitulares, crearAtenderSolicitudTitular,
} from "@/application/shared/GestionarConservacionDocumentos";
import { DrizzleLectorUsuarios } from "@/infrastructure/persistence/drizzle/DrizzleLectorUsuarios";
import { DrizzleEstadoUsuario } from "@/infrastructure/persistence/drizzle/DrizzleEstadoUsuario";
import { DrizzleCorreoRecuperacion } from "@/infrastructure/persistence/drizzle/DrizzleCorreoRecuperacion";
import { DrizzleRegistroDobleFactor } from "@/infrastructure/persistence/drizzle/DrizzleRegistroDobleFactor";
import { DrizzlePerfilYAlcance } from "@/infrastructure/persistence/drizzle/DrizzlePerfilYAlcance";
import { DrizzleMembresias } from "@/infrastructure/persistence/drizzle/DrizzleMembresias";
import { DrizzlePlataforma } from "@/infrastructure/persistence/drizzle/DrizzlePlataforma";
import { DrizzleUsuariosPlataforma } from "@/infrastructure/persistence/drizzle/DrizzleUsuariosPlataforma";
import { DrizzleRegistroInvitacion } from "@/infrastructure/persistence/drizzle/DrizzleRegistroInvitacion";
import { DrizzleEntregas } from "@/infrastructure/persistence/drizzle/DrizzleEntregas";
import {
  crearDarDeBajaEquipo, crearEditarDeposito, crearGuardarArticulo, crearDesactivarArticulo, crearDesactivarDeposito, crearMoverStock,
  crearRegistrarDeposito, crearRegistrarDevolucion, crearRegistrarEntrega, crearRegistrarEquipo,
} from "@/application/entregas/GestionarEntregas";
import {
  crearBuscarEquipos, crearConsultarArticulos, crearConsultarDepositos, crearConsultarEntregasLegajo,
  crearConsultarExistencias, crearConsultarMovimientos, crearConsultarOpcionesEntrega,
  crearConsultarPendientes, crearConsultarRenovaciones,
} from "@/application/entregas/ConsultarEntregas";
import { DrizzleUnitOfWork } from "@/infrastructure/persistence/drizzle/DrizzleUnitOfWork";
import { obtenerDb } from "@/infrastructure/persistence/drizzle/cliente";
import { crearRepositoriosDrizzle } from "@/infrastructure/persistence/drizzle/repositorios";
import { AutenticacionSupabase } from "@/infrastructure/supabase/AutenticacionSupabase";
import { DobleFactorSupabase } from "@/infrastructure/supabase/DobleFactorSupabase";
import { generarCodigosRespaldo, generarTokenDispositivo } from "@/infrastructure/seguridad/dispositivo";
import { InvitacionesSupabase } from "@/infrastructure/supabase/InvitacionesSupabase";
import { VerificadorSesionSupabase } from "@/infrastructure/supabase/VerificadorSesionSupabase";
import { obtenerClienteSesion } from "@/infrastructure/supabase/clienteServidor";
import { crearConsentimientoOAuthSupabase } from "@/infrastructure/supabase/ConsentimientoOAuthSupabase";
import { obtenerContextoUsuario } from "@/infrastructure/supabase/contextoServidor";
import { resumenSiEsContexto, type Logger } from "@/application/shared/Logger";
import { crearLoggerDesdeEntorno } from "@/infrastructure/logging/destino";
import { requestIdDeEncabezados } from "@/infrastructure/logging/requestId";

/**
 * Envuelve una operación del contenedor para registrar cualquier error con
 * la operación, el actor resumido y las variables de entrada ya validadas, y
 * relanza la misma instancia: el comportamiento visible no cambia (TK-32).
 * Los retornos sincrónicos se preservan cuando la operación no lanza.
 */
export function conRegistro<A extends unknown[], R>(
  logger: Logger,
  operacion: string,
  fn: (...args: A) => R,
): (...args: A) => R {
  const registrar = async (error: unknown, args: A): Promise<void> => {
    try {
      let actor: ReturnType<typeof resumenSiEsContexto>;
      const resto: unknown[] = [];
      for (const arg of args) {
        const resumen = actor ? undefined : resumenSiEsContexto(arg);
        if (resumen) actor = resumen;
        else resto.push(arg);
      }
      let requestId: string | undefined;
      let ruta: string | undefined;
      try {
        const { headers } = await import("next/headers");
        const encabezados = await headers();
        requestId = requestIdDeEncabezados(encabezados);
        const referer = encabezados.get("referer");
        if (referer) {
          try {
            ruta = new URL(referer).pathname;
          } catch {
            ruta = undefined;
          }
        }
      } catch {
        // Fuera de una petición (tests, scripts) no hay encabezados que leer.
      }
      await logger.registrar({
        operacion,
        error,
        actor,
        entrada: resto.length === 1 ? resto[0] : resto.length > 0 ? resto : undefined,
        requestId,
        ruta,
      });
    } catch {
      // El registro nunca se interpone entre la operación y su error original.
    }
  };

  return ((...args: A): R => {
    try {
      const resultado = fn(...args);
      const esPromesa = typeof resultado === "object" && resultado !== null
        && typeof (resultado as { then?: unknown }).then === "function";
      if (esPromesa) {
        return (resultado as unknown as Promise<unknown>).catch(async (error: unknown) => {
          await registrar(error, args);
          throw error;
        }) as R;
      }
      return resultado;
    } catch (error) {
      return (async (): Promise<never> => {
        await registrar(error, args);
        throw error;
      })() as R;
    }
  }) as (...args: A) => R;
}

type Superficie<T> = {
  [K in keyof T]: T[K] extends (...args: infer A) => infer R
    ? (...args: A) => R
    : T[K] extends Record<string, unknown>
      ? Superficie<T[K]>
      : T[K];
};

function conRegistroEnSuperficie<T>(logger: Logger, prefijo: string, superficie: T): Superficie<T> {
  const salida: Record<string, unknown> = {};
  for (const [clave, valor] of Object.entries(superficie as Record<string, unknown>)) {
    const operacion = prefijo ? `${prefijo}.${clave}` : clave;
    if (typeof valor === "function") {
      salida[clave] = conRegistro(logger, operacion, valor as (...args: unknown[]) => unknown);
    } else if (valor && typeof valor === "object") {
      salida[clave] = conRegistroEnSuperficie(logger, operacion, valor);
    } else {
      salida[clave] = valor;
    }
  }
  return salida as Superficie<T>;
}

/**
 * Contenedor de dependencias de una petición. Es el único punto por el que la
 * interfaz toca la infraestructura (docs/01-arquitectura.md, sección 6).
 *
 * La conexión a la base y el cliente de Auth se abren recién cuando un caso de
 * uso los necesita.
 */
export function crearContenedor() {
  const archivosCertificados = () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const clave = process.env.SUPABASE_SECRET_KEY;
    if (!url || !clave) throw new Error("El almacenamiento de certificados no está configurado.");
    const cliente = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
    return new CertificadosFaltasSupabase(cliente.storage);
  };
  const registroJustificacion = () => new DrizzleJustificacionFalta(obtenerDb(), archivosCertificados());
  const archivosLegajo = () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const clave = process.env.SUPABASE_SECRET_KEY;
    if (!url || !clave) throw new Error("El almacenamiento de documentos no está configurado.");
    const cliente = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
    return new ArchivosLegajoSupabase(cliente.storage);
  };
  const archivosLogo = () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const clave = process.env.SUPABASE_SECRET_KEY;
    if (!url || !clave) throw new Error("El almacenamiento del logo no está configurado.");
    const cliente = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
    return new LogoEmpresaSupabase(cliente.storage);
  };
  let unidadDeTrabajo: DrizzleUnitOfWork | undefined;
  let correo: ProveedorCorreoVacaciones | undefined;
  const correoVacaciones = () => (correo ??= correoVacacionesDesdeEntorno());
  const uow = () =>
    (unidadDeTrabajo ??= new DrizzleUnitOfWork(obtenerDb(), crearRepositoriosDrizzle));

  const autenticacion = async () => {
    const supabase = await obtenerClienteSesion();
    if (!supabase) throw new Error("Supabase Auth no está configurado");
    const sitio = process.env.APP_URL;
    const destinoRecuperacion = sitio ? new URL("/auth/aceptar", sitio).href : "";
    // TK-56: la recuperación con doble factor activo cambia la clave por la
    // API de administración (la sesión del enlace no alcanza el nivel alto).
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const claveAdmin = process.env.SUPABASE_SECRET_KEY;
    const admin = url && claveAdmin
      ? createClient(url, claveAdmin, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin
      : undefined;
    return new AutenticacionSupabase(supabase.auth, destinoRecuperacion, admin);
  };
  const lector = () => new DrizzleLectorContextoUsuario(obtenerDb());
  const registroDobleFactor = () => new DrizzleRegistroDobleFactor(obtenerDb());
  const generadorCodigos = { generar: () => generarCodigosRespaldo() };
  const generadorDispositivos = { nuevo: () => generarTokenDispositivo() };
  const dobleFactorProveedor = async () => {
    const supabase = await obtenerClienteSesion();
    if (!supabase) throw new Error("Supabase Auth no está configurado");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const clave = process.env.SUPABASE_SECRET_KEY;
    const admin = url && clave
      ? createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin
      : undefined;
    return new DobleFactorSupabase(supabase.auth, admin);
  };
  const proveedorInvitaciones = () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const clave = process.env.SUPABASE_SECRET_KEY;
    const sitio = process.env.APP_URL;
    if (!url || !clave || !sitio) throw new Error("El envío de invitaciones no está configurado");
    const cliente = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
    const destino = new URL("/auth/aceptar", sitio).href;
    return new InvitacionesSupabase(cliente.auth.admin, destino);
  };

  const superficie = {
    indicadores: {
      consultar: (...args: Parameters<ReturnType<typeof crearConsultarIndicadores>>) =>
        crearConsultarIndicadores(new DrizzleIndicadores(obtenerDb()))(...args),
      exportar: (...args: Parameters<ReturnType<typeof crearExportarIndicadores>>) =>
        crearExportarIndicadores(crearConsultarIndicadores(new DrizzleIndicadores(obtenerDb())))(...args),
    },
    inicio: {
      consultar: (...args: Parameters<DrizzleInicio["consultar"]>) => new DrizzleInicio(obtenerDb()).consultar(...args),
      legajosPagoIncompleto: (actor: ContextoUsuario) => new DrizzleInicio(obtenerDb()).legajosPagoIncompleto(actor),
    },
    disciplina: {
      consultarLegajo: (...args: Parameters<DrizzleRegistroFaltas["consultarDisciplinaLegajo"]>) =>
        new DrizzleRegistroFaltas(obtenerDb()).consultarDisciplinaLegajo(...args),
      anularSancion: (...args: Parameters<DrizzleRegistroSanciones["anular"]>) =>
        new DrizzleRegistroSanciones(obtenerDb()).anular(...args),
      consultarSanciones: (actor: ContextoUsuario) => new DrizzleRegistroSanciones(obtenerDb()).consultar(actor),
      registrarSancion: (...args: Parameters<DrizzleRegistroSanciones["registrar"]>) =>
        new DrizzleRegistroSanciones(obtenerDb()).registrar(...args),
      borrarFalta: async (actor: ContextoUsuario, falta: IdDe<"Falta">) => {
        exigirPermiso(actor, "faltas:revisar");
        const archivos = archivosCertificados();
        const rutas = await new DrizzleRegistroFaltas(obtenerDb()).borrar(actor, falta);
        await Promise.all(rutas.map((ruta) => archivos.borrar(ruta)));
      },
      detalleRevisionFalta: (actor: ContextoUsuario, falta: IdDe<"Falta">) =>
        new DrizzleRegistroFaltas(obtenerDb()).detalleRevision(actor, falta),
      revisarJustificacion: (...args: Parameters<DrizzleRegistroFaltas["revisar"]>) =>
        new DrizzleRegistroFaltas(obtenerDb()).revisar(...args),
      listarCertificados: (actor: ContextoUsuario, falta: IdDe<"Falta">) => {
        exigirPermiso(actor, "disciplina:leer");
        return registroJustificacion().certificados(actor, falta);
      },
      borrarCertificado: (actor: ContextoUsuario, falta: IdDe<"Falta">, documento: string, { motivoConfidencial }: { motivoConfidencial: string }) =>
        crearBorrarDocumento(new DrizzleBorradoDocumento(obtenerDb()), (ruta) => archivosCertificados().borrar(ruta))(
          actor, { tipo: "CERTIFICADO", objetivo: falta, documento }, motivoConfidencial,
        ),
      enlazarCertificado: async (actor: ContextoUsuario, falta: IdDe<"Falta">, adjunto: string, descargar: boolean) => {
        exigirPermiso(actor, "disciplina:leer");
        const archivo = await registroJustificacion().certificado(actor, falta, adjunto, descargar);
        return archivo ? archivosCertificados().firmar(archivo.ruta, archivo.nombre, descargar) : null;
      },
      consultarFaltaParaJustificar: (actor: ContextoUsuario, falta: IdDe<"Falta">) => {
        exigirPermiso(actor, "faltas:justificar");
        return registroJustificacion().consultarParaJustificar(actor, falta);
      },
      justificarFalta: (...args: Parameters<ReturnType<typeof crearJustificarFalta>>) =>
        crearJustificarFalta(registroJustificacion())(...args),
      listarFaltasMes: (actor: ContextoUsuario, inicio: string) => new DrizzleRegistroFaltas(obtenerDb()).listarMes(actor, inicio),
      opcionesRegistrarFalta: (actor: ContextoUsuario) => new DrizzleRegistroFaltas(obtenerDb()).opciones(actor),
      registrarFalta: (...args: Parameters<ReturnType<typeof crearRegistrarFalta>>) =>
        crearRegistrarFalta(new DrizzleRegistroFaltas(obtenerDb()), () =>
          new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()),
        )(...args),
      consultarCatalogos: (actor: ContextoUsuario) => new DrizzleCatalogosDisciplina(obtenerDb()).consultar(actor),
      editarCatalogo: (...args: Parameters<DrizzleCatalogosDisciplina["editar"]>) =>
        new DrizzleCatalogosDisciplina(obtenerDb()).editar(...args),
      cruceDeFalta: (...args: Parameters<ReturnType<typeof crearCruceDeFalta>>) =>
        crearCruceDeFalta(new DrizzleLectorCruceFalta(obtenerDb(), new DrizzleLectorHorarios(obtenerDb())))(...args),
    },
    vacaciones: {
      consultarEscala: (actor: ContextoUsuario) => {
        exigirPermiso(actor, "vacaciones:administrar");
        return new DrizzleRegistroEscalasAntiguedad(obtenerDb()).consultar(actor);
      },
      guardarEscalaAntiguedad: (...args: Parameters<ReturnType<typeof crearGuardarEscalaAntiguedad>>) =>
        crearGuardarEscalaAntiguedad(new DrizzleRegistroEscalasAntiguedad(obtenerDb()))(...args),
      consultarSaldos: (...args: Parameters<ReturnType<typeof crearConsultarSaldosVacaciones>>) =>
        crearConsultarSaldosVacaciones(new DrizzleRegistroSaldosVacaciones(obtenerDb()))(...args),
      calcularSaldos: (...args: Parameters<ReturnType<typeof crearCalcularSaldosVacaciones>>) =>
        crearCalcularSaldosVacaciones(new DrizzleRegistroSaldosVacaciones(obtenerDb()))(...args),
      solicitarVacaciones: (...args: Parameters<ReturnType<typeof crearSolicitarVacaciones>>) =>
        crearSolicitarVacaciones(new DrizzleSolicitudesVacaciones(obtenerDb()), () =>
          new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()),
        )(...args),
      consultarVacacionesEmpleado: (...args: Parameters<ReturnType<typeof crearConsultarVacacionesEmpleado>>) =>
        crearConsultarVacacionesEmpleado(new DrizzleSolicitudesVacaciones(obtenerDb()))(...args),
      aprobarSolicitud: (...args: Parameters<ReturnType<typeof crearAprobarSolicitudVacaciones>>) =>
        crearAprobarSolicitudVacaciones(new DrizzleSolicitudesVacaciones(obtenerDb()), correoVacaciones())(...args),
      rechazarSolicitud: (...args: Parameters<ReturnType<typeof crearRechazarSolicitudVacaciones>>) =>
        crearRechazarSolicitudVacaciones(new DrizzleSolicitudesVacaciones(obtenerDb()), correoVacaciones())(...args),
      cancelarSolicitud: (...args: Parameters<ReturnType<typeof crearCancelarSolicitudVacaciones>>) =>
        crearCancelarSolicitudVacaciones(new DrizzleSolicitudesVacaciones(obtenerDb()))(...args),
      consultarSolicitudesRevision: (...args: Parameters<ReturnType<typeof crearConsultarSolicitudesRevision>>) =>
        crearConsultarSolicitudesRevision(new DrizzleSolicitudesVacaciones(obtenerDb()))(...args),
      consultarCalendario: (...args: Parameters<ReturnType<typeof crearConsultarCalendarioVacaciones>>) =>
        crearConsultarCalendarioVacaciones(new DrizzleSolicitudesVacaciones(obtenerDb()))(...args),
      consultarNovedadesInicio: (...args: Parameters<ReturnType<typeof crearConsultarNovedadesInicio>>) =>
        crearConsultarNovedadesInicio(new DrizzleSolicitudesVacaciones(obtenerDb()))(...args),
      guardarGrupoCobertura: (...args: Parameters<ReturnType<typeof crearGuardarGrupoCobertura>>) =>
        crearGuardarGrupoCobertura(new DrizzleGruposCobertura(obtenerDb()))(...args),
      consultarGruposCobertura: (...args: Parameters<ReturnType<typeof crearConsultarGruposCobertura>>) =>
        crearConsultarGruposCobertura(new DrizzleGruposCobertura(obtenerDb()))(...args),
      desactivarGrupoCobertura: (...args: Parameters<ReturnType<typeof crearDesactivarGrupoCobertura>>) =>
        crearDesactivarGrupoCobertura(new DrizzleGruposCobertura(obtenerDb()))(...args),
      consultarConflictosCobertura: (...args: Parameters<ReturnType<typeof crearConsultarConflictosCobertura>>) =>
        crearConsultarConflictosCobertura(new DrizzleGruposCobertura(obtenerDb()))(...args),
      consultarAdvertenciaCobertura: (...args: Parameters<ReturnType<typeof crearConsultarAdvertenciaCobertura>>) =>
        crearConsultarAdvertenciaCobertura(new DrizzleSolicitudesVacaciones(obtenerDb()))(...args),
    },
    licencias: {
      solicitarLicencia: (...args: Parameters<ReturnType<typeof crearSolicitarLicencia>>) =>
        crearSolicitarLicencia(new DrizzleLicencias(obtenerDb()), () =>
          new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()),
        )(...args),
      cargarLicenciaAutorizada: (...args: Parameters<ReturnType<typeof crearCargarLicenciaAutorizada>>) =>
        crearCargarLicenciaAutorizada(new DrizzleLicencias(obtenerDb()), () =>
          new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()),
        )(...args),
      aprobarLicencia: (...args: Parameters<ReturnType<typeof crearAprobarLicencia>>) =>
        crearAprobarLicencia(new DrizzleLicencias(obtenerDb()))(...args),
      rechazarLicencia: (...args: Parameters<ReturnType<typeof crearRechazarLicencia>>) =>
        crearRechazarLicencia(new DrizzleLicencias(obtenerDb()))(...args),
      cancelarLicencia: (...args: Parameters<ReturnType<typeof crearCancelarLicencia>>) =>
        crearCancelarLicencia(new DrizzleLicencias(obtenerDb()))(...args),
      consultarLicenciasRevision: (...args: Parameters<ReturnType<typeof crearConsultarLicenciasRevision>>) =>
        crearConsultarLicenciasRevision(new DrizzleLicencias(obtenerDb()))(...args),
      consultarLicenciasPropias: (...args: Parameters<ReturnType<typeof crearConsultarLicenciasPropias>>) =>
        crearConsultarLicenciasPropias(new DrizzleLicencias(obtenerDb()))(...args),
      guardarTipoLicencia: (...args: Parameters<ReturnType<typeof crearGuardarTipoLicencia>>) =>
        crearGuardarTipoLicencia(new DrizzleLicencias(obtenerDb()))(...args),
      desactivarTipoLicencia: (...args: Parameters<ReturnType<typeof crearDesactivarTipoLicencia>>) =>
        crearDesactivarTipoLicencia(new DrizzleLicencias(obtenerDb()))(...args),
      listarTiposLicencia: (...args: Parameters<ReturnType<typeof crearListarTiposLicencia>>) =>
        crearListarTiposLicencia(new DrizzleLicencias(obtenerDb()))(...args),
      consultarNovedadesInicioLicencias: (...args: Parameters<ReturnType<typeof crearConsultarNovedadesInicioLicencias>>) =>
        crearConsultarNovedadesInicioLicencias(new DrizzleLicencias(obtenerDb()))(...args),
    },
    liquidacion: {
      guardarDiaCalendario: (...args: Parameters<ReturnType<typeof crearGuardarDiaCalendario>>) =>
        crearGuardarDiaCalendario(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
      corregirDiaCalendario: (...args: Parameters<ReturnType<typeof crearCorregirDiaCalendario>>) =>
        crearCorregirDiaCalendario(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
      eliminarDiaCalendario: (...args: Parameters<ReturnType<typeof crearEliminarDiaCalendario>>) =>
        crearEliminarDiaCalendario(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
      consultarCalendario: (...args: Parameters<ReturnType<typeof crearConsultarCalendario>>) =>
        crearConsultarCalendario(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
      guardarConfirmacionFeriado: (...args: Parameters<ReturnType<typeof crearGuardarConfirmacionFeriado>>) =>
        crearGuardarConfirmacionFeriado(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
      consultarConfirmacionFeriado: (...args: Parameters<ReturnType<typeof crearConsultarConfirmacionFeriado>>) =>
        crearConsultarConfirmacionFeriado(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
      consultarConfirmacionesFeriado: (...args: Parameters<ReturnType<typeof crearConsultarConfirmacionesFeriado>>) =>
        crearConsultarConfirmacionesFeriado(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
      // TK-103 (ronda 2) · UC-76 masiva: una sola transacción para toda la lista.
      confirmarMasivamenteJornada: (...args: Parameters<ReturnType<typeof crearConfirmarMasivamenteJornada>>) =>
        crearConfirmarMasivamenteJornada(
          new DrizzleCalendarioFeriados(obtenerDb()),
          new DrizzleCalendarioFeriados(obtenerDb()),
        )(...args),
      consultarMisRecibos: (...args: Parameters<ReturnType<typeof crearConsultarMisRecibos>>) =>
        crearConsultarMisRecibos(new DrizzleMisRecibos(obtenerDb()))(...args),
      obtenerMiRecibo: (...args: Parameters<ReturnType<typeof crearObtenerMiRecibo>>) =>
        crearObtenerMiRecibo(new DrizzleMisRecibos(obtenerDb()))(...args),
      emitirRecibo: (...args: Parameters<ReturnType<typeof crearEmitirRecibo>>) =>
        crearEmitirRecibo(new DrizzleRecibos(obtenerDb()))(...args),
      listarLineasEmitibles: (...args: Parameters<ReturnType<typeof crearListarLineasEmitibles>>) =>
        crearListarLineasEmitibles(new DrizzleRecibos(obtenerDb()))(...args),
      registrarEntregaManual: (...args: Parameters<ReturnType<typeof crearRegistrarEntregaManual>>) =>
        crearRegistrarEntregaManual(new DrizzleRecibos(obtenerDb()))(...args),
      registrarEntregaWeb: (...args: Parameters<ReturnType<typeof crearRegistrarEntregaWeb>>) =>
        crearRegistrarEntregaWeb(new DrizzleRecibos(obtenerDb()))(...args),
      guardarValidacionServicio: (...args: Parameters<ReturnType<typeof crearGuardarValidacionServicio>>) =>
        crearGuardarValidacionServicio(new DrizzleServiciosIndependientes(obtenerDb()))(...args),
      registrarPagoServicio: (...args: Parameters<ReturnType<typeof crearRegistrarPagoServicio>>) =>
        crearRegistrarPagoServicio(new DrizzleServiciosIndependientes(obtenerDb()))(...args),
      listarPagosServicio: (...args: Parameters<ReturnType<typeof crearListarPagosServicio>>) =>
        crearListarPagosServicio(new DrizzleServiciosIndependientes(obtenerDb()))(...args),
      exportarConciliacion: (...args: Parameters<ReturnType<typeof crearExportarConciliacion>>) =>
        crearExportarConciliacion(new DrizzleConciliacion(obtenerDb()))(...args),
      importarResultadosEstudio: (...args: Parameters<ReturnType<typeof crearImportarResultadosEstudio>>) =>
        crearImportarResultadosEstudio(new DrizzleConciliacion(obtenerDb()))(...args),
      consultarConciliacion: (...args: Parameters<ReturnType<typeof crearConsultarConciliacion>>) =>
        crearConsultarConciliacion(new DrizzleConciliacion(obtenerDb()))(...args),
      registrarRectificativa: (...args: Parameters<ReturnType<typeof crearRegistrarRectificativa>>) =>
        crearRegistrarRectificativa({
          registrar: (actor, resultadoId, importeCentavos, motivo) =>
            new DrizzleConciliacion(obtenerDb()).registrarRectificativa(actor, resultadoId, importeCentavos, motivo),
        })(...args),
      confirmarPagoPlanilla: (...args: Parameters<ReturnType<typeof crearConfirmarPagoPlanilla>>) =>
        crearConfirmarPagoPlanilla(new DrizzleGeneracionPlanilla(obtenerDb()))(...args),
      transicionarPlanilla: (...args: Parameters<ReturnType<typeof crearTransicionarPlanilla>>) =>
        crearTransicionarPlanilla(new DrizzleGeneracionPlanilla(obtenerDb()))(...args),
      exportarPlanilla: (...args: Parameters<DrizzleGeneracionPlanilla["exportar"]>) =>
        new DrizzleGeneracionPlanilla(obtenerDb()).exportar(...args),
      editarLineaPlanilla: (...args: Parameters<ReturnType<typeof crearEditarLineaPlanilla>>) =>
        crearEditarLineaPlanilla(new DrizzleGeneracionPlanilla(obtenerDb()))(...args),
      formasPagoPlanilla: (...args: Parameters<DrizzleGeneracionPlanilla["formasPago"]>) =>
        new DrizzleGeneracionPlanilla(obtenerDb()).formasPago(...args),
      generarPlanilla: (...args: Parameters<ReturnType<typeof crearGenerarPlanilla>>) =>
        crearGenerarPlanilla(new DrizzleGeneracionPlanilla(obtenerDb()))(...args),
      consultarPlanillas: (...args: Parameters<DrizzleGeneracionPlanilla["consultar"]>) =>
        new DrizzleGeneracionPlanilla(obtenerDb()).consultar(...args),
      prepararPeriodo: (...args: Parameters<DrizzleGeneracionPlanilla["prepararPeriodo"]>) =>
        new DrizzleGeneracionPlanilla(obtenerDb()).prepararPeriodo(...args),
      cargarHorasAdicionales: (...args: Parameters<ReturnType<typeof crearCargarHorasAdicionales>>) =>
        crearCargarHorasAdicionales(new DrizzleRegistroHorasAdicionales(obtenerDb()))(...args),
      consultarHorasAdicionales: (...args: Parameters<ReturnType<typeof crearConsultarHorasAdicionales>>) =>
        crearConsultarHorasAdicionales(new DrizzleLectorHorasAdicionales(obtenerDb()))(...args),
      consultarConceptos: (actor: ContextoUsuario) => {
        exigirPermiso(actor, "conceptos:administrar");
        return new DrizzleConceptos(obtenerDb()).consultar(actor);
      },
      cargarTasaConcepto: (...args: Parameters<ReturnType<typeof crearCargarTasaConcepto>>) =>
        crearCargarTasaConcepto(new DrizzleConceptos(obtenerDb()))(...args),
      empresaUnica: (actor: ContextoUsuario) => new DrizzleConceptos(obtenerDb()).empresaUnica(actor),
      crearConcepto: (...args: Parameters<ReturnType<typeof crearCrearConcepto>>) =>
        crearCrearConcepto(new DrizzleConceptos(obtenerDb()))(...args),
      cargarVigenciaConcepto: (...args: Parameters<ReturnType<typeof crearCargarVigenciaConcepto>>) =>
        crearCargarVigenciaConcepto(new DrizzleConceptos(obtenerDb()))(...args),
      asignarConcepto: (...args: Parameters<ReturnType<typeof crearAsignarConcepto>>) =>
        crearAsignarConcepto(new DrizzleConceptos(obtenerDb()))(...args),
      configurarPresentismo: (...args: Parameters<ReturnType<typeof crearConfigurarPresentismo>>) =>
        crearConfigurarPresentismo(new DrizzlePresentismo(obtenerDb()))(...args),
      consultarPresentismos: (...args: Parameters<ReturnType<typeof crearConsultarPresentismos>>) =>
        crearConsultarPresentismos(new DrizzlePresentismo(obtenerDb()))(...args),
      decidirPresentismo: (...args: Parameters<ReturnType<typeof crearDecidirPresentismo>>) =>
        crearDecidirPresentismo(new DrizzlePresentismo(obtenerDb()))(...args),
      registrarIncidenciaPresentismo: (...args: Parameters<ReturnType<typeof crearRegistrarIncidenciaPresentismo>>) =>
        crearRegistrarIncidenciaPresentismo(new DrizzlePresentismo(obtenerDb()))(...args),
      cargarHoras: (...args: Parameters<ReturnType<typeof crearGuardarHoras>>) =>
        crearGuardarHoras(new DrizzleHorasTrabajadas(obtenerDb()))(...args),
      consultarResumenHoras: (...args: Parameters<ReturnType<typeof crearConsultarResumenHoras>>) =>
        crearConsultarResumenHoras(new DrizzleHorasTrabajadas(obtenerDb()))(...args),
      consultarDetalleHoras: (...args: Parameters<ReturnType<typeof crearConsultarDetalleHoras>>) =>
        crearConsultarDetalleHoras(new DrizzleHorasTrabajadas(obtenerDb()))(...args),
      guardarRecargoHoras: (...args: Parameters<ReturnType<typeof crearGuardarRecargo>>) =>
        crearGuardarRecargo(new DrizzleRecargosHoras(obtenerDb()))(...args),
      consultarRecargosHoras: (...args: Parameters<ReturnType<typeof crearConsultarRecargos>>) =>
        crearConsultarRecargos(new DrizzleRecargosHoras(obtenerDb()))(...args),
      // TK-103 · UC-101: porcentajes de pago de días especiales (conceptos:administrar).
      guardarPorcentajeDiaEspecial: (...args: Parameters<ReturnType<typeof crearGuardarPorcentajeDiaEspecial>>) =>
        crearGuardarPorcentajeDiaEspecial(new DrizzlePorcentajesDiasEspeciales(obtenerDb()))(...args),
      consultarPorcentajesDiasEspeciales: (...args: Parameters<ReturnType<typeof crearConsultarPorcentajesDiasEspeciales>>) =>
        crearConsultarPorcentajesDiasEspeciales(new DrizzlePorcentajesDiasEspeciales(obtenerDb()))(...args),
      // TK-103 · UC-102: importar feriados del año (feriados:administrar). La
      // fuente HTTP sale de FERIADOS_API_URL o de su dirección por defecto.
      previsualizarImportacionFeriados: (...args: Parameters<ReturnType<typeof crearPrevisualizarImportacionFeriados>>) =>
        crearPrevisualizarImportacionFeriados(
          new ApiArgentinaDatosFeriados({ urlBase: process.env.FERIADOS_API_URL || undefined }),
          new DrizzleCalendarioFeriados(obtenerDb()),
        )(...args),
      confirmarImportacionFeriados: (...args: Parameters<ReturnType<typeof crearConfirmarImportacionFeriados>>) =>
        crearConfirmarImportacionFeriados(
          new ApiArgentinaDatosFeriados({ urlBase: process.env.FERIADOS_API_URL || undefined }),
          new DrizzleCalendarioFeriados(obtenerDb()),
        )(...args),
    },
    personal: {
      borrarDocumentoLegajo: (actor: ContextoUsuario, empleado: EmpleadoId, documento: string, { motivoConfidencial }: { motivoConfidencial: string }) =>
        crearBorrarDocumento(new DrizzleBorradoDocumento(obtenerDb()), (ruta) => archivosLegajo().borrar(ruta))(
          actor, { tipo: "LEGAJO", objetivo: empleado, documento }, motivoConfidencial,
        ),
      clasificarDocumentoLegajo: (actor: ContextoUsuario, empleado: EmpleadoId, documento: string, sensible: boolean) => {
        exigirPermiso(actor, "personal:escribir");
        return new DrizzleRegistroDocumentosLegajo(obtenerDb()).clasificar(actor, empleado, documento, sensible);
      },
      listarDocumentosLegajo: (actor: ContextoUsuario, empleado: EmpleadoId) => {
        exigirPermiso(actor, "personal:leer");
        return new DrizzleRegistroDocumentosLegajo(obtenerDb()).listar(actor, empleado);
      },
      descargarDocumentoLegajo: async (actor: ContextoUsuario, empleado: EmpleadoId, documento: string) => {
        exigirPermiso(actor, "personal:leer");
        const datos = await new DrizzleRegistroDocumentosLegajo(obtenerDb()).buscarParaDescarga(actor, empleado, documento);
        if (!datos) return null;
        return archivosLegajo().firmar(datos.ruta, datos.nombre);
      },
      adjuntarDocumentoLegajo: (...args: Parameters<ReturnType<typeof crearAdjuntarDocumentoLegajo>>) => {
        return crearAdjuntarDocumentoLegajo(
          new DrizzleRegistroDocumentosLegajo(obtenerDb()),
          archivosLegajo(),
        )(...args);
      },
      registrarBajaEmpleado: (...args: Parameters<ReturnType<typeof crearRegistrarBajaEmpleado>>) =>
        crearRegistrarBajaEmpleado(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
      registrarReingreso: (...args: Parameters<ReturnType<typeof crearRegistrarReingreso>>) =>
        crearRegistrarReingreso(new DrizzleVinculoLaboral(obtenerDb()))(...args),
      guardarConstanciaRegistracion: (...args: Parameters<ReturnType<typeof crearGuardarConstanciaRegistracion>>) =>
        crearGuardarConstanciaRegistracion(new DrizzleVinculoLaboral(obtenerDb()))(...args),
      registrarEntregaCertificado: (...args: Parameters<ReturnType<typeof crearRegistrarEntregaCertificado>>) =>
        crearRegistrarEntregaCertificado(new DrizzleVinculoLaboral(obtenerDb()))(...args),
      consultarPendientesLegajo: (...args: Parameters<ReturnType<typeof crearConsultarPendientesLegajo>>) =>
        crearConsultarPendientesLegajo(new DrizzleVinculoLaboral(obtenerDb()))(...args),
      cambiarCategoriaEmpleado: (...args: Parameters<ReturnType<typeof crearCambiarCategoriaEmpleado>>) =>
        crearCambiarCategoriaEmpleado(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
      cambiarUnidadEmpleado: (...args: Parameters<ReturnType<typeof crearCambiarUnidadEmpleado>>) =>
        crearCambiarUnidadEmpleado(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
      asignarRegimenLaboral: (...args: Parameters<ReturnType<typeof crearAsignarRegimenLaboral>>) =>
        crearAsignarRegimenLaboral(new DrizzleAsignacionLaboral(obtenerDb()))(...args),
      listarEstablecimientos: (...args: Parameters<ReturnType<typeof crearListarEstablecimientos>>) =>
        crearListarEstablecimientos(new DrizzleAsignacionLaboral(obtenerDb()))(...args),
      crearEstablecimiento: (...args: Parameters<ReturnType<typeof crearEstablecimiento>>) =>
        crearEstablecimiento(new DrizzleAsignacionLaboral(obtenerDb()))(...args),
      desactivarEstablecimiento: (...args: Parameters<ReturnType<typeof crearDesactivarEstablecimiento>>) =>
        crearDesactivarEstablecimiento(new DrizzleAsignacionLaboral(obtenerDb()))(...args),
      editarEmpleado: (...args: Parameters<ReturnType<typeof crearEditarEmpleado>>) =>
        crearEditarEmpleado(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
      datosEditablesEmpleado: (actor: ContextoUsuario, id: EmpleadoId) => {
        exigirPermiso(actor, "personal:escribir");
        return new DrizzleRegistroEmpleados(obtenerDb()).datosEditables(actor, id);
      },
      desactivarCategoria: (...args: Parameters<ReturnType<typeof crearDesactivarCategoria>>) =>
        crearDesactivarCategoria(new DrizzleRegistroCategorias(obtenerDb()))(...args),
      filtrosEmpleados: (actor: ContextoUsuario) =>
        crearConsultarFiltrosEmpleados(new DrizzleLectorEmpleados(obtenerDb()))(actor),
      consultarLegajo: (...args: Parameters<ReturnType<typeof crearConsultarLegajo>>) =>
        crearConsultarLegajo(new DrizzleLectorEmpleados(obtenerDb()))(...args),
      listarEmpleados: (...args: Parameters<ReturnType<typeof crearListarEmpleados>>) =>
        crearListarEmpleados(new DrizzleLectorEmpleados(obtenerDb()))(...args),
      buscarEmpleadosParaSeleccion: (...args: Parameters<ReturnType<typeof crearBuscarEmpleadosParaSeleccion>>) =>
        crearBuscarEmpleadosParaSeleccion(new DrizzleLectorEmpleados(obtenerDb()))(...args),
      opcionesAltaEmpleado: (actor: ContextoUsuario) =>
        crearConsultarOpcionesAlta(new DrizzleRegistroEmpleados(obtenerDb()))(actor),
      crearEmpleado: (...args: Parameters<ReturnType<typeof crearAltaEmpleado>>) =>
        crearAltaEmpleado(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
       consultarHistorialCategoria: (...args: Parameters<ReturnType<typeof crearConsultarHistorialCategoria>>) =>
         crearConsultarHistorialCategoria(new DrizzleRegistroCategorias(obtenerDb()))(...args),
       configurarHorasExtraCategoria: (...args: Parameters<ReturnType<typeof crearConfigurarHorasExtraCategoria>>) =>
         crearConfigurarHorasExtraCategoria(new DrizzleHorasExtraCategoria(obtenerDb()))(...args),
       consultarHorasExtraCategoria: (...args: Parameters<ReturnType<typeof crearConsultarHorasExtraCategoria>>) =>
         crearConsultarHorasExtraCategoria(new DrizzleHorasExtraCategoria(obtenerDb()))(...args),
       configurarFranjaNocturnaCategoria: (...args: Parameters<ReturnType<typeof crearConfigurarFranjaNocturnaCategoria>>) =>
         crearConfigurarFranjaNocturnaCategoria(new DrizzleFranjaNocturnaCategoria(obtenerDb()))(...args),
       consultarFranjaNocturnaCategoria: (...args: Parameters<ReturnType<typeof crearConsultarFranjaNocturnaCategoria>>) =>
         crearConsultarFranjaNocturnaCategoria(new DrizzleFranjaNocturnaCategoria(obtenerDb()))(...args),
      cambiarPrecioCategoria: (...args: Parameters<ReturnType<typeof crearCambioPrecioCategoria>>) =>
        crearCambioPrecioCategoria(new DrizzleCambiosPrecio(obtenerDb()))(...args),
      listarCategorias: (actor: ContextoUsuario) =>
        crearListarCategorias(new DrizzleRegistroCategorias(obtenerDb()))(actor),
      crearCategoria: (...args: Parameters<ReturnType<typeof crearAltaCategoria>>) =>
        crearAltaCategoria(new DrizzleRegistroCategorias(obtenerDb()))(...args),
      editarCategoria: (...args: Parameters<ReturnType<typeof crearEditarCategoria>>) =>
        crearEditarCategoria(new DrizzleRegistroCategorias(obtenerDb()))(...args),
      consultarHorario: (...args: Parameters<ReturnType<typeof crearConsultarHorario>>) =>
        crearConsultarHorario(new DrizzleLectorHorarios(obtenerDb()))(...args),
      configurarHorario: (...args: Parameters<ReturnType<typeof crearConfigurarHorario>>) =>
        crearConfigurarHorario(new DrizzleRegistroHorarios(obtenerDb()))(...args),
      agregarExcepcionHorario: (...args: Parameters<ReturnType<typeof crearAgregarExcepcionHorario>>) =>
        crearAgregarExcepcionHorario(new DrizzleRegistroHorarios(obtenerDb()))(...args),
      quitarExcepcionHorario: (...args: Parameters<ReturnType<typeof crearQuitarExcepcionHorario>>) =>
        crearQuitarExcepcionHorario(new DrizzleRegistroHorarios(obtenerDb()))(...args),
      previsualizarJornadas: (...args: Parameters<ReturnType<typeof crearPrevisualizarJornadas>>) =>
        crearPrevisualizarJornadas(new DrizzleLectorHorarios(obtenerDb()))(...args),
      previsualizarDefinicion: (...args: Parameters<ReturnType<typeof crearPrevisualizarDefinicion>>) =>
        crearPrevisualizarDefinicion(new DrizzleLectorHorarios(obtenerDb()))(...args),
    },
    equipos: {
      consultarExistencias: (...args: Parameters<ReturnType<typeof crearConsultarExistencias>>) =>
        crearConsultarExistencias(new DrizzleEntregas(obtenerDb()))(...args),
      consultarDepositos: (...args: Parameters<ReturnType<typeof crearConsultarDepositos>>) =>
        crearConsultarDepositos(new DrizzleEntregas(obtenerDb()))(...args),
      consultarArticulos: (...args: Parameters<ReturnType<typeof crearConsultarArticulos>>) =>
        crearConsultarArticulos(new DrizzleEntregas(obtenerDb()))(...args),
      buscarEquipos: (...args: Parameters<ReturnType<typeof crearBuscarEquipos>>) =>
        crearBuscarEquipos(new DrizzleEntregas(obtenerDb()))(...args),
      consultarMovimientos: (...args: Parameters<ReturnType<typeof crearConsultarMovimientos>>) =>
        crearConsultarMovimientos(new DrizzleEntregas(obtenerDb()))(...args),
      consultarLegajo: (...args: Parameters<ReturnType<typeof crearConsultarEntregasLegajo>>) =>
        crearConsultarEntregasLegajo(new DrizzleEntregas(obtenerDb()))(...args),
      consultarOpcionesEntrega: (...args: Parameters<ReturnType<typeof crearConsultarOpcionesEntrega>>) =>
        crearConsultarOpcionesEntrega(new DrizzleEntregas(obtenerDb()))(...args),
      consultarRenovaciones: (...args: Parameters<ReturnType<typeof crearConsultarRenovaciones>>) =>
        crearConsultarRenovaciones(new DrizzleEntregas(obtenerDb()))(...args),
      consultarPendientes: (...args: Parameters<ReturnType<typeof crearConsultarPendientes>>) =>
        crearConsultarPendientes(new DrizzleEntregas(obtenerDb()))(...args),
      registrarDeposito: (...args: Parameters<ReturnType<typeof crearRegistrarDeposito>>) =>
        crearRegistrarDeposito(new DrizzleEntregas(obtenerDb()))(...args),
      editarDeposito: (...args: Parameters<ReturnType<typeof crearEditarDeposito>>) =>
        crearEditarDeposito(new DrizzleEntregas(obtenerDb()))(...args),
      guardarArticulo: (...args: Parameters<ReturnType<typeof crearGuardarArticulo>>) =>
        crearGuardarArticulo(new DrizzleEntregas(obtenerDb()))(...args),
      desactivarArticulo: (...args: Parameters<ReturnType<typeof crearDesactivarArticulo>>) =>
        crearDesactivarArticulo(new DrizzleEntregas(obtenerDb()))(...args),
      desactivarDeposito: (...args: Parameters<ReturnType<typeof crearDesactivarDeposito>>) =>
        crearDesactivarDeposito(new DrizzleEntregas(obtenerDb()))(...args),
      registrarEquipo: (...args: Parameters<ReturnType<typeof crearRegistrarEquipo>>) =>
        crearRegistrarEquipo(new DrizzleEntregas(obtenerDb()))(...args),
      darDeBajaEquipo: (...args: Parameters<ReturnType<typeof crearDarDeBajaEquipo>>) =>
        crearDarDeBajaEquipo(new DrizzleEntregas(obtenerDb()))(...args),
      moverStock: (...args: Parameters<ReturnType<typeof crearMoverStock>>) =>
        crearMoverStock(new DrizzleEntregas(obtenerDb()))(...args),
      registrarEntrega: (...args: Parameters<ReturnType<typeof crearRegistrarEntrega>>) =>
        crearRegistrarEntrega(new DrizzleEntregas(obtenerDb()))(...args),
      registrarDevolucion: (...args: Parameters<ReturnType<typeof crearRegistrarDevolucion>>) =>
        crearRegistrarDevolucion(new DrizzleEntregas(obtenerDb()))(...args),
    },
    sesion: {
      detalle: async () => (await dobleFactorProveedor()).detalleSesion(),
      actual: obtenerContextoUsuario,
      verificar: async () => {
        const supabase = await obtenerClienteSesion();
        if (!supabase) return null;
        return new VerificadorSesionSupabase(supabase.auth).verificar();
      },
    },
    autenticacion: {
      iniciarSesion: async (email: string, password: string) =>
        crearIniciarSesion(await autenticacion(), lector())(email, password),
      cerrarSesion: async () => (await autenticacion()).cerrarSesion(),
      verificarInvitacion: async (tokenHash: string, tipo: "invite" | "recovery") =>
        (await autenticacion()).verificarInvitacion(tokenHash, tipo),
      actualizarPassword: async (password: string) => (await autenticacion()).actualizarPassword(password),
      actualizarPasswordRecuperada: async (password: string) =>
        (await autenticacion()).actualizarPasswordRecuperada(password),
      solicitarRecuperacion: async (email: string) =>
        crearSolicitarRecuperacion(await autenticacion())(email),
    },
    // TK-56 (UC-65 a UC-70 y RN-AUT-21): la seguridad propia del usuario.
    dobleFactor: {
      iniciarActivacion: async (actor: ContextoUsuario) =>
        crearIniciarActivacionDobleFactor(await dobleFactorProveedor())(actor),
      confirmarActivacion: async (actor: ContextoUsuario, factorId: string, codigo: string) =>
        crearConfirmarActivacionDobleFactor(
          await dobleFactorProveedor(), registroDobleFactor(), generadorCodigos,
        )(actor, factorId, codigo),
      verificarCodigo: async (
        actor: ContextoUsuario, codigo: string,
        recordar: { recordar: boolean; nombreDispositivo: string },
      ) =>
        crearVerificarCodigoAlIniciarSesion(
          await dobleFactorProveedor(), registroDobleFactor(), generadorDispositivos,
        )(actor, codigo, recordar),
      usarCodigoRespaldo: async (
        actor: ContextoUsuario, codigo: string,
        recordar: { recordar: boolean; nombreDispositivo: string },
      ) =>
        crearUsarCodigoRespaldo(
          await dobleFactorProveedor(), registroDobleFactor(), generadorDispositivos,
        )(actor, codigo, recordar),
      regenerarCodigos: (actor: ContextoUsuario) =>
        crearRegenerarCodigosRespaldo(registroDobleFactor(), generadorCodigos)(actor),
      consultar: async (actor: ContextoUsuario) =>
        crearConsultarSeguridadPropia(await dobleFactorProveedor(), registroDobleFactor())(actor),
      revocarDispositivo: (actor: ContextoUsuario, dispositivoId: number) =>
        crearRevocarDispositivoRecordado(registroDobleFactor())(actor, dispositivoId),
      desactivar: async (actor: ContextoUsuario) =>
        crearDesactivarDobleFactor(await dobleFactorProveedor(), registroDobleFactor())(actor),
      revocarDatosAlCambiarClave: (usuarioId: UsuarioId) =>
        crearRevocarDatosAlCambiarClave(registroDobleFactor())(usuarioId),
    },
    organizacion: {
      desactivarUnidad: (...args: Parameters<ReturnType<typeof crearDesactivarUnidad>>) =>
        crearDesactivarUnidad(uow())(...args),
      renombrarUnidad: (...args: Parameters<ReturnType<typeof crearRenombrarUnidad>>) =>
        crearRenombrarUnidad(uow())(...args),
      registrarUnidad: (...args: Parameters<ReturnType<typeof crearRegistrarUnidad>>) =>
        crearRegistrarUnidad(uow())(...args),
      listarUnidades: async (usuario: ContextoUsuario) => crearListarUnidades(uow())(usuario),
      consultarEmpresa: (...args: Parameters<ReturnType<typeof crearConsultarEmpresa>>) =>
        crearConsultarEmpresa(uow())(...args),
      registrarEmpresa: (...args: Parameters<ReturnType<typeof crearRegistrarEmpresa>>) =>
        crearRegistrarEmpresa(uow())(...args),
      editarEmpresa: (...args: Parameters<ReturnType<typeof crearEditarEmpresa>>) =>
        crearEditarEmpresa(uow())(...args),
      cambiarLogoEmpresa: (...args: Parameters<ReturnType<typeof crearCambiarLogoEmpresa>>) =>
        crearCambiarLogoEmpresa(uow(), archivosLogo())(...args),
      quitarLogoEmpresa: (...args: Parameters<ReturnType<typeof crearQuitarLogoEmpresa>>) =>
        crearQuitarLogoEmpresa(uow(), archivosLogo())(...args),
      firmarLogo: (ruta: string) => archivosLogo().firmar(ruta),
      nombreEmpresa: (actor: ContextoUsuario) => new DrizzleLectorEmpresa(obtenerDb()).nombre(actor),
      resumenEmpresa: (actor: ContextoUsuario) => new DrizzleLectorEmpresa(obtenerDb()).resumen(actor),
    },
    identidad: {
      cambiarEstado: (...args: Parameters<ReturnType<typeof crearCambiarEstadoUsuario>>) =>
        crearCambiarEstadoUsuario(new DrizzleEstadoUsuario(obtenerDb()))(...args),
      modificarPerfil: (...args: Parameters<ReturnType<typeof crearModificarPerfilYAlcance>>) =>
        crearModificarPerfilYAlcance(new DrizzlePerfilYAlcance(obtenerDb()))(...args),
      leerUnidadesAsignadas: (actor: ContextoUsuario, objetivo: UsuarioId) => {
        exigirAdministrarPerfil(actor);
        return new DrizzlePerfilYAlcance(obtenerDb()).leerUnidades(actor, objetivo);
      },
      listarUsuarios: (usuario: ContextoUsuario) =>
        crearListarUsuarios(new DrizzleLectorUsuarios(obtenerDb()))(usuario),
      listarUnidadesParaInvitar: async (usuario: ContextoUsuario) =>
        crearListarUnidades(uow(), "usuarios:administrar")(usuario),
      invitarUsuario: async (usuario: ContextoUsuario, datos: DatosInvitacion) =>
        crearInvitarUsuario(
          proveedorInvitaciones(),
          new DrizzleRegistroInvitacion(obtenerDb()),
        )(usuario, datos),
      generarEnlaceRecuperacion: async (usuario: ContextoUsuario, objetivo: UsuarioId) =>
        crearGenerarRecuperacion(
          proveedorInvitaciones(),
          new DrizzleCorreoRecuperacion(obtenerDb()),
        )(usuario, objetivo),
      // UC-71 (TK-56): restablece el doble factor de un miembro de su empresa.
      restablecerDobleFactor: async (usuario: ContextoUsuario, objetivo: UsuarioId) =>
        crearRestablecerDobleFactorEmpresa(
          await dobleFactorProveedor(), registroDobleFactor(),
        )(usuario, objetivo),
      misEmpresas: (actor: ContextoUsuario) =>
        crearListarMisEmpresas(new DrizzleMembresias(obtenerDb()))(actor),
      elegirEmpresa: (...args: Parameters<ReturnType<typeof crearElegirEmpresa>>) =>
        crearElegirEmpresa(new DrizzleMembresias(obtenerDb()))(...args),
      aceptarInvitacion: (...args: Parameters<ReturnType<typeof crearAceptarInvitacion>>) =>
        crearAceptarInvitacion(new DrizzleMembresias(obtenerDb()))(...args),
      rechazarInvitacion: (...args: Parameters<ReturnType<typeof crearRechazarInvitacion>>) =>
        crearRechazarInvitacion(new DrizzleMembresias(obtenerDb()))(...args),
    },
    plataforma: {
      listar: (actor: ContextoUsuario) =>
        crearListarPlataforma(new DrizzlePlataforma(obtenerDb()))(actor),
      crearEmpresa: (
        actor: ContextoUsuario,
        datos: DatosEmpresaPlataforma & DatosPrimerAdmin,
      ) =>
        crearCrearEmpresaPlataforma(
          proveedorInvitaciones(),
          new DrizzlePlataforma(obtenerDb()),
        )(actor, datos),
      invitarPrimerAdmin: (
        actor: ContextoUsuario,
        empresaId: EmpresaId,
        datos: DatosPrimerAdmin,
      ) =>
        crearInvitarPrimerAdminPlataforma(
          proveedorInvitaciones(),
          new DrizzlePlataforma(obtenerDb()),
        )(actor, empresaId, datos),
      cambiarActiva: (...args: Parameters<ReturnType<typeof crearCambiarActivaEmpresa>>) =>
        crearCambiarActivaEmpresa(new DrizzlePlataforma(obtenerDb()))(...args),
      cancelarInvitacion: (...args: Parameters<ReturnType<typeof crearCancelarInvitacionPlataforma>>) =>
        crearCancelarInvitacionPlataforma(new DrizzlePlataforma(obtenerDb()))(...args),
      listarUsuarios: (...args: Parameters<ReturnType<typeof crearListarUsuariosPlataforma>>) =>
        crearListarUsuariosPlataforma(new DrizzleUsuariosPlataforma(obtenerDb()))(...args),
      listarUnidadesEmpresa: (...args: Parameters<ReturnType<typeof crearListarUnidadesEmpresa>>) =>
        crearListarUnidadesEmpresa(new DrizzleUsuariosPlataforma(obtenerDb()))(...args),
      cambiarEstadoMembresia: (...args: Parameters<ReturnType<typeof crearCambiarEstadoMembresia>>) =>
        crearCambiarEstadoMembresia(new DrizzleUsuariosPlataforma(obtenerDb()))(...args),
      modificarMembresia: (...args: Parameters<ReturnType<typeof crearModificarMembresia>>) =>
        crearModificarMembresia(new DrizzleUsuariosPlataforma(obtenerDb()))(...args),
      editarNombreUsuario: (...args: Parameters<ReturnType<typeof crearEditarNombreUsuario>>) =>
        crearEditarNombreUsuario(new DrizzleUsuariosPlataforma(obtenerDb()))(...args),
      generarEnlaceRecuperacion: async (actor: ContextoUsuario, objetivo: UsuarioId) =>
        crearGenerarRecuperacionPlataforma(
          proveedorInvitaciones(),
          new DrizzleUsuariosPlataforma(obtenerDb()),
        )(actor, objetivo),
      // UC-72 (TK-56): el super admin restablece el doble factor ajeno.
      restablecerDobleFactor: async (actor: ContextoUsuario, objetivo: UsuarioId) =>
        crearRestablecerDobleFactorPlataforma(
          await dobleFactorProveedor(), registroDobleFactor(),
        )(actor, objetivo),
    },
  };

  /**
   * TK-85: transporte MCP de solo lectura. Queda fuera de `superficie` a
   * propósito: el registro de operaciones grabaría la petición completa,
   * con su encabezado `Authorization`, y acá el token nunca se registra.
   * La herramienta lee por el mismo caso de uso que la pantalla (UC-75),
   * que vuelve a exigir `feriados:administrar` (RN-MCP-02); sin
   * configuración válida o sin base el endpoint no se expone (404).
   */
  const dependenciasMcp = (): DependenciasManejadorMcp | null => {
    const configuracion = resolverConfiguracionMcp(process.env);
    if (!configuracion) return null;
    try {
      const db = obtenerDb();
      const lectorConexion = new DrizzleLectorConexionMcp(db);
      const actividad = new DrizzleActividadMcp(db);
      const lectorContexto = new DrizzleLectorContextoUsuario(db);
      const verificador = new VerificadorTokenOAuthMcp({
        emisorSupabase: configuracion.emisorSupabase,
        audienciaCanonico: configuracion.urlPublica,
      });
      const autenticarPeticion = crearAutenticarPeticionMcp({
        verificar: (token) => verificador.verificar(token),
        buscarClave: (huella) => lectorConexion.buscarClave(huella),
        buscarOAuth: (credencial) => lectorConexion.buscarOAuth(credencial),
        cargarIdentidad: (usuarioId, empresaId) => lectorContexto.cargar(usuarioId, empresaId),
      });
      return {
        obtenerConfiguracion: () => configuracion,
        autenticar: (authorization) => autenticarPeticion(authorization, "LECTURA"),
        admitir: (conexion) => actividad.admitir(conexion),
        auditar: (...args) => actividad.auditar(...args),
        registrarLecturasAdicionales: (registrar) => {
          registrarLecturasDisciplinaVacacionesMcp(registrar, {
            disciplina: superficie.disciplina, vacaciones: superficie.vacaciones,
          });
          registrarLecturasPersonalHorasMcp(registrar, {
            ...superficie.personal,
            ...superficie.liquidacion,
          });
        },
        consultarCalendarioFeriados: (actor, desde, hasta) =>
          crearConsultarCalendario(new DrizzleCalendarioFeriados(obtenerDb()))(actor, desde, hasta),
        guardarDiaCalendarioMcp: (...args: Parameters<ReturnType<typeof crearGuardarDiaCalendarioMcp>>) =>
          crearGuardarDiaCalendarioMcp(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
        corregirDiaCalendarioMcp: (...args: Parameters<ReturnType<typeof crearCorregirDiaCalendarioMcp>>) =>
          crearCorregirDiaCalendarioMcp(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
        eliminarDiaCalendarioMcp: (...args: Parameters<ReturnType<typeof crearEliminarDiaCalendarioMcp>>) =>
          crearEliminarDiaCalendarioMcp(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
        guardarHorasMcp: (...args: Parameters<ReturnType<typeof crearGuardarHorasMcp>>) =>
          crearGuardarHorasMcp(new DrizzleHorasTrabajadas(obtenerDb()))(...args),
        guardarHorasAdicionalesMcp: (...args: Parameters<ReturnType<typeof crearCargarHorasAdicionalesMcp>>) =>
          crearCargarHorasAdicionalesMcp(new DrizzleRegistroHorasAdicionales(obtenerDb()))(...args),
        registrarFaltaMcp: (...args: Parameters<ReturnType<typeof crearRegistrarFaltaMcp>>) =>
          crearRegistrarFaltaMcp(
            new DrizzleRegistroFaltas(obtenerDb()),
            () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()),
          )(...args),
        revisarJustificacionMcp: (...args: Parameters<ReturnType<typeof crearRevisarJustificacionMcp>>) =>
          crearRevisarJustificacionMcp(new DrizzleRegistroFaltas(obtenerDb()))(...args),
        cancelarSolicitudVacacionesMcp: (...args: Parameters<ReturnType<typeof crearCancelarSolicitudVacacionesMcp>>) =>
          crearCancelarSolicitudVacacionesMcp(new DrizzleSolicitudesVacaciones(obtenerDb()))(...args),
        crearEmpleadoMcp: (...args: Parameters<ReturnType<typeof crearAltaEmpleadoMcp>>) =>
          crearAltaEmpleadoMcp(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
        editarEmpleadoMcp: (...args: Parameters<ReturnType<typeof crearEditarEmpleadoMcp>>) =>
          crearEditarEmpleadoMcp(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
        cambiarUnidadEmpleadoMcp: (...args: Parameters<ReturnType<typeof crearCambiarUnidadEmpleadoMcp>>) =>
          crearCambiarUnidadEmpleadoMcp(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
        cambiarCategoriaEmpleadoMcp: (...args: Parameters<ReturnType<typeof crearCambiarCategoriaEmpleadoMcp>>) =>
          crearCambiarCategoriaEmpleadoMcp(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
        guardarHorarioMcp: (...args: Parameters<ReturnType<typeof crearConfigurarHorarioMcp>>) =>
          crearConfigurarHorarioMcp(new DrizzleRegistroHorarios(obtenerDb()))(...args),
        agregarExcepcionHorarioMcp: (...args: Parameters<ReturnType<typeof crearAgregarExcepcionHorarioMcp>>) =>
          crearAgregarExcepcionHorarioMcp(new DrizzleRegistroHorarios(obtenerDb()))(...args),
        quitarExcepcionHorarioMcp: (...args: Parameters<ReturnType<typeof crearQuitarExcepcionHorarioMcp>>) =>
          crearQuitarExcepcionHorarioMcp(new DrizzleRegistroHorarios(obtenerDb()))(...args),
        solicitarVacacionesMcp: (...args: Parameters<ReturnType<typeof crearSolicitarVacacionesMcp>>) =>
          crearSolicitarVacacionesMcp(
            new DrizzleSolicitudesVacaciones(obtenerDb()),
            () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()),
          )(...args),
        aprobarSolicitudVacacionesMcp: (...args: Parameters<ReturnType<typeof crearAprobarSolicitudVacacionesMcp>>) =>
          crearAprobarSolicitudVacacionesMcp(new DrizzleSolicitudesVacaciones(obtenerDb()), correoVacaciones())(...args),
        rechazarSolicitudVacacionesMcp: (...args: Parameters<ReturnType<typeof crearRechazarSolicitudVacacionesMcp>>) =>
          crearRechazarSolicitudVacacionesMcp(new DrizzleSolicitudesVacaciones(obtenerDb()), correoVacaciones())(...args),
        prepararBajaMcp: (...args: Parameters<ReturnType<typeof crearPrepararBajaEmpleadoMcp>>) =>
          crearPrepararBajaEmpleadoMcp(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
        ejecutarBajaMcp: (...args: Parameters<ReturnType<typeof crearRegistrarBajaEmpleadoMcp>>) =>
          crearRegistrarBajaEmpleadoMcp(new DrizzleRegistroEmpleados(obtenerDb()))(...args),
        prepararRegistroSancionMcp: (...args: Parameters<ReturnType<typeof crearPrepararRegistroSancionMcp>>) =>
          crearPrepararRegistroSancionMcp(new DrizzleRegistroSanciones(obtenerDb()))(...args),
        ejecutarRegistroSancionMcp: (...args: Parameters<ReturnType<typeof crearRegistrarSancionMcp>>) =>
          crearRegistrarSancionMcp(new DrizzleRegistroSanciones(obtenerDb()))(...args),
        prepararAnulacionSancionMcp: (...args: Parameters<ReturnType<typeof crearPrepararAnulacionSancionMcp>>) =>
          crearPrepararAnulacionSancionMcp(new DrizzleRegistroSanciones(obtenerDb()))(...args),
        ejecutarAnulacionSancionMcp: (...args: Parameters<ReturnType<typeof crearAnularSancionMcp>>) =>
          crearAnularSancionMcp(new DrizzleRegistroSanciones(obtenerDb()))(...args),
        prepararConfirmacionFeriadoMcp: (...args: Parameters<ReturnType<typeof crearPrepararConfirmacionFeriadoMcp>>) =>
          crearPrepararConfirmacionFeriadoMcp(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
        ejecutarConfirmacionFeriadoMcp: (...args: Parameters<ReturnType<typeof crearEjecutarConfirmacionFeriadoMcp>>) =>
          crearEjecutarConfirmacionFeriadoMcp(new DrizzleCalendarioFeriados(obtenerDb()))(...args),
        justificarFaltaMcp: (...args: Parameters<ReturnType<typeof crearJustificarFaltaMcp>>) =>
          crearJustificarFaltaMcp(registroJustificacion())(...args),
      };
    } catch {
      return null;
    }
  };
  const mcp = {
    manejarPeticion: async (peticion: Request): Promise<Response> => {
      const dependencias = dependenciasMcp();
      if (!dependencias) {
        return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
      }
      return crearManejadorMcp(dependencias)(peticion);
    },
    manejarMetadata: (peticion: Request) =>
      crearManejadorMetadataMcp(() => resolverConfiguracionMcp(process.env))(peticion),
  };
  const conexionesMcp = {
    configuracion: () => resolverConfiguracionMcp(process.env),
    consentimientoOAuth: async () => {
      const cliente = await obtenerClienteSesion();
      return cliente ? crearConsentimientoOAuthSupabase(cliente.auth.oauth) : null;
    },
    listarPropias: (...args: Parameters<DrizzleGestionConexionesMcp["listarPropias"]>) =>
      new DrizzleGestionConexionesMcp(obtenerDb()).listarPropias(...args),
    listarEmpresa: (...args: Parameters<DrizzleGestionConexionesMcp["listarEmpresa"]>) =>
      new DrizzleGestionConexionesMcp(obtenerDb()).listarEmpresa(...args),
    listarConfirmaciones: (...args: Parameters<ReturnType<typeof crearListarConfirmacionesMcp>>) =>
      crearListarConfirmacionesMcp(new DrizzleGestionConexionesMcp(obtenerDb()))(...args),
    confirmarConfirmacion: (...args: Parameters<ReturnType<typeof crearConfirmarConfirmacionMcp>>) =>
      crearConfirmarConfirmacionMcp(new DrizzleGestionConexionesMcp(obtenerDb()))(...args),
    rechazarConfirmacion: (...args: Parameters<ReturnType<typeof crearRechazarConfirmacionMcp>>) =>
      crearRechazarConfirmacionMcp(new DrizzleGestionConexionesMcp(obtenerDb()))(...args),
    crearClave: (...args: Parameters<DrizzleGestionConexionesMcp["crearClave"]>) =>
      new DrizzleGestionConexionesMcp(obtenerDb()).crearClave(...args),
    rotarClave: (...args: Parameters<DrizzleGestionConexionesMcp["rotarClave"]>) =>
      new DrizzleGestionConexionesMcp(obtenerDb()).rotarClave(...args),
    revocar: (...args: Parameters<DrizzleGestionConexionesMcp["revocar"]>) =>
      new DrizzleGestionConexionesMcp(obtenerDb()).revocar(...args),
    autorizarOAuth: (...args: Parameters<DrizzleGestionConexionesMcp["autorizarOAuth"]>) =>
      new DrizzleGestionConexionesMcp(obtenerDb()).autorizarOAuth(...args),
  };

  // Fuera de la superficie registrada: los motivos de conservación no deben
  // quedar en los logs de entrada de la aplicación.
  const conservacion = {
    registrarBloqueo: (...args: Parameters<ReturnType<typeof crearRegistrarBloqueoConservacion>>) =>
      crearRegistrarBloqueoConservacion(new DrizzleConservacionDocumentos(obtenerDb()))(...args),
    levantarBloqueo: (...args: Parameters<ReturnType<typeof crearLevantarBloqueoConservacion>>) =>
      crearLevantarBloqueoConservacion(new DrizzleConservacionDocumentos(obtenerDb()))(...args),
    listarBloqueos: (...args: Parameters<ReturnType<typeof crearListarBloqueosConservacion>>) =>
      crearListarBloqueosConservacion(new DrizzleConservacionDocumentos(obtenerDb()))(...args),
    crearSolicitud: (...args: Parameters<ReturnType<typeof crearSolicitudTitularDocumento>>) =>
      crearSolicitudTitularDocumento(new DrizzleConservacionDocumentos(obtenerDb()))(...args),
    listarSolicitudes: (...args: Parameters<ReturnType<typeof crearListarSolicitudesTitulares>>) =>
      crearListarSolicitudesTitulares(new DrizzleConservacionDocumentos(obtenerDb()))(...args),
    atenderSolicitud: (...args: Parameters<ReturnType<typeof crearAtenderSolicitudTitular>>) =>
      crearAtenderSolicitudTitular(new DrizzleConservacionDocumentos(obtenerDb()))(...args),
  };

  const logger = crearLoggerDesdeEntorno();
  return { ...conRegistroEnSuperficie(logger, "", superficie), logger, mcp, conexionesMcp, conservacion };
}
