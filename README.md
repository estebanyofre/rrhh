# RRHH

Sistema interno de recursos humanos para gestionar personal de varias empresas. Cada usuario trabaja con una empresa activa y ve únicamente las opciones y los datos que permiten su perfil y alcance.

**¿Usás la aplicación?** Empezá por el [manual de usuario](docs/manual/README.md).

**¿Desarrollás o administrás la instalación?** Seguí leyendo.

## Funcionalidades

| Módulo | Para qué sirve |
|---|---|
| Acceso y plataforma | Ingresar, recuperar la contraseña, elegir empresa y administrar empresas desde la plataforma. |
| Personal | Mantener legajos, categorías, precios, horarios, unidades y documentación. |
| Disciplina | Registrar faltas y justificativos, revisar casos y registrar sanciones. |
| Vacaciones | Solicitar, aprobar y consultar vacaciones, saldos, escala y cobertura. |
| Liquidación | Cargar horas y conceptos, generar planillas, revisarlas, exportarlas y confirmar pagos. |
| Equipos | Gestionar artículos, equipos, depósitos, movimientos, entregas, devoluciones y renovaciones. |
| Indicadores y autogestión | Consultar indicadores y, cuando corresponde, el propio legajo y recibos. |
| Administración | Configurar la empresa, unidades y usuarios. |

Las funciones disponibles dependen del permiso y alcance de cada usuario. La aplicación es un monolito modular con Next.js, TypeScript y Supabase (PostgreSQL, Auth y Storage); su dominio y casos de uso no dependen del framework.

## Requisitos

- Node.js 24 o superior y npm 11.
- Docker Desktop para la instancia local de Supabase.
- Dependencias instaladas con `npm install`.

## Ejecutar en local

1. Instalá las dependencias: `npm install`.
2. Copiá `.env.example` a `.env` o `.env.local`. **No sobrescribas una configuración existente.**
3. Iniciá Docker y ejecutá `npm run db:start`. La CLI muestra las claves locales necesarias para completar la configuración.
4. Completá las variables de Supabase y las conexiones de base. Usá solamente claves locales para una instalación local; no publiques archivos de entorno.
5. En una base local descartable, ejecutá `npm run db:reset` para aplicar migraciones y datos de demostración. **Este comando borra los datos de la base local.**
6. Si la conexión de la aplicación falla porque `rrhh_app` quedó sin LOGIN, ejecutá `npm run db:local:habilitar-login`. La contraseña del rol debe coincidir con la de `DATABASE_URL`.
7. Ejecutá `npm run dev` y abrí [http://localhost:3000](http://localhost:3000).

El seed es exclusivamente para desarrollo: no lo apliques a producción. Los usuarios locales de demostración y sus credenciales están definidos en [`supabase/seed.sql`](supabase/seed.sql); existen cuentas para super admin, Admin, RRHH, Finanzas, Jefe de unidad y Empleado.

### Variables principales

La lista y los valores de ejemplo están en [`.env.example`](.env.example).

| Variable | Uso |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Conexión pública al proyecto Supabase. |
| `SUPABASE_SECRET_KEY` | Operaciones privilegiadas de servidor; nunca exponer al navegador. |
| `DATABASE_URL` | Conexión de la aplicación con el rol `rrhh_app`. |
| `DATABASE_URL_OWNER` | Conexión de dueño para tareas administrativas, migraciones y seed. |
| `APP_TIMEZONE` | Zona horaria de negocio. |
| `SMTP_*` | Correo saliente; para pruebas locales se puede usar Mailpit. |
| `LOG_*` | Destino y nivel de los logs de servidor. |

### Doble factor en producción (TK-56)

En local, `supabase/config.jsonc` ya enciende el enrolamiento y la verificación de la app autenticadora (`auth.mfa.totp`). En el proyecto alojado de Supabase hay que activarlo también a mano, una vez: en el panel del proyecto, **Authentication → Multi-Factor Authentication**, habilitá el factor de la app autenticadora (enrolamiento y verificación). Sin eso, la pantalla de Seguridad no puede activar el doble factor; el resto del sistema sigue entrando solo con la contraseña.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` / `npm run build` / `npm start` | Desarrollo / compilación / servidor de producción. |
| `npm run check` | Lint, verificación de tipos y pruebas unitarias. |
| `npm run test -- <ruta>` | Ejecuta una prueba puntual. |
| `npm run test:integration` | Pruebas de integración contra servicios de prueba locales. |
| `npm run db:start` | Inicia Supabase local. |
| `npm run db:reset` | **Borra y reconstruye** la base local con migraciones y seed. |
| `npm run db:local:habilitar-login` | Habilita LOGIN para `rrhh_app` en la base local. |
| `npm run db:test` | Ejecuta pruebas SQL con pgTAP. |
| `npm run db:seed:generar` | Regenera el seed desde la matriz de permisos. |

Las pruebas de integración requieren `DATABASE_URL_TEST`, `DATABASE_URL_TEST_RRHH`, `SUPABASE_TEST_URL`, `SUPABASE_TEST_KEY` y `SUPABASE_TEST_ADMIN_KEY`, apuntando a una instancia local de pruebas. Consultá [`AGENTS.md`](AGENTS.md) y [`docs/01-arquitectura.md`](docs/01-arquitectura.md) antes de ejecutarlas.

## Estructura

- `src/domain/`: reglas y conceptos de negocio.
- `src/application/`: casos de uso y puertos.
- `src/infrastructure/`: adaptadores, persistencia y servicios externos.
- `src/app/` y `src/components/`: rutas y componentes de la interfaz.
- `supabase/`: configuración local, migraciones, pruebas SQL y seed.
- `tests/`: pruebas unitarias, integración y arquitectura.
- `docs/`: diseño, decisiones, planes y manual.

## Problemas frecuentes

- **Docker o Supabase no responde:** verificá que Docker Desktop esté encendido y ejecutá `npm run db:start`.
- **Error de conexión de `rrhh_app`:** comprobá `DATABASE_URL`, LOGIN y contraseña del rol; después de un reset puede ser necesario habilitar LOGIN.
- **El usuario no ve una opción:** revisá empresa activa, perfil, permiso y alcance; el menú cambia según el usuario.
- **No llega un correo local:** verificá la configuración SMTP y Mailpit; para invitaciones y recuperación revisá también las plantillas y URL de la aplicación.

## Documentación y contribución

El [índice de documentación](docs/README.md) reúne arquitectura, dominio, interfaz, decisiones y planes; el [glosario](GLOSSARY.md) define los términos del negocio. El flujo habitual usa tickets, ramas y pruebas según [`AGENTS.md`](AGENTS.md). Para despliegue y configuración de servicios, consultá [`docs/01-arquitectura.md`](docs/01-arquitectura.md) y evitá usar el seed de demostración.
