# ADR 0015: Multiempresa con membresías, empresa activa y super admin acotado a plataforma

Estado: aceptado (TK-39)

## Contexto

El sistema se diseñó para una sola empresa (`RN-ORG-08`): `usuarios.perfil_id` daba un único perfil global, `empleados` no tenía `empresa_id` y no existía selector de empresa. Para vender/operar el sistema a varias organizaciones hace falta que una misma persona pueda trabajar en más de una empresa con roles distintos, sin mezclar datos, y que quien opera la plataforma no tenga acceso a los datos de negocio de ninguna empresa.

## Decisión

1. **Identidad global, autorización por membresía.** `usuarios` es solo identidad (cuenta de Auth, correo único global, activo global). La autorización vive en una nueva tabla `empresa_usuarios` (membresía): una fila por (empresa, usuario) con `perfil_id`, `activo`, `estado` (`PENDIENTE`/`ACTIVA`/`RECHAZADA`) y `ultimo_acceso_en`. El alcance de unidades cuelga de la membresía. Se elimina `usuarios.perfil_id`.
2. **Super admin de plataforma, sin datos de empresa.** `usuarios.es_super_admin` marca la cuenta de plataforma. Solo la crea el script de arranque. Por base, un super admin no puede tener membresías; sus únicos permisos son de plataforma (crear empresas e invitar al primer ADMIN, suspender/reactivar, ver estadísticas agregadas por empresa). No puede leer ni cargar legajos, sueldos ni ningún dato de negocio: no tiene empresa activa y la RLS no le abre ninguna tabla de empresa.
3. **Muchas empresas.** `empresas.activa` permite suspender una empresa sin borrarla. `RN-ORG-08` queda reemplazada: solo el super admin da de alta empresas (`private.registrar_empresa_de_plataforma`), que nacen con los catálogos iniciales por trigger y las completa el ADMIN de la empresa (UC-40).
4. **Empresa activa por sesión.** El servidor fija `app.usuario_id` y `app.empresa_id` en cada transacción. La empresa activa viaja en una cookie httpOnly de sesión, fijada solo tras verificar la membresía; cada petición la revalida contra la base (membresía activa y empresa no suspendida). Con una membresía se entra directo; con varias, una página intermedia de elección; ninguna, pantalla sin acceso. Una sola empresa activa por sesión: nunca se ven dos empresas a la vez. Se descartó la empresa en la URL (obligaba a reescribir todas las rutas).
5. **Invitar a quien ya existe.** Si el correo ya tiene usuario global, no se lo recrea en Auth: se crea una membresía `PENDIENTE` con el perfil y alcance elegidos y el usuario la acepta o rechaza en la página de elección. El primer ADMIN de una empresa sigue el mismo mecanismo si ya existe; si es nuevo, nace por la invitación de Auth de siempre.
6. **Legajos por empresa.** `empleados.empresa_id` es obligatorio y las unicidades (legajo, DNI, CUIT/CUIL y vínculo con usuario) se acotan por empresa. La misma persona puede tener un legajo por empresa, sin compartir datos. La unidad, la categoría y la forma de pago de un legajo deben ser de su empresa.
7. **Aislamiento en dos capas.** Los casos de uso exigen permiso dentro de la empresa activa y la base repite la barrera: `private.contexto_usuario()` resuelve perfil/permisos/unidades desde la membresía de la empresa activa, y toda política o función `private.*` exige que el recurso pertenezca a esa empresa. Las vistas de indicadores conservan `security_invoker`.

## Consecuencias

- `RN-AUT-01` pasa a ser «correo único global; perfil y alcance por membresía» y `RN-ORG-08` queda reemplazada (ver `02-diseno-entidades.md`).
- Todo acceso a datos de empresa exige empresa activa (`AUT-SIN-EMPRESA`); el super admin solo opera por las funciones de plataforma.
- La baja de `perfil_id` y el cambio de unicidades globales a acotadas por empresa es una migración de una sola vía: se requiere respaldo (PITR) antes de aplicarla en el proyecto remoto.
- El barrido de funciones `private.*` existentes debe ganar el predicado de empresa en cada recurso que tocan; los tests de integración cruzados entre empresas son la red de seguridad.
