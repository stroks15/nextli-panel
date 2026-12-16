// Tipos compartidos del panel NEXTLI.

export type EstadoPedido =
  | "por_confirmar"
  | "confirmado"
  | "en_recoleccion"
  | "recolectado"
  | "en_cremacion"
  | "en_entrega"
  | "finalizado";

export type TipoServicio =
  | "Cremación individual"
  | "Cremación comunitaria"
  | "Eutanasia asistida";

export type EstadoPago =
  | "No pagado"
  | "Pago liquidado"
  | "Pago del 50%"
  | "Otro";

export interface Pedido {
  id: string;
  /** Código público único, formato NXT-XXXX-XXXX (el mismo del configurador). */
  codigo: string;
  estado: EstadoPedido;
  creadoEn: string; // ISO
  actualizadoEn: string; // ISO
  tutor: string;
  telefono: string;
  direccion: string;
  mascota: string;
  especie: string; // Perro | Gato | Ave | Pez | Otros animales
  raza: string;
  color: string;
  peso: string; // 0 – 10 kg | 11 – 25 kg | 26 – 45 kg | Más de 45 kg
  servicio: TipoServicio;
  urna: string;
  colorVinilo: string;
  paquetePlus: boolean;
  certificado: string;
  dedicatoria: string; // 0/60 caracteres
  edadMascota: string;
  fechaPartida: string;
  estadoPago: EstadoPago;
  total: number | null;
  notas: string;
  /** Origen: configurador | manual | pdf | whatsapp */
  origen: string;
  /** Bot pausado en este chat (silencio respetuoso / pausa manual). */
  botPausado: boolean;
  requiereHumano: boolean;
}

export interface PedidoEvento {
  id: string;
  pedidoId: string;
  codigo: string;
  estado: EstadoPedido;
  mensaje: string;
  creadoEn: string;
}

export type TipoAutoBot = "etapa" | "palabra_clave";
export type TipoCoincidencia = "exacta" | "contiene" | "empieza_con";

export interface AdjuntoBot {
  id: string;
  nombre: string;
  tipo: "document" | "video" | "image" | "audio";
  mime: string;
  tamano: number;
  /** URL pública (Supabase Storage) en modo real; vacío en demo. */
  url: string;
  /** Ruta dentro del bucket bot-adjuntos (para borrar el archivo). */
  storagePath?: string;
  caption: string;
  orden: number;
}

export interface AutoBot {
  id: string;
  nombre: string;
  tipo: TipoAutoBot;
  /** Para tipo "etapa": estado que dispara la plantilla. */
  etapa: EstadoPedido | "";
  disparadores: string[];
  coincidencia: TipoCoincidencia;
  prioridad: number;
  cooldownMinutos: number;
  activo: boolean;
  plantilla: string;
  plantillaOriginal: string;
  /** true: primero el mensaje y después el adjunto; false: adjunto con caption. */
  mensajePrimero: boolean;
  adjuntos: AdjuntoBot[];
  esBase: boolean;
}

export interface MensajeLog {
  id: string;
  direccion: "entrante" | "saliente" | "sistema";
  telefono: string;
  codigo: string;
  texto: string;
  creadoEn: string;
}

/** Mensaje ya listo para pintar en la vista de conversación. */
export interface MensajeChat {
  id: string;
  direccion: "entrante" | "saliente" | "sistema";
  /** Texto visible, sin el prefijo interno de estado de envío. */
  texto: string;
  codigo: string;
  creadoEn: string;
  /** Solo salientes: enviado | no_enviado | error | desconocido. */
  estadoEnvio?: "enviado" | "no_enviado" | "error" | "desconocido";
  detalleEnvio?: string;
  /** true si lo envió un auto-bot (prefijo interno [bot:...]). */
  esBot?: boolean;
}

/** Una conversación agrupada por teléfono canónico, estilo WhatsApp. */
export interface ConversacionChat {
  /** Teléfono canónico 52 + 10 dígitos. */
  telefono: string;
  /** Nombre del tutor si coincide con un pedido; si no, teléfono formateado. */
  nombre: string;
  tutor: string;
  mascota: string;
  codigo: string;
  pedidoId: string;
  estadoPedido: EstadoPedido | "";
  ultimoMensaje: string;
  ultimaDireccion: "entrante" | "saliente" | "sistema";
  ultimoEn: string;
  ultimoEntranteEn: string;
  botPausado: boolean;
  requiereHumano: boolean;
  totalMensajes: number;
}

export interface ConfigWhatsApp {
  phoneNumberId: string;
  wabaId: string;
  /**
   * Verify Token que el servidor realmente usa (variable de entorno
   * WHATSAPP_VERIFY_TOKEN). Solo lo entrega la API con sesión válida;
   * en demo va vacío porque aún no está configurado en el servidor.
   * El Access Token y el App Secret NUNCA viajan al navegador.
   */
  verifyToken: string;
}

export const ESTADOS: { id: EstadoPedido; etiqueta: string }[] = [
  { id: "por_confirmar", etiqueta: "Por confirmar" },
  { id: "confirmado", etiqueta: "Confirmado" },
  { id: "en_recoleccion", etiqueta: "En recolección" },
  { id: "recolectado", etiqueta: "Recolectado" },
  { id: "en_cremacion", etiqueta: "En proceso de despedida" },
  { id: "en_entrega", etiqueta: "En entrega" },
  { id: "finalizado", etiqueta: "Acompañamiento concluido" },
];

export function etiquetaEstado(estado: EstadoPedido): string {
  return ESTADOS.find((e) => e.id === estado)?.etiqueta ?? estado;
}
