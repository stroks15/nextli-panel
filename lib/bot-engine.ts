import { renderizarPlantilla } from "./plantillas";
import type { AutoBot, Pedido } from "./types";

// Motor de auto-bots por palabra clave: prioridad (menor = primero),
// coincidencia exacta/contiene/empieza con y cooldown por contacto.

function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export interface ResultadoBot {
  bot: AutoBot;
  mensaje: string;
}

export function buscarAutoBot(
  texto: string,
  bots: AutoBot[],
  pedido: Partial<Pedido>,
  ultimoEnvioPorBot: Record<string, number> = {},
  ahora = Date.now()
): ResultadoBot | null {
  const t = normalizar(texto);
  const candidatos = bots
    .filter((b) => b.activo && b.tipo === "palabra_clave")
    .sort((a, b) => a.prioridad - b.prioridad);
  for (const bot of candidatos) {
    const ultimo = ultimoEnvioPorBot[bot.id] || 0;
    if (bot.cooldownMinutos > 0 && ahora - ultimo < bot.cooldownMinutos * 60_000) continue;
    const coincide = bot.disparadores.some((d) => {
      const dn = normalizar(d);
      if (!dn) return false;
      if (bot.coincidencia === "exacta") return t === dn;
      if (bot.coincidencia === "empieza_con") return t.startsWith(dn);
      return t.includes(dn);
    });
    if (coincide) return { bot, mensaje: renderizarPlantilla(bot.plantilla, pedido) };
  }
  return null;
}

export function botDeEtapa(bots: AutoBot[], etapa: string, comunitaria = false): AutoBot | null {
  if (etapa === "finalizado" && comunitaria) {
    const cert = bots.find((b) => b.id === "base-certificado-digital" && b.activo);
    if (cert) return cert;
  }
  return bots.find((b) => b.tipo === "etapa" && b.etapa === etapa && b.activo) || null;
}
