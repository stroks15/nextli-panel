import type { AutoBot, MensajeLog, Pedido, PedidoEvento } from "./types";

// Conversión entre filas de Supabase (snake_case) y tipos del panel.

/* eslint-disable @typescript-eslint/no-explicit-any */

export function pedidoDesdeFila(f: any): Pedido {
  return {
    id: f.id,
    codigo: f.codigo,
    estado: f.estado,
    creadoEn: f.creado_en,
    actualizadoEn: f.actualizado_en,
    tutor: f.tutor || "",
    telefono: f.telefono || "",
    direccion: f.direccion || "",
    mascota: f.mascota || "",
    especie: f.especie || "Perro",
    raza: f.raza || "",
    color: f.color || "",
    peso: f.peso || "",
    servicio: f.servicio || "Cremación individual",
    urna: f.urna || "",
    colorVinilo: f.color_vinilo || "",
    paquetePlus: Boolean(f.paquete_plus),
    certificado: f.certificado || "",
    dedicatoria: f.dedicatoria || "",
    edadMascota: f.edad_mascota || "",
    fechaPartida: f.fecha_partida || "",
    estadoPago: f.estado_pago || "No pagado",
    total: f.total === null || f.total === undefined ? null : Number(f.total),
    notas: f.notas || "",
    origen: f.origen || "manual",
    botPausado: Boolean(f.bot_pausado),
    requiereHumano: Boolean(f.requiere_humano),
  };
}

export function pedidoAFila(p: Partial<Pedido>): Record<string, unknown> {
  const f: Record<string, unknown> = {};
  if (p.codigo !== undefined) f.codigo = p.codigo;
  if (p.estado !== undefined) f.estado = p.estado;
  if (p.tutor !== undefined) f.tutor = p.tutor;
  if (p.telefono !== undefined) f.telefono = p.telefono;
  if (p.direccion !== undefined) f.direccion = p.direccion;
  if (p.mascota !== undefined) f.mascota = p.mascota;
  if (p.especie !== undefined) f.especie = p.especie;
  if (p.raza !== undefined) f.raza = p.raza;
  if (p.color !== undefined) f.color = p.color;
  if (p.peso !== undefined) f.peso = p.peso;
  if (p.servicio !== undefined) f.servicio = p.servicio;
  if (p.urna !== undefined) f.urna = p.urna;
  if (p.colorVinilo !== undefined) f.color_vinilo = p.colorVinilo;
  if (p.paquetePlus !== undefined) f.paquete_plus = p.paquetePlus;
  if (p.certificado !== undefined) f.certificado = p.certificado;
  if (p.dedicatoria !== undefined) f.dedicatoria = p.dedicatoria.slice(0, 60);
  if (p.edadMascota !== undefined) f.edad_mascota = p.edadMascota;
  if (p.fechaPartida !== undefined) f.fecha_partida = p.fechaPartida;
  if (p.estadoPago !== undefined) f.estado_pago = p.estadoPago;
  if (p.total !== undefined) f.total = p.total;
  if (p.notas !== undefined) f.notas = p.notas;
  if (p.origen !== undefined) f.origen = p.origen;
  if (p.botPausado !== undefined) f.bot_pausado = p.botPausado;
  if (p.requiereHumano !== undefined) f.requiere_humano = p.requiereHumano;
  return f;
}

export function eventoDesdeFila(f: any): PedidoEvento {
  return {
    id: f.id,
    pedidoId: f.pedido_id,
    codigo: f.codigo || "",
    estado: f.estado,
    mensaje: f.mensaje || "",
    creadoEn: f.creado_en,
  };
}

export function botDesdeFila(f: any, adjuntos: any[] = []): AutoBot {
  return {
    id: f.id,
    nombre: f.nombre,
    tipo: f.tipo,
    etapa: f.etapa || "",
    disparadores: f.disparadores || [],
    coincidencia: f.coincidencia || "contiene",
    prioridad: f.prioridad ?? 50,
    cooldownMinutos: f.cooldown_minutos ?? 0,
    activo: Boolean(f.activo),
    plantilla: f.plantilla || "",
    plantillaOriginal: f.plantilla_original || "",
    mensajePrimero: f.mensaje_primero !== false,
    esBase: Boolean(f.es_base),
    adjuntos: adjuntos
      .filter((a) => a.bot_id === f.id)
      .sort((a, b) => (a.orden || 0) - (b.orden || 0))
      .map((a) => ({
        id: a.id,
        nombre: a.nombre,
        tipo: a.tipo,
        mime: a.mime || "",
        tamano: Number(a.tamano || 0),
        url: a.url || "",
        storagePath: a.storage_path || "",
        caption: a.caption || "",
        orden: a.orden || 0,
      })),
  };
}

export function botAFila(b: AutoBot): Record<string, unknown> {
  return {
    id: b.id,
    nombre: b.nombre,
    tipo: b.tipo,
    etapa: b.etapa || null,
    disparadores: b.disparadores,
    coincidencia: b.coincidencia,
    prioridad: b.prioridad,
    cooldown_minutos: b.cooldownMinutos,
    activo: b.activo,
    plantilla: b.plantilla,
    plantilla_original: b.plantillaOriginal,
    mensaje_primero: b.mensajePrimero,
    es_base: b.esBase,
  };
}

export function logDesdeFila(f: any): MensajeLog {
  return {
    id: f.id,
    direccion: f.direccion,
    telefono: f.telefono || "",
    codigo: f.codigo || "",
    texto: f.texto || "",
    creadoEn: f.creado_en,
  };
}
