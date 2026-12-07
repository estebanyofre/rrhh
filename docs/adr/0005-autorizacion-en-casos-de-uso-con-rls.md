---
status: proposed
---

# Autorización en los casos de uso, con RLS como segunda barrera

El perfil y el alcance de un usuario viven en tablas y se verifican en cada caso de uso; el token de sesión solo prueba la identidad. Además, cada transacción fija el usuario con `set_config('app.usuario_id', …, true)` y las políticas RLS filtran filas por perfil y por unidad de negocio. Son dos capas porque este sistema guarda sueldos: un error en un caso de uso los expone, y RLS sigue filtrando aunque ese caso de uso tenga un error.

## Considered options

- **Solo autorización en la aplicación.** Descartado como única capa: un `where` olvidado expone toda una tabla.
- **Solo RLS, con la Data API desde el navegador.** Descartado por la decisión 0002. Además RLS no da mensajes útiles ni alcanza para reglas como "RRHH solo asigna ciertos perfiles".
- **El perfil en el token.** Descartado: el skill de Supabase advierte que los metadatos del token los puede editar el propio usuario, y además un cambio de perfil no se aplicaría hasta que se refresque el token.

## Consequences

- La aplicación se conecta con un rol propio que no es dueño de las tablas; conectada como dueño o superusuario, RLS no se evalúa.
- Las funciones de apoyo de RLS viven en el esquema `private`, son `security definer` y no son ejecutables por los roles públicos.
- Alcance y permiso se verifican por separado: el perfil `EMPLEADO` también tiene `personal:leer`. Las pruebas de integración de RLS corren con el rol de la aplicación y cubren, como mínimo, un caso por perfil y por tabla.
- Las vistas de indicadores llevan `security_invoker = true`; sin eso ignoran RLS.
