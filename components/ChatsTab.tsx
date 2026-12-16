"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bot,
  BotOff,
  Camera,
  CheckCheck,
  CircleAlert,
  Clock,
  ExternalLink,
  HeartHandshake,
  LoaderCircle,
  MessageCircle,
  Mic,
  MoreVertical,
  Paperclip,
  PawPrint,
  Phone,
  Search,
  Send,
  Smile,
  Video,
} from "lucide-react";
import { Aviso, InsigniaEstado, useAvisoTemporal } from "@/components/ui";
import {
  agruparConversaciones,
  formatoTelefono,
  fueraDeVentana24h,
  hiloDeTelefono,
  iniciales,
} from "@/lib/chats";
import type { Panel } from "@/lib/store";
import { telefonoCanonico } from "@/lib/telefono";
import type { ConversacionChat, MensajeChat } from "@/lib/types";

// Pestaña Chats: conversaciones de WhatsApp con la apariencia de la app
// oficial, desde mensajes_log. En modo real lee /api/chats (sesión del
// trabajador) con polling suave; en demostración usa las conversaciones
// semilla locales. Sin WhatsApp conectado se ve el estado vacío honesto y
// el envío avisa que no se envió nada, sin fingir. Los iconos de cámara,
// videollamada, llamada, emoji y clip son decorativos del aspecto
// WhatsApp: no prometen funciones que el panel no tiene.

const CLAVE_LEIDOS = "nextli-panel-chats-leidos-v1";

function leerLeidos(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_LEIDOS) || "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function esHoy(d: Date): boolean {
  const hoy = new Date();
  return (
    d.getDate() === hoy.getDate() &&
    d.getMonth() === hoy.getMonth() &&
    d.getFullYear() === hoy.getFullYear()
  );
}

function esAyer(d: Date): boolean {
  const ayer = new Date(Date.now() - 24 * 3600_000);
  return (
    d.getDate() === ayer.getDate() &&
    d.getMonth() === ayer.getMonth() &&
    d.getFullYear() === ayer.getFullYear()
  );
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
}

/** Fecha corta de la lista, como WhatsApp: hora hoy, «Ayer», o fecha. */
function fechaLista(iso: string): string {
  const d = new Date(iso);
  if (esHoy(d)) return hora(iso);
  if (esAyer(d)) return "Ayer";
  return d.toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "2-digit" });
}

function etiquetaDia(iso: string): string {
  const d = new Date(iso);
  if (esHoy(d)) return "Hoy";
  if (esAyer(d)) return "Ayer";
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
}

/** Colores suaves variados de avatar, estables por nombre, como WhatsApp. */
const COLORES_AVATAR = [
  "bg-[#dfe5e7] text-[#54656f] dark:bg-[#6a7f8a] dark:text-[#e9edef]",
  "bg-[#fde8d7] text-[#b25e09] dark:bg-[#8a5a2b] dark:text-[#fde8d7]",
  "bg-[#e2f2d9] text-[#3f7d20] dark:bg-[#4a7a3a] dark:text-[#e2f2d9]",
  "bg-[#e4e0f5] text-[#5b4b9e] dark:bg-[#5a4f8a] dark:text-[#e4e0f5]",
  "bg-[#fbe0e6] text-[#a63a56] dark:bg-[#8a4258] dark:text-[#fbe0e6]",
  "bg-[#d9eef5] text-[#1f6f8b] dark:bg-[#33677c] dark:text-[#d9eef5]",
  "bg-[#fdf3c6] text-[#8a6d00] dark:bg-[#8a7420] dark:text-[#fdf3c6]",
  "bg-[#e0f2f1] text-[#00796b] dark:bg-[#2e6b62] dark:text-[#e0f2f1]",
];

