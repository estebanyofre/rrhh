# HR ANALYTICS — Plataforma Integral de Recursos Humanos
## Prompt maestro de diseño UX/UI y desarrollo frontend

---

# 1. ROL Y OBJETIVO

Actúa como un equipo multidisciplinario compuesto por:

- Senior Product Designer.
- Senior UX/UI Designer.
- Design System Architect.
- Senior Frontend Developer.
- Data Visualization Designer.
- Accessibility Specialist.

Tu objetivo es diseñar y desarrollar una plataforma web integral de Recursos Humanos (HR Management System), con una identidad visual moderna, distintiva y de calidad premium.

La plataforma debe combinar:

- La experiencia visual de un SaaS moderno.
- La claridad de una herramienta de analítica empresarial.
- La simplicidad de una aplicación minimalista.
- La riqueza visual de dashboards de datos.
- La facilidad de uso de una plataforma centrada en las personas.

**La dirección artística principal será ANALYTICS DASHBOARD DESIGN.**

No queremos construir el típico sistema administrativo de RRHH con menús, tablas grises y formularios convencionales.

Queremos un producto que parezca una plataforma SaaS moderna, con una experiencia visual memorable, profesional, elegante y funcional.

La interfaz debe tener personalidad propia, pero sin perder la seriedad de un sistema empresarial.

---

# 2. DIRECCIÓN ARTÍSTICA Y REFERENCIAS VISUALES

Tomar como referencia conceptual las siguientes características:

- Analytics dashboards modernos.
- SaaS financieros y de productividad.
- Interfaces de análisis de datos.
- Plataformas modernas de gestión empresarial.
- Aplicaciones con estética minimalista y tarjetas coloridas.
- Visualizaciones de datos con colores pastel.

Referencias de diseño:

- Linear: simplicidad, navegación y jerarquía.
- Stripe: visualización de datos y calidad de componentes.
- Notion: claridad y organización.
- Vercel: minimalismo y consistencia.
- Dashboards modernos de Analytics: tarjetas, métricas y gráficos.

No copiar ninguna interfaz literalmente.

Crear una identidad visual propia inspirada en estos conceptos.

## 2.1. Filosofía visual

La aplicación debe transmitir:

- Inteligencia.
- Claridad.
- Profesionalismo.
- Innovación.
- Confianza.
- Cercanía.
- Organización.
- Modernidad.

La interfaz debe sentirse ligera, limpia y agradable.

Evitar:
- Interfaces saturadas.
- Diseños demasiado corporativos.
- Apariencia de ERP tradicional.
- Exceso de bordes.
- Exceso de sombras.
- Gradientes utilizados indiscriminadamente.
- Demasiadas tarjetas sin jerarquía.
- Colores excesivamente fuertes.
- Elementos decorativos que no aporten valor.

---

# 3. SISTEMA DE COLORES

El sistema de colores es uno de los elementos más importantes de la identidad visual.

Utilizar una combinación equilibrada de neutros, pasteles y colores de acento.

## 3.1. Colores base

| Nombre | Color | Uso |
|---|---|---|
| Background | #FAFAF8 | Fondo general |
| Surface | #FFFFFF | Tarjetas y paneles |
| Surface Secondary | #F5F6F4 | Áreas secundarias |
| Surface Tertiary | #EEF0EE | Contenedores |
| Border | #E8EAE8 | Bordes suaves |
| Text Primary | #252A2E | Texto principal |
| Text Secondary | #727A80 | Texto secundario |
| Text Muted | #A0A6AA | Información auxiliar |
| Dark | #20252B | Elementos de contraste |

## 3.2. Paleta pastel principal

