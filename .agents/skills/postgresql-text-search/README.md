# PostgreSQL Text Search Skill

Skill compatible con el formato de skills de **OpenCode** y **Claude Code**.

## Qué resuelve

Búsquedas parciales en PostgreSQL, por ejemplo:

- `CORDOBA` encuentra `Córdoba`.
- `córdo` encuentra `CORDOBA`.
- `JUAN` encuentra `Juan Carlos`.
- La coincidencia puede aparecer en cualquier posición del campo.

La estrategia de referencia utiliza `unaccent`, `lower`, `pg_trgm` e índices GIN sobre expresiones normalizadas.

## Estructura

```text
postgresql-text-search/
├── SKILL.md
├── README.md
├── references/
│   ├── sql-recipes.md
│   └── performance-and-troubleshooting.md
└── examples/
    └── clientes-search.sql
```

## Instalación

### OpenCode

Copiar la carpeta dentro de:

```text
.opencode/skill/postgresql-text-search/
```

También puede instalarse en el directorio global de skills de OpenCode según la configuración de la versión utilizada.

### Claude Code

Copiar la carpeta dentro de:

```text
.claude/skills/postgresql-text-search/
```

La skill se activa cuando la tarea coincide con su descripción o cuando se invoca explícitamente.

## Uso sugerido

- “Implementá búsquedas parciales ignorando mayúsculas y acentos en PostgreSQL”.
- “Optimizá este filtro ILIKE con pg_trgm”.
- “Revisá si este índice GIN puede acelerar mi consulta”.
- “Prepará una migración reversible para habilitar búsqueda accent-insensitive”.

## Importante

La función de normalización del ejemplo se declara `IMMUTABLE` para permitir el índice de expresión. Esto presupone que las reglas del diccionario `unaccent` se mantienen estables. Si cambian, reconstruir los índices dependientes.
