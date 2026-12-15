# RRHH

Sistema interno que administra el personal de una empresa: sus legajos, categorías y sueldos, faltas, sanciones, vacaciones y la planilla que Finanzas usa para pagar. Las definiciones de este glosario son el único vocabulario válido en el código, los documentos y la conversación.

## Organización y acceso

**Empresa**:
Organización que emplea al personal. El sistema maneja varias; nunca se ven dos a la vez.
_Avoid_: Compañía, cliente, tenant.

**Super admin**:
Cuenta de plataforma que crea empresas y a su primer administrador, puede suspenderlas, ve estadísticas agregadas y administra los usuarios y membresías de todas las empresas (activarlos, cambiarles el perfil y las unidades, editarles el nombre y generarles el enlace de recuperación de contraseña). No ve ni carga datos de negocio de ninguna empresa, no pertenece a ninguna y nunca opera sobre otra cuenta de super admin.
_Avoid_: Administrador global, sysadmin.

**Membresía**:
Vínculo de un usuario con una empresa: su perfil y su alcance en esa empresa. Un usuario puede tener una membresía por empresa, con perfiles distintos.
_Avoid_: Rol (es el perfil), alta de usuario (hay una sola cuenta global).

**Empresa activa**:
La única empresa sobre la que trabaja una sesión en un momento dado. Con una membresía se entra directo; con varias, el usuario elige.
_Avoid_: Empresa por defecto, contexto.

**Nombre de fantasía**:
Nombre comercial con el que se presenta la empresa, cuando difiere de su razón social.
_Avoid_: Marca, denominación comercial, alias.

**Unidad de negocio**:
Área de la empresa a la que pertenece cada empleado en un momento dado. Es el nivel en que se agrupan los indicadores.
_Avoid_: Área, sector, sucursal, departamento, subgrupo.

**Usuario**:
Persona con acceso al sistema. Puede estar vinculado o no a un empleado.
_Avoid_: Cuenta, user, perfil (es otra cosa).

**Restablecimiento de contraseña**:
Cambio de la contraseña de un usuario que no la recuerda, mediante un enlace de un solo uso enviado a su correo (UC-59) o generado por un administrador de su empresa (UC-60) o por el super admin (UC-64) para compartirlo. La contraseña es única por usuario en todo el sistema: el enlace la cambia para todas sus empresas, pero no activa membresías ni acepta invitaciones pendientes (RN-AUT-15).
_Avoid_: Recuperación de cuenta, resetear la cuenta, contraseña nueva (es el paso final del enlace).

**Doble factor**:
Segundo paso para ingresar, además de la contraseña: un código de seis dígitos que muestra una app autenticadora del teléfono (Google Authenticator, Microsoft Authenticator, Authy, 1Password, etc.). Es opcional: cada usuario decide si lo activa, y solo quien lo activó debe pasar por ese paso (UC-65, UC-66; RN-AUT-17).
_Avoid_: Segundo factor (en la interfaz se dice «código de la app»), autenticación en dos pasos, verificación en dos pasos.

**Código de respaldo**:
Uno de los diez códigos de un solo uso que se muestran una sola vez al activar el doble factor o al regenerarlos, para ingresar cuando no se puede usar la app autenticadora (UC-67). Guardalos en un lugar seguro: cada uno sirve una sola vez y no vuelve a mostrarse (RN-AUT-18).
_Avoid_: Código de recuperación, código de emergencia, token de respaldo.

**Dispositivo recordado**:
Este navegador o equipo, cuando al verificar el ingreso se marca «Recordar este dispositivo por 30 días»: durante ese plazo no se vuelve a pedir el código de la app en este dispositivo (RN-AUT-19). Se puede ver y revocar desde Seguridad; revocar uno no cierra la sesión ya iniciada.
_Avoid_: Dispositivo confiable, sesión persistente, recordar sesión.

**Sesión verificada**:
Sesión que ya pasó el doble factor cuando el usuario lo tiene activado: con el código de la app, con un dispositivo recordado vigente o con un código de respaldo (RN-AUT-22). Sin esa verificación, la sesión queda pendiente y solo puede completar el código o cerrar sesión (UC-66, UC-67).
_Avoid_: Sesión autenticada (es cualquier sesión iniciada), nivel de seguridad.

**Perfil**:
Conjunto de permisos de una membresía: lo que el usuario puede hacer en esa empresa. Los perfiles del sistema son Admin, RRHH, Finanzas, Jefe de unidad y Empleado.
_Avoid_: Rol, tipo de usuario, permiso (es cada permiso individual).

**Permiso**:
Acción concreta que un perfil habilita, por ejemplo registrar faltas o enviar una planilla.
_Avoid_: Privilegio, capacidad.

**Alcance**:
Unidades de negocio sobre las que un usuario puede ejercer sus permisos: toda la empresa, las unidades que se le asignaron o solo sus propios datos.
_Avoid_: Scope, rango, jurisdicción.

