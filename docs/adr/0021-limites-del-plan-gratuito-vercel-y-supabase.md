# ADR 0021: Cuidar los límites del plan gratuito de Vercel y Supabase

- Estado: aceptado (TK-65, issue #65)
- Fecha: 2026-12-12

## Contexto

Tras la pausa de Vercel por tiempo de compilación (ADR 0020) quedan dos riesgos para seguir en los planes gratuitos:

- Cada merge a `main` compila en Vercel aunque el cambio no toque la aplicación (documentación, migraciones, workflows).
- Los proyectos gratuitos de Supabase se pausan tras aproximadamente una semana sin actividad. El sistema se usa a ratos, así que un período tranquilo cortaría el servicio. La base ocupa hoy 16 MB, lejos del límite de almacenamiento.

## Decisión

- `vercel.json` define `ignoreCommand`: `git diff --quiet HEAD^ HEAD -- . ':(exclude)docs' ':(exclude)supabase' ':(exclude).github' ':(exclude)*.md'`. Si el commit solo toca esas rutas, el comando sale con 0 y Vercel omite el build; si toca cualquier otra cosa (incluido `vercel.json`), sale con 1 y compila. En un merge, `HEAD^` es `main` antes del merge, así que se compara el PR completo. Medido sobre los 55 commits de `main` de los últimos 30 días, se habrían omitido 9.
- El workflow `.github/workflows/supabase-keepalive.yml` corre una vez por día (y a mano con `workflow_dispatch`) y hace dos pedidos con la clave publicable: `GET /auth/v1/health` (debe dar 200) y `GET /rest/v1/usuarios?select=id&limit=1` (cualquier respuesta menor a 500). El segundo llega a Postgres con el rol anónimo, que no tiene permisos sobre las tablas: la respuesta esperada es `401` con código `42501`, sin leer datos.
- La URL del proyecto y la clave publicable se guardan como secrets del repositorio (`SUPABASE_PING_URL`, `SUPABASE_PING_KEY`). La clave publicable es pública por diseño; se usa un secret para no dejar la URL del proyecto en el código.
- Si el ping falla, el job falla y GitHub avisa por correo: sirve también como alerta de proyecto pausado o caído.

## Alternativas descartadas

- **Pasar a planes de pago**: levanta los límites, pero agrega un costo mensual que hoy no hace falta.
- **Ping con la clave secreta o con `service_role`**: daría 200 sobre las tablas, pero expone una credencial con acceso total a un workflow de GitHub. Con la clave publicable alcanza.
- **Solo `/auth/v1/health`**: no toca la base; no se puede garantizar que cuente como actividad. Se mantiene junto con la consulta por PostgREST.
- **Purga de `logs_aplicacion` con `pg_cron`**: la tabla tiene 0 filas y solo crece con `LOG_DESTINO=base`. Se hace si se activa ese destino.

## Consecuencias

- Menos builds de producción en Vercel, aunque el ahorro es moderado (alrededor del 16 % medido); juntar varios tickets en un merge reduce más.
- Un cambio solo de `docs/`, `supabase/` o `.github/` no se publica. Las migraciones se aplican aparte con `supabase db push`, así que no necesitan un build de la aplicación.
- Si Supabase cambia la regla de pausa por inactividad, hay que revisar este ping.
- GitHub desactiva los workflows programados de un repositorio sin actividad durante 60 días; no es un riesgo mientras el proyecto siga en desarrollo.
