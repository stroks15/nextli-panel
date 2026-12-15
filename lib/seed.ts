import { autoBotsBase } from "./plantillas";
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
  const ejemplos: AutoBot[] = [
    {
      id: "ejemplo-catalogo",
      nombre: "Catálogo de urnas",
      tipo: "palabra_clave",
      etapa: "",
      disparadores: ["catálogo", "catalogo", "urnas", "modelos de urna"],
      coincidencia: "contiene",
      prioridad: 20,
      cooldownMinutos: 60,
      activo: true,
      plantilla:
        "Hola, {tutor}. Con gusto te compartimos nuestro catálogo de urnas para que puedas verlas con calma, sin prisa y sin compromiso. Si alguna te hace sentir que honra la memoria de tu compañero, cuéntanos y te acompañamos en el siguiente paso.",
      plantillaOriginal: "",
      mensajePrimero: true,
      adjuntos: [],
      esBase: false,
    },
    {
      id: "ejemplo-precios",
      nombre: "Precios y servicios",
      tipo: "palabra_clave",
      etapa: "",
      disparadores: ["precio", "precios", "cuesta", "costo", "cotización"],
      coincidencia: "contiene",
      prioridad: 30,
      cooldownMinutos: 30,
      activo: true,
      plantilla:
        "Hola. Sabemos que buscar esta información suele llegar en un momento difícil, así que te la compartimos con claridad: la cremación individual es desde $1,750 MXN y la cremación comunitaria de $800 a $1,100 MXN con certificado digital. También contamos con eutanasia asistida con médicos veterinarios. Si quieres, cuéntanos el peso aproximado de tu compañero y te orientamos sin compromiso.",
      plantillaOriginal: "",
      mensajePrimero: true,
      adjuntos: [],
      esBase: false,
    },
    {
      id: "ejemplo-eutanasia",
      nombre: "Eutanasia asistida",
      tipo: "palabra_clave",
      etapa: "",
      disparadores: ["eutanasia", "dormir", "descanso asistido"],
      coincidencia: "contiene",
      prioridad: 25,
      cooldownMinutos: 60,
      activo: true,
      plantilla:
        "Hola. La eutanasia asistida la realizan médicos veterinarios con un trato sereno y respetuoso, pensando primero en que tu compañero no sufra y en que tú puedas despedirte a tu ritmo. Si deseas, una persona de nuestro equipo puede platicarlo contigo con calma y sin compromiso.",
      plantillaOriginal: "",
      mensajePrimero: true,
      adjuntos: [],
      esBase: false,
    },
  ];
  return [...autoBotsBase(), ...ejemplos];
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
  return [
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
