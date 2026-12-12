---
status: accepted
---

# Doble factor con app autenticadora y control en el servidor

## Contexto

El acceso dependía solo de correo y contraseña, y el sistema guarda sueldos y legajos: una contraseña filtrada alcanzaba para hacerse pasar por el usuario (TK-56). El ticket #56 ya fijó las decisiones de negocio: el doble factor es **opcional**, el factor es la **app autenticadora** (Google Authenticator, Microsoft Authenticator, Authy, 1Password, etc.) con **códigos de respaldo**, hay **dispositivo recordado por 30 días**, y pueden restablecerlo el administrador de la empresa del usuario y el super admin.

## Decisión

- El factor es el **TOTP nativo de Supabase Auth** (`auth.mfa.*`): Supabase hace el enrolamiento (QR y secreto), el desafío y la verificación, y el factor verificado queda en `auth.mfa_factors`. No se duplica ese estado en tablas propias.
- La aplicación se conecta con `rrhh_app` mediante Drizzle (ADR 0002 y ADR 0005), así que **RLS no puede leer el claim `aal` del JWT**. Por eso el control de «sesión verificada» se hace **en el servidor**: `getClaims()` aporta `aal` y `session_id`, y las tablas `private.codigos_respaldo`, `private.dispositivos_confiables` y `private.sesiones_2fa` se acceden solo por funciones `security definer`, sin `SELECT` directo de `rrhh_app`.
- Una sesión está **verificada** si el usuario no tiene doble factor activo, si `aal === "aal2"`, o si su `session_id` figura en `private.sesiones_2fa` (registrado por un dispositivo recordado válido o por un código de respaldo de un solo uso). En caso contrario está **pendiente** y los casos de uso la rechazan antes de leer o escribir datos.
- Los códigos de respaldo (10) y el token del dispositivo recordado (cookie `httpOnly` de 30 días) se guardan **solo como hash SHA-256**.
- Desactivar el doble factor exige una sesión verificada. Desactivarlo o restablecerlo revoca códigos, dispositivos recordados y sesiones verificadas. Cambiar la contraseña por recuperación revoca dispositivos y sesiones verificadas, pero conserva los códigos de respaldo (son el secreto que la persona guarda fuera del sistema, y el factor sigue activo tras recuperar la clave).
- La recuperación de la contraseña de quien tiene el factor activo no puede fijar la clave con la sesión del enlace: el proveedor exige el nivel alto para eso. El paso final cambia la clave con la API de administración, solo en el servidor y solo tras consumir el enlace de un solo uso sobre la identidad ya verificada; verificado en la integración local (`insufficient_aal`).
- El bloqueo de la sesión pendiente vive en los layouts y en los casos de uso. El `proxy.ts` solo renueva la sesión: sin acceso a la base no puede saber si el usuario tiene factor, si recordó el dispositivo o si la sesión ya quedó registrada, y redirigir por el solo `aal` bloquearía a quien no tiene doble factor.

## Opciones consideradas

- **Código por email como segundo factor.** Supabase no lo acepta como segundo factor y habría que construirlo a mano; además es más débil, porque quien entra al correo tiene los dos factores. Queda para más adelante.
- **SMS o WhatsApp.** El factor teléfono de Supabase es un add-on pago (del orden de USD 75/mes por proyecto) y además se paga cada mensaje. Descartado por costo.
- **Control dentro de RLS leyendo `aal`.** La conexión de la aplicación no lleva el JWT (ver `docs/03-der.md`, sección 11.1), así que las políticas no pueden leer el claim. El resumen de la sesión se calcula en el servidor, junto al contexto de usuario que ya se carga en cada petición.
- **Doble factor obligatorio.** Descartado por decisión del ticket: cada usuario decide si lo activa (queda fuera de alcance «obligatorio por empresa o perfil»).

## Consecuencias

- RN-AUT-17 a RN-AUT-22 y UC-65 a UC-72 en `docs/02-diseno-entidades.md` y `docs/04-uml.md`; las tablas nuevas en `docs/03-der.md` y las pantallas en `docs/05-diseno-de-interfaz.md`.
- La configuración `auth.mfa.totp` de `supabase/config.jsonc` queda habilitada en local; en producción hay que activarla en el dashboard de Supabase (Auth → MFA), como quedó anotado en el README.
- `unenroll` de Supabase exige nivel `aal2`; cuando la sesión está verificada por dispositivo recordado o por código de respaldo (sigue en `aal1`), el adaptador completa la baja del factor con la API de administración, porque la regla del negocio exige sesión verificada, no un medio concreto (RN-AUT-20).
- Sin cambios en el alcance: código por email, SMS/WhatsApp, llaves de seguridad y obligatoriedad quedan fuera de este ticket.