**Auditoría**:
Registro de quién cambió qué y cuándo. Solo se agrega, nunca se modifica.
_Avoid_: Log, historial (es la historia de un empleado).

## Personal

**Empleado**:
Persona que trabaja en la empresa bajo una unidad de negocio y cobra una remuneración, se la pague como relación de dependencia, como monotributista o de ambas formas.
_Avoid_: Trabajador, colaborador, personal (para una sola persona), usuario.

**Personal**:
Conjunto de los empleados de la empresa.
_Avoid_: Recursos humanos (es el área), staff, nómina.

**Legajo**:
Ficha de un empleado: sus datos, sus documentos y toda su historia de unidad, categoría, faltas, sanciones, vacaciones y pagos.
_Avoid_: Expediente, ficha, perfil (es del usuario).

**Número de legajo**:
Código único que identifica a un empleado.
_Avoid_: Id, matrícula.

**CUIT/CUIL**:
Número único de once dígitos de la persona empleada. Es el mismo número se la pague en relación de dependencia o como monotributista, por eso el legajo lo guarda en un solo campo.
_Avoid_: CUIL y CUIT como campos separados del empleado (el CUIT de la empresa es otro dato).

**Baja**:
Fin de la relación de un empleado con la empresa en una fecha. Un empleado con baja conserva su legajo y su historia.
_Avoid_: Eliminación, baja lógica, despido (es una causa posible, no el registro).

**Antigüedad**:
Años completos transcurridos desde la fecha de ingreso hasta una fecha dada.

## Categorías y remuneración

**Categoría**:
Agrupación de empleados que comparten la misma remuneración. Define si se paga por mes o por hora.
_Avoid_: Puesto, cargo, rol, nivel, convenio.

**Modalidad**:
Forma en que se remunera una categoría: mensual o por hora.

**Precio de categoría**:
Importe que vale una categoría durante una vigencia. Es un importe mensual en la modalidad mensual y un importe por hora en la modalidad horaria.
_Avoid_: Sueldo (es lo que cobra un empleado), valor, tarifa, salario.

**Precio protegido**:
Precio de categoría que ya usó al menos una línea de planilla, en cualquier estado (borrador, enviada o pagada). No se puede corregir ni borrar; para otro importe se agrega un nuevo precio en la misma categoría. El nombre y los demás datos de la categoría se pueden editar igual, por separado.
_Avoid_: Precio bloqueado (es de la planilla), precio cerrado (es el que ya no rige).

**Vigencia**:
Período entre dos fechas calendario, incluidas ambas, durante el cual rige algo. Lo que tiene vigencia nunca se pisa: termina y empieza otra.
_Avoid_: Rango, período (reservado para liquidación y vacaciones), versión activa.

**Asignación de categoría**:
Vigencia durante la cual un empleado pertenece a una categoría.
_Avoid_: Cambio de categoría (es la acción), puesto actual.

**Asignación de unidad**:
Vigencia durante la cual un empleado pertenece a una unidad de negocio.
_Avoid_: Área actual, traslado (es la acción).

**Establecimiento**:
Lugar de trabajo de una empresa, con su jurisdicción, del que dependen las asignaciones laborales de sus legajos. Cada empresa gestiona los suyos; no es una unidad de negocio.
_Avoid_: Sucursal (es el nombre comercial posible), planta, sede.

**Régimen laboral**:
Marco normativo bajo el que trabaja un legajo durante una vigencia (por ejemplo, el régimen general de empleo privado). Lo validan RRHH y el estudio; el sistema no lo infiere de la categoría.
_Avoid_: Convenio (es el acuerdo colectivo dentro del régimen), modalidad (es de la categoría o de la forma de pago).

**Convenio**:
Acuerdo colectivo aplicable a un legajo durante una vigencia, identificado por su nombre o número y su fuente. Puede no corresponder en una asignación; nunca se deduce de la categoría.
_Avoid_: Régimen laboral, paritaria (es la negociación).

**Asignación laboral**:
Vigencia durante la cual un legajo tiene un régimen laboral, un convenio y un establecimiento determinados, con su fuente y validación. Sin una vigente, el legajo se muestra con advertencia y sigue operable (RN-LAB-03).
_Avoid_: Asignación de categoría, encuadre (es el resultado posible), alta laboral.

**Horario**:
Configuración de un legajo que define la jornada programada de cada fecha: vigencias con tramos por día, reglas de ciclo y excepciones puntuales. Un legajo puede no tenerlo; en ese caso sus horas se cargan a mano.
_Avoid_: Turno (es el conjunto de tramos de un día), agenda, cuadrante.

**Tramo**:
Intervalo de trabajo de una jornada, con hora desde y hora hasta, en minutos enteros. Un tramo que termina antes de lo que empieza cruza la medianoche y reparte sus minutos entre las dos fechas calendario.
_Avoid_: Rango horario, bloque.

