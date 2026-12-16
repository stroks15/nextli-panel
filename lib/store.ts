"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { generarCodigoNXT } from "./codigo-nxt";
import { botDeEtapa } from "./bot-engine";
import { estadoAnterior, siguientePaso } from "./flujo";
import { renderizarPlantilla } from "./plantillas";
import { autoBotsSemilla, eventosSemilla, logSemilla, pedidosSemilla } from "./seed";
import type {
  AdjuntoBot,
  AutoBot,
  ConfigWhatsApp,
  MensajeLog,
  Pedido,
  PedidoEvento,
} from "./types";

// Capa de datos del panel.
// - Modo demostración (sin Supabase en el servidor): todo vive en
//   localStorage con datos semilla; los mensajes se registran en el log y
//   no se envía nada real. Nunca se guarda ningún token en localStorage.
// - Modo real: la fuente de verdad es Supabase vía rutas API autenticadas
//   (sesión del trabajador) y los mensajes salen por WhatsApp Cloud API.
//   Si la carga real falla, se muestra el error con «Reintentar» y NUNCA
//   se cae en silencio a datos semilla. Polling suave cada 30 s para que
//   los pedidos entrantes aparezcan sin recargar.

export interface DatosPanel {
  pedidos: Pedido[];
  eventos: PedidoEvento[];
  bots: AutoBot[];
  log: MensajeLog[];
  config: ConfigWhatsApp;
}

export interface ResultadoAvance {
  mensaje: string;
  aviso: string;
  tipo: "ok" | "error" | "info";
}

const CLAVE_DEMO = "nextli-panel-demo-v1";