function Avatar({
  nombre,
  tamano = "lista",
}: {
  nombre: string;
  tamano?: "lista" | "encabezado";
}) {
  let suma = 0;
  for (let i = 0; i < nombre.length; i++) suma += nombre.charCodeAt(i);
  const color = COLORES_AVATAR[suma % COLORES_AVATAR.length];
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-medium ${color} ${
        tamano === "encabezado" ? "h-10 w-10 text-sm" : "h-[49px] w-[49px] text-base"
      }`}
    >
      {iniciales(nombre)}
    </span>
  );
}

/**
 * Palomitas según el estado real que ya trae el mensaje: doble gris si
 * WhatsApp confirmó el envío (no hay dato de lectura, así que nunca
 * azules), reloj si solo quedó registrado en el panel o en demo, y
 * alerta roja si no se envió.
 */
function MarcasEnvio({ mensaje }: { mensaje: MensajeChat }) {
  if (mensaje.direccion !== "saliente") return null;
  if (mensaje.estadoEnvio === "enviado") {
    return (
      <span
        className="inline-flex items-center text-[#8696a0]"
        title="Enviado por WhatsApp"
      >
        <CheckCheck className="h-[18px] w-[18px]" aria-hidden />
        <span className="sr-only">Enviado</span>
      </span>
    );
  }
  if (mensaje.estadoEnvio === "error" || mensaje.estadoEnvio === "no_enviado") {
    return (
      <span
        className="inline-flex items-center text-[#ea0038] dark:text-[#f15c6d]"
        title={mensaje.detalleEnvio || "No se envió"}
      >
        <CircleAlert className="h-4 w-4" aria-hidden />
        <span className="sr-only">No se envió</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center text-[#8696a0]"
      title="Registrado en el panel, sin confirmación de envío"
    >
      <Clock className="h-[15px] w-[15px]" aria-hidden />
      <span className="sr-only">Registrado en el panel</span>
    </span>
  );
}

export default function ChatsTab({ panel }: { panel: Panel }) {
  const [conversacionesReal, setConversacionesReal] = useState<ConversacionChat[] | null>(null);
  const [hiloReal, setHiloReal] = useState<MensajeChat[] | null>(null);
  const [whatsappConfigurado, setWhatsappConfigurado] = useState(false);
  const [cargando, setCargando] = useState(panel.modoReal);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [seleccionado, setSeleccionado] = useState<string>("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [leidos, setLeidos] = useState<Record<string, string>>({});
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [aviso, mostrarAviso] = useAvisoTemporal();
  const finHiloRef = useRef<HTMLDivElement>(null);
  const seleccionadoRef = useRef("");
  seleccionadoRef.current = seleccionado;

  const conversacionesDemo = useMemo(() => {
    if (panel.modoReal || !panel.datos) return [];
    return agruparConversaciones(panel.datos.log, panel.datos.pedidos);
  }, [panel.modoReal, panel.datos]);

  const conversaciones = panel.modoReal ? conversacionesReal || [] : conversacionesDemo;
  const conversacion = conversaciones.find((c) => c.telefono === seleccionado) || null;

  const mensajesDemo = useMemo(() => {
    if (panel.modoReal || !panel.datos || !seleccionado) return [];
    return hiloDeTelefono(panel.datos.log, seleccionado);
  }, [panel.modoReal, panel.datos, seleccionado]);
  const mensajes = panel.modoReal ? hiloReal || [] : mensajesDemo;

  useEffect(() => {
    setLeidos(leerLeidos());
  }, []);

  useEffect(() => {
    setMenuAbierto(false);
  }, [seleccionado]);

  const marcarLeido = useCallback((telefono: string) => {
    setLeidos((prev) => {
      const nuevo = { ...prev, [telefono]: new Date().toISOString() };
      try {
        localStorage.setItem(CLAVE_LEIDOS, JSON.stringify(nuevo));
      } catch {
        /* almacenamiento no disponible */
      }
      return nuevo;
    });
  }, []);

  const cargarLista = useCallback(async () => {
    const r = await fetch("/api/chats", { cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as {
      conversaciones?: ConversacionChat[];
      whatsappConfigurado?: boolean;
      error?: string;
    };
    if (!r.ok) throw new Error(j.error || `Error del servidor (HTTP ${r.status}).`);
    setConversacionesReal(j.conversaciones || []);
    setWhatsappConfigurado(Boolean(j.whatsappConfigurado));
  }, []);

  const cargarHilo = useCallback(async (telefono: string) => {
    const r = await fetch(`/api/chats/${encodeURIComponent(telefono)}`, { cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as {
      mensajes?: MensajeChat[];
      whatsappConfigurado?: boolean;
      error?: string;
    };
    if (!r.ok) throw new Error(j.error || `Error del servidor (HTTP ${r.status}).`);
    if (seleccionadoRef.current === telefono) {
      setHiloReal(j.mensajes || []);
      setWhatsappConfigurado(Boolean(j.whatsappConfigurado));
    }
  }, []);

  // Carga inicial y polling suave en modo real (lista 20 s, hilo 15 s).
  useEffect(() => {
    if (!panel.modoReal) return;
    let vivo = true;
    cargarLista()
      .catch((e) => vivo && setError(e instanceof Error ? e.message : "Error al cargar los chats."))
      .finally(() => vivo && setCargando(false));
    const intervalo = window.setInterval(() => {
      cargarLista().catch(() => undefined);
      if (seleccionadoRef.current) cargarHilo(seleccionadoRef.current).catch(() => undefined);
    }, 20_000);
    return () => {
      vivo = false;
      window.clearInterval(intervalo);
    };
  }, [panel.modoReal, cargarLista, cargarHilo]);

  useEffect(() => {
    if (!panel.modoReal || !seleccionado) return;
    setHiloReal(null);
    cargarHilo(seleccionado).catch((e) =>
      setError(e instanceof Error ? e.message : "Error al cargar la conversación.")
    );
  }, [panel.modoReal, seleccionado, cargarHilo]);

  // Auto-scroll al final cuando cambia el hilo o se abre un chat.
  useEffect(() => {
    finHiloRef.current?.scrollIntoView({ block: "end" });
  }, [mensajes.length, seleccionado]);

  const noLeidos = useCallback(
    (c: ConversacionChat): number => {
      const visto = leidos[c.telefono];
      if (c.ultimaDireccion !== "entrante") return 0;
      if (!visto) return 1;
      return new Date(c.ultimoEn).getTime() > new Date(visto).getTime() ? 1 : 0;
    },
    [leidos]
  );

  const filtradas = conversaciones.filter((c) => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return true;
    return (
      c.nombre.toLowerCase().includes(q) ||
      c.mascota.toLowerCase().includes(q) ||
      c.codigo.toLowerCase().includes(q) ||
      c.telefono.includes(q.replace(/\D/g, "")) ||
      formatoTelefono(c.telefono).toLowerCase().includes(q)
    );
  });

  const abrirChat = (telefono: string) => {
    setSeleccionado(telefono);
    marcarLeido(telefono);
  };

  const enviar = async () => {
    const limpio = texto.trim();
    if (!limpio || !conversacion || enviando) return;
    setEnviando(true);
    try {
      if (panel.modoReal) {
        const r = await fetch(`/api/chats/${encodeURIComponent(conversacion.telefono)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ texto: limpio }),
        });
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        if (!r.ok) throw new Error(j.error || `Error del servidor (HTTP ${r.status}).`);
        setTexto("");
        await Promise.all([cargarHilo(conversacion.telefono), cargarLista()]);
      } else {
        panel.agregarLog({
          direccion: "saliente",
          telefono: conversacion.telefono,
          codigo: conversacion.codigo,
          texto: `[Demo: no se envió nada real] ${limpio}`,
        });
        setTexto("");
        mostrarAviso(
          "Mensaje registrado en modo demostración: no se envió nada real por WhatsApp.",
          "info"
        );
      }
    } catch (e) {
      mostrarAviso(e instanceof Error ? e.message : "No se pudo enviar el mensaje.", "error");
      if (panel.modoReal) {
        // El intento fallido quedó registrado con su estado; se refresca el hilo.
        cargarHilo(conversacion.telefono).catch(() => undefined);
      }
    } finally {
      setEnviando(false);
    }
  };

  const alternarPausa = async () => {
    if (!conversacion) return;
    const pausado = !conversacion.botPausado;
    try {
      if (panel.modoReal) {
        const r = await fetch(`/api/chats/${encodeURIComponent(conversacion.telefono)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accion: "pausar", pausado }),
        });
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        if (!r.ok) throw new Error(j.error || `Error del servidor (HTTP ${r.status}).`);
        await Promise.all([cargarLista(), cargarHilo(conversacion.telefono)]);
      } else if (conversacion.pedidoId) {
        await panel.pausarChat(conversacion.pedidoId, pausado);
      } else {
        mostrarAviso("Este chat de ejemplo no tiene pedido relacionado para pausar el bot.", "info");
        return;
      }
      mostrarAviso(
        pausado
          ? "Bot pausado en este chat: no responderá hasta que lo reactives."
          : "Bot reactivado en este chat."
      );
    } catch (e) {
      mostrarAviso(e instanceof Error ? e.message : "No se pudo cambiar la pausa del bot.", "error");
    }
  };

  const ventanaCerrada = conversacion ? fueraDeVentana24h(conversacion.ultimoEntranteEn) : false;

  // Subtítulo honesto bajo el nombre, en el lugar donde WhatsApp pone el
  // estado: nunca «en línea», porque el panel no conoce presencia.
  const subtitulo = conversacion
    ? conversacion.requiereHumano
      ? "Requiere acompañamiento humano"
      : conversacion.botPausado
        ? "Bot pausado en este chat"
        : [conversacion.codigo, conversacion.mascota].filter(Boolean).join(" · ") ||
          formatoTelefono(conversacion.telefono)
    : "";

  return (
    <section aria-label="Conversaciones de WhatsApp" className="wa-fuente">
      <h2 className="sr-only">Chats</h2>

      {aviso.texto && (
        <div className="mb-3">
          <Aviso texto={aviso.texto} tipo={aviso.tipo} />
        </div>
      )}
      {error && (
        <div className="mb-3">
          <Aviso texto={error} tipo="error" />
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#d1d7db] bg-white shadow-sm dark:border-[#222d34] dark:bg-[#111b21] lg:grid lg:grid-cols-[340px_1fr]">
        {/* Lista de conversaciones, como la pantalla principal de WhatsApp */}
        <div
          className={`flex-col bg-white dark:bg-[#111b21] lg:flex lg:border-r lg:border-[#e9edef] lg:dark:border-[#222d34] ${
            seleccionado ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="flex items-center justify-between px-4 pb-1 pt-3">
            <span className="text-[22px] font-semibold leading-tight text-[#008069] dark:text-[#e9edef]">
              Chats
            </span>
            <span className="flex items-center gap-5 text-[#54656f] dark:text-[#aebac1]" aria-hidden>
              <Camera className="h-6 w-6" />
              <MoreVertical className="h-6 w-6" />
            </span>
          </div>

          <div className="px-3 pb-2 pt-1">
            <label className="relative block">
              <span className="sr-only">Buscar conversación</span>
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#54656f] dark:text-[#8696a0]"
                aria-hidden
              />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar"
                aria-label="Buscar por nombre, teléfono o código NXT"
                className="h-[38px] w-full rounded-full bg-[#f0f2f5] pl-12 pr-4 text-[15px] text-[#111b21] outline-none placeholder:text-[#667781] dark:bg-[#202c33] dark:text-[#e9edef] dark:placeholder:text-[#8696a0]"
              />
            </label>
          </div>

          <div className="max-h-[65dvh] flex-1 overflow-y-auto lg:max-h-[70dvh]">
            {cargando ? (
              <p className="flex items-center justify-center gap-2 py-16 text-[#667781] dark:text-[#8696a0]">
                <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> Cargando chats…
              </p>
            ) : filtradas.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <MessageCircle
                  className="mx-auto h-10 w-10 text-[#d1d7db] dark:text-[#374248]"
                  aria-hidden
                />
                <p className="mt-3 text-sm leading-relaxed text-[#667781] dark:text-[#8696a0]">
                  {busqueda
                    ? "Ninguna conversación coincide con tu búsqueda."
                    : "Aún no hay conversaciones. Cuando se conecte WhatsApp, aquí aparecerán los chats de tus clientes."}
                </p>
              </div>
            ) : (
              <ul>
                {filtradas.map((c) => {
                  const sinLeer = noLeidos(c);
                  return (
                    <li key={c.telefono}>
                      <button
                        onClick={() => abrirChat(c.telefono)}
                        aria-current={seleccionado === c.telefono ? "true" : undefined}
                        className={`flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-[#f5f6f6] active:bg-[#f0f2f5] dark:hover:bg-[#202c33] dark:active:bg-[#2a3942] ${
                          seleccionado === c.telefono ? "bg-[#f0f2f5] dark:bg-[#2a3942]" : ""
                        }`}
                      >
                        <Avatar nombre={c.nombre} />
                        <span className="min-w-0 flex-1 border-b border-[#e9edef] pb-2.5 dark:border-[#222d34]">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-[17px] font-medium leading-snug text-[#111b21] dark:text-[#e9edef]">
                              {c.nombre}
                            </span>
                            <span
                              className={`shrink-0 text-xs ${
                                sinLeer
                                  ? "font-semibold text-[#00a884]"
                                  : "text-[#667781] dark:text-[#8696a0]"
                              }`}
                            >
                              {fechaLista(c.ultimoEn)}
                            </span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5">
                            {c.ultimaDireccion === "saliente" && (
                              <CheckCheck
                                className="h-[18px] w-[18px] shrink-0 text-[#8696a0]"
                                aria-hidden
                              />
                            )}
                            <span
                              className={`min-w-0 flex-1 truncate text-sm leading-snug ${
                                sinLeer
                                  ? "font-medium text-[#111b21] dark:text-[#e9edef]"
                                  : "text-[#667781] dark:text-[#8696a0]"
                              }`}
                            >
                              {c.ultimoMensaje}
                            </span>
                            {sinLeer > 0 && (
                              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#25d366] px-1.5 text-xs font-semibold text-white dark:bg-[#00a884]">
                                {sinLeer}
                              </span>
                            )}
                          </span>
                          {(c.codigo || c.botPausado || c.requiereHumano) && (
                            <span className="mt-1 flex flex-wrap items-center gap-1.5">
                              {c.codigo && (
                                <span className="text-xs font-medium text-[#008069] dark:text-[#00a884]">
                                  {c.codigo}
                                  {c.mascota ? ` · ${c.mascota}` : ""}
                                </span>
                              )}
                              {c.requiereHumano ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf3c6] px-2 py-0.5 text-[11px] font-semibold text-[#7a5b00] dark:bg-[#3b3212] dark:text-[#ffd279]">
                                  <HeartHandshake className="h-3 w-3" aria-hidden />
                                  Requiere acompañamiento humano
                                </span>
                              ) : c.botPausado ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#e9edef] px-2 py-0.5 text-[11px] font-medium text-[#54656f] dark:bg-[#2a3942] dark:text-[#aebac1]">
                                  <BotOff className="h-3 w-3" aria-hidden /> Bot pausado
                                </span>
                              ) : null}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Conversación abierta, como la pantalla de chat de WhatsApp */}
        <div className={`flex-col ${seleccionado ? "flex" : "hidden lg:flex"}`}>
          {!conversacion ? (
            <div className="flex flex-1 flex-col items-center justify-center bg-[#f0f2f5] px-6 py-16 text-center dark:bg-[#222e35]">
              <MessageCircle
                className="h-16 w-16 text-[#d1d7db] dark:text-[#374248]"
                aria-hidden
              />
              <p className="mt-4 text-[28px] font-light text-[#41525d] dark:text-[#e9edef]">
                NEXTLI para WhatsApp
              </p>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#667781] dark:text-[#8696a0]">
                Elige una conversación para ver los mensajes y responder con calma.
              </p>
            </div>
          ) : (
            <>
              <div className="relative flex h-[59px] items-center gap-2 bg-[#f0f2f5] px-2 dark:bg-[#202c33] sm:px-4">
                <button
                  onClick={() => setSeleccionado("")}
                  aria-label="Volver a la lista de chats"
                  className="-mr-1 flex min-h-11 min-w-9 items-center justify-center rounded-full text-[#54656f] active:bg-[#e9edef] dark:text-[#aebac1] dark:active:bg-[#2a3942] lg:hidden"
                >
                  <ArrowLeft className="h-6 w-6" aria-hidden />
                </button>
                <Avatar nombre={conversacion.nombre} tamano="encabezado" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-medium leading-tight text-[#111b21] dark:text-[#e9edef]">
                    {conversacion.nombre}
                  </p>
                  <p className="truncate text-[13px] leading-tight text-[#667781] dark:text-[#8696a0]">
                    {subtitulo}
                    {conversacion.codigo && subtitulo !== conversacion.codigo
                      ? ""
                      : conversacion.mascota && !subtitulo.includes(conversacion.mascota)
                        ? ` · ${conversacion.mascota}`
                        : ""}
                    {subtitulo !== formatoTelefono(conversacion.telefono)
                      ? ` · ${formatoTelefono(conversacion.telefono)}`
                      : ""}
                  </p>
                </div>
                <span
                  className="hidden items-center gap-6 pr-1 text-[#54656f] dark:text-[#aebac1] sm:flex"
                  aria-hidden
                >
                  <Video className="h-6 w-6" />
                  <Phone className="h-[22px] w-[22px]" />
                </span>
                <button
                  onClick={() => setMenuAbierto((v) => !v)}
                  aria-label="Más opciones de esta conversación"
                  aria-expanded={menuAbierto}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#54656f] active:bg-[#e9edef] dark:text-[#aebac1] dark:active:bg-[#2a3942]"
                >
                  <MoreVertical className="h-6 w-6" aria-hidden />
                </button>

                {menuAbierto && (
                  <>
                    <button
                      aria-label="Cerrar opciones"
                      onClick={() => setMenuAbierto(false)}
                      className="fixed inset-0 z-10 cursor-default"
                    />
                    <div className="absolute right-2 top-[54px] z-20 w-72 overflow-hidden rounded-lg bg-white py-2 shadow-[0_2px_5px_rgba(11,20,26,0.26),0_2px_10px_rgba(11,20,26,0.16)] dark:bg-[#233138]">
                      {conversacion.estadoPedido && (
                        <div className="flex items-center justify-between gap-2 px-5 py-2">
                          <span className="text-sm text-[#667781] dark:text-[#8696a0]">
                            Estado del pedido
                          </span>
                          <InsigniaEstado estado={conversacion.estadoPedido} />
                        </div>
                      )}
                      {conversacion.requiereHumano && (
                        <p className="mx-3 mb-1 flex items-center gap-2 rounded-lg bg-[#fdf3c6] px-3 py-2 text-[13px] font-semibold text-[#7a5b00] dark:bg-[#3b3212] dark:text-[#ffd279]">
                          <HeartHandshake className="h-4 w-4 shrink-0" aria-hidden />
                          Requiere acompañamiento humano
                        </p>
                      )}
                      <button
                        onClick={() => {
                          setMenuAbierto(false);
                          void alternarPausa();
                        }}
                        className="flex min-h-11 w-full items-center gap-3 px-5 py-2.5 text-left text-[15px] text-[#111b21] hover:bg-[#f5f6f6] dark:text-[#e9edef] dark:hover:bg-[#182229]"
                      >
                        {conversacion.botPausado ? (
                          <>
                            <Bot className="h-5 w-5 text-[#54656f] dark:text-[#aebac1]" aria-hidden />
                            Reactivar bot
                          </>
                        ) : (
                          <>
                            <BotOff className="h-5 w-5 text-[#54656f] dark:text-[#aebac1]" aria-hidden />
                            Pausar bot
                          </>
                        )}
                      </button>
                      {conversacion.pedidoId && (
                        <button
                          onClick={() => {
                            setMenuAbierto(false);
                            window.location.hash = "pedidos";
                          }}
                          className="flex min-h-11 w-full items-center gap-3 px-5 py-2.5 text-left text-[15px] text-[#111b21] hover:bg-[#f5f6f6] dark:text-[#e9edef] dark:hover:bg-[#182229]"
                        >
                          <PawPrint className="h-5 w-5 text-[#54656f] dark:text-[#aebac1]" aria-hidden />
                          Ver pedido {conversacion.codigo}
                        </button>
                      )}
                      <a
                        href={`https://wa.me/${telefonoCanonico(conversacion.telefono)}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setMenuAbierto(false)}
                        className="flex min-h-11 w-full items-center gap-3 px-5 py-2.5 text-left text-[15px] text-[#111b21] hover:bg-[#f5f6f6] dark:text-[#e9edef] dark:hover:bg-[#182229]"
                      >
                        <ExternalLink className="h-5 w-5 text-[#54656f] dark:text-[#aebac1]" aria-hidden />
                        Abrir en WhatsApp
                      </a>
                    </div>
                  </>
                )}
              </div>

              <div
                className="wa-fondo flex-1 overflow-y-auto px-4 py-3 sm:px-[6%]"
                style={{ minHeight: "320px", maxHeight: "52dvh" }}
                aria-live="polite"
              >
                {panel.modoReal && hiloReal === null ? (
                  <p className="flex items-center justify-center gap-2 py-10 text-[#667781] dark:text-[#8696a0]">
                    <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> Cargando
                    conversación…
                  </p>
                ) : mensajes.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#667781] dark:text-[#8696a0]">
                    Todavía no hay mensajes en esta conversación.
                  </p>
                ) : (
                  mensajes.map((m, i) => {
                    const dia = etiquetaDia(m.creadoEn);
                    const diaAnterior = i > 0 ? etiquetaDia(mensajes[i - 1].creadoEn) : "";
                    const anterior = i > 0 ? mensajes[i - 1] : null;
                    // La colita va solo en la primera burbuja de cada grupo,
                    // como WhatsApp; el resto se pega con menos margen.
                    const primeroDelGrupo =
                      !anterior ||
                      anterior.direccion !== m.direccion ||
                      dia !== diaAnterior;
                    return (
                      <div key={m.id}>
                        {dia !== diaAnterior && (
                          <p className="my-3 flex justify-center">
                            <span className="rounded-lg bg-white px-3 py-[5px] text-[12.5px] font-medium uppercase text-[#54656f] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] dark:bg-[#182229] dark:text-[#8696a0]">
                              {dia}
                            </span>
                          </p>
                        )}
                        {m.direccion === "sistema" ? (
                          <p className="my-2 flex justify-center px-2">
                            <span className="max-w-md rounded-lg bg-[#fdf3c6] px-3 py-1.5 text-center text-[12.5px] leading-relaxed text-[#54656f] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] dark:bg-[#182229] dark:text-[#ffd279]">
                              {m.texto}
                            </span>
                          </p>
                        ) : (
                          <div
                            className={`flex px-2 ${
                              m.direccion === "saliente" ? "justify-end" : "justify-start"
                            } ${primeroDelGrupo ? "mt-2.5" : "mt-[3px]"}`}
                          >
                            <div
                              className={`wa-burbuja max-w-[85%] px-[9px] pb-2 pt-1.5 sm:max-w-[65%] ${
                                m.direccion === "saliente"
                                  ? "bg-[#d9fdd3] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]"
                                  : "bg-white text-[#111b21] dark:bg-[#202c33] dark:text-[#e9edef]"
                              } ${
                                primeroDelGrupo
                                  ? m.direccion === "saliente"
                                    ? "wa-burbuja-saliente"
                                    : "wa-burbuja-entrante"
                                  : ""
                              }`}
                            >
                              {m.esBot && (
                                <p className="mb-0.5 flex items-center gap-1 text-[12.5px] font-semibold text-[#008069] dark:text-[#00a884]">
                                  <Bot className="h-3.5 w-3.5" aria-hidden /> Auto-bot NEXTLI
                                </p>
                              )}
                              <p className="whitespace-pre-wrap break-words text-[14.2px] leading-[19px]">
                                {m.texto}
                                <span className="float-right ml-3 mt-[7px] inline-flex items-center gap-1 text-[11px] leading-none text-[#667781] dark:text-[#8696a0]">
                                  {m.codigo && (
                                    <span className="font-medium">{m.codigo}</span>
                                  )}
                                  {hora(m.creadoEn)}
                                  <MarcasEnvio mensaje={m} />
                                </span>
                              </p>
                              {(m.estadoEnvio === "error" || m.estadoEnvio === "no_enviado") &&
                                m.detalleEnvio && (
                                  <p className="mt-1 clear-both text-right text-[11px] font-semibold text-[#ea0038] dark:text-[#f15c6d]">
                                    {m.detalleEnvio}
                                  </p>
                                )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={finHiloRef} />
              </div>

              {(ventanaCerrada || (panel.modoReal && !whatsappConfigurado)) && (
                <div className="wa-fondo px-4 pb-1 pt-1">
                  {ventanaCerrada && (
                    <p className="mx-auto max-w-md rounded-lg bg-[#fdf3c6] px-3 py-1.5 text-center text-[12.5px] leading-relaxed text-[#54656f] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] dark:bg-[#182229] dark:text-[#ffd279]">
                      Pasaron más de 24 horas desde el último mensaje de esta familia. Meta
                      exige una plantilla aprobada para escribir fuera de esa ventana; un
                      mensaje libre puede ser rechazado.
                    </p>
                  )}
                  {panel.modoReal && !whatsappConfigurado && (
                    <p className="mx-auto mt-2 max-w-md rounded-lg bg-[#fdf3c6] px-3 py-1.5 text-center text-[12.5px] leading-relaxed text-[#54656f] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] dark:bg-[#182229] dark:text-[#ffd279]">
                      WhatsApp aún no está conectado: aquí verás las conversaciones cuando se
                      conecte Kapso/Meta. Por ahora no se puede enviar desde el panel.
                    </p>
                  )}
                </div>
              )}

              <form
                className="wa-fondo flex items-end gap-2 px-2 pb-2 pt-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  void enviar();
                }}
              >
                <div className="flex min-w-0 flex-1 items-end rounded-[24px] bg-white pl-1 pr-2 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] dark:bg-[#2a3942]">
                  <span
                    className="flex h-11 w-10 shrink-0 items-center justify-center text-[#8696a0]"
                    aria-hidden
                  >
                    <Smile className="h-6 w-6" />
                  </span>
                  <label className="min-w-0 flex-1">
                    <span className="sr-only">Escribe un mensaje</span>
                    <textarea
                      value={texto}
                      onChange={(e) => setTexto(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && window.innerWidth >= 1024) {
                          e.preventDefault();
                          void enviar();
                        }
                      }}
                      rows={1}
                      placeholder="Mensaje"
                      className="max-h-32 min-h-11 w-full resize-y bg-transparent py-2.5 text-[15px] leading-snug text-[#111b21] outline-none placeholder:text-[#8696a0] dark:text-[#e9edef]"
                    />
                  </label>
                  <span
                    className="flex h-11 shrink-0 items-center gap-4 pr-1 text-[#8696a0]"
                    aria-hidden
                  >
                    <Paperclip className="h-6 w-6 -rotate-45" />
                    <Camera className="hidden h-6 w-6 sm:block" />
                  </span>
                </div>
                {texto.trim() || enviando ? (
                  <button
                    type="submit"
                    disabled={enviando || !texto.trim()}
                    aria-label="Enviar mensaje"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-white shadow-[0_1px_2px_rgba(11,20,26,0.25)] active:bg-[#008069] disabled:opacity-60"
                  >
                    {enviando ? (
                      <LoaderCircle className="h-6 w-6 animate-spin" aria-hidden />
                    ) : (
                      <Send className="ml-0.5 h-6 w-6" aria-hidden />
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label="Nota de voz no disponible en el panel"
                    onClick={() =>
                      mostrarAviso(
                        "Las notas de voz no están disponibles en el panel; escribe tu mensaje.",
                        "info"
                      )
                    }
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-white shadow-[0_1px_2px_rgba(11,20,26,0.25)] active:bg-[#008069]"
                  >
                    <Mic className="h-6 w-6" aria-hidden />
                  </button>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
