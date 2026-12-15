import type { EstadoPedido, Pedido } from "./types";

// Máquina de estados secuencial: un solo botón de siguiente acción por tarjeta.

export interface PasoSiguiente {
  estadoDestino: EstadoPedido;
  boton: string;
}

export function siguientePaso(pedido: Pedido): PasoSiguiente | null {
  const comunitaria = pedido.servicio === "Cremación comunitaria";
  switch (pedido.estado) {
    case "por_confirmar":
      return { estadoDestino: "confirmado", boton: "Confirmar pedido" };
    case "confirmado":
      return { estadoDestino: "en_recoleccion", boton: "Iniciar recolección" };
    case "en_recoleccion":
      return { estadoDestino: "recolectado", boton: "Marcar recolectado" };
    case "recolectado":
      return { estadoDestino: "en_cremacion", boton: "Iniciar despedida (cremación)" };
    case "en_cremacion":
      return comunitaria
        ? { estadoDestino: "finalizado", boton: "Enviar certificado digital" }
        : { estadoDestino: "en_entrega", boton: "Iniciar entrega" };
    case "en_entrega":
      return { estadoDestino: "finalizado", boton: "Finalizar acompañamiento" };
    case "finalizado":
      return null;
  }
}

export const ORDEN_ESTADOS: EstadoPedido[] = [
  "por_confirmar",
  "confirmado",
  "en_recoleccion",
  "recolectado",
  "en_cremacion",
  "en_entrega",
  "finalizado",
];

export function estadoAnterior(
  estado: EstadoPedido,
  servicio?: string
): EstadoPedido | null {
  // Cremación comunitaria: de «finalizado» (certificado digital enviado) se
  // regresa a «en_cremacion», no a «en_entrega» (no hay entrega física).
  if (estado === "finalizado" && servicio === "Cremación comunitaria") {
    return "en_cremacion";
  }
  const i = ORDEN_ESTADOS.indexOf(estado);
  return i > 0 ? ORDEN_ESTADOS[i - 1] : null;
}
