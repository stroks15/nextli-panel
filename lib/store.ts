"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { generarCodigoNXT } from "./codigo-nxt";
import { botDeEtapa } from "./bot-engine";
import { estadoAnterior, siguientePaso } from "./flujo";
import { renderizarPlantilla } from "./plantillas";
import { autoBotsSemilla, eventosSemilla, logSemilla, pedidosSemilla } from "./seed";
import type {
  AutoBot,
  ConfigWhatsApp,
  MensajeLog,
  Pedido,
  PedidoEvento,
} from "./types";

// Capa de datos del panel.
// - Modo demostración (sin NEXT_PUBLIC_SUPABASE_URL): todo vive en
//   localStorage con datos semilla; los mensajes de WhatsApp se registran
//   en el log y no se envía nada real.
// - Modo real: la fuente de verdad es Supabase vía rutas API del servidor
//   (service role) y los mensajes salen por WhatsApp Cloud API.

export interface DatosPanel {
  pedidos: Pedido[];
  eventos: PedidoEvento[];
  bots: AutoBot[];
  log: MensajeLog[];
  config: ConfigWhatsApp;
}

const CLAVE_DEMO = "nextli-panel-demo-v1";
export const MODO_REAL = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);

function datosSemilla(): DatosPanel {
  return {
    pedidos: pedidosSemilla(),
    eventos: eventosSemilla(),
    bots: autoBotsSemilla(),
    log: logSemilla(),
    config: {
      phoneNumberId: "",
      wabaId: "",
      accessToken: "",
      verifyToken: "nextli-" + generarCodigoNXT().slice(4).toLowerCase(),
    },
  };
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function usePanel() {
  const [datos, setDatos] = useState<DatosPanel | null>(null);
  const [cargando, setCargando] = useState(true);
  const datosRef = useRef<DatosPanel | null>(null);
  datosRef.current = datos;

  const guardarDemo = useCallback((d: DatosPanel) => {
    try {
      localStorage.setItem(CLAVE_DEMO, JSON.stringify(d));
    } catch {
      /* almacenamiento no disponible */
    }
  }, []);

  const cargarReal = useCallback(async () => {
    const r = await fetch("/api/pedidos", { cache: "no-store" });
    if (!r.ok) throw new Error("No se pudieron cargar los datos");
    const j = (await r.json()) as DatosPanel;
    setDatos(j);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        if (MODO_REAL) {
          await cargarReal();
        } else {
          const guardado = localStorage.getItem(CLAVE_DEMO);
          if (guardado) {
            setDatos(JSON.parse(guardado) as DatosPanel);
          } else {
            const semilla = datosSemilla();
            setDatos(semilla);
            guardarDemo(semilla);
          }
        }
      } catch {
        const semilla = datosSemilla();
        setDatos(semilla);
        if (!MODO_REAL) guardarDemo(semilla);
      } finally {
        setCargando(false);
      }
    })();
  }, [cargarReal, guardarDemo]);

  const actualizar = useCallback(
    (fn: (d: DatosPanel) => DatosPanel) => {
      setDatos((prev) => {
        if (!prev) return prev;
        const nuevo = fn(structuredClone(prev));
        if (!MODO_REAL) guardarDemo(nuevo);
        return nuevo;
      });
    },
    [guardarDemo]
  );

  const api = useCallback(
    async (ruta: string, cuerpo: unknown) => {
      if (!MODO_REAL) return;
      await fetch(ruta, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      }).catch(() => undefined);
      await cargarReal().catch(() => undefined);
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

  /** Avanza el pedido al siguiente estado y envía/registra el mensaje. */
  const avanzarPedido = useCallback(
    async (pedidoId: string): Promise<string> => {
      const d = datosRef.current;
      if (!d) return "";
      const pedido = d.pedidos.find((p) => p.id === pedidoId);
      if (!pedido) return "";
      const paso = siguientePaso(pedido);
      if (!paso) return "";
      const bot = botDeEtapa(d.bots, paso.estadoDestino, pedido.servicio === "Cremación comunitaria");
      const mensaje = bot
        ? renderizarPlantilla(bot.plantilla, pedido)
        : `Actualización de tu pedido ${pedido.codigo}.`;
      if (MODO_REAL) {
        await api("/api/pedidos", { accion: "avanzar", id: pedidoId, mensaje });
        return mensaje;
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
          texto: (p.botPausado ? "[Bot pausado en este chat: no se envió] " : "[Demo] ") + mensaje,
          creadoEn: new Date().toISOString(),
        });
        return prev;
      });
      return mensaje;
    },
    [actualizar, api]
  );

  const deshacerPedido = useCallback(
    async (pedidoId: string) => {
      if (MODO_REAL) {
        await api("/api/pedidos", { accion: "deshacer", id: pedidoId });
        return;
      }
      actualizar((d) => {
        const p = d.pedidos.find((x) => x.id === pedidoId);
        if (!p) return d;
        const anterior = estadoAnterior(p.estado);
        if (!anterior) return d;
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
    [actualizar, api]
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
      if (MODO_REAL) {
        await api("/api/pedidos", { accion: "crear", pedido });
        return pedido;
      }
      actualizar((d) => {
        d.pedidos.unshift(pedido);
        return d;
      });
      return pedido;
    },
    [actualizar, api]
  );

  const actualizarPedido = useCallback(
    async (pedidoId: string, cambios: Partial<Pedido>) => {
      if (MODO_REAL) {
        await api("/api/pedidos", { accion: "actualizar", id: pedidoId, cambios });
        return;
      }
      actualizar((d) => {
        const p = d.pedidos.find((x) => x.id === pedidoId);
        if (p) Object.assign(p, cambios, { actualizadoEn: new Date().toISOString() });
        return d;
      });
    },
    [actualizar, api]
  );

  const guardarBot = useCallback(
    async (bot: AutoBot) => {
      if (MODO_REAL) {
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
    [actualizar, api]
  );

  const eliminarBot = useCallback(
    async (botId: string) => {
      if (MODO_REAL) {
        await api("/api/plantillas", { accion: "eliminar", id: botId });
        return;
      }
      actualizar((d) => {
        d.bots = d.bots.filter((b) => b.id !== botId);
        return d;
      });
    },
    [actualizar, api]
  );

  const guardarConfig = useCallback(
    (config: ConfigWhatsApp) => {
      actualizar((d) => {
        d.config = config;
        return d;
      });
    },
    [actualizar]
  );

  const restablecerDemo = useCallback(() => {
    const semilla = datosSemilla();
    setDatos(semilla);
    guardarDemo(semilla);
  }, [guardarDemo]);

  return {
    datos,
    cargando,
    modoReal: MODO_REAL,
    avanzarPedido,
    deshacerPedido,
    crearPedido,
    actualizarPedido,
    guardarBot,
    eliminarBot,
    guardarConfig,
    agregarLog,
    restablecerDemo,
  };
}

export type Panel = ReturnType<typeof usePanel>;