**Pausa**:
Intervalo entre dos tramos de un mismo día. No cuenta como minutos programados.
_Avoid_: Descanso (es el motivo posible), almuerzo.

**Ciclo del horario**:
Cantidad de semanas que se repite la rotación, contadas en bloques de siete días desde la fecha de inicio de la vigencia. Un ciclo de una semana es el horario fijo semanal; dos semanas alternan, por ejemplo, los sábados.
_Avoid_: Rotación sin ancla, semana tipo.

**Regla mensual**:
Regla que fija la jornada del n-ésimo día de la semana de un mes, por ejemplo el segundo sábado. Si el mes no tiene esa ocurrencia, la regla no aplica. No se simula con ciclos de varias semanas.
_Avoid_: Sábado al mes por ciclo largo.

**Excepción de horario**:
Jornada puntual de una fecha dentro de la vigencia: la quita (feriado) o le fija otros tramos. Reemplaza lo que resultaría de las reglas de ese día.
_Avoid_: Feriado (es un motivo posible), modificación de calendario.

**Jornada programada**:
Minutos de trabajo que el horario asigna a una fecha, con la vigencia y solo dentro de las fechas activas del legajo. Es la base del cálculo de horas de los hitos siguientes; sin fichadas, no acredita asistencia real.
_Avoid_: Horas trabajadas (es la carga declarada), asistencia.

**Calendario de feriados**:
Fechas que la empresa identifica como feriado nacional o día no laborable. Los dos tipos de día tienen un tratamiento salarial distinto.
_Avoid_: Excepción de horario (afecta a la jornada de un legajo), día no laborable como sinónimo de feriado.

**Feriado trabajado**:
Feriado nacional en el que un empleado prestó servicios en tramos confirmados por Administración o RRHH. El horario programado no acredita esa prestación.

**Adicional por feriado**:
Suma que se paga por trabajar un día especial (feriado nacional o día no laborable) confirmado: solo el porcentaje del caso vigente sobre el valor hora por las horas atribuidas a esa fecha, sin la base ya remunerada en el sueldo o la carga. En la planilla es un detalle separado por caso, con horas, valor hora y porcentaje congelados (TK-103, RN-LIQ-52/54/55).
_Avoid_: Recargo de feriado (es el de las horas extra, que no cobra estos minutos para no pagarlos dos veces), sueldo del feriado.

**Día no laborable pago**:
Día no laborable del calendario marcado por RRHH para pagar como si se trabajara: si el empleado no lo trabaja, la modalidad horaria cobra las horas programadas sin la excepción; sin la marca no cobra. La marca solo puede valer en un día no laborable, y al mensual nunca se le descuenta un día no laborable (TK-103, RN-LIQ-54).
_Avoid_: Feriado pago, día no laborable remunerado a secas (sin la marca no paga).

**Franja nocturna**:
Intervalo diario que identifica las horas nocturnas. La franja legal general va de 21:00 a 06:00 del día siguiente; la categoría puede tener una cobertura más favorable.

**Jornada mixta**:
Jornada que combina tiempo diurno y nocturno. Se distingue de la jornada íntegramente nocturna aunque ambas incluyan horas nocturnas.

**Días de trabajo afectados**:
Fechas de una falta que tenían jornada programada. Las fechas de la falta sin jornada no producen horas faltadas.
_Avoid_: Días de falta (es el total corrido), ausencias.

**Minutos de falta**:
Suma de los minutos de la jornada programada de los días de trabajo afectados por una falta, atribuidos a cada fecha calendario (reparto de medianoche incluido). Se muestran separados de los que tienen efecto en el sueldo.
_Avoid_: Horas perdidas, faltado en horas.

**Horas adicionales**:
Minutos o tramo trabajado que se carga por empleado y fecha, con motivo y auditoría. La propuesta de horas los clasifica por tipo de día y recargo vigente y puede estimar su importe para una categoría horaria con precio; ese importe todavía no entra en la planilla.
_Avoid_: Horas extras (es la clasificación del excedente sobre el umbral, ver «Horas extra»), sobretiempo.

**Horas extra**:
Minutos de trabajo efectivo por encima del umbral del criterio vigente de la categoría, atribuidos cronológicamente desde que se cruza el límite y con el recargo de su fecha y franja. Se distinguen de las horas normales en Horas trabajadas y se pagan como detalle separado en la planilla, sin pagar dos veces minutos ya remunerados.
_Avoid_: Horas adicionales (es la carga registrada), excedente a secas.

