BEGIN;
SELECT plan(4);
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT d.dni, 'Prueba', 'T4.2 saldos', '2020-01-01', f.id
FROM (SELECT id FROM public.formas_pago ORDER BY id LIMIT 1) f
CROSS JOIN (VALUES ('00000006'), ('00000007')) d(dni);

SELECT lives_ok(
  $$ INSERT INTO public.vacaciones_saldos (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
     SELECT id, 2025, 21, 5, 365 FROM public.empleados WHERE dni = '00000006' $$,
  'UC-23: se guarda un saldo para el empleado y período'
);
SELECT throws_ok(
  $$ INSERT INTO public.vacaciones_saldos (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
     SELECT id, 2025, 14, 5, 365 FROM public.empleados WHERE dni = '00000006' $$,
  '23505', NULL, 'UC-23: PostgreSQL rechaza duplicar el mismo empleado y período'
);
SELECT lives_ok(
  $$ INSERT INTO public.vacaciones_saldos (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
     SELECT id, CASE dni WHEN '00000006' THEN 2024 ELSE 2025 END, 14, 4, 366
     FROM public.empleados WHERE dni IN ('00000006', '00000007') $$,
  'UC-23: se admite otro período del mismo empleado y el mismo período de otro empleado'
);
SELECT is((SELECT s.dias_corresponden FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
  WHERE e.dni = '00000006' AND s.anio_periodo = 2025), 21::smallint, 'UC-23: el saldo original se conserva');
SELECT * FROM finish();
ROLLBACK;
