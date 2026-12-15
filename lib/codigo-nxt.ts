// Código público de pedido NXT-XXXX-XXXX.
// Es el mismo formato que ya genera el configurador en producción
// (public/app.js, getOrderNumber): 8 caracteres aleatorios de un alfabeto
// sin 0/O ni 1/I/L para no confundir al dictarlo. No es secuencial, así que
// nadie puede adivinar el pedido de otra persona.

export const ALFABETO_NXT = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const REGEX_NXT = /NXT-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}/i;

export function generarCodigoNXT(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const code = Array.from(bytes, (b) => ALFABETO_NXT[b % ALFABETO_NXT.length]).join("");
  return `NXT-${code.slice(0, 4)}-${code.slice(4)}`;
}

/**
 * Normaliza lo que pegue el trabajador o escriba el cliente:
 * acepta minúsculas, sin guiones ("nxt7k3p9q2m") o con espacios.
 * Devuelve el código en formato NXT-XXXX-XXXX o null si no es válido.
 */
export function normalizarCodigoNXT(texto: string): string | null {
  if (!texto) return null;
  const limpio = texto.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = limpio.match(/^NXT([ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8})$/);
  if (!m) return null;
  return `NXT-${m[1].slice(0, 4)}-${m[1].slice(4)}`;
}

export function esCodigoNXTValido(texto: string): boolean {
  return normalizarCodigoNXT(texto) !== null;
}

/** Busca un código NXT dentro de un texto libre (mensaje, nombre de archivo…). */
export function extraerCodigoNXT(texto: string): string | null {
  if (!texto) return null;
  const directo = texto.toUpperCase().match(REGEX_NXT);
  if (directo) return directo[0].toUpperCase();
  // Sin guiones: NXT + 8 caracteres del alfabeto.
  const sinGuiones = texto.toUpperCase().match(/NXT[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}/);
  if (sinGuiones) return normalizarCodigoNXT(sinGuiones[0]);
  return null;
}