| Nombre | Color | Aplicación |
|---|---|---|
| Lavender | #D8CCF5 | Analítica, métricas |
| Soft Purple | #BCA9EB | Gráficos y destacados |
| Mint | #C7EBDD | Estados positivos |
| Soft Green | #A8D9C4 | Crecimiento y progreso |
| Sky Blue | #C8E5F5 | Información |
| Soft Blue | #A9CCE8 | Métricas secundarias |
| Coral | #F4C4B7 | Alertas suaves |
| Soft Pink | #F2D3E0 | Personas y equipos |
| Butter Yellow | #F6E6AF | Pendientes y atención |
| Peach | #F5D7C1 | Indicadores adicionales |

## 3.3. Colores de contraste

Utilizar colores más intensos solamente cuando sea necesario.

- Purple: #8065C7.
- Blue: #527DB8.
- Green: #438F73.
- Coral: #D77F6D.
- Orange: #C98A42.
- Pink: #C77D9B.

## 3.4. Distribución cromática

Mantener aproximadamente:

- 70% colores neutros.
- 20% colores pastel.
- 10% colores de acento.

Los colores deben tener una función semántica.

Por ejemplo:

- Verde: crecimiento, aprobado, activo.
- Amarillo: pendiente, atención.
- Coral: alerta, riesgo.
- Azul: información.
- Lavanda: indicadores y analítica.
- Rosa: personas, equipos y experiencia.

No asignar colores aleatoriamente.

## 3.5. Variables CSS

Implementar todos los colores mediante variables CSS y tokens de diseño.

No dispersar valores HEX directamente por los componentes.

Crear un sistema centralizado que permita cambiar el tema visual sin modificar individualmente cada pantalla.

---

# 4. TIPOGRAFÍA

La tipografía debe ser moderna, legible y elegante.

Preferencias:

- Inter.
- Manrope.
- Plus Jakarta Sans.

Utilizar una familia tipográfica principal de manera consistente.

## Jerarquía tipográfica

| Elemento | Tamaño aproximado | Peso |
|---|---|---|
| Page Title | 26-30px | 650 |
| Section Title | 18-21px | 600 |
| Card Title | 14-16px | 600 |
| KPI Number | 28-38px | 650 |
| Body | 13-15px | 400 |
| Secondary | 12-13px | 400 |
| Caption | 11-12px | 400 |

Los números de los dashboards deben tener protagonismo.

Utilizar cifras tabulares para facilitar la comparación de métricas.

Evitar tamaños tipográficos excesivamente grandes en elementos secundarios.

---

# 5. ICONOGRAFÍA SVG — REQUISITO OBLIGATORIO

Toda la iconografía del sistema debe estar implementada mediante SVG.

Este requisito es obligatorio para todas las pantallas y componentes.

## Reglas

- Utilizar Lucide Icons / Lucide Angular como biblioteca principal.
- También se permite Heroicons si existe una necesidad específica.
- No utilizar emojis.
- No utilizar iconos Unicode.
- No utilizar icon fonts.
- No utilizar caracteres como sustitutos de iconos.
- No utilizar PNG o JPG para representar iconos.
- No utilizar imágenes rasterizadas para reemplazar iconografía funcional.

Los iconos deben ser SVG reales.

## Aplicaciones

Utilizar iconografía SVG en:

- Sidebar.
- Header.
- Navegación.
- Botones.
- Formularios.
- Tablas.
- Acciones.
- Estados.
- Notificaciones.
- Dashboards.
- Gráficos auxiliares.
- Calendarios.
- Filtros.
- Modales.
- Tooltips.
- Empty states.
- Indicadores.
- Menús contextuales.

## Características

- Grosor consistente.
- Tamaños uniformes.
- Alineación perfecta.
- Colores adaptativos.
- Estados hover.
- Estados active.
- Buen contraste.
- Accesibilidad.

Implementar un componente o servicio centralizado de iconografía para evitar inconsistencias.

No dibujar iconos mediante caracteres ni utilizar iconos diferentes para representar una misma acción.

---

# 6. LAYOUT PRINCIPAL

Crear una estructura de aplicación moderna tipo SaaS.

## 6.1. Sidebar

