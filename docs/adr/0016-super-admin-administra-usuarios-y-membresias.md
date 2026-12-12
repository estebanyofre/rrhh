# ADR 0016: El super admin administra usuarios y membresías de todas las empresas, sin datos de negocio

Estado: aceptado (TK-43)

## Contexto

El ADR 0015 definió al super admin como cuenta de plataforma sin membresías ni empresa activa, con permisos acotados a crear empresas, invitar al primer administrador, suspenderlas y ver estadísticas agregadas (`RN-AUT-11`). En la práctica, eso deja sin operador a dos tareas de identidad y acceso: ver y corregir los usuarios y membresías de cualquier empresa, y generar un enlace de recuperación de contraseña para una persona que no recuerda la suya y cuyo ADMIN o RRHH no está disponible. Solo quien perteneciera a cada empresa podía ayudarla (UC-60).

## Decisión

1. **El rol de plataforma se amplía a identidad y acceso, no a datos de negocio.** El super admin puede listar los usuarios y membresías de todas las empresas y, por membresía, activar o desactivar, cambiar perfil y unidades de negocio, cancelar una invitación pendiente y generar un enlace de recuperación de contraseña para compartirlo con la persona. Sigue sin membresías, sin empresa activa y sin acceso a legajos, sueldos ni ningún dato de negocio de ninguna empresa.
2. **La identidad es global; la acción es por membresía.** Editar nombre y apellido toca la identidad global del usuario (el correo no se modifica). Activar/desactivar, cambiar perfil y unidades y cancelar invitaciones tocan la membresía de una empresa puntual: la misma persona puede quedar activa en una empresa e inactiva en otra, con perfiles distintos.
3. **El enlace de recuperación lo genera el super admin como generador más** (UC-64), además del ADMIN o RRHH de la empresa (UC-60). La contraseña sigue siendo única por usuario en todo el sistema (`RN-AUT-15`): el enlace la cambia globalmente, pero no activa membresías ni acepta invitaciones pendientes. El correo del objetivo lo resuelve siempre la base desde su id, nunca desde el formulario, y el enlace se muestra una sola vez a quien lo generó.
4. **Un super admin nunca opera sobre otra cuenta de super admin.** Las funciones de plataforma rechazan objetivos que sean super admin (no tienen membresías, así que tampoco aparecen en el listado), y el correo de recuperación devuelve `NULL` para ellos.
5. **Doble barrera.** Los casos de uso exigen plataforma (`exigirPlataforma`) antes de leer o escribir, y cada función `private.*` nueva vuelve a exigir `private.es_super_admin()`, se ejecuta solo con el rol `rrhh_app` y nunca depende de la empresa activa.

## Consecuencias

- `RN-AUT-11` se reescribe: el super admin administra usuarios y membresías de todas las empresas, sin abrirle datos de negocio. `RN-AUT-15` se amplía para incluir al super admin como tercer generador de enlaces. La regla de que el super admin no tiene membresías ni empresa activa no cambia.
- Aparecen UC-61 a UC-64 y la pantalla `/plataforma/usuarios`, solo para el super admin, con filtro por empresa además de texto, perfil y estado.
- Las estadísticas de plataforma (UC-57) siguen sin personas: el listado de usuarios es una pantalla distinta y expresa.
- El super admin sigue sin empresa activa: todo permiso de empresa le sigue negado (`AUT-SIN-EMPRESA`), y la RLS no le abre ninguna tabla de empresa.
