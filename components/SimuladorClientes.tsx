"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bot,
  CheckCheck,
  Mic,
  MoreVertical,
  Paperclip,
  Phone,
  Plus,
  Send,
  Smile,
  UserRound,
  Video,
} from "lucide-react";
import { formatoTelefono, hiloDeTelefono } from "@/lib/chats";
import { normalizarCodigoNXT } from "@/lib/codigo-nxt";
import type { Panel } from "@/lib/store";
import { telefonoCanonico } from "@/lib/telefono";
import { Aviso, Campo, claseInput, useAvisoTemporal } from "./ui";

// Simulador de clientes (SOLO modo demostración): teléfono WhatsApp desde
// el lado del cliente para probar las respuestas del bot sin enviar nada
// real. Los mensajes se procesan con la misma lógica del webhook
// (store.simularMensajeCliente) y quedan en el log demo, así que aparecen
// también en la pestaña Chats y, si aplica, en Pedidos/Por confirmar.

interface ClienteSimulado {
  nombre: string;
  telefono: string; // canónico 52 + 10 dígitos
  mascota: string;
  codigo: string;
}

const CLAVE_CLIENTES = "nextli-panel-clientes-simulados-v1";

function leerClientesGuardados(): ClienteSimulado[] {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE_CLIENTES) || "[]") as ClienteSimulado[];
    return Array.isArray(lista) ? lista.filter((c) => c && c.telefono) : [];
  } catch {
    return [];
  }
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
}

