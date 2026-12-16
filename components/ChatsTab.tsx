"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bot,
  BotOff,
  Check,
  CheckCheck,
  CircleAlert,
  ExternalLink,
  HeartHandshake,
  LoaderCircle,
  MessageCircle,
  PawPrint,
  Search,
  SendHorizontal,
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

// Pestaña Chats: conversaciones de WhatsApp estilo app oficial, desde
// mensajes_log. En modo real lee /api/chats (sesión del trabajador) con
// polling suave; en demostración usa las conversaciones semilla locales.
// Sin WhatsApp conectado se ve el estado vacío honesto y el envío avisa
// que no se envió nada, sin fingir.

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

function Avatar({ nombre, grande = false }: { nombre: string; grande?: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200 ${
        grande ? "h-11 w-11 text-base" : "h-12 w-12 text-sm"
      }`}
    >
      {iniciales(nombre)}
    </span>
  );
}

function MarcasEnvio({ mensaje }: { mensaje: MensajeChat }) {
  if (mensaje.direccion !== "saliente") return null;
  if (mensaje.estadoEnvio === "enviado") {
    return (
      <span className="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400" title="Enviado por WhatsApp">
        <CheckCheck className="h-4 w-4" aria-hidden />
        <span className="sr-only">Enviado</span>
      </span>
    );
  }
  if (mensaje.estadoEnvio === "error" || mensaje.estadoEnvio === "no_enviado") {
    return (
      <span
        className="inline-flex items-center gap-0.5 text-red-600 dark:text-red-400"
        title={mensaje.detalleEnvio || "No se envió"}
      >
        <CircleAlert className="h-4 w-4" aria-hidden />
        <span className="sr-only">No se envió</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center text-slate-400" title="Registrado en el panel">
      <Check className="h-4 w-4" aria-hidden />
      <span className="sr-only">Registrado</span>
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

  return (
    <section aria-label="Conversaciones de WhatsApp">
      <div className="mb-4">
        <h2 className="flex items-center gap-2 text-xl font-extrabold">
          <MessageCircle className="h-6 w-6 text-emerald-600 dark:text-emerald-400" aria-hidden />
          Chats
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Conversaciones de WhatsApp con las familias, igual que en la app oficial.
        </p>
      </div>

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

      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800 lg:grid lg:grid-cols-[340px_1fr]">
        {/* Lista de conversaciones */}
        <div
          className={`flex-col lg:flex lg:border-r lg:border-slate-200 lg:dark:border-slate-700 ${
            seleccionado ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="border-b border-slate-200 p-3 dark:border-slate-700">
            <label className="relative block">
              <span className="sr-only">Buscar conversación</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre, teléfono o código NXT"
                className="min-h-12 w-full rounded-full border border-slate-300 bg-slate-50 py-3 pl-11 pr-4 text-base outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 dark:border-slate-600 dark:bg-slate-900 dark:focus:ring-emerald-900"
              />
            </label>
          </div>

          <div className="max-h-[65dvh] flex-1 overflow-y-auto lg:max-h-[70dvh]">
            {cargando ? (
              <p className="flex items-center justify-center gap-2 py-16 text-slate-500">
                <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> Cargando chats…
              </p>
            ) : filtradas.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <MessageCircle className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" aria-hidden />
                <p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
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
                        className={`flex w-full items-center gap-3 px-4 py-3 text-left active:bg-slate-100 dark:active:bg-slate-700/60 ${
                          seleccionado === c.telefono
                            ? "bg-emerald-50 dark:bg-emerald-900/20"
                            : ""
                        }`}
                      >
                        <Avatar nombre={c.nombre} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate font-bold">{c.nombre}</span>
                            <span
                              className={`shrink-0 text-xs ${
                                sinLeer
                                  ? "font-bold text-emerald-600 dark:text-emerald-400"
                                  : "text-slate-400"
                              }`}
                            >
                              {fechaLista(c.ultimoEn)}
                            </span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-2">
                            <span
                              className={`min-w-0 flex-1 truncate text-sm ${
                                sinLeer
                                  ? "font-semibold text-slate-800 dark:text-slate-100"
                                  : "text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              {c.ultimoMensaje}
                            </span>
                            {sinLeer > 0 && (
                              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 px-1 text-[11px] font-bold text-white">
                                {sinLeer}
                              </span>
                            )}
                          </span>
                          {(c.codigo || c.botPausado || c.requiereHumano) && (
                            <span className="mt-1 flex flex-wrap gap-1">
                              {c.codigo && (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                  {c.codigo}
                                  {c.mascota ? ` · ${c.mascota}` : ""}
                                </span>
                              )}
                              {c.requiereHumano ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                                  <HeartHandshake className="h-3 w-3" aria-hidden />
                                  Requiere acompañamiento humano
                                </span>
                              ) : c.botPausado ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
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

        {/* Conversación abierta */}
        <div className={`flex-col ${seleccionado ? "flex" : "hidden lg:flex"}`}>
          {!conversacion ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
              <MessageCircle className="h-12 w-12 text-slate-300 dark:text-slate-600" aria-hidden />
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                Elige una conversación para ver los mensajes y responder con calma.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">
                <button
                  onClick={() => setSeleccionado("")}
                  aria-label="Volver a la lista de chats"
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-full active:bg-slate-100 dark:active:bg-slate-700 lg:hidden"
                >
                  <ArrowLeft className="h-6 w-6" aria-hidden />
                </button>
                <Avatar nombre={conversacion.nombre} grande />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold leading-tight">{conversacion.nombre}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {formatoTelefono(conversacion.telefono)}
                    {conversacion.mascota ? ` · ${conversacion.mascota}` : ""}
                  </p>
                </div>
                {conversacion.estadoPedido && (
                  <span className="hidden shrink-0 sm:inline-block">
                    <InsigniaEstado estado={conversacion.estadoPedido} />
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
                <button
                  onClick={() => void alternarPausa()}
                  className="flex min-h-11 items-center gap-1.5 rounded-full border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-600"
                >
                  {conversacion.botPausado ? (
                    <>
                      <Bot className="h-4 w-4" aria-hidden /> Reactivar bot
                    </>
                  ) : (
                    <>
                      <BotOff className="h-4 w-4" aria-hidden /> Pausar bot
                    </>
                  )}
                </button>
                {conversacion.pedidoId && (
                  <button
                    onClick={() => {
                      window.location.hash = "pedidos";
                    }}
                    className="flex min-h-11 items-center gap-1.5 rounded-full border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-600"
                  >
                    <PawPrint className="h-4 w-4" aria-hidden /> Ver pedido {conversacion.codigo}
                  </button>
                )}
                <a
                  href={`https://wa.me/${telefonoCanonico(conversacion.telefono)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 items-center gap-1.5 rounded-full border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-600"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden /> Abrir en WhatsApp
                </a>
                {conversacion.requiereHumano && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                    <HeartHandshake className="h-4 w-4" aria-hidden />
                    Requiere acompañamiento humano
                  </span>
                )}
              </div>

              <div
                className="flex-1 space-y-1.5 overflow-y-auto bg-[#ece5dd] px-3 py-4 dark:bg-slate-900 lg:max-h-[52dvh]"
                style={{ minHeight: "320px", maxHeight: "52dvh" }}
                aria-live="polite"
              >
                {panel.modoReal && hiloReal === null ? (
                  <p className="flex items-center justify-center gap-2 py-10 text-slate-500">
                    <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> Cargando
                    conversación…
                  </p>
                ) : mensajes.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    Todavía no hay mensajes en esta conversación.
                  </p>
                ) : (
                  mensajes.map((m, i) => {
                    const dia = etiquetaDia(m.creadoEn);
                    const diaAnterior = i > 0 ? etiquetaDia(mensajes[i - 1].creadoEn) : "";
                    return (
                      <div key={m.id}>
                        {dia !== diaAnterior && (
                          <p className="my-3 flex justify-center">
                            <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">
                              {dia}
                            </span>
                          </p>
                        )}
                        {m.direccion === "sistema" ? (
                          <p className="my-2 flex justify-center px-4">
                            <span className="max-w-md rounded-2xl bg-amber-50 px-3 py-1.5 text-center text-xs leading-relaxed text-amber-900 shadow-sm dark:bg-amber-950 dark:text-amber-200">
                              {m.texto}
                            </span>
                          </p>
                        ) : (
                          <div
                            className={`flex ${m.direccion === "saliente" ? "justify-end" : "justify-start"}`}
                          >
                            <div
                              className={`max-w-[82%] rounded-2xl px-3 py-2 shadow-sm sm:max-w-[70%] ${
                                m.direccion === "saliente"
                                  ? "rounded-br-md bg-emerald-100 text-slate-900 dark:bg-emerald-900/60 dark:text-emerald-50"
                                  : "rounded-bl-md bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                              }`}
                            >
                              {m.esBot && (
                                <p className="mb-0.5 flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                  <Bot className="h-3.5 w-3.5" aria-hidden /> Auto-bot NEXTLI
                                </p>
                              )}
                              <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
                                {m.texto}
                              </p>
                              <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {m.codigo && <span className="mr-1 font-semibold">{m.codigo}</span>}
                                {hora(m.creadoEn)}
                                <MarcasEnvio mensaje={m} />
                              </p>
                              {(m.estadoEnvio === "error" || m.estadoEnvio === "no_enviado") &&
                                m.detalleEnvio && (
                                  <p className="mt-0.5 text-right text-[11px] font-semibold text-red-600 dark:text-red-400">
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

              {ventanaCerrada && (
                <p className="border-t border-amber-200 bg-amber-50 px-4 py-2.5 text-sm leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                  Pasaron más de 24 horas desde el último mensaje de esta familia. Meta exige una
                  plantilla aprobada para escribir fuera de esa ventana; un mensaje libre puede
                  ser rechazado.
                </p>
              )}
              {panel.modoReal && !whatsappConfigurado && (
                <p className="border-t border-sky-200 bg-sky-50 px-4 py-2.5 text-sm leading-relaxed text-sky-900 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200">
                  WhatsApp aún no está conectado: aquí verás las conversaciones cuando se conecte
                  Kapso/Meta. Por ahora no se puede enviar desde el panel.
                </p>
              )}

              <form
                className="flex items-end gap-2 border-t border-slate-200 p-3 dark:border-slate-700"
                onSubmit={(e) => {
                  e.preventDefault();
                  void enviar();
                }}
              >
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
                    placeholder="Escribe un mensaje con calma…"
                    className="max-h-32 min-h-12 w-full resize-y rounded-3xl border border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 dark:border-slate-600 dark:bg-slate-900 dark:focus:ring-emerald-900"
                  />
                </label>
                <button
                  type="submit"
                  disabled={enviando || !texto.trim()}
                  aria-label="Enviar mensaje"
                  className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white active:bg-emerald-600 disabled:opacity-50"
                >
                  {enviando ? (
                    <LoaderCircle className="h-6 w-6 animate-spin" aria-hidden />
                  ) : (
                    <SendHorizontal className="h-6 w-6" aria-hidden />
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