El sidebar debe ser elegante, minimalista y discreto.

Características:

- Fondo blanco o blanco cálido.
- Ancho aproximado de 250px.
- Posibilidad de contraer a 72px.
- Separador sutil.
- Iconos SVG.
- Navegación agrupada.
- Indicador visual de sección activa.
- Transiciones suaves.
- Tooltips cuando esté contraído.

### Encabezado del sidebar

Incluir:

- Logotipo del sistema.
- Nombre de la plataforma.
- Selector de organización o empresa.

### Navegación propuesta

**OVERVIEW**
- Dashboard.
- Analytics.

**PEOPLE**
- Empleados.
- Departamentos.
- Organigrama.
- Equipos.

**TALENT**
- Reclutamiento.
- Candidatos.
- Vacantes.
- Onboarding.

**TIME MANAGEMENT**
- Asistencia.
- Vacaciones.
- Ausencias.
- Calendario.

**PERFORMANCE**
- Evaluaciones.
- Objetivos.
- Feedback.
- Capacitaciones.

**ADMINISTRATION**
- Reportes.
- Configuración.
- Usuarios y permisos.

El menú debe poder expandir y contraer categorías.

### Parte inferior

Incluir:

- Ayuda.
- Configuración.
- Perfil del usuario.
- Rol actual.

## 6.2. Header

Crear un header limpio con:

- Breadcrumbs.
- Título o contexto de navegación.
- Buscador global.
- Botón de acciones rápidas.
- Notificaciones.
- Selector de organización, cuando corresponda.
- Avatar del usuario.

Evitar sobrecargar el encabezado.

## 6.3. Área de contenido

Características:

- Fondo #FAFAF8.
- Espaciado amplio.
- Contenido centrado cuando corresponda.
- Ancho adaptable.
- Tarjetas blancas.
- Bordes suaves.
- Sombras muy sutiles.
- Separación clara entre secciones.

Utilizar una grilla flexible y consistente.

---

# 7. ESTILO DE LAS TARJETAS ANALYTICS

Las tarjetas son uno de los elementos protagonistas de la aplicación.

Deben tener una estética similar a dashboards premium de analítica.

## 7.1. Características

- Fondo blanco o pastel.
- Bordes de 14-20px.
- Padding generoso.
- Sombras casi imperceptibles.
- Bordes suaves.
- Títulos pequeños.
- Métricas protagonistas.
- Indicadores de tendencia.
- Mini gráficos.
- Iconos SVG.

## 7.2. KPI Cards

Cada KPI debe incluir:

- Título.
- Valor principal.
- Indicador de crecimiento o disminución.
- Comparación con período anterior.
- Mini gráfico cuando aporte valor.
- Icono SVG contextual.

Ejemplo conceptual:

**Total Employees**

1.248

+8,4% respecto al período anterior.

Incluir un pequeño sparkline.

## 7.3. Variaciones visuales

Crear diferentes tipos de tarjetas:

1. White Card: fondo blanco.
2. Pastel Card: fondo pastel.
3. Highlight Card: fondo de acento suave.
4. Analytics Card: tarjeta con gráfico.
5. Progress Card: tarjeta con progreso.
6. Compact Card: métricas pequeñas.
7. Comparison Card: comparación de períodos.

No utilizar todas las variantes al mismo tiempo.

Mantener una composición visual equilibrada.

## 7.4. Hover

Las tarjetas pueden tener:

- Elevación muy sutil.
- Cambio de sombra.
- Transición de 150-250ms.
- Cambio de borde.
- Microanimaciones.

No utilizar movimientos excesivos.

---

# 8. DASHBOARD PRINCIPAL

El dashboard debe ser la pantalla más visualmente atractiva de toda la plataforma.

Debe transmitir que estamos ante una herramienta moderna de People Analytics.

## 8.1. Encabezado

Incluir:

- Saludo personalizado.
- Fecha actual.
- Descripción breve.
- Selector de período.
- Filtros.
- Acción de exportación.

