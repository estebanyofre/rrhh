import { esContextoUsuario, resumirActor } from "@/application/shared/Logger";

const REDACTADO = "[REDACTADO]";
const MAX_TEXTO = 200;
const MAX_ELEMENTOS = 20;
const MAX_CAMPOS = 40;
const MAX_PROFUNDIDAD = 5;
const MAX_TOTAL = 7000;

const CLAVES_SENSIBLES = [
  "password",
  "contrasena",
  "contrasenia",
  "token",
  "secret",
  "authorization",
  "autorizacion",
  "cookie",
  "cuit",
  "cuil",
  "dni",
  "email",
  "cbu",
  "alias",
  "motivoconfidencial",
];

interface Presupuesto {
  restante: number;
}

function normalizarClave(clave: string): string {
  return clave.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function esSensible(clave: string): boolean {
  const normalizada = normalizarClave(clave);
  return CLAVES_SENSIBLES.some((sensible) => normalizada.includes(sensible));
}

function truncar(texto: string, presupuesto: Presupuesto): string {
  presupuesto.restante -= texto.length;
  if (presupuesto.restante < 0) return "[truncado por tamaño]";
  if (texto.length <= MAX_TEXTO) return texto;
  return `${texto.slice(0, MAX_TEXTO)}…[${texto.length} caracteres]`;
}

function esArchivo(valor: object): valor is Blob {
  return typeof Blob !== "undefined" && valor instanceof Blob;
}

function redactarValor(
  valor: unknown,
  profundidad: number,
  ancestros: Set<object>,
  presupuesto: Presupuesto,
): unknown {
  if (valor === null || valor === undefined) return valor;
  if (typeof valor === "string") return truncar(valor, presupuesto);
  if (typeof valor === "number" || typeof valor === "boolean") {
    return Number.isFinite(valor as number) || typeof valor === "boolean" ? valor : `[${valor}]`;
  }
  if (typeof valor === "bigint") return truncar(valor.toString(), presupuesto);
  if (typeof valor === "function") return "[función]";
  if (typeof valor === "symbol") return "[símbolo]";

  if (valor instanceof Date) {
    return Number.isNaN(valor.getTime()) ? "[fecha inválida]" : valor.toISOString();
  }
  if (esArchivo(valor)) {
    return { tipo: valor.type || "desconocido", tamano: valor.size };
  }
  if (presupuesto.restante <= 0) return "[truncado por tamaño]";
  if (ancestros.has(valor)) return "[circular]";
  if (profundidad > MAX_PROFUNDIDAD) return "[profundidad maxima]";

  if (typeof FormData !== "undefined" && valor instanceof FormData) {
    const salida: Record<string, unknown> = {};
    try {
      for (const [clave, contenido] of valor.entries()) {
        salida[clave] = esSensible(clave)
          ? REDACTADO
          : redactarValor(contenido, profundidad + 1, ancestros, presupuesto);
      }
    } catch {
      return "[formulario no legible]";
    }
    return salida;
  }

  if (esContextoUsuario(valor)) {
    return redactarValor(resumirActor(valor), profundidad + 1, ancestros, presupuesto);
  }

  ancestros.add(valor);
  try {
    if (Array.isArray(valor)) {
      const visible = valor.slice(0, MAX_ELEMENTOS);
      const salida = visible.map((elemento) => redactarValor(elemento, profundidad + 1, ancestros, presupuesto));
      if (valor.length > MAX_ELEMENTOS) salida.push(`[+${valor.length - MAX_ELEMENTOS} elementos]`);
      return salida;
    }
    if (valor instanceof Set) {
      const elementos = [...valor];
      const salida = elementos
        .slice(0, MAX_ELEMENTOS)
        .map((elemento) => redactarValor(elemento, profundidad + 1, ancestros, presupuesto));
      if (elementos.length > MAX_ELEMENTOS) salida.push(`[+${elementos.length - MAX_ELEMENTOS} elementos]`);
      return salida;
    }
    if (valor instanceof Map) {
      const salida: Record<string, unknown> = {};
      let i = 0;
      for (const [clave, contenido] of valor.entries()) {
        if (i++ >= MAX_ELEMENTOS) break;
        const nombre = String(clave);
        salida[nombre] = esSensible(nombre)
          ? REDACTADO
          : redactarValor(contenido, profundidad + 1, ancestros, presupuesto);
      }
      return salida;
    }

    let entradas: Array<[string, unknown]>;
    try {
      entradas = Object.entries(valor as Record<string, unknown>);
    } catch {
      return "[objeto no legible]";
    }
    const salida: Record<string, unknown> = {};
    for (const [clave, contenido] of entradas.slice(0, MAX_CAMPOS)) {
      presupuesto.restante -= clave.length + 10;
      salida[clave] = esSensible(clave)
        ? REDACTADO
        : redactarValor(contenido, profundidad + 1, ancestros, presupuesto);
    }
    if (entradas.length > MAX_CAMPOS) salida._truncado = `[+${entradas.length - MAX_CAMPOS} campos]`;
    return salida;
  } finally {
    ancestros.delete(valor);
  }
}

/**
 * Deja una entrada lista para guardar en un log: redacta por clave los datos
 * sensibles, reemplaza archivos por su metadata y acota texto, elementos,
 * profundidad y tamaño total (TK-32, LOG-03).
 */
export function redactarEntrada(valor: unknown): unknown {
  return redactarValor(valor, 0, new Set(), { restante: MAX_TOTAL });
}
