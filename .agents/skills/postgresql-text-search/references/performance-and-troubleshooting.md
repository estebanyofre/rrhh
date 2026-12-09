# Rendimiento y diagnóstico

## Confirmar extensiones

```sql
SELECT extname, extversion
FROM pg_extension
WHERE extname IN ('unaccent', 'pg_trgm');
```

## Verificar índices

```sql
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'clientes';
```

## Verificar el plan

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT *
FROM clientes
WHERE normalize_text(nombre) LIKE '%' || normalize_text('cordoba') || '%';
```

## Si aparece Seq Scan

No asumir automáticamente que el índice está roto. Revisar:

1. Cantidad de filas y selectividad del filtro.
2. Que el índice esté creado sobre exactamente `normalize_text(columna)`.
3. Que la consulta use la misma expresión.
4. Que haya al menos tres caracteres consecutivos aprovechables para generar trigramas.
5. Estadísticas actualizadas (`ANALYZE clientes;`).
6. Que el costo estimado de usar el índice no sea mayor que recorrer la tabla.

En tablas pequeñas, `Seq Scan` puede ser el plan óptimo.

## Búsquedas de uno o dos caracteres

`pg_trgm` no suele poder extraer trigramas útiles de patrones muy cortos. En esos casos puede hacer falta un recorrido secuencial. Definir en la aplicación una longitud mínima de búsqueda si la experiencia funcional lo permite.

## Mantenimiento

- Los índices GIN consumen espacio y agregan costo a `INSERT`, `UPDATE` y `DELETE`.
- Medir antes y después con datos representativos.
- Si cambian las reglas del diccionario `unaccent`, reconstruir los índices dependientes de `normalize_text`.
- En producción, aplicar índices mediante migraciones controladas. Evaluar `CREATE INDEX CONCURRENTLY` para reducir bloqueos en tablas grandes; no puede ejecutarse dentro de un bloque de transacción.
- Si una migración usa `CREATE INDEX CONCURRENTLY`, revisar las restricciones del framework de migraciones y su modo transaccional.