Ejemplo:

"Good morning, Alex"

"Here's what's happening with your people today."

El idioma de la interfaz debe ser configurable y, por defecto, español.

## 8.2. Primera fila: KPIs principales

Mostrar cuatro o cinco tarjetas:

- Total de empleados.
- Empleados activos.
- Nuevas incorporaciones.
- Rotación.
- Ausentismo.

Utilizar colores pastel diferentes.

## 8.3. Segunda fila: gráficos principales

### Workforce Evolution

Gráfico de líneas que muestre:

- Evolución de empleados.
- Incorporaciones.
- Bajas.
- Comparación temporal.

### Employee Distribution

Gráfico de distribución por:

- Departamento.
- Área.
- Ubicación.
- Tipo de contratación.

Utilizar gráficos circulares o de anillo.

## 8.4. Tercera fila

### Employee Engagement

Indicador de compromiso.

### Attendance Overview

Resumen de asistencia.

### Hiring Pipeline

Visualización del embudo de selección.

## 8.5. Cuarta fila

- Próximos cumpleaños.
- Nuevos empleados.
- Ausencias actuales.
- Eventos.
- Actividad reciente.

## 8.6. Gráficos

Utilizar Apache ECharts, ApexCharts u otra biblioteca moderna compatible con el framework seleccionado.

Los gráficos deben:

- Utilizar SVG cuando la biblioteca lo permita.
- Adaptarse al tamaño de su contenedor.
- Tener tooltips elegantes.
- Tener leyendas claras.
- Utilizar colores pastel.
- Mostrar valores correctamente.
- Tener animaciones suaves.
- Adaptarse a mobile.
- Permitir interacción cuando sea útil.

No utilizar gráficos decorativos sin información real.

---

# 9. MÓDULO DE EMPLEADOS

La gestión de empleados debe mantener el lenguaje visual de Analytics.

## Listado

Crear una vista moderna con:

- Buscador.
- Filtros.
- Selector de departamento.
- Selector de estado.
- Selector de ubicación.
- Ordenamiento.
- Paginación.

### Tabla

Columnas:

- Empleado.
- Puesto.
- Departamento.
- Responsable.
- Fecha de ingreso.
- Estado.
- Acciones.

Características:

- Avatares.
- Badges pastel.
- Filas con hover.
- Acciones contextuales.
- Diseño limpio.

Permitir alternar entre:

- Vista tabla.
- Vista tarjetas.

## Ficha individual

Diseñar una ficha de empleado con:

- Avatar.
- Nombre.
- Puesto.
- Departamento.
- Estado.
- Información de contacto.
- Datos laborales.
- Responsable.
- Fecha de ingreso.

### Secciones

- Overview.
- Información personal.
- Información laboral.
- Documentación.
- Historial.
- Evaluaciones.
- Vacaciones.
- Actividad.

### Analytics individual

Mostrar:

- Antigüedad.
- Evolución de desempeño.
- Objetivos.
- Asistencia.
- Capacitaciones.
- Indicadores individuales.

---

# 10. RECLUTAMIENTO Y SELECCIÓN

Crear una experiencia visual basada en Kanban.

## Pipeline

Etapas:

- Nuevo candidato.
- Revisión.
- Entrevista inicial.
- Entrevista técnica.
- Evaluación final.
- Oferta.
- Contratado.
- Rechazado.

Cada tarjeta debe mostrar:

- Avatar.
- Nombre.
- Vacante.
- Fecha de ingreso al proceso.
- Responsable.
- Estado.

Utilizar badges pastel.

Permitir:

- Arrastrar tarjetas.
- Cambiar estados.
- Abrir detalle.
- Filtrar candidatos.
- Buscar.

## Dashboard de recruiting

Mostrar:

- Vacantes activas.
- Candidatos.
- Tiempo promedio de contratación.
- Tasa de conversión.
- Contrataciones.
- Pipeline.

