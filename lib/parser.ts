import { extraerCodigoNXT } from "./codigo-nxt";
import type { EstadoPago, Pedido, TipoServicio } from "./types";

// ---------------------------------------------------------------------------
// Extracción del mensaje estructurado del configurador y clasificación de
// mensajes entrantes de WhatsApp.
//
// Regla estricta anti-pedidos falsos: ningún mensaje de dudas, cotización o
// precio crea un pedido activo. Todo registro nuevo entra a «Por confirmar»
// y solo pasa a Pedidos activos cuando se envía el mensaje oficial
// «Pedido confirmado» (botón del panel o frase exacta detectada en un
// mensaje saliente del trabajador).
// ---------------------------------------------------------------------------

export type ClasificacionMensaje =
  | "pedido_configurador" // mensaje estructurado del configurador
  | "consulta_estado" // trae código NXT y pregunta por su pedido
  | "consulta_precio" // dudas, cotización, precios
  | "emocional" // pregunta abierta o expresión emocional intensa
  | "otro";

const PALABRAS_PRECIO = [
  "precio", "precios", "cuesta", "cuestan", "costo", "cotiza", "cotización",
  "cotizacion", "cuánto", "cuanto", "tarifa", "cobran", "vale", "presupuesto",
  "información", "informacion", "info", "duda", "pregunta",
];

// Heurística de silencio respetuoso: expresiones de duelo intenso o preguntas
// abiertas que merecen respuesta de una persona, no de un bot. Es deliberada-
// mente amplia: ante la duda, pausa y marca «Requiere acompañamiento humano».
const PALABRAS_EMOCIONALES = [
  "no puedo", "no aguanto", "estoy mal", "muy mal", "llorando", "lloro",
  "triste", "tristeza", "dolor", "duele", "extraño", "extrano", "culpa",
  "culpable", "murió", "murio", "se murió", "se murio", "falleció",
  "fallecio", "ya no está", "ya no esta", "desesperad", "angustia",
  "no sé qué hacer", "no se que hacer", "ayuda por favor", "por favor ayuda",
  "era mi", "parte de mi familia", "mi bebé", "mi bebe", "no lo supero",
  "no la supero", "deprimid", "ansiedad", "sufriendo", "sufro",
];

function sinAcentos(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function esMensajeEmocional(texto: string): boolean {
  const t = sinAcentos(texto);
  if (PALABRAS_EMOCIONALES.some((p) => t.includes(sinAcentos(p)))) return true;
  // Pregunta abierta larga sin código de pedido: mejor que responda una persona.
  if (texto.includes("?") && texto.trim().length > 60 && !extraerCodigoNXT(texto)) return true;
  return false;
}

export function clasificarMensaje(texto: string): ClasificacionMensaje {
  const t = texto || "";
  if (/LEVANTAMIENTO DE ORDEN/i.test(t) || /NOTA DE TU SOLICITUD NEXTLI/i.test(t)) {
    return "pedido_configurador";
  }
  const codigo = extraerCodigoNXT(t);
  const tn = sinAcentos(t);
  if (
    codigo &&
    (t.trim().length <= 80 ||
      /como va|estado|estatus|seguimiento|donde va|en que va|que paso/.test(tn))
  ) {
    return "consulta_estado";
  }
  if (esMensajeEmocional(t)) return "emocional";
  if (PALABRAS_PRECIO.some((p) => tn.includes(sinAcentos(p)))) return "consulta_precio";
  if (codigo) return "consulta_estado";
  return "otro";
}

/** Detecta la frase exacta de confirmación enviada por el trabajador. */
export function esConfirmacionTrabajador(texto: string): string | null {
  if (!/Pedido confirmado/.test(texto || "")) return null;
  return extraerCodigoNXT(texto);
}

function campo(texto: string, etiqueta: string): string {
  const re = new RegExp(`\\*${etiqueta}:\\*\\s*(.+)`, "i");
  const m = texto.match(re);
  return m ? m[1].trim() : "";
}

function servicioDesdeTexto(s: string): TipoServicio {
  const t = sinAcentos(s);
  if (t.includes("comunitaria")) return "Cremación comunitaria";
  if (t.includes("eutanasia")) return "Eutanasia asistida";
  return "Cremación individual";
}

function pagoDesdeTexto(s: string): EstadoPago {
  const t = sinAcentos(s);
  if (t.includes("liquidado")) return "Pago liquidado";
  if (t.includes("50")) return "Pago del 50%";
  if (t.includes("otro")) return "Otro";
  return "No pagado";
}

function pesoDesdeTexto(s: string): string {
  const t = sinAcentos(s);
  if (t.includes("0") && t.includes("10")) return "0 – 10 kg";
  if (t.includes("11") && t.includes("25")) return "11 – 25 kg";
  if (t.includes("26") && t.includes("45")) return "26 – 45 kg";
  if (t.includes("45") || t.includes("xl") || t.includes("extra")) return "Más de 45 kg";
  return s.trim();
}

function totalDesdeTexto(texto: string): number | null {
  const m =
    texto.match(/\*Total(?: estimado)?:\*\s*\$?([\d.,]+)/i) ||
    texto.match(/\*Total:\*\s*\$?([\d.,]+)/i);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * Parsea el mensaje del configurador (cliente o grupo) a campos de pedido.
 * Devuelve null si no parece un mensaje del configurador.
 */
export function parsearMensajeConfigurador(
  texto: string,
  telefonoRemitente = ""
): Partial<Pedido> | null {
  if (!texto || !/LEVANTAMIENTO DE ORDEN|NUEVA ORDEN/i.test(texto)) return null;
  const codigo = extraerCodigoNXT(texto) || "";
  const especieRaza = campo(texto, "Especie / raza");
  const [especieRaw, ...razaPartes] = especieRaza.split("/").map((x) => x.trim());
  const adicionales = campo(texto, "Adicionales");
  const plus = /paquete plus/i.test(texto);
  const certificado = /certificado/i.test(adicionales) ? "Incluido" : "";
  return {
    codigo,
    estado: "por_confirmar",
    tutor: campo(texto, "Propietario") || campo(texto, "Nombre completo"),
    telefono: campo(texto, "Teléfono") || telefonoRemitente,
    direccion: campo(texto, "Dirección"),
    mascota: campo(texto, "Mascota") || campo(texto, "Nombre"),
    especie: especieRaw || "Perro",
    raza: razaPartes.join("/").trim(),
    color: campo(texto, "Color"),
    edadMascota: campo(texto, "Edad"),
    peso: pesoDesdeTexto(campo(texto, "Tamaño / peso")),
    servicio: servicioDesdeTexto(campo(texto, "Servicio")),
    urna: campo(texto, "Urna"),
    colorVinilo: "",
    paquetePlus: plus,
    certificado,
    dedicatoria: campo(texto, "Frase"),
    fechaPartida: campo(texto, "Fecha de defunción"),
    estadoPago: pagoDesdeTexto(campo(texto, "Estado del pago") || campo(texto, "PAGO")),
    total: totalDesdeTexto(texto),
    notas: campo(texto, "Nota adicional"),
    origen: "configurador",
  };
}
