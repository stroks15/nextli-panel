import { autoBotsBase, autoBotsPalabraClaveSemilla } from "./plantillas";
import type { AutoBot, MensajeLog, Pedido, PedidoEvento } from "./types";

// Datos semilla del modo demostración (sin Supabase ni Meta configurados).
// Sirven para que Edgar pruebe la interfaz y el simulador sin configurar nada.

function hace(horas: number): string {
  return new Date(Date.now() - horas * 3600_000).toISOString();
}

export function pedidosSemilla(): Pedido[] {
  return [
    {
      id: "demo-1",
      codigo: "NXT-7K3P-9Q2M",
      estado: "recolectado",
      creadoEn: hace(5),
      actualizadoEn: hace(1),
      tutor: "María Fernanda López",
      telefono: "5512345678",
      direccion: "Av. Insurgentes Sur 1234, Col. Del Valle, Ciudad de México",
      mascota: "Kira",
      especie: "Perro",
      raza: "Chihuahua",
      color: "Miel sólido",
      peso: "0 – 10 kg",
      servicio: "Cremación individual",
      urna: "Urna Clásica Pewter",
      colorVinilo: "Dorado",
      paquetePlus: true,
      certificado: "Incluido",
      dedicatoria: "Te veo a la vuelta, mi niña.",
      edadMascota: "8 años",
      fechaPartida: "",
      estadoPago: "Pago del 50%",
      total: 2250,
      notas: "",
      origen: "configurador",
      botPausado: false,
      requiereHumano: false,
    },
    {
      id: "demo-2",
      codigo: "NXT-4H8D-2K7P",
      estado: "por_confirmar",
      creadoEn: hace(0.5),
      actualizadoEn: hace(0.5),
      tutor: "Jorge Ramírez",
      telefono: "5598765432",
      direccion: "Calle Morelos 88, Nezahualcóyotl, Estado de México",
      mascota: "Simba",
      especie: "Gato",
      raza: "Siamés",
      color: "Crema y café",
      peso: "0 – 10 kg",
      servicio: "Cremación comunitaria",
      urna: "",
      colorVinilo: "",
      paquetePlus: false,
      certificado: "Digital",
      dedicatoria: "Gracias por tanto amor.",
      edadMascota: "12 años",
      fechaPartida: "",
      estadoPago: "No pagado",
      total: 800,
      notas: "Llegó por WhatsApp desde el configurador; falta confirmar por teléfono.",
      origen: "configurador",
      botPausado: false,
      requiereHumano: false,
    },
    {
      id: "demo-3",
      codigo: "NXT-9Q2W-5T8R",
      estado: "en_cremacion",
      creadoEn: hace(26),
      actualizadoEn: hace(2),
      tutor: "Ana Paula Torres",
      telefono: "5533445566",
      direccion: "Av. Revolución 500, Ciudad de México",
      mascota: "Rocky",
      especie: "Perro",
      raza: "Bóxer",
      color: "Café",
      peso: "26 – 45 kg",
      servicio: "Cremación comunitaria",
      urna: "",
      colorVinilo: "",
      paquetePlus: false,
      certificado: "Digital",
      dedicatoria: "Siempre en nuestro corazón.",
      edadMascota: "10 años",
      fechaPartida: "",
      estadoPago: "Pago liquidado",
      total: 1100,
      notas: "",
      origen: "manual",
      botPausado: true,
      requiereHumano: true,
    },
  ];
}

export function autoBotsSemilla(): AutoBot[] {
  return [...autoBotsBase(), ...autoBotsPalabraClaveSemilla()];
}

export function eventosSemilla(): PedidoEvento[] {
  return [
    {
      id: "ev-1",
      pedidoId: "demo-1",
      codigo: "NXT-7K3P-9Q2M",
      estado: "confirmado",
      mensaje: "Pedido confirmado (demostración).",
      creadoEn: hace(5),
    },
    {
      id: "ev-2",
      pedidoId: "demo-1",
      codigo: "NXT-7K3P-9Q2M",
      estado: "en_recoleccion",
      mensaje: "Equipo en camino a la recolección (demostración).",
      creadoEn: hace(3),
    },
    {
      id: "ev-3",
      pedidoId: "demo-1",
      codigo: "NXT-7K3P-9Q2M",
      estado: "recolectado",
      mensaje: "Kira ya se encuentra con nosotros (demostración).",
      creadoEn: hace(1),
    },
  ];
}