Incluir gráficos de embudo y evolución temporal.

---

# 11. VACACIONES Y AUSENCIAS

Crear una experiencia basada en calendario visual.

## Calendario

- Vista mensual.
- Vista semanal.
- Vista diaria.
- Filtros por departamento.
- Filtros por empleado.
- Filtros por tipo de ausencia.

Utilizar colores pastel para diferenciar:

- Vacaciones.
- Enfermedad.
- Licencias.
- Ausencias.
- Permisos.

## Panel de solicitudes

Mostrar:

- Pendientes.
- Aprobadas.
- Rechazadas.
- Próximas ausencias.

Incluir acciones:

- Aprobar.
- Rechazar.
- Consultar detalle.

## Dashboard

Mostrar:

- Porcentaje de ausentismo.
- Días de vacaciones utilizados.
- Saldo disponible.
- Ausencias por departamento.
- Evolución mensual.

---

# 12. CONTROL DE ASISTENCIA

Diseñar una interfaz clara y visual.

Mostrar:

- Empleados presentes.
- Ausentes.
- Llegadas tarde.
- Horas extras.
- Horas trabajadas.
- Incidencias.

Utilizar:

- KPI Cards.
- Gráficos de tendencias.
- Tablas.
- Timeline.
- Filtros.

Incorporar estados con colores semánticos.

---

# 13. ORGANIGRAMA

Crear un organigrama interactivo.

Debe permitir:

- Visualizar jerarquías.
- Expandir y contraer departamentos.
- Consultar responsables.
- Consultar empleados.
- Visualizar equipos.
- Navegar a las fichas de empleados.

Cada nodo debe incluir:

- Avatar.
- Nombre.
- Puesto.
- Departamento.

Utilizar una representación visual moderna, con conectores suaves y tarjetas limpias.

---

# 14. DESEMPEÑO Y OBJETIVOS

Crear un módulo orientado a Performance Management.

Mostrar:

- Evaluaciones pendientes.
- Evaluaciones completadas.
- Objetivos.
- Competencias.
- Feedback.
- Evolución de desempeño.

## Visualizaciones

- Progress bars.
- Radar charts.
- Line charts.
- KPI Cards.
- Comparativas.

Utilizar colores pastel para diferenciar categorías.

No representar el desempeño exclusivamente mediante colores. Mostrar siempre valores y etiquetas.

---

# 15. CAPACITACIONES

Crear una interfaz de gestión de formación.

Mostrar:

- Cursos.
- Programas.
- Inscripciones.
- Progreso.
- Certificaciones.
- Próximos eventos.

Utilizar tarjetas visuales con:

- Iconografía SVG.
- Categorías.
- Progreso.
- Estado.
- Fechas.

Incluir indicadores de capacitación por departamento.

---

# 16. REPORTES Y PEOPLE ANALYTICS

Este módulo debe representar la evolución natural del diseño Analytics.

Crear dashboards especializados:

### Workforce Analytics
- Headcount.
- Distribución.
- Evolución.
- Antigüedad.
- Diversidad de áreas organizacionales.

### Recruitment Analytics
- Time to Hire.
- Cost per Hire.
- Conversion Rate.
- Vacantes.
- Efectividad de fuentes de candidatos.

### Attendance Analytics
- Ausentismo.
- Horas extras.
- Puntualidad.
- Ausencias por período.

### Performance Analytics
- Objetivos.
- Evaluaciones.
- Evolución.
- Distribución de resultados.

### Retention Analytics
- Rotación.
- Retención.
- Antigüedad.
- Bajas por departamento.

Los reportes deben incluir:

- Filtros.
- Períodos.
- Comparaciones.
- Exportación.
- Visualizaciones.
- Descripciones de indicadores.

---

# 17. COMPONENTES DEL DESIGN SYSTEM

Crear componentes reutilizables para toda la aplicación.