**Criterio de horas extra**:
Regla única por categoría y vigencia —diaria o mensual, excluyentes— que fija desde qué minuto de trabajo efectivo el excedente cuenta como hora extra: por fecha en el diario (p. ej., 8 h por día) o por período en el mensual (p. ej., 192 h por mes). El divisor del valor hora mensual es propio de la categoría e independiente de este criterio.
_Avoid_: Alcance (es del usuario), tipo de hora extra, umbral (es el límite concreto dentro del criterio).

**Trabajo efectivo**:
Minutos realmente trabajados que computan para el umbral de horas extra. Excluye los minutos pagables no trabajados —vacaciones aprobadas, feriados sin jornada y días de falta—, que se pagan según su regla pero no generan excedente.
_Avoid_: Horas pagables (incluyen lo no trabajado pagado), asistencia (no hay fichadas).

**Recargo de horas**:
Porcentaje adicional que se aplica a un importe por hora según el tipo de día o la franja: día hábil, sábado, domingo o feriado. Cada recargo tiene vigencia y puede configurarse; no es un importe fijo.
_Avoid_: Aumento, adicional (eso se carga), precio de hora.

**Propuesta de horas**:
Estimación del total de un empleado en un período, calculada desde su horario, fechas activas, faltas, vacaciones aprobadas, feriados y horas adicionales registradas. Sin fichadas, no acredita asistencia real.
_Avoid_: Horas trabajadas confirmadas, asistencia.

**Horas pagables**:
Parte de las horas programadas que la propuesta mantiene como pagables. Solo la falta justificada o la de un tipo que no descuenta las conserva; la pendiente o la injustificada que descuenta las quita.
_Avoid_: Horas propuestas (incluyen las adicionales), horas programadas (antes de faltas).

**Horas confirmadas**:
Cantidad de horas guardada para un empleado y un período, con origen horario o manual. Una corrección deja motivo, autor y fecha; cero horas confirmadas no es lo mismo que una carga pendiente.
_Avoid_: Propuesta de horas, carga pendiente.

**Remuneración bruta**:
Lo que gana un empleado en un período por su categoría, antes de restar las faltas.
_Avoid_: Bruto (sin "remuneración"), sueldo bruto, básico.

**Sueldo**:
Importe que se paga a un empleado por un período.
_Avoid_: Salario, haberes, remuneración (en este sistema es el bruto).

## Planilla

**Período de liquidación**:
Mes para el que se calculan y pagan los sueldos.
_Avoid_: Mes (ambiguo), ciclo, quincena.

**Planilla**:
Conjunto de líneas de sueldo de un período, que Finanzas usa para pagar.
_Avoid_: Liquidación (es cada línea), nómina, pre-nómina, recibo.

**Línea de planilla**:
Liquidación del sueldo de un empleado dentro de una planilla. Guarda copia de los datos con que se calculó.
_Avoid_: Registro, fila, liquidación (sin "línea"), recibo (es su impresión).

**Forma de pago**:
Reparto del sueldo de un empleado entre relación de dependencia y monotributo.
_Avoid_: Modalidad (es de la categoría), esquema, régimen.

**Parte en relación de dependencia**:
Porción del sueldo que se paga como empleado en relación de dependencia. Lleva aportes y contribuciones.
_Avoid_: Parte en blanco, parte legal, parte dependencia.

**Parte monotributista**:
Porción del sueldo que se paga contra factura de monotributo. No lleva aportes ni contribuciones porque los paga el propio empleado.
_Avoid_: Factura, parte informal.

**Concepto**:
Cada rubro que compone una línea de planilla: una remuneración, un aporte, una contribución o un ajuste. Su vigencia define alcance por empleado o por categoría, etapa de aplicación, base, forma fija o porcentual y orden de aplicación; crear el concepto no lo aplica automáticamente a nadie.
_Avoid_: Ítem, rubro, concepto de liquidación.

**Aporte**:
Concepto que se descuenta del sueldo del empleado y se calcula sobre la parte en relación de dependencia, por ejemplo jubilación u obra social.
_Avoid_: Descuento (es el efecto, no el concepto), retención.

**Contribución**:
Concepto a cargo del empleador, calculado sobre la parte en relación de dependencia.
_Avoid_: Carga social (es el conjunto), aporte patronal.

**Tasa**:
Porcentaje con que se calcula un aporte o una contribución durante una vigencia.

**Ajuste**:
Importe fijo que RRHH suma o resta a una línea de planilla, por ejemplo para corregir un pago anterior. No se calcula con una tasa.
_Avoid_: Bonificación (es un ajuste que suma), descuento manual, adicional.

**Etapa de aplicación**:
Momento de la liquidación en que actúa un concepto: antes de los aportes y contribuciones, sobre la remuneración bruta, o después, sobre el neto a pagar. No debe confundirse con la base porcentual.
_Avoid_: Base de cálculo, momento del concepto.

**Base de cálculo**:
Monto sobre el que se aplica un porcentaje de un concepto: remuneración bruta sin faltas, remuneración bruta con faltas o salario básico, según la vigencia elegida. Nunca incluye el propio concepto que se está calculando.
_Avoid_: Etapa de aplicación, sueldo base (ambiguo).

