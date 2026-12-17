# RRHH

Sistema interno de recursos humanos para gestionar personal de varias empresas. Cada usuario trabaja con una empresa activa y ve únicamente las opciones y los datos que permiten su perfil y alcance.

**¿Usás la aplicación?** Empezá por el [manual de usuario](docs/manual/README.md).

**¿Desarrollás o administrás la instalación?** Seguí leyendo.

## Sitio publicado

La aplicación está publicada en producción en **[https://rrhh-i46l.vercel.app](https://rrhh-i46l.vercel.app)** (Vercel, proyecto `rrhh-i46l`): cada merge a `main` genera un deploy nuevo. Se ingresa con el usuario y la contraseña que asigna Recursos Humanos; las cuentas de demostración locales no existen en producción. El mismo dominio expone el recurso MCP del proyecto en `/mcp` (solo servidor; ver `MCP_PUBLIC_URL` en `.env.example`).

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

- Node.js 24 o superior y npm 11 (declarados en `engines`/`devEngines` de [`package.json`](package.json)).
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
| `DATABASE_URL_OWNER` | Conexión de dueño para tareas administrativas, migraciones y seed. Nunca la usa la aplicación en funcionamiento. |
| `APP_URL` | URL base de la aplicación; se usa para construir el enlace de invitación. |
| `MCP_PUBLIC_URL` | URL pública del recurso MCP (`…/mcp`); vacía lo deja deshabilitado. |
| `APP_TIMEZONE` | Zona horaria de negocio. |
| `SMTP_*` | Correo saliente; para pruebas locales se puede usar Mailpit. |
| `LOG_*` | Destino y nivel de los logs de servidor. |

### Doble factor en producción (TK-56)

En local, `supabase/config.jsonc` ya enciende el enrolamiento y la verificación de la app autenticadora (`auth.mfa.totp`). En el proyecto alojado de Supabase hay que activarlo también a mano, una vez: en el panel del proyecto, **Authentication → Multi-Factor Authentication**, habilitá el factor de la app autenticadora (enrolamiento y verificación). Sin eso, la pantalla de Seguridad no puede activar el doble factor; el resto del sistema sigue entrando solo con la contraseña.

## Compilación

El build necesita las variables del apartado anterior ya cargadas (`.env.local`): las variables `NEXT_PUBLIC_*` se incrustan en la compilación, así que cambiar la URL o la clave pública de Supabase exige recompilar.

| Comando | Qué hace |
|---|---|
| `npm run lint` | ESLint sobre todo el repositorio. |
| `npm run typecheck` | Genera los tipos de rutas (`next typegen`) y corre el chequeo de TypeScript (`tsc --noEmit`). |
| `npm run test` | Pruebas unitarias y de componentes con Vitest, en dos proyectos: `node` (dominio, aplicación, infraestructura y arquitectura) y `ui` (componentes y páginas con jsdom). |
| `npm run check` | `lint` + `typecheck` + `test`, en ese orden. Es la verificación mínima antes de commitear cualquier cambio. |
| `npm run check:turbo` | Las mismas tres tareas orquestadas con Turbo. |
| `npm run build` | Compilación de producción (`next build`). |
| `npm run start` | Servidor de producción local: sirve la build generada por `npm run build`. |

## Pruebas

Cada nivel prueba una sola clase de cosas (detalle en [`docs/01-arquitectura.md`](docs/01-arquitectura.md), sección 19):

| Nivel | Qué prueba | Comando |
|---|---|---|
| Unitario de dominio | Reglas de negocio `RN-*`, sin base de datos. | `npm run test` |
| Unitario de aplicación | Casos de uso `UC-*` con repositorios en memoria. | `npm run test` |
| De componentes | Formularios y tablas (Vitest + Testing Library). | `npm run test` |
| De arquitectura | `src/domain` y `src/application` sin imports de framework. | `npm run test` |
| De integración | Repositorios, restricciones y RLS contra Supabase local, con el rol `rrhh_app` (nunca como superusuario: ahí las políticas no se evalúan). | `npm run test:integration` |
| SQL (pgTAP) | Políticas, funciones y restricciones en PostgreSQL. | `npm run db:test` |
| E2E | Recorridos críticos de punta a punta con Playwright sobre la app local. | Playwright directo; no hay script npm dedicado. |

Prerrequisitos:

- Las pruebas unitarias, de componentes y de arquitectura solo necesitan `npm install`.
- `npm run db:test` necesita Supabase local en marcha (`npm run db:start`); ejecuta `supabase test db` (pgTAP en `supabase/tests/`).
- `npm run test:integration` necesita una instancia local de pruebas separada, con las migraciones aplicadas, y estas cinco variables: `DATABASE_URL_TEST`, `DATABASE_URL_TEST_RRHH`, `SUPABASE_TEST_URL`, `SUPABASE_TEST_KEY` y `SUPABASE_TEST_ADMIN_KEY`. La segunda conexión usa el rol `rrhh_app`, que debe tener LOGIN habilitado temporalmente. No imprimas esas credenciales.
- Una prueba puntual: `npm run test -- <ruta>`; en modo interactivo: `npm run test:watch`.

El CI de GitHub Actions (`.github/workflows/ci.yml`) corre en cada push, en este orden: lint y tipos, pruebas unitarias y de componentes, Supabase local con migraciones y pruebas de integración, y build. El workflow `supabase-keepalive` hace además un ping diario para que Supabase no pause el proyecto alojado por inactividad (ADR 0021).

## Producción

La aplicación se publica en Vercel desde la rama `main`: cada merge a `main` compila y despliega en [https://rrhh-i46l.vercel.app](https://rrhh-i46l.vercel.app). Las ramas de trabajo **no** generan deploy de preview automático (ADR 0020: el plan gratuito Hobby se pausó por exceso de tiempo de compilación); la validación de cada rama corre en GitHub Actions. Si hace falta una URL de prueba puntual, se genera a mano con `vercel deploy` desde la rama, contra el Supabase de staging — nunca contra el de producción.

**Orden de un cambio que toca la base:** primero la migración, después la aplicación. Las migraciones se aplican en el proyecto alojado como dueño (`supabase db push` con `DATABASE_URL_OWNER`) y son compatibles hacia atrás (primero se agrega, después se usa, más tarde se borra); recién entonces se mergea el código. Si el código llega antes que la migración, la aplicación responde errores de servidor (por ejemplo, `column … does not exist`) hasta aplicar el `db push`.

**Variables en Vercel:** el mismo conjunto que en local (ver «Variables principales»), con `APP_URL=https://rrhh-i46l.vercel.app` y `MCP_PUBLIC_URL=https://rrhh-i46l.vercel.app/mcp`. Reglas que no se negocian: ninguna variable `NEXT_PUBLIC_*` lleva una clave secreta; `DATABASE_URL` conecta por el pooler en modo transacción con el rol `rrhh_app`; `DATABASE_URL_OWNER` es solo para migraciones y seed, nunca para el funcionamiento de la app. La tabla completa está en [`docs/01-arquitectura.md`](docs/01-arquitectura.md), sección 21.

**Primer administrador:** después de aplicar las migraciones, `npm run db:superadmin:crear` crea la única cuenta de plataforma (sin membresía en ninguna empresa), con `DATABASE_URL_OWNER`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`, `SUPERADMIN_NOMBRES` y `SUPERADMIN_APELLIDO` del mismo proyecto. Es idempotente: si el correo ya es super admin no cambia nada, y si ya hay otro super admin no crea cambios. Nunca se aplica `supabase/seed.sql` en producción.

**Límites del plan gratuito:** Vercel omite el build de `main` cuando el commit solo toca `docs/`, `supabase/`, `.github/` o archivos `*.md` (`ignoreCommand` en [`vercel.json`](vercel.json)). Consecuencia a tener en cuenta: un error propio de la configuración de Vercel (una variable faltante, por ejemplo) se detecta recién en el deploy de `main`; los errores de compilación quedan cubiertos por el job `build` del CI.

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

El detalle de prerrequisitos de cada prueba está en «Pruebas». Consultá [`AGENTS.md`](AGENTS.md) y [`docs/01-arquitectura.md`](docs/01-arquitectura.md) antes de ejecutarlas.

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
- **La aplicación publicada responde errores tras un deploy:** lo más probable es una migración no aplicada o aplicada en otro orden; aplicá `supabase db push` en el proyecto alojado y revisá que las variables de Vercel coincidan con las de local.
- **Vercel no compiló un cambio:** solo compila `main`, y omite el build si el commit solo toca `docs/`, `supabase/`, `.github/` o `*.md` (`ignoreCommand` en `vercel.json`).

## Documentación y contribución

El [índice de documentación](docs/README.md) reúne arquitectura, dominio, interfaz, decisiones y planes; el [glosario](GLOSSARY.md) define los términos del negocio. El flujo habitual usa tickets, ramas y pruebas según [`AGENTS.md`](AGENTS.md). Para despliegue y configuración de servicios, consultá [`docs/01-arquitectura.md`](docs/01-arquitectura.md) y evitá usar el seed de demostración.

## Licencia

Este proyecto se distribuye bajo la licencia [MIT](LICENSE) © 2026 Esteban Yofre: se puede usar, copiar, modificar y distribuir —también con fines comerciales—, incluyendo en todas las copias o partes sustanciales el aviso de copyright y el texto de la licencia. El software se entrega «tal cual», sin garantías de ningún tipo.