## Componentes base

- Button.
- IconButton.
- Input.
- SearchInput.
- Select.
- MultiSelect.
- DatePicker.
- MonthPicker.
- DateRangePicker.
- Checkbox.
- Radio.
- Switch.
- Textarea.
- Tooltip.
- Dropdown.
- Modal.
- Drawer.
- Tabs.
- Accordion.
- Toast.
- Alert.
- Badge.
- Avatar.
- AvatarGroup.
- Divider.
- Breadcrumb.
- Pagination.

## Componentes de datos

- KpiCard.
- AnalyticsCard.
- ChartCard.
- Sparkline.
- ProgressCard.
- DataTable.
- EmptyState.
- LoadingSkeleton.
- MetricComparison.
- TrendIndicator.
- ActivityTimeline.
- CalendarView.
- KanbanBoard.
- EmployeeCard.
- EmployeeProfile.
- DepartmentCard.

Todos los componentes deben ser consistentes y configurables.

---

# 18. BOTONES Y ESTADOS INTERACTIVOS

## Botones principales

Estética:

- Fondo oscuro o color de acento.
- Bordes redondeados.
- Tipografía clara.
- Iconos SVG cuando corresponda.

## Botones secundarios

- Fondo blanco.
- Borde sutil.
- Texto oscuro.

## Botones terciarios

- Sin fondo.
- Sin borde.
- Hover suave.

## Estados

Implementar:

- Default.
- Hover.
- Active.
- Focus.
- Disabled.
- Loading.

No depender exclusivamente del color para comunicar estados.

---

# 19. TABLAS

Las tablas deben mantener el estilo visual moderno.

Características:

- Header limpio.
- Filas con separación sutil.
- Sin bordes excesivos.
- Hover discreto.
- Avatares.
- Badges pastel.
- Acciones contextuales.
- Ordenamiento.
- Filtros.
- Paginación.

En mobile, transformar las tablas en tarjetas o listas adaptadas.

No forzar tablas horizontales imposibles de utilizar en pantallas pequeñas.

---

# 20. FORMULARIOS

Crear formularios modernos.

Características:

- Etiquetas visibles.
- Ayudas contextuales.
- Validación.
- Mensajes de error.
- Estados de éxito.
- Campos agrupados.
- Espaciado consistente.

Utilizar layouts de una o dos columnas según el contexto.

En mobile utilizar una sola columna.

Los formularios deben ser simples y evitar mostrar demasiados campos simultáneamente.

---

# 21. RESPONSIVE DESIGN

El diseño debe ser completamente responsive.

Aplicar Mobile First.

## Desktop: 1440px+

- Sidebar expandido.
- Dashboards de cuatro columnas cuando corresponda.
- Gráficos amplios.
- Tablas completas.

## Laptop: 1024px - 1366px

- Sidebar adaptable.
- Dashboards de dos o tres columnas.
- Contenido optimizado.

## Tablet: 768px - 1024px

- Sidebar contraído o desplegable.
- Tarjetas en dos columnas.
- Gráficos reorganizados.
- Navegación simplificada.

## Mobile: 320px - 767px

- Sidebar convertido en drawer.
- Header compacto.
- Navegación accesible.
- Tarjetas apiladas.
- Gráficos adaptativos.
- Tablas convertidas en listas.
- Formularios de una columna.
- Botones táctiles.
- Menús simplificados.

No limitarse a reducir los elementos.

Rediseñar la distribución de cada pantalla para garantizar una experiencia natural.

---

# 22. MICROINTERACCIONES Y ANIMACIONES

Incorporar animaciones sutiles.

Ejemplos:

- Transiciones de navegación.
- Hover de tarjetas.
- Apertura de menús.
- Animaciones de gráficos.
- Aparición de modales.
- Feedback de botones.
- Indicadores de carga.
- Transiciones de estados.

Duraciones recomendadas:

