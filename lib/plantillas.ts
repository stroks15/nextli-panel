import type { AutoBot, EstadoPedido, Pedido } from "./types";

// Plantillas base empáticas (tanatología y psicología del duelo por mascotas).
// Son editables desde la pestaña Auto-Bot; estos textos son el original al
// que se puede restaurar. Variables: {pedido} {tutor} {mascota} {servicio}
// {hora} {fecha}.

export const PLANTILLAS_BASE: {
  id: string;
  nombre: string;
  etapa: EstadoPedido;
  plantilla: string;
}[] = [
  {
    id: "base-confirmado",
    nombre: "Pedido confirmado",
    etapa: "confirmado",
    plantilla:
      "Hola, {tutor}. Tu pedido {pedido} ha quedado confirmado. Sabemos que despedir a {mascota} es un momento profundamente sensible; a partir de ahora te acompañaremos paso a paso con calma, respeto y claridad. Puedes consultar su estado cuando lo necesites escribiendo tu número de pedido {pedido} aquí mismo.",
  },
  {
    id: "base-en-recoleccion",
    nombre: "En recolección",
    etapa: "en_recoleccion",
    plantilla:
      "{tutor}, nuestro equipo ya va en camino para recibir a {mascota} ({pedido}). Tómate el tiempo que necesites para despedirte a tu ritmo; al llegar te avisaremos con discreción y cuidado.",
  },
  {
    id: "base-recolectado",
    nombre: "Recolectado (en espera de despedida)",
    etapa: "recolectado",
    plantilla:
      "{mascota} ya se encuentra con nosotros en un espacio tranquilo y resguardado ({pedido}). Permanece en espera para recibir el amor, la calma y el respeto que merece antes de iniciar su despedida. Te escribiremos en cuanto comience el siguiente paso.",
  },
  {
    id: "base-en-cremacion",
    nombre: "Inicio de proceso de despedida (cremación)",
    etapa: "en_cremacion",
    plantilla:
      "En este momento iniciamos con todo respeto el proceso de despedida de {mascota} ({pedido}). Honramos el lugar que ocupó en tu vida y cuidamos cada detalle con seriedad. Cuando concluya, te avisaremos con tranquilidad.",
  },
  {
    id: "base-en-entrega",
    nombre: "En entrega",
    etapa: "en_entrega",
    plantilla:
      "{tutor}, vamos en camino para entregarte a {mascota} junto con los recuerdos elegidos de tu servicio ({pedido}). No tienes que apresurarte al recibirnos; estaremos ahí con el mismo respeto de principio a fin.",
  },
  {
    id: "base-finalizado",
    nombre: "Cierre (entrega concluida)",
    etapa: "finalizado",
    plantilla:
      "Hemos concluido la entrega de {mascota} ({pedido}). Agradecemos la confianza de permitirnos acompañarte en una despedida tan importante. El duelo no tiene un calendario fijo; si más adelante necesitas revisar algún dato o tu certificado, aquí seguimos para apoyarte.",
  },
  {
    id: "base-certificado-digital",
    nombre: "Certificado digital (cremación comunitaria)",
    etapa: "finalizado",
    plantilla:
      "{tutor}, el proceso de despedida de {mascota} ({pedido}) ha concluido con el mismo respeto y cuidado de principio a fin. Te compartimos su certificado digital para que puedas guardarlo y volver a él cuando lo necesites. Agradecemos la confianza de permitirnos acompañarte; si más adelante necesitas revisar algún dato, aquí seguimos para apoyarte.",
  },
];

export function autoBotsBase(): AutoBot[] {
  return PLANTILLAS_BASE.map((p, i) => ({
    id: p.id,
    nombre: p.nombre,
    tipo: "etapa" as const,
    etapa: p.etapa,
    disparadores: [],
    coincidencia: "contiene" as const,
    prioridad: 10 + i,
    cooldownMinutos: 0,
    activo: true,
    plantilla: p.plantilla,
    plantillaOriginal: p.plantilla,
    mensajePrimero: true,
    adjuntos: [],
    esBase: true,
  }));
}

export function renderizarPlantilla(plantilla: string, pedido: Partial<Pedido>): string {
  const ahora = new Date();
  const hora = ahora.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
  const fecha = ahora.toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  return plantilla
    .replaceAll("{pedido}", pedido.codigo || "")
    .replaceAll("{tutor}", pedido.tutor || "")
    .replaceAll("{mascota}", pedido.mascota || "")
    .replaceAll("{servicio}", pedido.servicio || "")
    .replaceAll("{hora}", hora)
    .replaceAll("{fecha}", fecha);
}

/** Texto de estado para la consulta del cliente (WhatsApp y seguimiento). */
export function textoEstadoParaCliente(pedido: Pedido): string {
  const siguiente: Record<EstadoPedido, string> = {
    por_confirmar:
      "Tu solicitud está registrada y en breve te confirmaremos el pedido por este mismo medio.",
    confirmado:
      "El siguiente paso es la recolección; te avisaremos en cuanto nuestro equipo vaya en camino.",
    en_recoleccion:
      "Nuestro equipo va en camino. Al llegar te avisaremos con discreción y cuidado.",
    recolectado:
      "El siguiente paso es iniciar su proceso de despedida; te escribiremos en cuanto comience.",
    en_cremacion:
      "Cuando el proceso concluya, te avisaremos con tranquilidad para coordinar la entrega.",
    en_entrega:
      "Vamos en camino para entregarte a tu compañero junto con los recuerdos elegidos.",
    finalizado:
      "El acompañamiento ha concluido. Si necesitas revisar algún dato o tu certificado, aquí seguimos para apoyarte.",
  };
  const actualizado = new Date(pedido.actualizadoEn).toLocaleString("es-MX", {
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
  const estadoTexto: Record<EstadoPedido, string> = {
    por_confirmar: "está en revisión para su confirmación",
    confirmado: "está confirmado y en preparación",
    en_recoleccion: "está en recolección",
    recolectado: "ya se encuentra con nosotros, en un espacio tranquilo y resguardado",
    en_cremacion: "está en su proceso de despedida, cuidado con respeto en cada detalle",
    en_entrega: "está en camino de regreso contigo",
    finalizado: "ya fue entregado y el acompañamiento ha concluido",
  };
  return (
    `Hola, ${pedido.tutor}. ${pedido.mascota} (${pedido.codigo}) ${estadoTexto[pedido.estado]}. ` +
    `Última actualización: ${actualizado}. ${siguiente[pedido.estado]}`
  );
}