export default function SimuladorClientes({ panel }: { panel: Panel }) {
  const [guardados, setGuardados] = useState<ClienteSimulado[]>([]);
  const [seleccionado, setSeleccionado] = useState("");
  const [texto, setTexto] = useState("");
  const [nota, setNota] = useState("");
  const [mostrarNuevo, setMostrarNuevo] = useState(false);
  const [nuevo, setNuevo] = useState({ nombre: "", telefono: "", mascota: "", codigo: "" });
  const [aviso, mostrarAviso] = useAvisoTemporal();
  const finRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setGuardados(leerClientesGuardados());
  }, []);

  // Clientes de ejemplo desde los pedidos demo + los creados en el simulador.
  const clientes = useMemo<ClienteSimulado[]>(() => {
    const porTelefono = new Map<string, ClienteSimulado>();
    for (const p of panel.datos?.pedidos || []) {
      const canonico = telefonoCanonico(p.telefono);
      if (!canonico || porTelefono.has(canonico)) continue;
      porTelefono.set(canonico, {
        nombre: p.tutor || formatoTelefono(canonico),
        telefono: canonico,
        mascota: p.mascota || "",
        codigo: p.codigo || "",
      });
    }
    for (const c of guardados) {
      if (!porTelefono.has(c.telefono)) porTelefono.set(c.telefono, c);
    }
    return [...porTelefono.values()];
  }, [panel.datos?.pedidos, guardados]);

  const cliente =
    clientes.find((c) => c.telefono === seleccionado) || clientes[0] || null;

  const mensajes = useMemo(
    () => (cliente && panel.datos ? hiloDeTelefono(panel.datos.log, cliente.telefono) : []),
    [cliente, panel.datos]
  );

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: "end" });
  }, [mensajes.length, cliente?.telefono]);

  if (panel.modoReal) return null;

  const enviarComoCliente = (mensaje: string) => {
    const limpio = mensaje.trim();
    if (!limpio || !cliente) return;
    const resultado = panel.simularMensajeCliente(cliente.telefono, limpio, {
      nombre: cliente.nombre,
      mascota: cliente.mascota,
      codigo: cliente.codigo,
    });
    setNota(resultado.nota);
    setTexto("");
  };

  const crearCliente = async () => {
    const nombre = nuevo.nombre.trim();
    const digitos = nuevo.telefono.replace(/\D/g, "");
    if (!nombre) {
      mostrarAviso("Escribe el nombre del cliente simulado.", "error");
      return;
    }
    if (digitos.length < 10) {
      mostrarAviso("Escribe un teléfono de 10 dígitos para el cliente simulado.", "error");
      return;
    }
    const canonico = telefonoCanonico(nuevo.telefono);
    let codigo = "";
    if (nuevo.codigo.trim()) {
      const normalizado = normalizarCodigoNXT(nuevo.codigo);
      if (!normalizado) {
        mostrarAviso(
          "Ese código no tiene formato NXT-XXXX-XXXX válido (sin 0/O ni 1/I/L). Corrígelo o déjalo vacío.",
          "error"
        );
        return;
      }
      codigo = normalizado;
    }
    const existente = clientes.find((c) => c.telefono === canonico);
    if (existente) {
      setSeleccionado(canonico);
      setMostrarNuevo(false);
      mostrarAviso(`Ese teléfono ya es ${existente.nombre}; lo seleccioné en el simulador.`, "info");
      return;
    }
    const creado: ClienteSimulado = {
      nombre,
      telefono: canonico,
      mascota: nuevo.mascota.trim(),
      codigo,
    };
    const lista = [...guardados, creado];
    setGuardados(lista);
    try {
      localStorage.setItem(CLAVE_CLIENTES, JSON.stringify(lista));
    } catch {
      /* almacenamiento no disponible */
    }
    // Con código, se crea su tarjeta en «Por confirmar» para que la
    // consulta de estatus y la pestaña Pedidos tengan qué mostrar.
    if (codigo && !panel.datos?.pedidos.some((p) => p.codigo === codigo)) {
      await panel.crearPedido({
        codigo,
        estado: "por_confirmar",
        tutor: nombre,
        telefono: canonico,
        mascota: creado.mascota,
        notas: "Cliente creado en el simulador de la página demo.",
        origen: "simulador-demo",
      });
    }
    setSeleccionado(canonico);
    setMostrarNuevo(false);
    setNuevo({ nombre: "", telefono: "", mascota: "", codigo: "" });
    setNota(
      codigo
        ? `Cliente simulado creado con su tarjeta ${codigo} en «Por confirmar». Escríbele como cliente y mira la respuesta del bot.`
        : "Cliente simulado creado. Escríbele como cliente y mira la respuesta del bot; si pregunta precios, se creará su tarjeta en «Por confirmar»."
    );
  };

  const rapidos: { etiqueta: string; mensaje: string; deshabilitado?: boolean }[] = [
    { etiqueta: "Hola", mensaje: "Hola" },
    { etiqueta: "¿Cuánto cuesta?", mensaje: "Hola, ¿cuánto cuesta la cremación individual?" },
    { etiqueta: "Quiero el catálogo", mensaje: "Quiero el catálogo de urnas, por favor" },
    {
      etiqueta: cliente?.codigo ? `Mi código es ${cliente.codigo}` : "Mi código es NXT-…",
      mensaje: cliente?.codigo ? `Mi código es ${cliente.codigo}` : "",
      deshabilitado: !cliente?.codigo,
    },
    { etiqueta: "Necesito ayuda", mensaje: "Necesito ayuda, por favor" },
  ];

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <h2 className="flex items-center gap-2 font-bold">
        <UserRound className="h-5 w-5 text-emerald-600" aria-hidden /> Simulador de clientes
        (demo)
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        Este es el WhatsApp del cliente, simulado: escribe como si fueras la familia y mira cómo
        responde el bot con las plantillas de la pestaña Auto-Bot. Todo queda registrado en la
        pestaña Chats y, si es consulta o pedido, en Pedidos/Por confirmar.{" "}
        <strong>No se envía nada real.</strong>
      </p>

      {aviso.texto && (
        <div className="mt-3">
          <Aviso tipo={aviso.tipo} texto={aviso.texto} />
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[300px_1fr]">
        {/* Elegir o crear cliente simulado */}
        <div>
          <p className="text-sm font-semibold">Cliente simulado</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {clientes.map((c) => (
              <button
                key={c.telefono}
                onClick={() => {
                  setSeleccionado(c.telefono);
                  setNota("");
                }}
                aria-current={cliente?.telefono === c.telefono ? "true" : undefined}
                className={`min-h-11 rounded-full px-3 py-2 text-left text-sm font-semibold ${
                  cliente?.telefono === c.telefono
                    ? "bg-emerald-500 text-white"
                    : "border border-slate-300 dark:border-slate-600"
                }`}
              >
                {c.nombre.split(" ")[0]}
                {c.mascota ? ` · ${c.mascota}` : ""}
              </button>
            ))}
            <button
              onClick={() => setMostrarNuevo((v) => !v)}
              className="flex min-h-11 items-center gap-1 rounded-full border border-dashed border-slate-400 px-3 py-2 text-sm font-semibold dark:border-slate-500"
            >
              <Plus className="h-4 w-4" aria-hidden /> Nuevo cliente
            </button>
          </div>
          {cliente && (
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {cliente.nombre} · {formatoTelefono(cliente.telefono)}
              {cliente.mascota ? ` · ${cliente.mascota}` : ""}
              {cliente.codigo ? ` · ${cliente.codigo}` : " · sin código NXT"}
            </p>
          )}

          {mostrarNuevo && (
            <div className="mt-3 grid gap-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
              <Campo etiqueta="Nombre del cliente">
                <input
                  className={claseInput}
                  value={nuevo.nombre}
                  onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
                  placeholder="Ej. Laura Méndez"
                />
              </Campo>
              <Campo etiqueta="Teléfono (10 dígitos)">
                <input
                  className={claseInput}
                  inputMode="tel"
                  value={nuevo.telefono}
                  onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value })}
                  placeholder="55 1234 5678"
                />
              </Campo>
              <Campo etiqueta="Mascota">
                <input
                  className={claseInput}
                  value={nuevo.mascota}
                  onChange={(e) => setNuevo({ ...nuevo, mascota: e.target.value })}
                  placeholder="Ej. Toby"
                />
              </Campo>
              <Campo
                etiqueta="Código NXT (opcional)"
                ayuda="Si lo pones, se crea su tarjeta en «Por confirmar» y podrá consultar su estatus."
              >
                <input
                  className={claseInput}
                  value={nuevo.codigo}
                  onChange={(e) => setNuevo({ ...nuevo, codigo: e.target.value })}
                  placeholder="NXT-XXXX-XXXX"
                />
              </Campo>
              <button
                onClick={() => void crearCliente()}
                className="min-h-12 rounded-2xl bg-emerald-500 px-4 py-2 font-bold text-white active:bg-emerald-600"
              >
                Crear y usar este cliente
              </button>
            </div>
          )}

          <p className="mt-4 text-sm font-semibold">Mensajes rápidos de ejemplo</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {rapidos.map((r) => (
              <button
                key={r.etiqueta}
                disabled={r.deshabilitado || !cliente}
                onClick={() => enviarComoCliente(r.mensaje)}
                className="min-h-11 rounded-full border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-40 dark:border-slate-600"
              >
                {r.etiqueta}
              </button>
            ))}
          </div>
          {nota && (
            <p className="mt-4 rounded-2xl bg-sky-50 px-3 py-2.5 text-sm leading-relaxed text-sky-900 dark:bg-sky-950 dark:text-sky-200">
              {nota}
            </p>
          )}
        </div>

        {/* Teléfono WhatsApp del cliente */}
        <div className="wa-fuente mx-auto w-full max-w-[400px]">
          <div className="overflow-hidden rounded-[2rem] border border-[#d1d7db] shadow-md dark:border-[#222d34]">
            <div className="flex h-[59px] items-center gap-2 bg-[#f0f2f5] px-3 dark:bg-[#202c33]">
              <ArrowLeft className="h-6 w-6 text-[#54656f] dark:text-[#aebac1]" aria-hidden />
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-base font-semibold text-white"
              >
                N
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-medium leading-tight text-[#111b21] dark:text-[#e9edef]">
                  NEXTLI
                </p>
                <p className="truncate text-[13px] leading-tight text-[#667781] dark:text-[#8696a0]">
                  Simulación demo · no se envía nada real
                </p>
              </div>
              <span
                className="flex items-center gap-5 text-[#54656f] dark:text-[#aebac1]"
                aria-hidden
              >
                <Video className="h-6 w-6" />
                <Phone className="h-[22px] w-[22px]" />
                <MoreVertical className="h-6 w-6" />
              </span>
            </div>

            <div
              className="wa-fondo overflow-y-auto px-3 py-3"
              style={{ height: "420px" }}
              aria-live="polite"
              aria-label="Conversación simulada desde el teléfono del cliente"
            >
              <p className="mb-3 flex justify-center">
                <span className="max-w-[90%] rounded-lg bg-[#fdf3c6] px-3 py-1.5 text-center text-[12.5px] leading-relaxed text-[#54656f] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] dark:bg-[#182229] dark:text-[#ffd279]">
                  Estás viendo el teléfono de {cliente?.nombre || "un cliente simulado"}. Sus
                  mensajes van a la derecha; las respuestas de NEXTLI, a la izquierda.
                </span>
              </p>
              {mensajes.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#667781] dark:text-[#8696a0]">
                  Todavía no hay mensajes con este cliente. Escribe abajo o usa un mensaje rápido.
                </p>
              ) : (
                mensajes.map((m, i) => {
                  const anterior = i > 0 ? mensajes[i - 1] : null;
                  const primeroDelGrupo = !anterior || anterior.direccion !== m.direccion;
                  if (m.direccion === "sistema") {
                    return (
                      <p key={m.id} className="my-2 flex justify-center px-2">
                        <span className="max-w-[90%] rounded-lg bg-[#fdf3c6] px-3 py-1.5 text-center text-[12.5px] leading-relaxed text-[#54656f] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] dark:bg-[#182229] dark:text-[#ffd279]">
                          {m.texto}
                        </span>
                      </p>
                    );
                  }
                  // Desde el cliente: sus mensajes (entrantes al panel) a la
                  // derecha en verde; NEXTLI/bot (salientes) a la izquierda.
                  const esCliente = m.direccion === "entrante";
                  return (
                    <div
                      key={m.id}
                      className={`flex px-2 ${esCliente ? "justify-end" : "justify-start"} ${
                        primeroDelGrupo ? "mt-2.5" : "mt-[3px]"
                      }`}
                    >
                      <div
                        className={`wa-burbuja max-w-[85%] px-[9px] pb-2 pt-1.5 ${
                          esCliente
                            ? "bg-[#d9fdd3] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]"
                            : "bg-white text-[#111b21] dark:bg-[#202c33] dark:text-[#e9edef]"
                        } ${
                          primeroDelGrupo
                            ? esCliente
                              ? "wa-burbuja-saliente"
                              : "wa-burbuja-entrante"
                            : ""
                        }`}
                      >
                        {!esCliente && (
                          <p className="mb-0.5 flex items-center gap-1 text-[12.5px] font-semibold text-[#008069] dark:text-[#00a884]">
                            {m.esBot && <Bot className="h-3.5 w-3.5" aria-hidden />}
                            {m.esBot ? "Auto-bot NEXTLI" : "NEXTLI"}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap break-words text-[14.2px] leading-[19px]">
                          {m.texto}
                          <span className="float-right ml-3 mt-[7px] inline-flex items-center gap-1 text-[11px] leading-none text-[#667781] dark:text-[#8696a0]">
                            {hora(m.creadoEn)}
                            {esCliente && (
                              <CheckCheck className="h-[18px] w-[18px] text-[#53bdeb]" aria-hidden />
                            )}
                          </span>
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={finRef} />
            </div>

            <form
              className="wa-fondo flex items-end gap-2 px-2 pb-2 pt-1"
              onSubmit={(e) => {
                e.preventDefault();
                enviarComoCliente(texto);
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
                  <span className="sr-only">Escribe como cliente simulado</span>
                  <textarea
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        enviarComoCliente(texto);
                      }
                    }}
                    rows={1}
                    placeholder="Mensaje"
                    className="max-h-32 min-h-11 w-full resize-y bg-transparent py-2.5 text-[15px] leading-snug text-[#111b21] outline-none placeholder:text-[#8696a0] dark:text-[#e9edef]"
                  />
                </label>
                <span
                  className="flex h-11 shrink-0 items-center pr-1 text-[#8696a0]"
                  aria-hidden
                >
                  <Paperclip className="h-6 w-6 -rotate-45" />
                </span>
              </div>
              {texto.trim() ? (
                <button
                  type="submit"
                  aria-label="Enviar como cliente simulado"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-white shadow-[0_1px_2px_rgba(11,20,26,0.25)] active:bg-[#008069]"
                >
                  <Send className="ml-0.5 h-6 w-6" aria-hidden />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Nota de voz no disponible en la simulación"
                  onClick={() =>
                    mostrarAviso(
                      "Las notas de voz no están disponibles en la simulación; escribe el mensaje del cliente.",
                      "info"
                    )
                  }
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-white shadow-[0_1px_2px_rgba(11,20,26,0.25)] active:bg-[#008069]"
                >
                  <Mic className="h-6 w-6" aria-hidden />
                </button>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
