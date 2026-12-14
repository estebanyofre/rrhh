# ADR 0027 · Régimen laboral piloto genérico, con establecimientos y advertencia sin asignación

**Estado:** aceptado. TK-70 implementa el modelo genérico de régimen laboral piloto.

## Contexto

El diseño conservaba vigencias de unidad de negocio y categoría por legajo (RN-EMP-01/05/06), pero no definía establecimiento, régimen laboral ni convenio. TK-70 pide definir el régimen piloto y las vigencias por establecimiento, con asignación histórica al legajo, sin inferir convenios por categoría ni modificar períodos cerrados. El relevamiento de la empresa piloto concreta (actividad, jurisdicción, convenios y acuerdos homologados) no está validado todavía y requiere a RRHH y al estudio contable.

## Decisión

- **Modelo genérico, sin convenio fijo en código.** El sistema guarda establecimientos por empresa y una asignación laboral histórica por legajo con vigencia, régimen, convenio opcional, establecimiento opcional, fuente y validación registrada. Ningún convenio, jurisdicción ni actividad se infiere de la categoría ni se fija en el código; son datos que RRHH y el estudio validan por empresa.
- **RRHH prepara novedades para el estudio.** El sistema no liquida oficialmente por este circuito: registra la asignación laboral vigente para preparar las novedades que el estudio consume. La liquidación oficial y su circuito formal quedan fuera de TK-70.
- **Sin asignación validada: advertencia, no bloqueo.** Un legajo activo sin asignación laboral vigente se muestra con una advertencia visible («Sin asignación laboral validada») y sigue operable. Nada se bloquea por falta de asignación, y las asignaciones históricas nunca se reescriben: un cambio cierra la vigencia anterior el día previo y abre una nueva.
- **Validaciones con responsable.** RRHH valida actividad, jurisdicción y establecimientos; el estudio contable valida convenio y acuerdos homologados. La fuente y, si se completa, quién validó quedan en cada asignación.

## Opciones consideradas

- **Fijar el convenio del piloto en el código o en la semilla.** Descartada: el convenio aplicable no está validado y el modelo es multiempresa; fijarlo inferiría datos por categoría y acoplaría el código a una empresa.
- **Bloquear la operatoria sin asignación.** Descartada por decisión del dueño: los legajos existentes no tienen asignación cargada y el piloto debe poder avanzar mostrándolo como advertencia.
- **Liquidar oficialmente dentro del sistema.** Descartada por ahora: RRHH prepara novedades para el estudio; la liquidación oficial requiere el circuito acordado con el estudio (TK-76/TK-83).

## Consecuencias

- La regla queda como RN-LAB-01 a RN-LAB-05 en `docs/02-diseno-entidades.md`, con UC-82 y UC-83 en `docs/04-uml.md`, las tablas y funciones en `docs/03-der.md`, y los términos **establecimiento**, **régimen laboral**, **convenio** y **asignación laboral** en el glosario.
- Los demás tickets laborales abiertos (TK-71 vacaciones, TK-73 licencias, TK-80 jornada/horas extra, TK-81 marcaciones, TK-83 liquidación oficial, entre otros) consumen esta asignación como dato, sin depender de un convenio concreto hasta que RRHH y el estudio lo validen.
- La carga histórica inicial de establecimientos y asignaciones del piloto queda a cargo de RRHH en la puesta en marcha; el sistema no la supone.