**Orden de aplicación**:
Secuencia configurable en que se aplican los conceptos de una línea. Determina qué montos ya entraron antes de calcular una base porcentual.
_Avoid_: Orden del detalle (es solo la presentación), prioridad.

**Presentismo**:
Monto adicional por categoría y vigencia —fijo o porcentual sobre el salario básico o sobre el bruto— cuyo efecto ante las faltas computables se configura por vigencia: pérdida total, o prorrateo por días o por horas. Con el criterio confirmado (TK-67), la justificada no reduce y la pendiente no resta sola sino que exige revisión en el borrador; las vigencias anteriores conservan el criterio con el que fueron guardadas. Ninguna propuesta se suma sola.
_Avoid_: Bono de asistencia (nombre informal), premio por presentismo automático.

**Propuesta de presentismo**:
Importe sugerido para un empleado en un borrador, con la regla aplicada, el premio completo, las faltas computadas por estado —y las incidencias confirmadas si el prorrateo es por horas— y su estado pendiente, aplicado o resuelto pagando el premio íntegro. La decisión queda auditada y puede revertirse mientras la planilla esté en borrador.
_Avoid_: Presentismo aplicado (solo lo es tras la decisión), monto automático.

**Revisión de presentismo**:
Aviso visible en la fila de la planilla —«Revisar presentismo», en rojo— cuando una propuesta pendiente reduce el premio, tiene faltas pendientes de revisión o volvió a pendiente tras un recálculo. La persona autorizada la resuelve aplicando la reducción o pagando el premio íntegro; mientras quede una revisión obligatoria sin resolver, el envío a Finanzas no procede.
_Avoid_: Alerta de presentismo a secas, decisión dentro del desglose (la revisión se ve en la fila).

**Neto a pagar**:
Lo que finalmente recibe un empleado en un período: la parte en relación de dependencia menos aportes más ajustes, más la parte monotributista.
_Avoid_: Sueldo neto, líquido (dejan afuera la parte monotributista).

**Costo laboral**:
Lo que un empleado le cuesta a la empresa en un período: remuneración menos faltas, más contribuciones más ajustes.
_Avoid_: Costo total, masa salarial (es la suma de un grupo).

**Masa salarial**:
Suma del costo laboral de un grupo de empleados en un período.
_Avoid_: Costo total, presupuesto de sueldos.

**Horas trabajadas**:
Horas confirmadas de un empleado en un período. Cuando surgen del horario, parten de una propuesta estimada; cuando el legajo no tiene horario, se cargan a mano y conservan ese origen.
_Avoid_: Propuesta de horas (es la estimación previa a confirmar).

**Cierre de planilla**:
Confirmación de Finanzas de que una planilla se pagó. Desde ese momento la planilla no cambia.
_Avoid_: Liquidar, conciliar, pagar (es la acción de Finanzas, no el estado).

**Recibo de haberes**:
Documento que constata lo pagado a un trabajador en un período, con el empleador y su CUIT, el trabajador y su CUIT/CUIL, la categoría, el detalle de conceptos y el neto (LCT art. 138). Se genera desde la línea pagada y queda identificado por su huella.
_Avoid_: Ticket de pago, resumen de sueldo.

**Recibo emitido**:
Versión congelada del recibo de una línea pagada, con su contenido completo y huella SHA-256. Reemitir sin cambios devuelve la misma versión; si el contenido cambió, nace la siguiente.
_Avoid_: PDF descargado (es solo una copia), reimpresión.

**Evidencia de entrega**:
Registro de que el recibo llegó al trabajador: medio (web, correo o papel), modalidad de firma y fecha de lectura cuando corresponde. Un reintento no la duplica.
_Avoid_: Acuse automático, constancia de descarga (la descarga web sí registra entrega con lectura).

**Exempleado**:
Persona desvinculada cuyo legajo conserva las líneas pagadas. Su cuenta, si sigue activa, solo accede a sus propios recibos pagos.
_Avoid_: Ex empleado con acceso total, usuario dado de baja.

**Servicio independiente validado**:
Servicio que una persona presta con autonomía real (sin subordinación), registrado por RRHH con la fuente del estudio contable y una vigencia. Recién entonces su parte monotributista puede liquidarse y sus pagos van por el circuito separado, con comprobante.
_Avoid_: Monotributista (es la categoría fiscal, no la validación), empleado encubierto.

**Caso dudoso**:
Legajo cuya forma de pago tiene parte monotributista pero sin validación de servicio independiente vigente. Se muestra con advertencia visible y las próximas liquidaciones con esa forma se bloquean hasta regularizar.
_Avoid_: Irregularidad automática (puede ser un error de carga), fraude confirmado.

