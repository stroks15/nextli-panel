"use client";

import { useMemo, useRef, useState } from "react";
import { Copy, Paperclip, Pencil, Plus, Trash2, X } from "lucide-react";
import { formatoTamano, validarAdjunto, LIMITES_ADJUNTOS } from "@/lib/adjuntos";
import { buscarAutoBot } from "@/lib/bot-engine";
import { clasificarMensaje, parsearMensajeConfigurador } from "@/lib/parser";
import { leerNotaRemisionPdf } from "@/lib/pdf-nota";
import { renderizarPlantilla, textoEstadoParaCliente } from "@/lib/plantillas";
import type { Panel } from "@/lib/store";
import type { AdjuntoBot, AutoBot } from "@/lib/types";
import { ESTADOS, etiquetaEstado } from "@/lib/types";
import {
  Aviso,
  Campo,
  DialogoConfirmacion,
  Interruptor,
  ModalFormulario,
  claseInput,
  useAvisoTemporal,
} from "./ui";

const VARIABLES = ["{pedido}", "{tutor}", "{mascota}", "{servicio}", "{hora}", "{fecha}"];

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function EditorBot({
  botInicial,
  panel,
  onCerrar,
  onAviso,
}: {
  botInicial: AutoBot;
  panel: Panel;
  onCerrar: () => void;
  onAviso: (t: string, tipo?: "ok" | "error" | "info") => void;
}) {
  const [bot, setBot] = useState<AutoBot>(structuredClone(botInicial));
  // Texto libre de disparadores: permite Enter y líneas vacías mientras se
  // escribe; se convierte a lista al guardar.
  const [textoDisparadores, setTextoDisparadores] = useState(
    botInicial.disparadores.join("\n")
  );
  const [error, setError] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const inputAdjunto = useRef<HTMLInputElement>(null);
  const set = (k: keyof AutoBot, v: unknown) => setBot((b) => ({ ...b, [k]: v }));

  const agregarAdjunto = async (archivo: File) => {
    const validacion = validarAdjunto(archivo.name, archivo.type, archivo.size);
    if (!validacion.ok) {
      setError(validacion.error);
      return;
    }
    if (panel.modoReal) {
      // Subida real a Supabase Storage vía API autenticada.
      setSubiendo(true);
      setError("");
      try {
        const adjunto = await panel.subirAdjunto(archivo, bot.id);
        setBot((b) => ({
          ...b,
          adjuntos: [...b.adjuntos, { ...adjunto, orden: b.adjuntos.length }],
        }));
        onAviso(`Adjunto «${archivo.name}» subido a Supabase Storage.`);
      } catch (e) {
        setError(
          `No se pudo subir el adjunto: ${e instanceof Error ? e.message : "error desconocido"}`
        );
      } finally {
        setSubiendo(false);
      }
      return;
    }
    const adjunto: AdjuntoBot = {
      id: uid(),
      nombre: archivo.name,
      tipo: validacion.limite.tipo,
      mime: archivo.type,
      tamano: archivo.size,
      url: URL.createObjectURL(archivo),
      caption: "",
      orden: bot.adjuntos.length,
    };
    setBot((b) => ({ ...b, adjuntos: [...b.adjuntos, adjunto] }));
    setError(
      "Adjunto agregado en modo demostración: se guarda su ficha local y se muestra en el simulador; no se envía nada real."
    );
  };

  const quitarAdjunto = async (adjunto: AdjuntoBot) => {
    setBot((b) => ({ ...b, adjuntos: b.adjuntos.filter((x) => x.id !== adjunto.id) }));
    if (panel.modoReal) {
      try {
        await panel.eliminarAdjuntoArchivo(adjunto);
      } catch (e) {
        setError(
          `El adjunto se quitó de la lista, pero no se pudo borrar el archivo de Storage: ${e instanceof Error ? e.message : "error"}`
        );
      }
    }
  };

  const guardar = async () => {
    const disparadores = textoDisparadores
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    if (!bot.nombre.trim()) return setError("Ponle un nombre interno al auto-bot.");
    if (!bot.plantilla.trim()) return setError("La plantilla del mensaje no puede quedar vacía.");
    if (bot.tipo === "palabra_clave" && disparadores.length === 0)
      return setError("Agrega al menos una palabra o frase disparadora.");
    try {
      await panel.guardarBot({ ...bot, disparadores });
      onAviso(`Auto-bot «${bot.nombre}» guardado.`);
      onCerrar();
    } catch (e) {
      setError(`No se pudo guardar: ${e instanceof Error ? e.message : "error desconocido"}`);
    }
  };

  return (
    <ModalFormulario titulo={bot.esBase ? "Editar plantilla base" : "Auto-bot"} onCerrar={onCerrar}>
        <div className="mt-4 grid gap-3">
          <Campo etiqueta="Nombre interno">
            <input className={claseInput} value={bot.nombre} onChange={(e) => set("nombre", e.target.value)} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Tipo">
              <select
                className={claseInput}
                value={bot.tipo}
                disabled={bot.esBase}
                onChange={(e) => set("tipo", e.target.value)}
              >
                <option value="etapa">Etapa de pedido</option>
                <option value="palabra_clave">Palabra clave</option>
              </select>
            </Campo>
            {bot.tipo === "etapa" ? (
              <Campo etiqueta="Etapa que lo dispara">
                <select
                  className={claseInput}
                  value={bot.etapa}
                  disabled={bot.esBase}
                  onChange={(e) => set("etapa", e.target.value)}
                >
                  {ESTADOS.filter((e) => e.id !== "por_confirmar").map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.etiqueta}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : (
              <Campo etiqueta="Coincidencia">
                <select className={claseInput} value={bot.coincidencia} onChange={(e) => set("coincidencia", e.target.value)}>
                  <option value="contiene">Contiene</option>
                  <option value="exacta">Exacta</option>
                  <option value="empieza_con">Empieza con</option>
                </select>
              </Campo>
            )}
          </div>
          {bot.tipo === "palabra_clave" && (
            <Campo etiqueta="Palabras o frases disparadoras (una por línea)">
              <textarea
                className={claseInput}
                rows={3}
                value={textoDisparadores}
                onChange={(e) => setTextoDisparadores(e.target.value)}
                placeholder={"catálogo\nurnas\nmodelos"}
              />
            </Campo>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Prioridad (menor = primero)">
              <input
                className={claseInput}
                type="number"
                value={bot.prioridad}
                onChange={(e) => set("prioridad", Number(e.target.value) || 50)}
              />
            </Campo>
            <Campo etiqueta="Espera por contacto (minutos)">
              <input
                className={claseInput}
                type="number"
                min={0}
                value={bot.cooldownMinutos}
                onChange={(e) => set("cooldownMinutos", Math.max(0, Number(e.target.value) || 0))}
              />
            </Campo>
          </div>
          <Campo
            etiqueta="Plantilla del mensaje"
            ayuda={`Variables disponibles: ${VARIABLES.join(" ")}`}
          >
            <textarea
              className={claseInput}
              rows={6}
              value={bot.plantilla}
              onChange={(e) => set("plantilla", e.target.value)}
            />
          </Campo>
          <div className="flex flex-wrap gap-2">
            {VARIABLES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => set("plantilla", bot.plantilla + " " + v)}
                className="rounded-full border border-emerald-300 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-700 dark:text-emerald-300"
              >
                + {v}
              </button>
            ))}
            {bot.plantillaOriginal && bot.plantilla !== bot.plantillaOriginal && (
              <button
                type="button"
                onClick={() => set("plantilla", bot.plantillaOriginal)}
                className="rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold dark:border-slate-600"
              >
                Restaurar texto original
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 p-3 dark:border-slate-600">
            <p className="text-sm font-bold">Archivos adjuntos</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {LIMITES_ADJUNTOS.map((l) => l.etiqueta).join(" · ")}
            </p>
            {bot.adjuntos.map((a, i) => (
              <div key={a.id} className="mt-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-700/50">
                <p className="text-sm font-semibold">
                  {a.nombre} <span className="font-normal text-slate-500">({a.tipo}, {formatoTamano(a.tamano)})</span>
                </p>
                {a.tipo === "image" && a.url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.url} alt={a.nombre} className="mt-2 max-h-40 rounded-xl" />
                )}
                {a.tipo === "video" && a.url && <video src={a.url} controls className="mt-2 max-h-40 rounded-xl" />}
                {a.tipo === "audio" && a.url && <audio src={a.url} controls className="mt-2 w-full" />}
                <input
                  className={claseInput + " mt-2"}
                  placeholder="Texto que acompaña al archivo (caption, opcional)"
                  value={a.caption}
                  onChange={(e) => {
                    const copia = [...bot.adjuntos];
                    copia[i] = { ...copia[i], caption: e.target.value };
                    set("adjuntos", copia);
                  }}
                />
                <button
                  type="button"
                  onClick={() => void quitarAdjunto(a)}
                  className="mt-2 flex items-center gap-1 text-sm font-semibold text-red-600"
                >
                  <X className="h-4 w-4" aria-hidden /> Quitar adjunto
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={subiendo}
              onClick={() => inputAdjunto.current?.click()}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-400 px-4 py-3 font-bold text-emerald-700 disabled:opacity-60 dark:text-emerald-300"
            >
              <Paperclip className="h-5 w-5" aria-hidden />
              {subiendo
                ? "Subiendo archivo…"
                : panel.modoReal
                  ? "Adjuntar archivo (se sube a Supabase Storage)"
                  : "Adjuntar archivo (PDF, video, imagen o audio)"}
            </button>
            <input
              ref={inputAdjunto}
              type="file"
              accept=".pdf,.mp4,.3gp,.jpg,.jpeg,.png,.webp,.ogg,.mp3,.m4a"
              className="hidden"
              onChange={(e) => {
                const a = e.target.files?.[0];
                if (a) void agregarAdjunto(a);
                e.target.value = "";
              }}
            />
            <label className="mt-3 flex items-center justify-between gap-3 text-sm font-semibold">
              Orden: primero el mensaje y después el adjunto
              <Interruptor
                activo={bot.mensajePrimero}
                onCambiar={(v) => set("mensajePrimero", v)}
                etiqueta="Orden de envío"
              />
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Apagado = se envía el archivo con su caption y después el mensaje.
            </p>
          </div>

          <label className="flex items-center justify-between gap-3 text-sm font-semibold">
            Auto-bot activo
            <Interruptor activo={bot.activo} onCambiar={(v) => set("activo", v)} etiqueta="Activo" />
          </label>

          {error && <Aviso tipo="error" texto={error} />}
          <div className="grid grid-cols-2 gap-3">
            <button onClick={onCerrar} className="min-h-14 rounded-2xl border border-slate-300 px-4 py-3 font-semibold dark:border-slate-600">
              Cancelar
            </button>
            <button onClick={guardar} className="min-h-14 rounded-2xl bg-emerald-500 px-4 py-3 font-bold text-white active:bg-emerald-600">
              Guardar
            </button>
          </div>
        </div>
    </ModalFormulario>
  );
}

function Simulador({ panel }: { panel: Panel }) {
  const [texto, setTexto] = useState("Hola, ¿cuánto cuesta la cremación para un perrito de 5 kg?");
  const [resultado, setResultado] = useState<string>("");
  const [avisoPdf, setAvisoPdf] = useState("");
  const inputPdf = useRef<HTMLInputElement>(null);
  const bots = panel.datos?.bots || [];
  const pedidos = panel.datos?.pedidos || [];

  const ejemplos: { etiqueta: string; texto: string }[] = [
    { etiqueta: "Consulta de precios", texto: "Hola, ¿cuánto cuesta la cremación individual?" },
    { etiqueta: "Consulta de estatus", texto: "NXT-7K3P-9Q2M" },
    { etiqueta: "Palabra clave: catálogo", texto: "Hola, ¿me comparten el catálogo de urnas?" },
    {
      etiqueta: "Pedido del configurador",
      texto:
        "*NOTA DE TU SOLICITUD NEXTLI*\n\n*LEVANTAMIENTO DE ORDEN — NEXTLI*\n*Número de pedido:* NXT-3F6H-8K2P\n------------------------------\n*Servicio:* Cremación Individual\n*Mascota:* Toby\n*Especie / raza:* Perro / Poodle\n*Color:* Blanco\n*Edad:* 9 años\n*Urna:* Urna Luna Pewter\n*Tamaño / peso:* Chico (0–10 kg)\n*Adicionales:* Ninguno\n*Total estimado:* $1,750 MXN\n\n*DATOS DEL CLIENTE*\n*Propietario:* Luis Herrera\n*Teléfono:* 5511223344\n*Dirección:* Calle Juárez 10, Ciudad de México\n*Frase:* Gracias por tu amor.",
    },
    {
      etiqueta: "Mensaje emocional",
      texto: "No puedo con esto, estoy llorando mucho, mi perrita se murió hoy y no sé qué hacer",
    },
  ];

  const probar = () => {
    const clasificacion = clasificarMensaje(texto);
    const lineas: string[] = [];
    if (clasificacion === "pedido_configurador") {
      const campos = parsearMensajeConfigurador(texto);
      lineas.push(
        `Clasificación: pedido del configurador. Entraría a la bandeja «Por confirmar» (nunca activo sin confirmación oficial) con código ${campos?.codigo || "—"}, mascota ${campos?.mascota || "—"}, tutor ${campos?.tutor || "—"}, servicio ${campos?.servicio || "—"}.`
      );
    } else if (clasificacion === "consulta_estado") {
      const codigo = texto.toUpperCase().match(/NXT-[A-Z0-9]{4}-[A-Z0-9]{4}/)?.[0];
      const pedido = pedidos.find((p) => p.codigo === codigo);
      lineas.push(
        pedido
          ? `Clasificación: consulta de estatus. El bot respondería:\n«${textoEstadoParaCliente(pedido)}»`
          : "Clasificación: consulta de estatus, pero ese código no existe en los pedidos actuales; el bot pediría revisarlo sin crear pedido nuevo."
      );
    } else if (clasificacion === "emocional") {
      lineas.push(
        "Clasificación: expresión emocional. Silencio respetuoso: el bot se pausa en este chat, la tarjeta se marca «Requiere acompañamiento humano» y responde una persona. No se envía respuesta automática."
      );
    } else {
      if (clasificacion === "consulta_precio") {
        lineas.push(
          "Clasificación: consulta de precios/dudas. Queda en «Por confirmar»; NO crea pedido activo."
        );
      }
      const ejemplo = pedidos[0] || { tutor: "María", mascota: "Kira", codigo: "NXT-7K3P-9Q2M", servicio: "Cremación individual" };
      const r = buscarAutoBot(texto, bots, ejemplo);
      if (r) {
        lineas.push(`Auto-bot que respondería: «${r.bot.nombre}».\nMensaje:\n«${r.mensaje}»`);
        if (r.bot.adjuntos.length) {
          lineas.push(
            `Adjuntos que enviaría (${r.bot.mensajePrimero ? "después del mensaje" : "antes, con caption"}): ` +
              r.bot.adjuntos.map((a) => `${a.nombre} (${a.tipo}${a.caption ? `, caption: «${a.caption}»` : ""})`).join(", ")
          );
        }
      } else {
        lineas.push("Ningún auto-bot por palabra clave coincide; no se enviaría respuesta automática.");
      }
    }
    setResultado(lineas.join("\n\n"));
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <h3 className="font-bold">Simulador de mensajes</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Prueba qué haría el bot sin enviar nada real.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {ejemplos.map((e) => (
          <button
            key={e.etiqueta}
            onClick={() => setTexto(e.texto)}
            className="rounded-full border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-600"
          >
            {e.etiqueta}
          </button>
        ))}
      </div>
      <textarea className={claseInput + " mt-3"} rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={probar} className="min-h-14 rounded-2xl bg-emerald-500 px-4 py-3 font-bold text-white active:bg-emerald-600">
          Probar mensaje
        </button>
        <button
          onClick={() => inputPdf.current?.click()}
          className="min-h-14 rounded-2xl border-2 border-emerald-500 px-4 py-3 font-bold text-emerald-700 dark:text-emerald-300"
        >
          Probar lectura de PDF
        </button>
        <input
          ref={inputPdf}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={async (e) => {
            const a = e.target.files?.[0];
            if (a) {
              const r = await leerNotaRemisionPdf(a);
              setAvisoPdf(
                r.aviso +
                  ` Campos detectados: ${JSON.stringify(r.campos)}`
              );
            }
            e.target.value = "";
          }}
        />
      </div>
      {avisoPdf && (
        <div className="mt-3">
          <Aviso tipo="info" texto={avisoPdf} />
        </div>
      )}
      {resultado && (
        <pre className="mt-3 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed dark:bg-slate-700/50">
          {resultado}
        </pre>
      )}
    </div>
  );
}

export default function AutoBotTab({ panel }: { panel: Panel }) {
  const [editando, setEditando] = useState<AutoBot | null>(null);
  const [eliminar, setEliminar] = useState<AutoBot | null>(null);
  const [aviso, mostrarAviso] = useAvisoTemporal();
  const bots = useMemo(
    () => [...(panel.datos?.bots || [])].sort((a, b) => a.prioridad - b.prioridad),
    [panel.datos]
  );

  const nuevoBot = (): AutoBot => ({
    id: uid(),
    nombre: "",
    tipo: "palabra_clave",
    etapa: "",
    disparadores: [],
    coincidencia: "contiene",
    prioridad: 50,
    cooldownMinutos: 30,
    activo: true,
    plantilla: "Hola, {tutor}. ",
    plantillaOriginal: "",
    mensajePrimero: true,
    adjuntos: [],
    esBase: false,
  });

  return (
    <section className="space-y-4">
      <button
        onClick={() => setEditando(nuevoBot())}
        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-base font-bold text-white shadow-sm active:bg-emerald-600"
      >
        <Plus className="h-5 w-5" aria-hidden /> Nuevo Auto-Bot
      </button>
      {aviso.texto && <Aviso tipo={aviso.tipo} texto={aviso.texto} />}

      <div className="space-y-3">
        {bots.map((bot) => (
          <article
            key={bot.id}
            className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-bold">{bot.nombre}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {bot.tipo === "etapa"
                    ? `Etapa: ${bot.etapa ? etiquetaEstado(bot.etapa) : "—"}`
                    : `Palabra clave (${bot.coincidencia.replace("_", " ")}): ${bot.disparadores.join(", ") || "—"}`}
                  {" · "}Prioridad {bot.prioridad}
                  {bot.cooldownMinutos ? ` · Espera ${bot.cooldownMinutos} min` : ""}
                  {bot.adjuntos.length ? ` · ${bot.adjuntos.length} adjunto(s)` : ""}
                </p>
              </div>
              <Interruptor
                activo={bot.activo}
                etiqueta={`Activar ${bot.nombre}`}
                onCambiar={(v) =>
                  panel
                    .guardarBot({ ...bot, activo: v })
                    .catch((e) =>
                      mostrarAviso(
                        `No se pudo cambiar el estado: ${e instanceof Error ? e.message : "error"}`,
                        "error"
                      )
                    )
                }
              />
            </div>
            <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {renderizarPlantilla(bot.plantilla, {
                tutor: "María",
                mascota: "Kira",
                codigo: "NXT-7K3P-9Q2M",
                servicio: "Cremación individual",
              })}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => setEditando(bot)}
                className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl bg-emerald-500 px-4 py-2 font-bold text-white active:bg-emerald-600"
              >
                <Pencil className="h-4 w-4" aria-hidden /> Editar
              </button>
              <button
                onClick={async () => {
                  try {
                    await panel.guardarBot({
                      ...structuredClone(bot),
                      id: uid(),
                      nombre: bot.nombre + " (copia)",
                      // La copia no comparte archivos de Storage con el original.
                      adjuntos: bot.adjuntos.map((a) => ({ ...a, id: uid(), storagePath: "" })),
                      esBase: false,
                      plantillaOriginal: "",
                    });
                    mostrarAviso(`Auto-bot «${bot.nombre}» duplicado.`);
                  } catch (e) {
                    mostrarAviso(
                      `No se pudo duplicar: ${e instanceof Error ? e.message : "error"}`,
                      "error"
                    );
                  }
                }}
                className="flex min-h-12 items-center gap-1 rounded-2xl border border-slate-300 px-4 py-2 font-semibold dark:border-slate-600"
              >
                <Copy className="h-4 w-4" aria-hidden /> Duplicar
              </button>
              {!bot.esBase && (
                <button
                  onClick={() => setEliminar(bot)}
                  className="flex min-h-12 items-center gap-1 rounded-2xl border border-red-300 px-4 py-2 font-semibold text-red-600 dark:border-red-800"
                >
                  <Trash2 className="h-4 w-4" aria-hidden /> Eliminar
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      <Simulador panel={panel} />

      {editando && (
        <EditorBot
          botInicial={editando}
          panel={panel}
          onCerrar={() => setEditando(null)}
          onAviso={mostrarAviso}
        />
      )}
      <DialogoConfirmacion
        abierto={Boolean(eliminar)}
        titulo="Eliminar auto-bot"
        mensaje={`Se eliminará «${eliminar?.nombre}» y dejará de responder. Esta acción no se puede deshacer.`}
        textoConfirmar="Sí, eliminar"
        peligro
        onCancelar={() => setEliminar(null)}
        onConfirmar={async () => {
          try {
            if (eliminar) await panel.eliminarBot(eliminar.id);
            mostrarAviso("Auto-bot eliminado.", "info");
          } catch (e) {
            mostrarAviso(
              `No se pudo eliminar: ${e instanceof Error ? e.message : "error"}`,
              "error"
            );
          } finally {
            setEliminar(null);
          }
        }}
      />
    </section>
  );
}
