"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Search } from "lucide-react";
import { normalizarCodigoNXT } from "@/lib/codigo-nxt";
import type { Panel } from "@/lib/store";
import type { EstadoPedido, Pedido, PedidoEvento } from "@/lib/types";
import { Aviso, claseInput, formatoFechaHora, useAvisoTemporal } from "./ui";

export const PASOS_SEGUIMIENTO: { estado: EstadoPedido; etiqueta: string }[] = [
  { estado: "confirmado", etiqueta: "Confirmado" },
  { estado: "en_recoleccion", etiqueta: "En recolección" },
  { estado: "recolectado", etiqueta: "Recolectado" },
  { estado: "en_cremacion", etiqueta: "En despedida" },
  { estado: "en_entrega", etiqueta: "En entrega" },
  { estado: "finalizado", etiqueta: "Acompañamiento concluido" },
];

export function LineaTiempo({
  estado,
  comunitaria,
  eventos,
  creadoEn,
}: {
  estado: EstadoPedido;
  comunitaria?: boolean;
  /** Fechas por paso (eventos del pedido) para mostrar cuándo ocurrió cada uno. */
  eventos?: { estado: EstadoPedido; creadoEn: string }[];
  creadoEn?: string;
}) {
  const fechaPorEstado = new Map<EstadoPedido, string>();
  for (const e of eventos || []) fechaPorEstado.set(e.estado, e.creadoEn);
  if (creadoEn && !fechaPorEstado.has("confirmado")) {
    // El registro inicial también cuenta como referencia del primer paso.
    fechaPorEstado.set("confirmado", creadoEn);
  }
  const pasos = PASOS_SEGUIMIENTO.map((p) =>
    comunitaria && p.estado === "en_entrega"
      ? { estado: "en_entrega" as EstadoPedido, etiqueta: "Certificado listo" }
      : p
  ).filter((p) => !(comunitaria && p.estado === "finalizado"));
  const indiceActual =
    estado === "por_confirmar"
      ? -1
      : pasos.findIndex((p) => p.estado === estado);
  const indice =
    comunitaria && estado === "finalizado" ? pasos.length - 1 : indiceActual;
  return (
    <ol className="space-y-0">
      {pasos.map((paso, i) => {
        const hecho = i < indice || estado === "finalizado";
        const actual = i === indice && estado !== "finalizado";
        return (
          <li key={paso.estado} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                  hecho
                    ? "bg-emerald-500 text-white"
                    : actual
                      ? "bg-emerald-100 text-emerald-800 ring-2 ring-emerald-500 dark:bg-emerald-900 dark:text-emerald-100"
                      : "bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400"
                }`}
              >
                {hecho ? <Check className="h-4 w-4" aria-hidden /> : i + 1}
              </span>
              {i < pasos.length - 1 && (
                <span className={`h-8 w-0.5 ${hecho ? "bg-emerald-500" : "bg-slate-200 dark:bg-slate-700"}`} />
              )}
            </div>
            <div className="pb-6 pt-1">
              <p
                className={`text-base ${
                  actual ? "font-bold" : hecho ? "font-semibold" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {paso.etiqueta}
                {actual && <span className="ml-2 text-sm font-semibold text-emerald-600">· paso actual</span>}
              </p>
              {(hecho || actual) && fechaPorEstado.get(paso.estado) && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatoFechaHora(fechaPorEstado.get(paso.estado) as string)}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function SeguimientoTab({ panel }: { panel: Panel }) {
  const [codigo, setCodigo] = useState("");
  const [encontrado, setEncontrado] = useState<Pedido | null>(null);
  const [aviso, mostrarAviso] = useAvisoTemporal();
  const [error, setError] = useState("");

  const buscar = () => {
    const normalizado = normalizarCodigoNXT(codigo);
    if (!normalizado) {
      setError("Escribe el código completo con formato NXT-XXXX-XXXX.");
      setEncontrado(null);
      return;
    }
    setError("");
    const pedido = panel.datos?.pedidos.find((p) => p.codigo === normalizado) || null;
    setEncontrado(pedido);
    if (!pedido) setError(`No encontramos un pedido con el código ${normalizado}.`);
  };

  const enlace = encontrado
    ? `${window.location.origin}/seguimiento/${encontrado.codigo}`
    : "";

  return (
    <section className="space-y-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="font-bold">Seguimiento de un pedido</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Busca por el código del cliente y comparte su enlace público de seguimiento. El cliente
          también puede consultar escribiendo su código por WhatsApp.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
          <input
            className={claseInput}
            placeholder="NXT-XXXX-XXXX"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            autoCapitalize="characters"
          />
          <button onClick={buscar} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3 font-bold text-white active:bg-emerald-600">
            <Search className="h-5 w-5" aria-hidden /> Buscar
          </button>
        </div>
        {error && (
          <div className="mt-3">
            <Aviso tipo="error" texto={error} />
          </div>
        )}
        {aviso.texto && (
          <div className="mt-3">
            <Aviso tipo={aviso.tipo} texto={aviso.texto} />
          </div>
        )}
      </div>

      {encontrado && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <p className="font-mono font-bold">{encontrado.codigo}</p>
          <h3 className="mt-1 text-xl font-bold">
            {encontrado.mascota} · {encontrado.servicio}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Tutor: {encontrado.tutor} · Última actualización {formatoFechaHora(encontrado.actualizadoEn)}
          </p>
          {encontrado.dedicatoria && (
            <p className="mt-2 italic text-slate-600 dark:text-slate-300">“{encontrado.dedicatoria}”</p>
          )}
          <div className="mt-5">
            <LineaTiempo
              estado={encontrado.estado}
              comunitaria={encontrado.servicio === "Cremación comunitaria"}
              creadoEn={encontrado.creadoEn}
              eventos={(panel.datos?.eventos || [])
                .filter((e: PedidoEvento) => e.pedidoId === encontrado.id || e.codigo === encontrado.codigo)
                .map((e) => ({ estado: e.estado, creadoEn: e.creadoEn }))}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(enlace);
                  mostrarAviso("Enlace de seguimiento copiado: " + enlace);
                } catch {
                  mostrarAviso("No se pudo copiar automáticamente; el enlace es: " + enlace, "info");
                }
              }}
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-emerald-500 px-4 py-3 font-bold text-emerald-700 dark:text-emerald-300"
            >
              <Copy className="h-5 w-5" aria-hidden /> Copiar enlace para el cliente
            </button>
            <a
              href={enlace}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 font-bold text-white"
            >
              <ExternalLink className="h-5 w-5" aria-hidden /> Abrir vista del cliente
            </a>
          </div>
        </div>
      )}

      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h3 className="font-bold">Actividad reciente</h3>
        <ul className="mt-3 space-y-3">
          {(panel.datos?.log || []).slice(0, 30).map((m) => (
            <li key={m.id} className="border-b border-slate-100 pb-3 text-sm last:border-0 dark:border-slate-700">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                {m.direccion === "entrante" ? "Entrante" : m.direccion === "saliente" ? "Saliente" : "Sistema"}
                {m.codigo ? ` · ${m.codigo}` : ""} · {formatoFechaHora(m.creadoEn)}
              </p>
              <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">{m.texto}</p>
            </li>
          ))}
          {(panel.datos?.log || []).length === 0 && (
            <li className="text-sm text-slate-500">Aún no hay actividad registrada.</li>
          )}
        </ul>
      </div>
    </section>
  );
}