**Pago de servicio independiente**:
Pago del circuito separado, con fecha, importe y comprobante, por fuera de la planilla de sueldos y sin aportes ni contribuciones.
_Avoid_: Línea de planilla, sueldo en negro.

**Conciliación con el estudio**:
Comparación línea por línea entre la liquidación del sistema y el resultado oficial del estudio contable (neto, aportes y constancias). Cada línea queda conciliada, con diferencia o rechazada.
_Avoid_: Auditoría, cierre (es el pago de Finanzas).

**Rectificativa**:
Registro de una corrección sobre un resultado importado cuando la planilla ya está pagada: importe y motivo auditados, sin modificar el cierre.
_Avoid_: Ajuste de línea (es la corrección previa al pago), re-liquidación.

**Novedad (para el estudio)**:
Dato de un período que RRHH prepara para que el estudio liquide oficialmente: la exportación versionada de la planilla con sus conceptos en centavos.
_Avoid_: Liquidación oficial (la hace el estudio), archivo suelto.

**Vínculo laboral**:
Tramo de trabajo de un legajo, del ingreso al egreso. El historial de vínculos permite computar la antigüedad reconocida en un reingreso sin inventar fechas.
_Avoid_: Contrato (es el acuerdo), relación laboral vigente (es el vínculo abierto).

**Reingreso**:
Nueva contratación de una persona que ya trabajó en la misma empresa y cuyo legajo conserva su historia. Dentro de los 2 años del cese, el tiempo anterior computa como antigüedad; vencido ese plazo, no.
_Avoid_: Alta nueva (crearía un segundo legajo), reactivación automática de permisos.

**Antigüedad reconocida**:
Días efectivamente trabajados en vínculos anteriores que la ley computa a favor del trabajador reingresado. Se suma por separado, sin cambiar la fecha de ingreso vigente.
_Avoid_: Fecha de ingreso original (es otro dato), retroactividad.

**Período de prueba**:
Plazo inicial (6 meses base) durante el cual cualquiera de las partes puede extinguir sin causa ni indemnización, con aportes y derechos vigentes. Con el mismo trabajador y empleador no se repite.
_Avoid_: Período de adaptación sin derechos, plazo de prueba renovable.

**Certificado de egreso**:
Constancia de los datos de la relación, las funciones, las capacitaciones y los aportes, que el empleador entrega dentro de los 45 días hábiles del cese, en sede, por canal digital fehaciente o desde el sitio de ARCA.
_Avoid_: Recibo de haberes, certificado médico.

## Disciplina

**Falta**:
Inasistencia de un empleado a su jornada durante uno o más días completos.
_Avoid_: Ausencia, inasistencia (como registro), falta injustificada (es un estado).

**Tipo de falta**:
Clasificación de una falta según su motivo. Determina si, sin justificación, descuenta sueldo y si al justificarla se exige certificado. Esas condiciones se leen del tipo **al registrar la falta** y quedan guardadas en ella: cambiar el tipo aplica a las faltas nuevas y no altera las ya registradas.
_Avoid_: Motivo (es el texto que escribe el empleado), categoría de falta.

**Justificación**:
Explicación y certificado que respaldan una falta. La presenta el propio empleado o, con el permiso `faltas:justificar` en su empresa, ADMIN o RRHH también sobre la falta de otro empleado (UC-18, ADR 0018).
_Avoid_: Descargo, excusa, motivo.

**Certificado**:
Documento que respalda la justificación de una falta.
_Avoid_: Adjunto (es el archivo almacenado), comprobante, justificativo.

**Documento sensible**:
Documento cuyo contenido exige acceso restringido a Admin y RRHH: solo quien tiene ese perfil en la empresa activa, con el permiso correspondiente, puede listarlo, verlo y descargarlo (certificados de faltas, RN-FAL-14; documentos del legajo pendientes de clasificación, RN-EMP-13; ADR 0024).
_Avoid_: Archivo confidencial, adjunto (es el archivo almacenado), documento privado a secas.

**Bloqueo de conservación**:
Decisión manual de Admin o RRHH de conservar un documento laboral sin fecha de vencimiento automática (UC-80, RN-DOC-02; ADR 0026). Mientras está vigente, el documento no puede eliminarse desde la aplicación; levantarlo también exige motivo.
_Avoid_: Retención automática, vencimiento, archivo legal permanente.

**Solicitud del titular**:
Pedido de acceso, rectificación o supresión que el titular vinculado a un legajo registra sobre sus documentos, sin texto libre (UC-81, RN-DOC-03; ADR 0026). Admin o RRHH marca la atención; conceder el acceso o ejecutar la corrección o el borrado sigue el circuito propio de cada operación.
_Avoid_: Mensaje libre, reclamo genérico, eliminación automática.