export function logSemilla(): MensajeLog[] {
  // Conversaciones de ejemplo para ver la pestaña Chats en demostración,
  // ligadas a los pedidos semilla. Nada de esto se envía de verdad.
  return [
    {
      id: "chat-1",
      direccion: "entrante",
      telefono: "5215512345678",
      codigo: "NXT-7K3P-9Q2M",
      texto: "Hola, acabo de completar el formulario para Kira. Es mi niña, estoy muy triste.",
      creadoEn: hace(5),
    },
    {
      id: "chat-2",
      direccion: "saliente",
      telefono: "5512345678",
      codigo: "NXT-7K3P-9Q2M",
      texto: "[enviado] Hola, María Fernanda. Tu pedido NXT-7K3P-9Q2M ha quedado confirmado. Sabemos que despedir a Kira es un momento profundamente sensible; te acompañaremos paso a paso con calma, respeto y claridad.",
      creadoEn: hace(4.9),
    },
    {
      id: "chat-3",
      direccion: "entrante",
      telefono: "5215512345678",
      codigo: "NXT-7K3P-9Q2M",
      texto: "Gracias. ¿A qué hora pasan por ella?",
      creadoEn: hace(4.5),
    },
    {
      id: "chat-4",
      direccion: "saliente",
      telefono: "5512345678",
      codigo: "NXT-7K3P-9Q2M",
      texto: "[enviado] Nuestro equipo ya va en camino para recibir a Kira. Tómate el tiempo que necesites para despedirte a tu ritmo.",
      creadoEn: hace(3),
    },
    {
      id: "chat-5",
      direccion: "saliente",
      telefono: "5512345678",
      codigo: "NXT-7K3P-9Q2M",
      texto: "[enviado] Kira ya se encuentra con nosotros en un espacio tranquilo y resguardado. Te escribiremos en cuanto comience el siguiente paso.",
      creadoEn: hace(1),
    },
    {
      id: "chat-6",
      direccion: "entrante",
      telefono: "5215512345678",
      codigo: "NXT-7K3P-9Q2M",
      texto: "Gracias por cuidarla. Aquí espero su mensaje.",
      creadoEn: hace(0.4),
    },
    {
      id: "chat-7",
      direccion: "entrante",
      telefono: "5215598765432",
      codigo: "NXT-4H8D-2K7P",
      texto: "Hola, ¿cuánto cuesta la cremación comunitaria para un gatito?",
      creadoEn: hace(0.6),
    },
    {
      id: "chat-8",
      direccion: "saliente",
      telefono: "5598765432",
      codigo: "NXT-4H8D-2K7P",
      texto: "[bot:precios] Hola, gracias por escribirnos. La cremación comunitaria va de $800 a $1,100 MXN según el peso e incluye certificado digital. Si quieres, te ayudamos a completar el formulario con calma.",
      creadoEn: hace(0.55),
    },
    {
      id: "chat-9",
      direccion: "entrante",
      telefono: "5215533445566",
      codigo: "NXT-9Q2W-5T8R",
      texto: "No sé cómo voy a seguir sin Rocky, era mi compañero de todos los días…",
      creadoEn: hace(2.2),
    },
    {
      id: "chat-10",
      direccion: "sistema",
      telefono: "5533445566",
      codigo: "NXT-9Q2W-5T8R",
      texto: "Silencio respetuoso: bot pausado, requiere acompañamiento humano.",
      creadoEn: hace(2.1),
    },
    {
      id: "log-1",
      direccion: "sistema",
      telefono: "",
      codigo: "",
      texto: "Modo demostración activo: los mensajes se registran aquí y no se envía nada real por WhatsApp.",
      creadoEn: hace(5),
    },
  ];
}