function datosSemilla(): DatosPanel {
  return {
    pedidos: pedidosSemilla(),
    eventos: eventosSemilla(),
    bots: autoBotsSemilla(),
    log: logSemilla(),
    config: { phoneNumberId: "", wabaId: "", verifyToken: "" },
  };
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

async function leerErrorApi(r: Response): Promise<string> {
  const j = (await r.json().catch(() => ({}))) as { error?: string };
  return j.error || `Error del servidor (HTTP ${r.status}).`;
}

export function usePanel(modoReal: boolean) {
  const [datos, setDatos] = useState<DatosPanel | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const datosRef = useRef<DatosPanel | null>(null);
  datosRef.current = datos;

  const guardarDemo = useCallback((d: DatosPanel) => {
    try {
      // Jamás persistir tokens: la config demo solo lleva IDs y el Verify
      // Token real nunca baja al navegador en demo (va vacío).
      const limpio: DatosPanel = {
        ...d,
        config: {
          phoneNumberId: d.config.phoneNumberId || "",
          wabaId: d.config.wabaId || "",
          verifyToken: "",
        },
      };
      localStorage.setItem(CLAVE_DEMO, JSON.stringify(limpio));
    } catch {
      /* almacenamiento no disponible */
    }
  }, []);

  const cargarReal = useCallback(async () => {
    const r = await fetch("/api/pedidos", { cache: "no-store" });
    if (!r.ok) throw new Error(await leerErrorApi(r));
    const j = (await r.json()) as DatosPanel;
    setDatos(j);
    setError("");
  }, []);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      if (modoReal) {
        await cargarReal();
      } else {
        const guardado = localStorage.getItem(CLAVE_DEMO);
        if (guardado) {
          const parsed = JSON.parse(guardado) as DatosPanel;
          // Limpia cualquier token que versiones anteriores hayan guardado.
          parsed.config = {
            phoneNumberId: parsed.config?.phoneNumberId || "",
            wabaId: parsed.config?.wabaId || "",
            verifyToken: "",
          };
          // Demostraciones guardadas antes de la pestaña Chats no traen
          // conversaciones: se agregan las semilla sin tocar lo demás.
          if (!parsed.log?.some((m) => m.direccion === "entrante")) {
            parsed.log = [...logSemilla(), ...(parsed.log || [])];
          }
          setDatos(parsed);
          guardarDemo(parsed);
        } else {
          const semilla = datosSemilla();
          setDatos(semilla);
          guardarDemo(semilla);
        }
        setError("");
      }
    } catch (e) {
      // Error honesto: en real NO se sustituye por datos semilla.
      setError(
        e instanceof Error
          ? e.message
          : "No se pudieron cargar los datos del panel."
      );
      if (!modoReal) {
        const semilla = datosSemilla();
        setDatos(semilla);
        guardarDemo(semilla);
      }
    } finally {
      setCargando(false);
    }
  }, [modoReal, cargarReal, guardarDemo]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Polling suave en modo real (con sesión ya validada por la pantalla).
  useEffect(() => {
    if (!modoReal) return;
    const intervalo = window.setInterval(() => {
      cargarReal().catch((e) => {
        setError(
          (e instanceof Error ? e.message : "Error al actualizar") +
            " Se muestran los últimos datos cargados."
        );
      });
    }, 30_000);
    return () => window.clearInterval(intervalo);
  }, [modoReal, cargarReal]);

  const actualizar = useCallback(
    (fn: (d: DatosPanel) => DatosPanel) => {
      setDatos((prev) => {
        if (!prev) return prev;
        const nuevo = fn(structuredClone(prev));
        if (!modoReal) guardarDemo(nuevo);
        return nuevo;
      });
    },
    [modoReal, guardarDemo]
  );

  /** POST autenticado; lanza con el mensaje del servidor si falla. */
  const api = useCallback(
    async (ruta: string, cuerpo: unknown): Promise<Record<string, unknown>> => {
      const r = await fetch(ruta, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      if (!r.ok) throw new Error(await leerErrorApi(r));
      const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      await cargarReal();
      return j;
    },
    [cargarReal]
  );

  const agregarLog = useCallback(
    (entrada: Omit<MensajeLog, "id" | "creadoEn">) => {
      actualizar((d) => {
        d.log.unshift({ ...entrada, id: uid(), creadoEn: new Date().toISOString() });
        d.log = d.log.slice(0, 200);
        return d;
      });
    },
    [actualizar]
  );

  /** Avanza el pedido y reporta con honestidad qué pasó con el WhatsApp. */
  const avanzarPedido = useCallback(
    async (pedidoId: string): Promise<ResultadoAvance> => {
      const d = datosRef.current;
      const pedido = d?.pedidos.find((p) => p.id === pedidoId);
      if (!d || !pedido) return { mensaje: "", aviso: "", tipo: "info" };
      const paso = siguientePaso(pedido);
      if (!paso) return { mensaje: "", aviso: "", tipo: "info" };
      const bot = botDeEtapa(d.bots, paso.estadoDestino, pedido.servicio === "Cremación comunitaria");
      const mensaje = bot
        ? renderizarPlantilla(bot.plantilla, pedido)
        : `Actualización de tu pedido ${pedido.codigo}.`;

      if (modoReal) {
        const j = await api("/api/pedidos", { accion: "avanzar", id: pedidoId, mensaje });
        const envio = String(j.envio || "");
        const envioError = String(j.envioError || "");
        if (envio === "enviado") {
          return {
            mensaje,
            tipo: "ok",
            aviso: `Mensaje enviado por WhatsApp a ${pedido.tutor || "el tutor"}: «${mensaje}»`,
          };
        }
        if (envio === "pausado") {
          return {
            mensaje,
            tipo: "info",
            aviso: `Estado actualizado, pero el bot está pausado en este chat: no se envió el mensaje a ${pedido.tutor || "el tutor"}.`,
          };
        }
        if (envio === "sin_telefono") {
          return {
            mensaje,
            tipo: "info",
            aviso: "Estado actualizado, pero el pedido no tiene teléfono: no se envió ningún mensaje.",
          };
        }
        if (envio === "demo") {
          return {
            mensaje,
            tipo: "info",
            aviso:
              "Estado actualizado. WhatsApp aún no está configurado en el servidor, así que el mensaje quedó registrado pero no se envió.",
          };
        }
        return {
          mensaje,
          tipo: "error",
          aviso: `Estado actualizado, pero Meta rechazó el envío: ${envioError || "error desconocido"}. Revisa la pestaña Conexión.`,
        };
      }

      actualizar((prev) => {
        const p = prev.pedidos.find((x) => x.id === pedidoId);
        if (!p) return prev;
        p.estado = paso.estadoDestino;
        p.actualizadoEn = new Date().toISOString();
        prev.eventos.unshift({
          id: uid(),
          pedidoId,
          codigo: p.codigo,
          estado: paso.estadoDestino,
          mensaje,
          creadoEn: new Date().toISOString(),
        });
        prev.log.unshift({
          id: uid(),
          direccion: "saliente",
          telefono: p.telefono,
          codigo: p.codigo,
          texto: (p.botPausado ? "[Bot pausado en este chat: no se envió] " : "[Demo: no se envió nada real] ") + mensaje,
          creadoEn: new Date().toISOString(),
        });
        return prev;
      });
      return {
        mensaje,
        tipo: "info",
        aviso: pedido.botPausado
          ? `Bot pausado en este chat: no se envió el mensaje (modo demostración). «${mensaje}»`
          : `Mensaje registrado en modo demostración, no se envió nada real: «${mensaje}»`,
      };
    },
    [modoReal, actualizar, api]
  );

  const deshacerPedido = useCallback(
    async (pedidoId: string) => {
      if (modoReal) {
        await api("/api/pedidos", { accion: "deshacer", id: pedidoId });
        return;
      }
      actualizar((d) => {
        const p = d.pedidos.find((x) => x.id === pedidoId);
        if (!p) return d;
        const anterior = estadoAnterior(p.estado, p.servicio);
        if (!anterior) return d;
        // Borra el evento del paso deshecho (fechas por paso coherentes).
        const i = d.eventos.findIndex((e) => e.pedidoId === pedidoId && e.estado === p.estado);
        if (i >= 0) d.eventos.splice(i, 1);
        p.estado = anterior;
        p.actualizadoEn = new Date().toISOString();
        d.log.unshift({
          id: uid(),
          direccion: "sistema",
          telefono: p.telefono,
          codigo: p.codigo,
          texto: `Se deshizo el último cambio de ${p.codigo} (sin reenviar WhatsApp).`,
          creadoEn: new Date().toISOString(),
        });
        return d;
      });
    },
    [modoReal, actualizar, api]
  );

  /** Pausa/reactiva el bot en un chat. Reactivar limpia requiereHumano. */
  const pausarChat = useCallback(
    async (pedidoId: string, pausado: boolean) => {
      if (modoReal) {
        await api("/api/pedidos", { accion: "pausar", id: pedidoId, pausado });
        return;
      }
      actualizar((d) => {
        const p = d.pedidos.find((x) => x.id === pedidoId);
        if (!p) return d;
        p.botPausado = pausado;
        if (!pausado) p.requiereHumano = false;
        p.actualizadoEn = new Date().toISOString();
        d.log.unshift({
          id: uid(),
          direccion: "sistema",
          telefono: p.telefono,
          codigo: p.codigo,
          texto: pausado
            ? `Bot pausado manualmente en el chat de ${p.codigo} (demo).`
            : `Bot reactivado en el chat de ${p.codigo}; se limpió «Requiere acompañamiento humano» (demo).`,
          creadoEn: new Date().toISOString(),
        });
        return d;
      });
    },
    [modoReal, actualizar, api]
  );

  const descartarPedido = useCallback(
    async (pedidoId: string) => {
      if (modoReal) {
        await api("/api/pedidos", { accion: "descartar", id: pedidoId });
        return;
      }
      actualizar((d) => {
        const p = d.pedidos.find((x) => x.id === pedidoId);
        d.pedidos = d.pedidos.filter((x) => x.id !== pedidoId);
        d.eventos = d.eventos.filter((e) => e.pedidoId !== pedidoId);
        if (p) {
          d.log.unshift({
            id: uid(),
            direccion: "sistema",
            telefono: p.telefono,
            codigo: p.codigo,
            texto: `Registro ${p.codigo} descartado desde «Por confirmar» (demo).`,
            creadoEn: new Date().toISOString(),
          });
        }
        return d;
      });
    },
    [modoReal, actualizar, api]
  );

  const crearPedido = useCallback(
    async (parcial: Partial<Pedido>): Promise<Pedido> => {
      const ahora = new Date().toISOString();
      const pedido: Pedido = {
        id: uid(),
        codigo: parcial.codigo || generarCodigoNXT(),
        estado: parcial.estado || "por_confirmar",
        creadoEn: ahora,
        actualizadoEn: ahora,
        tutor: parcial.tutor || "",
        telefono: parcial.telefono || "",
        direccion: parcial.direccion || "",
        mascota: parcial.mascota || "",
        especie: parcial.especie || "Perro",
        raza: parcial.raza || "",
        color: parcial.color || "",
        peso: parcial.peso || "0 – 10 kg",
        servicio: parcial.servicio || "Cremación individual",
        urna: parcial.urna || "",
        colorVinilo: parcial.colorVinilo || "",
        paquetePlus: Boolean(parcial.paquetePlus),
        certificado: parcial.certificado || "",
        dedicatoria: (parcial.dedicatoria || "").slice(0, 60),
        edadMascota: parcial.edadMascota || "",
        fechaPartida: parcial.fechaPartida || "",
        estadoPago: parcial.estadoPago || "No pagado",
        total: parcial.total ?? null,
        notas: parcial.notas || "",
        origen: parcial.origen || "manual",
        botPausado: false,
        requiereHumano: false,
      };
      if (modoReal) {
        const j = await api("/api/pedidos", { accion: "crear", pedido });
        return (j.pedido as Pedido) || pedido;
      }
      actualizar((d) => {
        d.pedidos.unshift(pedido);
        return d;
      });
      return pedido;
    },
    [modoReal, actualizar, api]
  );

  const actualizarPedido = useCallback(
    async (pedidoId: string, cambios: Partial<Pedido>) => {
      if (modoReal) {
        await api("/api/pedidos", { accion: "actualizar", id: pedidoId, cambios });
        return;
      }
      actualizar((d) => {
        const p = d.pedidos.find((x) => x.id === pedidoId);
        if (p) Object.assign(p, cambios, { actualizadoEn: new Date().toISOString() });
        return d;
      });
    },
    [modoReal, actualizar, api]
  );

  const guardarBot = useCallback(
    async (bot: AutoBot) => {
      if (modoReal) {
        await api("/api/plantillas", { accion: "guardar", bot });
        return;
      }
      actualizar((d) => {
        const i = d.bots.findIndex((b) => b.id === bot.id);
        if (i >= 0) d.bots[i] = bot;
        else d.bots.push(bot);
        return d;
      });
    },
    [modoReal, actualizar, api]
  );

  const eliminarBot = useCallback(
    async (botId: string) => {
      if (modoReal) {
        await api("/api/plantillas", { accion: "eliminar", id: botId });
        return;
      }
      actualizar((d) => {
        d.bots = d.bots.filter((b) => b.id !== botId);
        return d;
      });
    },
    [modoReal, actualizar, api]
  );

  /** Sube un adjunto real a Supabase Storage vía API autenticada. */
  const subirAdjunto = useCallback(
    async (archivo: File, botId: string): Promise<AdjuntoBot> => {
      const form = new FormData();
      form.append("archivo", archivo);
      form.append("botId", botId);
      const r = await fetch("/api/adjuntos", { method: "POST", body: form });
      if (!r.ok) throw new Error(await leerErrorApi(r));
      const j = (await r.json()) as { adjunto: AdjuntoBot };
      return j.adjunto;
    },
    []
  );

  /** Borra el archivo de un adjunto del bucket (al quitarlo en el editor). */
  const eliminarAdjuntoArchivo = useCallback(
    async (adjunto: AdjuntoBot) => {
      if (!modoReal || (!adjunto.storagePath && !adjunto.url)) return;
      const r = await fetch("/api/adjuntos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accion: "eliminar",
          storagePath: adjunto.storagePath || "",
          url: adjunto.url || "",
        }),
      });
      if (!r.ok) throw new Error(await leerErrorApi(r));
    },
    [modoReal]
  );

  /**
   * Guarda Phone Number ID y WABA ID. En real van a config_whatsapp vía
   * API autenticada; en demo solo a este dispositivo. El Access Token, el
   * App Secret y el Verify Token viven en variables de Vercel, nunca aquí.
   */
  const guardarConfig = useCallback(
    async (config: ConfigWhatsApp) => {
      if (modoReal) {
        await api("/api/conexion", {
          accion: "guardar",
          phoneNumberId: config.phoneNumberId,
          wabaId: config.wabaId,
        });
        return;
      }
      actualizar((d) => {
        d.config = {
          phoneNumberId: config.phoneNumberId,
          wabaId: config.wabaId,
          verifyToken: "",
        };
        return d;
      });
    },
    [modoReal, actualizar, api]
  );

  const restablecerDemo = useCallback(() => {
    const semilla = datosSemilla();
    setDatos(semilla);
    guardarDemo(semilla);
  }, [guardarDemo]);

  return {
    datos,
    cargando,
    error,
    reintentar: cargar,
    modoReal,
    avanzarPedido,
    deshacerPedido,
    pausarChat,
    descartarPedido,
    crearPedido,
    actualizarPedido,
    guardarBot,
    eliminarBot,
    subirAdjunto,
    eliminarAdjuntoArchivo,
    guardarConfig,
    agregarLog,
    restablecerDemo,
  };
}

export type Panel = ReturnType<typeof usePanel>;