**Falta que descuenta**:
Falta que reduce la remuneración del período: la condición guardada en la falta al registrarse descuenta y no está justificada. Cambiar el tipo después no altera faltas ya registradas.
_Avoid_: Falta injustificada (deja afuera las pendientes de revisión), falta descontable.

**Sanción**:
Medida disciplinaria que se aplica a un empleado por una conducta, con o sin una falta asociada.
_Avoid_: Apercibimiento, llamado de atención (son formas posibles), amonestación.

**Nivel de sanción**:
Grado de gravedad de una sanción en la escala de la empresa. Tiene un peso de riesgo y un tiempo de vigencia.
_Avoid_: Tipo de sanción, riesgo, gravedad.

**Peso de riesgo**:
Número que expresa cuánto pesa cada nivel al calcular el riesgo disciplinario de un grupo.

**Sanción vigente**:
Sanción cuya fecha de vencimiento aún no pasó. Solo las vigentes cuentan para los indicadores.
_Avoid_: Sanción activa, sanción abierta.

**Empleado en riesgo**:
Empleado que acumuló una cantidad de sanciones vigentes que iguala o supera el umbral definido.
_Avoid_: Empleado problemático, caso grave.

## Vacaciones

**Período vacacional**:
Año calendario trabajado, que genera el derecho a unos días de vacaciones.
_Avoid_: Año de vacaciones, ciclo vacacional.

**Escala de antigüedad**:
Relación entre los años de antigüedad y los días de vacaciones que corresponden por un período completo.
_Avoid_: Tabla de días, régimen.

**Días de vacaciones**:
Cantidad de días corridos que corresponden a un empleado por un período vacacional.
_Avoid_: Días hábiles (no se usan), días de descanso.

**Saldo de vacaciones**:
Días de un período vacacional que un empleado todavía puede tomar.
_Avoid_: Días disponibles, días a favor, banco de horas.

**Solicitud de vacaciones**:
Pedido para que un empleado tome días de un saldo entre dos fechas. Lo puede cargar el propio empleado o, con el permiso, Admin o RRHH para otro empleado; en ese caso queda registrada la persona que la cargó y la solicitud queda pendiente del flujo de revisión vigente.
_Avoid_: Pedido de vacaciones, permiso (es otra cosa), licencia.

**Ventana de goce**:
Período del 1 de octubre al 30 de abril siguiente en el que deben disfrutarse las vacaciones de un período vacacional (LCT art. 154). Fuera de ella solo se goza con una excepción documentada en la solicitud.
_Avoid_: Período de goce como sinónimo de período vacacional, temporada.

**Aviso de vacaciones**:
Notificación escrita de la fecha de inicio de las vacaciones, registrada al aprobar la solicitud con su fecha y medio. Debe anticiparse al menos 30 días; si es menor se advierte sin bloquear (RN-VAC-17).
_Avoid_: Aprobación (es la decisión), comunicación informal.

**Vacaciones gozadas**:
Días de una solicitud aprobada cuya fecha de fin ya pasó.
_Avoid_: Vacaciones tomadas, vacaciones usadas.

**Vacaciones pendientes**:
Días de un saldo que aún no se gozaron, estén o no solicitados.
_Avoid_: Vacaciones adeudadas, saldo a favor.

**Grupo de cobertura**:
Conjunto de empleados asignado manualmente porque cubre una misma necesidad operativa, por ejemplo «Gomeros». No se infiere de la categoría, que en este sistema representa remuneración.
_Avoid_: Equipo (puede ser una unidad), función, puesto.

**Cobertura mínima**:
Cantidad mínima de integrantes disponibles que un grupo debe conservar en cada jornada programada. Las vacaciones aprobadas reducen esa disponibilidad; otras ausencias no cuentan por ahora.
_Avoid_: Dotación mínima (puede no tener jornada), máximo de vacaciones (es la lectura inversa).

**Advertencia de cobertura**:
Aviso visible cuando una solicitud pendiente o una aprobación propuesta dejaría a un grupo por debajo de su cobertura mínima en una jornada. Advierte siempre y no bloquea ninguna aprobación.
_Avoid_: Bloqueo de cobertura, incompatibilidad bloqueante.

## Licencias

**Licencia**:
Ausencia autorizada del trabajo por un hecho previsto (nacimiento, matrimonio, duelo, examen, mudanza, maternidad o enfermedad inculpable), con o sin remuneración según el tipo. No es una falta ni unas vacaciones: aprobada, no genera descuento.
_Avoid_: Permiso (puede ser una salida breve), falta justificada, vacaciones.

**Tipo de licencia**:
Entrada del catálogo de cada empresa que define nombre, unidad de cómputo, días de referencia, remuneración, si exige certificado médico y categoría. Nace sembrado con los mínimos de la LCT y RRHH lo ajusta al convenio aplicable.
_Avoid_: Motivo de ausencia, concepto de planilla.

