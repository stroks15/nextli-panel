"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { extraerCodigoNXT, generarCodigoNXT } from "./codigo-nxt";
import { buscarAutoBot, botDeEtapa } from "./bot-engine";
import { estadoAnterior, siguientePaso } from "./flujo";
import { clasificarMensaje, parsearMensajeConfigurador } from "./parser";
import { renderizarPlantilla, textoEstadoParaCliente } from "./plantillas";
import { autoBotsSemilla, eventosSemilla, logSemilla, pedidosSemilla } from "./seed";
import { telefonoCanonico } from "./telefono";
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
          // Demostraciones guardadas antes del saludo de bienvenida no lo
          // traen: se agrega la semilla sin tocar los bots ya editados.
          if (!parsed.bots?.some((b) => b.id === "semilla-saludo")) {
            const saludo = autoBotsSemilla().find((b) => b.id === "semilla-saludo");
            if (saludo) parsed.bots = [saludo, ...(parsed.bots || [])];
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

  /**
   * Simulador de clientes (SOLO demo): procesa un mensaje como si hubiera
   * llegado por WhatsApp, replicando el flujo del webhook real
   * (app/api/webhook/whatsapp) sobre los datos locales: pausa/silencio,
   * pedido del configurador y consultas de precio a «Por confirmar»,
   * estatus por código NXT, emocional a acompañamiento humano y
   * auto-bots por palabra clave con cooldown según el log. Todo queda en
   * el mismo log demo, así que se refleja en Chats y en Pedidos. En modo
   * real no hace nada. Devuelve una nota honesta de qué pasó.
   */
  const simularMensajeCliente = useCallback(
    (
      telefono: string,
      texto: string,
      cliente: { nombre?: string; mascota?: string; codigo?: string } = {}
    ): { nota: string; respondio: boolean } => {
      if (modoReal) {
        return {
          nota: "El simulador de clientes solo existe en modo demostración.",
          respondio: false,
        };
      }
      const d = datosRef.current;
      const limpio = texto.trim();
      if (!d || !limpio) return { nota: "Escribe un mensaje para simular.", respondio: false };

      const canonico = telefonoCanonico(telefono);
      const clasificacion = clasificarMensaje(limpio);
      const codigoTexto = extraerCodigoNXT(limpio) || "";
      const pedidosTelefono = d.pedidos.filter(
        (p) => telefonoCanonico(p.telefono) === canonico
      );
      const pedidoTelefono =
        pedidosTelefono.find((p) => p.estado !== "finalizado") || pedidosTelefono[0] || null;
      const codigoLog = codigoTexto || pedidoTelefono?.codigo || cliente.codigo || "";

      const ahora = Date.now();
      let pasoMs = 0;
      const logs: MensajeLog[] = [];
      const agregar = (direccion: MensajeLog["direccion"], codigo: string, textoLog: string) => {
        logs.push({
          id: uid(),
          direccion,
          telefono: canonico,
          codigo,
          texto: textoLog,
          creadoEn: new Date(ahora + pasoMs++ * 600).toISOString(),
        });
      };
      agregar("entrante", codigoLog, limpio);

      let nota = "";
      let respondio = false;
      let pedidoNuevo: Pedido | null = null;
      let notasActualizadas: { id: string; notas: string } | null = null;
      let marcarHumano: string[] = [];

      const pedidoCompleto = (parcial: Partial<Pedido>): Pedido => ({
        id: uid(),
        codigo: parcial.codigo || generarCodigoNXT(),
        estado: "por_confirmar",
        creadoEn: new Date(ahora).toISOString(),
        actualizadoEn: new Date(ahora).toISOString(),
        tutor: parcial.tutor || "",
        telefono: parcial.telefono || canonico,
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
        origen: parcial.origen || "simulador-demo",
        botPausado: false,
        requiereHumano: false,
      });

      // Silencio respetuoso: chat pausado, el bot no responde (como webhook).
      const pausado =
        pedidosTelefono.some((p) => p.botPausado && p.estado !== "finalizado") ||
        Boolean(pedidoTelefono?.botPausado);
      if (pausado) {
        nota =
          "El bot no respondió: este chat está pausado (silencio respetuoso). El mensaje quedó en la pestaña Chats para que responda una persona. Reactiva el bot desde Chats para seguir probando.";
      } else if (clasificacion === "pedido_configurador") {
        const campos = parsearMensajeConfigurador(limpio, canonico);
        if (campos) {
          if (!campos.codigo) campos.codigo = generarCodigoNXT();
          const existente = d.pedidos.find((p) => p.codigo === campos.codigo);
          if (!existente) {
            pedidoNuevo = pedidoCompleto({ ...campos, estado: "por_confirmar" });
            agregar(
              "sistema",
              campos.codigo,
              "Pedido del configurador registrado en Por confirmar (simulación demo)."
            );
            nota = `Pedido del configurador detectado: se creó la tarjeta ${campos.codigo} en «Por confirmar» (pestaña Pedidos). El bot no responde a este mensaje, igual que en el webhook real.`;
          } else {
            nota = `Pedido del configurador detectado, pero el código ${campos.codigo} ya existe: no se duplicó la tarjeta.`;
          }
        } else {
          nota = "Parecía pedido del configurador, pero no se pudieron leer sus campos.";
        }
      } else if (clasificacion === "consulta_estado" && codigoTexto) {
        const pedido = d.pedidos.find((p) => p.codigo === codigoTexto) || null;
        if (pedido && !pedido.botPausado) {
          const respuesta = textoEstadoParaCliente(pedido);
          agregar("saliente", codigoTexto, `[bot:estatus] ${respuesta}`);
          respondio = true;
          nota = `Consulta de estatus: el bot respondió el estado de ${pedido.mascota || "su compañero"} (${codigoTexto}), sin crear pedido nuevo.`;
        } else if (pedido?.botPausado) {
          nota =
            "El bot no respondió: ese pedido tiene el chat pausado. El mensaje quedó en Chats para una persona.";
        } else {
          const respuesta =
            "Hola. No encontramos un pedido con ese número. Revisa que sea el código completo que te compartimos (formato NXT-XXXX-XXXX) o escríbenos y una persona de nuestro equipo te ayuda con calma.";
          agregar("saliente", codigoTexto, `[bot:estatus] ${respuesta}`);
          respondio = true;
          nota = `Consulta de estatus: no existe un pedido con el código ${codigoTexto}; el bot pidió revisarlo, sin crear pedido nuevo.`;
        }
      } else if (clasificacion === "emocional") {
        marcarHumano = (codigoTexto
          ? d.pedidos.filter((p) => p.codigo === codigoTexto)
          : pedidosTelefono.filter((p) => p.estado !== "finalizado")
        ).map((p) => p.id);
        agregar(
          "sistema",
          codigoLog,
          "Silencio respetuoso: bot pausado, requiere acompañamiento humano (simulación demo)."
        );
        nota =
          "Expresión emocional detectada: silencio respetuoso. El bot NO respondió, el chat quedó pausado y marcado «Requiere acompañamiento humano» en Chats y Pedidos, para que responda una persona. Reactiva el bot desde Chats cuando quieras seguir probando.";
      } else {
        let notaTarjeta = "";
        if (clasificacion === "consulta_precio") {
          const reciente = d.pedidos.find(
            (p) =>
              p.estado === "por_confirmar" &&
              p.origen === "consulta-whatsapp" &&
              telefonoCanonico(p.telefono) === canonico &&
              ahora - new Date(p.creadoEn).getTime() < 24 * 3600_000
          );
          if (reciente) {
            notasActualizadas = {
              id: reciente.id,
              notas: `${reciente.notas || ""}\n— ${limpio}`.slice(-1000),
            };
            agregar(
              "sistema",
              reciente.codigo,
              "Nueva duda del mismo contacto: se agregó a su tarjeta de consulta en Por confirmar (simulación demo)."
            );
            notaTarjeta = `La duda se agregó a su tarjeta de consulta ${reciente.codigo} en «Por confirmar», sin duplicarla.`;
          } else {
            const codigoLibre =
              cliente.codigo && !d.pedidos.some((p) => p.codigo === cliente.codigo)
                ? cliente.codigo
                : generarCodigoNXT();
            pedidoNuevo = pedidoCompleto({
              codigo: codigoLibre,
              tutor: cliente.nombre || pedidoTelefono?.tutor || "",
              telefono: canonico,
              mascota: cliente.mascota || pedidoTelefono?.mascota || "Consulta por WhatsApp",
              notas: `Consulta recibida por WhatsApp (simulación demo): «${limpio}»`,
              origen: "consulta-whatsapp",
            });
            agregar(
              "sistema",
              codigoLibre,
              "Consulta de precios/dudas registrada como tarjeta en Por confirmar; no crea pedido activo (simulación demo)."
            );
            notaTarjeta = `Se creó la tarjeta de consulta ${codigoLibre} en «Por confirmar» (pestaña Pedidos); no es un pedido activo.`;
          }
        }
        // Auto-bot por palabra clave con cooldown según el log, como webhook.
        const ultimoEnvio: Record<string, number> = {};
        for (const m of d.log) {
          if (m.direccion !== "saliente" || telefonoCanonico(m.telefono) !== canonico) continue;
          const marca = m.texto.match(/^\[bot:([^\]]+)\]/);
          if (marca && !ultimoEnvio[marca[1]]) {
            ultimoEnvio[marca[1]] = new Date(m.creadoEn).getTime();
          }
        }
        const pedidoRef: Partial<Pedido> = codigoTexto
          ? d.pedidos.find((p) => p.codigo === codigoTexto) || { codigo: codigoTexto }
          : pedidoTelefono || {
              tutor: cliente.nombre || "",
              mascota: cliente.mascota || "",
              codigo: cliente.codigo || "",
            };
        const resultado = buscarAutoBot(limpio, d.bots, pedidoRef, ultimoEnvio, ahora);
        if (resultado) {
          agregar("saliente", codigoLog, `[bot:${resultado.bot.id}] ${resultado.mensaje}`);
          respondio = true;
          const adjuntos = resultado.bot.adjuntos.length
            ? ` También enviaría ${resultado.bot.adjuntos.length} adjunto(s) (${resultado.bot.adjuntos
                .map((a) => a.nombre)
                .join(", ")}); en la simulación no se manda ningún archivo.`
            : "";
          nota = `Respondió el auto-bot «${resultado.bot.nombre}» con la plantilla editable de la pestaña Auto-Bot.${adjuntos}${notaTarjeta ? " " + notaTarjeta : ""}`;
        } else {
          const sinCooldown = buscarAutoBot(limpio, d.bots, pedidoRef, {}, ahora);
          nota = sinCooldown
            ? `El bot no respondió: «${sinCooldown.bot.nombre}» ya le escribió a este cliente y está en su tiempo de espera (cooldown de ${sinCooldown.bot.cooldownMinutos} min), igual que en el webhook real.${notaTarjeta ? " " + notaTarjeta : ""}`
            : `El bot no respondió: ningún auto-bot por palabra clave coincide con ese mensaje. El mensaje quedó en la pestaña Chats para que responda una persona.${notaTarjeta ? " " + notaTarjeta : ""}`;
        }
      }

      actualizar((prev) => {
        if (pedidoNuevo) prev.pedidos.unshift(pedidoNuevo);
        if (notasActualizadas) {
          const p = prev.pedidos.find((x) => x.id === notasActualizadas.id);
          if (p) {
            p.notas = notasActualizadas.notas;
            p.actualizadoEn = new Date(ahora).toISOString();
          }
        }
        for (const id of marcarHumano) {
          const p = prev.pedidos.find((x) => x.id === id);
          if (p) {
            p.botPausado = true;
            p.requiereHumano = true;
            p.actualizadoEn = new Date(ahora).toISOString();
          }
        }
        prev.log = [...logs.reverse(), ...prev.log].slice(0, 300);
        return prev;
      });
      return { nota, respondio };
    },
    [modoReal, actualizar]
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
    simularMensajeCliente,
    restablecerDemo,
  };
}

export type Panel = ReturnType<typeof usePanel>;
