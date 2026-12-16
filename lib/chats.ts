import { telefonoCanonico } from "./telefono";
import type { ConversacionChat, MensajeChat, MensajeLog, Pedido } from "./types";

// Agrupación de mensajes_log en conversaciones estilo WhatsApp.
// El log guarda el teléfono tal como llegó (webhook: wa_id de Meta, p. ej.
// 5215512345678; panel: lo capturado, p. ej. 5512345678), así que todo se
// agrupa por teléfono canónico (52 + 10 dígitos).

/** Variantes con las que un teléfono puede estar guardado en el log. */
export function variantesTelefono(raw: string): string[] {
  const canonico = telefonoCanonico(raw);
  const variantes = new Set<string>([canonico, raw]);
  if (canonico.length === 12 && canonico.startsWith("52")) {
    variantes.add(canonico.slice(2)); // 10 dígitos
    variantes.add("521" + canonico.slice(2)); // wa_id con 1
    variantes.add("+" + canonico);
  }
  return [...variantes].filter(Boolean);
}

export function formatoTelefono(raw: string): string {
  const c = telefonoCanonico(raw);
  if (c.length === 12 && c.startsWith("52")) {
    const d = c.slice(2);
    return `+52 ${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}`;
  }
  return raw || "Sin número";
}

/**
 * Los mensajes salientes se registran con prefijo interno de estado, p. ej.
 * «[enviado] …», «[bot:precios] …», «[error de Meta: …] …». Aquí se separa
 * el texto visible del estado para pintarlo como en WhatsApp (palomitas).
 */
export function mensajeVisible(m: MensajeLog): MensajeChat {
  let texto = m.texto || "";
  let estadoEnvio: MensajeChat["estadoEnvio"];
  let detalleEnvio = "";
  let esBot = false;
  if (m.direccion === "saliente") {
    const prefijo = texto.match(/^\[([^\]]+)\]\s*/);
    if (prefijo) {
      const marca = prefijo[1];
      texto = texto.slice(prefijo[0].length);
      if (marca === "enviado") estadoEnvio = "enviado";
      else if (marca.startsWith("bot:")) {
        esBot = true;
        estadoEnvio = "enviado";
      } else if (marca.startsWith("error")) {
        estadoEnvio = "error";
        detalleEnvio = marca;
      } else {
        estadoEnvio = "no_enviado";
        detalleEnvio = marca;
      }
    } else {
      estadoEnvio = "desconocido";
    }
  }
  return {
    id: m.id,
    direccion: m.direccion,
    texto,
    codigo: m.codigo || "",
    creadoEn: m.creadoEn,
    estadoEnvio,
    detalleEnvio,
    esBot,
  };
}

function pedidoRelacionado(pedidos: Pedido[], canonico: string): Pedido | null {
  const delTelefono = pedidos.filter((p) => telefonoCanonico(p.telefono) === canonico);
  if (!delTelefono.length) return null;
  const abierto = delTelefono.find((p) => p.estado !== "finalizado");
  return abierto || delTelefono[0];
}

/**
 * Agrupa mensajes en conversaciones ordenadas por actividad reciente.
 * `telefonosPausados` son los de chats_pausados (canónicos).
 */
export function agruparConversaciones(
  mensajes: MensajeLog[],
  pedidos: Pedido[],
  telefonosPausados: string[] = []
): ConversacionChat[] {
  const pausados = new Set(telefonosPausados.map(telefonoCanonico));
  const porTelefono = new Map<string, MensajeLog[]>();
  for (const m of mensajes) {
    const canonico = telefonoCanonico(m.telefono);
    if (!canonico) continue; // mensajes de sistema sin chat no forman conversación
    const lista = porTelefono.get(canonico) || [];
    lista.push(m);
    porTelefono.set(canonico, lista);
  }

  const conversaciones: ConversacionChat[] = [];
  for (const [telefono, lista] of porTelefono) {
    const ordenados = [...lista].sort(
      (a, b) => new Date(a.creadoEn).getTime() - new Date(b.creadoEn).getTime()
    );
    const ultimo = ordenados[ordenados.length - 1];
    const ultimoVisible = mensajeVisible(ultimo);
    const ultimoEntrante = [...ordenados].reverse().find((m) => m.direccion === "entrante");
    const pedido = pedidoRelacionado(pedidos, telefono);
    const codigo =
      pedido?.codigo || [...ordenados].reverse().find((m) => m.codigo)?.codigo || "";
    conversaciones.push({
      telefono,
      nombre: pedido?.tutor || formatoTelefono(telefono),
      tutor: pedido?.tutor || "",
      mascota: pedido?.mascota || "",
      codigo,
      pedidoId: pedido?.id || "",
      estadoPedido: pedido?.estado || "",
      ultimoMensaje:
        ultimo.direccion === "sistema"
          ? ultimoVisible.texto
          : (ultimo.direccion === "saliente" ? "Tú: " : "") + ultimoVisible.texto,
      ultimaDireccion: ultimo.direccion,
      ultimoEn: ultimo.creadoEn,
      ultimoEntranteEn: ultimoEntrante?.creadoEn || "",
      botPausado: pausados.has(telefono) || Boolean(pedido?.botPausado),
      requiereHumano: Boolean(pedido?.requiereHumano),
      totalMensajes: ordenados.length,
    });
  }
  return conversaciones.sort(
    (a, b) => new Date(b.ultimoEn).getTime() - new Date(a.ultimoEn).getTime()
  );
}

/** Hilo de un teléfono, ordenado del más antiguo al más reciente. */
export function hiloDeTelefono(mensajes: MensajeLog[], raw: string): MensajeChat[] {
  const canonico = telefonoCanonico(raw);
  return mensajes
    .filter((m) => telefonoCanonico(m.telefono) === canonico)
    .sort((a, b) => new Date(a.creadoEn).getTime() - new Date(b.creadoEn).getTime())
    .map(mensajeVisible);
}

export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (!partes.length || /^\+?\d/.test(nombre.trim())) return "WA";
  return (partes[0][0] + (partes[1]?.[0] || "")).toUpperCase();
}

/** ¿El último mensaje entrante ya salió de la ventana de 24 h de Meta? */
export function fueraDeVentana24h(ultimoEntranteEn: string): boolean {
  if (!ultimoEntranteEn) return true;
  return Date.now() - new Date(ultimoEntranteEn).getTime() > 24 * 3600_000;
}