- Hover: 150ms.
- Transiciones: 200ms.
- Modales: 200-250ms.
- Animaciones de entrada: 250-350ms.

Utilizar easing suave.

Respetar prefers-reduced-motion.

Evitar animaciones que distraigan o afecten la productividad.

---

# 23. ESTADOS DE LA APLICACIÓN

Todas las pantallas deben contemplar:

- Loading.
- Empty.
- Error.
- Success.
- No results.
- Permission denied.
- Offline cuando corresponda.

Los estados vacíos deben tener ilustraciones SVG originales o iconografía SVG.

No utilizar emojis ni ilustraciones rasterizadas como sustituto de iconografía funcional.

---

# 24. ACCESIBILIDAD

Cumplir buenas prácticas WCAG 2.2 AA.

Considerar:

- Contraste.
- Navegación por teclado.
- Focus visible.
- Labels.
- Roles semánticos.
- Lectores de pantalla.
- Estados accesibles.
- Tamaños táctiles.
- Reducción de movimiento.

Los colores pastel deben mantener suficiente contraste para que los textos sean legibles.

No utilizar texto blanco sobre fondos pastel claros.

---

# 25. TECNOLOGÍAS

Si el proyecto es nuevo, utilizar preferentemente:

- Angular.
- TypeScript.
- Tailwind CSS.
- Lucide Angular.
- Apache ECharts o ApexCharts.
- CSS Variables.
- Arquitectura modular.

Si el proyecto existente utiliza otras tecnologías, analizarlo y respetar su arquitectura.

## Organización

Separar:

- Layout.
- Core.
- Shared.
- Features.
- Components.
- Services.
- Models.
- Design System.

No concentrar toda la aplicación en un único componente.

Utilizar componentes standalone si se trabaja con Angular.

Mantener una arquitectura preparada para integrar posteriormente APIs REST, autenticación y autorización.

---

# 26. DATOS DE DEMOSTRACIÓN

Utilizar datos ficticios y realistas.

No utilizar Lorem Ipsum.

Crear empleados, departamentos, puestos, fechas, candidatos y métricas coherentes.

Los datos deben permitir visualizar todos los componentes.

Los indicadores deben ser matemáticamente consistentes entre sí cuando exista relación entre ellos.

Separar los datos de demostración de los componentes visuales para facilitar su futura sustitución por servicios reales.

No inventar funcionalidades de backend que no estén implementadas.

---

# 27. EXPERIENCIA DE NAVEGACIÓN

La aplicación debe tener navegación funcional.

Implementar:

- Rutas.
- Breadcrumbs dinámicos.
- Navegación entre módulos.
- Acciones de regreso.
- Filtros.
- Búsquedas.
- Acciones de botones.
- Apertura de detalles.
- Navegación desde dashboards hacia reportes.

Los elementos visuales no deben ser solamente decorativos.

Cada botón, menú y acción debe tener un comportamiento definido.

---

# 28. TEMAS Y CONFIGURACIÓN VISUAL

Preparar la arquitectura para permitir:

- Tema claro.
- Tema oscuro.
- Personalización de colores.
- Configuración de densidad visual.
- Configuración de sidebar.
- Preferencias de usuario.

El tema principal por defecto será claro, basado en Analytics.

No es necesario desarrollar todas las opciones de configuración si no forman parte del alcance inicial, pero la arquitectura debe permitir incorporarlas.

---

# 29. REGLAS DE CALIDAD VISUAL

Estas reglas son obligatorias.

1. No crear un dashboard genérico.
2. No utilizar una estética de ERP tradicional.
3. No abusar de tarjetas.
4. No utilizar demasiados colores simultáneamente.
5. No utilizar gradientes sin justificación.
6. No utilizar sombras fuertes.
7. No utilizar bordes oscuros.
8. No utilizar emojis.
9. No utilizar iconografía rasterizada.
10. Toda la iconografía debe ser SVG.
11. Mantener consistencia entre módulos.
12. Mantener jerarquía tipográfica.
13. Utilizar espacios generosos.
14. Mantener dashboards coloridos.
15. Mantener las pantallas administrativas más neutras.
16. Utilizar colores semánticos.
17. Diseñar primero la experiencia, no solamente la apariencia.
18. Garantizar responsive real.
19. Evitar componentes visualmente repetitivos.
20. Cada pantalla debe tener una composición equilibrada.

