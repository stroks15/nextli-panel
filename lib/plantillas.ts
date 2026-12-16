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

// Auto-bots de palabras clave semilla: el panel no nace vacío. Son editables
// y se pueden pausar o eliminar desde la pestaña Auto-Bot. La misma semilla
// va en SQL (0001 y 0002, idempotente) y el servidor la inserta si la tabla
// está vacía al primer arranque real.
export const BOTS_PALABRA_CLAVE_SEMILLA: {
  id: string;
  nombre: string;
  disparadores: string[];
  coincidencia?: "exacta" | "contiene" | "empieza_con";
  prioridad: number;
  cooldownMinutos: number;
  plantilla: string;
}[] = [
  {
    id: "semilla-saludo",
    nombre: "Saludo de bienvenida",
    disparadores: ["hola", "buen día", "buen dia", "buenos días", "buenos dias", "buenas tardes", "buenas noches"],
    coincidencia: "exacta",
    prioridad: 15,
    cooldownMinutos: 720,
    plantilla:
      "Hola, gracias por escribir a NEXTLI. Te acompañamos con calma y respeto. Puedes escribir tu código de pedido (NXT-XXXX-XXXX) para conocer su estado, pedir el catálogo de urnas o preguntar por nuestros servicios y precios. Y si prefieres, cuéntanos con tus palabras qué necesitas y una persona de nuestro equipo te atiende.",
  },
  {
    id: "semilla-catalogo",
    nombre: "Catálogo de urnas",
    disparadores: ["catálogo", "catalogo", "urnas", "modelos de urna"],
    prioridad: 20,
    cooldownMinutos: 60,
    plantilla:
      "Hola, {tutor}. Con gusto te compartimos nuestro catálogo de urnas para que puedas verlas con calma, sin prisa y sin compromiso. Si alguna te hace sentir que honra la memoria de tu compañero, cuéntanos y te acompañamos en el siguiente paso.",
  },
  {
    id: "semilla-precios",
    nombre: "Precios y servicios",
    disparadores: ["precio", "precios", "cuesta", "costo", "cotización", "cotizacion"],
    prioridad: 30,
    cooldownMinutos: 30,
    plantilla:
      "Hola. Sabemos que buscar esta información suele llegar en un momento difícil, así que te la compartimos con claridad: la cremación individual es desde $1,750 MXN y la cremación comunitaria de $800 a $1,100 MXN con certificado digital. También contamos con eutanasia asistida con médicos veterinarios. Si quieres, cuéntanos el peso aproximado de tu compañero y te orientamos sin compromiso.",
  },
  {
    id: "semilla-eutanasia",
    nombre: "Eutanasia asistida",
    disparadores: ["eutanasia", "dormir", "descanso asistido"],
    prioridad: 25,
    cooldownMinutos: 60,
    plantilla:
      "Hola. La eutanasia asistida la realizan médicos veterinarios con un trato sereno y respetuoso, pensando primero en que tu compañero no sufra y en que tú puedas despedirte a tu ritmo. Si deseas, una persona de nuestro equipo puede platicarlo contigo con calma y sin compromiso.",
  },
  {
    id: "semilla-ubicacion",
    nombre: "Ubicación y cobertura",
    disparadores: ["ubicación", "ubicacion", "dónde están", "donde estan", "cobertura", "zona", "a domicilio", "recolección a domicilio"],
    prioridad: 35,
    cooldownMinutos: 60,
    plantilla:
      "Hola. Para no hacerte salir en un momento tan sensible, nuestro equipo puede recoger a tu compañero en tu domicilio y, en la cremación individual, entregártelo de regreso con sus recuerdos. Cuéntanos tu colonia o código postal y una persona de nuestro equipo te confirma la cobertura y los tiempos con calma.",
  },
  {
    id: "semilla-faq",
    nombre: "Preguntas frecuentes",
    disparadores: ["cómo funciona", "como funciona", "qué incluye", "que incluye", "horario", "horarios", "cuánto tarda", "cuanto tarda"],
    prioridad: 40,
    cooldownMinutos: 60,
    plantilla:
      "Hola. Te acompañamos paso a paso: confirmamos tu pedido, recogemos a tu compañero con discreción, cuidamos su proceso de despedida con respeto y te avisamos en cada etapa por este mismo chat. Si escribes tu número de pedido (formato NXT-XXXX-XXXX) te compartimos su estado al momento. Para tiempos y detalles de tu caso, una persona de nuestro equipo te ayuda enseguida.",
  },
];

export function autoBotsPalabraClaveSemilla(): AutoBot[] {
  return BOTS_PALABRA_CLAVE_SEMILLA.map((b) => ({
    id: b.id,
    nombre: b.nombre,
    tipo: "palabra_clave" as const,
    etapa: "" as const,
    disparadores: b.disparadores,
    coincidencia: b.coincidencia ?? ("contiene" as const),
    prioridad: b.prioridad,
    cooldownMinutos: b.cooldownMinutos,
    activo: true,
    plantilla: b.plantilla,
    plantillaOriginal: b.plantilla,
    mensajePrimero: true,
    adjuntos: [],
    esBase: false,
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