**Solicitud de licencia**:
Pedido de un empleado para sí, o carga autorizada de RRHH/ADMIN para otro empleado, entre dos fechas. Queda pendiente hasta que RRHH/ADMIN —o el jefe de su unidad en los tipos sin certificado— la aprueba o la rechaza con motivo.
_Avoid_: Falta, pedido de permiso.

**Enfermedad inculpable**:
Licencia por una enfermedad ajena al trabajo (LCT arts. 208 a 213), con plazo y pago según antigüedad y cargas familiares. Exige certificado médico y la resuelve RRHH; el sistema registra la constancia de presentación, nunca el diagnóstico.
_Avoid_: Enfermedad laboral, accidente de trabajo, falta con certificado.

**Certificado presentado**:
Constancia de que el certificado médico fue entregado y revisado por una persona de RRHH. Sin esa constancia, el tipo que lo exige no se puede aprobar.
_Avoid_: Diagnóstico, justificante automático.

**Novedad de licencia**:
Registro verificable de una licencia aprobada que comienza en un período, para que el estudio la considere al liquidar. No descuenta ni duplica una falta.
_Avoid_: Descuento, línea de planilla automática.

## Entregas y equipos

**Depósito**:
Lugar físico donde se guardan artículos y equipos disponibles. Puede haber varios; las existencias nunca se mezclan entre depósitos.
_Avoid_: Almacén (es la función, no el lugar), stock (es la cantidad guardada).

**Artículo**:
Ítem del catálogo que se entrega al personal: ropa, calzado, accesorios o equipos. Se identifica con un código interno estable y puede tener variantes.
_Avoid_: Producto, ítem (es ambiguo), bien.

**Variante**:
Forma de un artículo que no se mezcla con las demás al contar existencias: un talle de ropa o un número de calzado. Un artículo puede no tener variantes.
_Avoid_: Talle (es un ejemplo), versión, medida.

**Existencia**:
Cantidad disponible de un artículo con una variante en un depósito: unidades en ropa y accesorios, pares en calzado.
_Avoid_: Stock (es el conjunto), saldo (es el número en un momento dado).

**Movimiento de stock**:
Entrada, salida o ajuste que cambia una existencia, con fecha, depósito, cantidad, usuario y motivo o referencia. El saldo nunca se edita directamente.
_Avoid_: Transacción de stock, comprobante.

**Entrega**:
Acto registrado en el legajo por el que un empleado recibe artículos o un equipo desde un depósito, en una fecha. Puede tener varias líneas y se guarda en una sola transacción.
_Avoid_: Asignación (es de categoría o unidad), préstamo (solo si hay devolución prevista).

**Línea de entrega**:
Cada artículo y cantidad dentro de una entrega. Guarda copia del nombre, la unidad, el seguimiento, la devolución y el plazo de renovación aplicados.
_Avoid_: Ítem de entrega, detalle (es ambiguo).

**Equipo**:
Unidad identificada de un artículo con seguimiento unitario —notebook, celular, vehículo— con código interno único y datos según su tipo (marca, modelo, serie, IMEI, patente o chasis). No puede estar bajo la responsabilidad de dos empleados a la vez.
_Avoid_: Activo (es contable), bien, unidad suelta (sin seguimiento).

**Devolución**:
Recepción registrada de algo entregado, con estado apto, dañado o pérdida/robo. Solo lo apto vuelve a estar disponible, en el depósito de recepción.
_Avoid_: Retiro, baja de equipo (es el fin de su vida útil).

**Pendiente de devolución**:
Cantidad entregada de un artículo con devolución que todavía no volvió. La baja lo muestra pero no lo bloquea, y se puede recibir después del egreso.
_Avoid_: Deuda, saldo pendiente (ambiguo).

**Renovación**:
Nueva entrega de un artículo cuyo plazo de renovación, configurado en meses calendario, venció o está por vencer. Nunca reserva stock por sí sola.
_Avoid_: Reposición (es el reemplazo anticipado), vencimiento del artículo.

**Reemplazo anticipado**:
Entrega antes del vencimiento, por ejemplo por rotura, con motivo obligatorio. Mantiene la fecha de renovación original salvo que RRHH decida reiniciar el plazo desde la fecha efectiva.
_Avoid_: Reposición anticipada, renovación anticipada.

## Indicadores

**Indicador**:
Medición agregada de sueldos, faltas, sanciones o vacaciones de un grupo en un período.
_Avoid_: KPI, métrica, reporte (es la salida exportada), estadística.

**Tasa de ausentismo**:
Proporción de días de falta sobre los días en que se esperaba que el grupo trabajara.
_Avoid_: Porcentaje de faltas, índice de ausencias.

**Índice de riesgo disciplinario**:
Suma de los pesos de las sanciones vigentes de un grupo, dividida por su cantidad de empleados.
_Avoid_: Riesgo del área, score disciplinario.