---

# 30. METODOLOGÍA DE IMPLEMENTACIÓN

No comenzar generando todas las pantallas indiscriminadamente.

Seguir estas fases:

## FASE 1 — Análisis

- Inspeccionar el proyecto.
- Identificar framework y versión.
- Identificar dependencias.
- Analizar estructura.
- Detectar componentes existentes.
- Identificar restricciones técnicas.

No reemplazar configuraciones existentes sin justificación.

## FASE 2 — Design System

Implementar:

- Paleta.
- Variables CSS.
- Tipografía.
- Espaciados.
- Bordes.
- Sombras.
- Radios.
- Iconografía.
- Componentes base.

Crear una identidad visual consistente.

## FASE 3 — Layout

Desarrollar:

- Sidebar.
- Header.
- Navegación.
- Contenedor principal.
- Responsive layout.

## FASE 4 — Componentes Analytics

Desarrollar:

- KPI Cards.
- Chart Cards.
- Gráficos.
- Sparklines.
- Progress Cards.
- Badges.
- Indicadores.

## FASE 5 — Dashboard principal

Construir el dashboard general con todos los elementos visuales.

Esta pantalla debe servir como referencia para el resto del sistema.

## FASE 6 — Módulos funcionales

Implementar:

- Empleados.
- Reclutamiento.
- Vacaciones.
- Asistencia.
- Organigrama.
- Desempeño.
- Capacitaciones.
- Reportes.

## FASE 7 — Responsive

Revisar cada pantalla en:

- Desktop.
- Laptop.
- Tablet.
- Mobile.

## FASE 8 — Calidad

Verificar:

- Consistencia visual.
- Accesibilidad.
- Performance.
- Navegación.
- Estados.
- Interacciones.
- Ausencia de errores.
- Correcto funcionamiento de gráficos.

---

# 31. CRITERIOS DE ACEPTACIÓN

El trabajo se considerará satisfactorio cuando:

- La plataforma tenga una identidad visual Analytics consistente.
- El dashboard principal sea visualmente atractivo.
- Los dashboards tengan gráficos coloridos y legibles.
- Los módulos administrativos mantengan una estética neutra.
- Toda la iconografía sea SVG.
- Los componentes sean reutilizables.
- La navegación funcione.
- Las pantallas sean responsive.
- Los datos de demostración sean coherentes.
- No existan elementos visuales sin funcionalidad anunciada.
- Los componentes tengan estados de interacción.
- No existan errores de compilación.
- La interfaz sea accesible.
- El sistema esté preparado para crecer.

---

# 32. INSTRUCCIÓN FINAL

El objetivo no es construir simplemente un sistema de RRHH.

El objetivo es construir un producto SaaS premium de gestión de personas, con una identidad visual basada en Analytics.

**El dashboard debe ser visualmente impactante, pero toda la plataforma debe conservar esa misma calidad de diseño.**

Quiero que el resultado tenga:

- La elegancia de una aplicación moderna.
- La claridad de un dashboard financiero.
- La riqueza visual de una herramienta de analítica.
- La simplicidad de una aplicación de productividad.
- La funcionalidad de un sistema empresarial.

Prioriza la calidad visual, la coherencia y la experiencia del usuario.

No sacrifiques usabilidad por estética ni estética por funcionalidad.

El resultado debe sentirse como un producto comercial listo para evolucionar hacia una plataforma real de Recursos Humanos.

**Diseña con criterio de producto, implementa con criterio de ingeniería y valida con criterio de calidad.**