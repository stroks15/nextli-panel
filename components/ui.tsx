"use client";

import { useState } from "react";
import type { EstadoPedido } from "@/lib/types";
import { etiquetaEstado } from "@/lib/types";

// Piezas de interfaz compartidas: diálogos propios (sin alert del navegador),
// insignias de estado y campos grandes pensados para celular.

export function InsigniaEstado({ estado }: { estado: EstadoPedido }) {
  const colores: Record<EstadoPedido, string> = {
    por_confirmar: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
    confirmado: "bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200",
    en_recoleccion: "bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200",
    recolectado: "bg-teal-100 text-teal-900 dark:bg-teal-900/40 dark:text-teal-200",
    en_cremacion: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200",
    en_entrega: "bg-indigo-100 text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-200",
    finalizado: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  };
  return (
    <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${colores[estado]}`}>
      {etiquetaEstado(estado)}
    </span>
  );
}

export function DialogoConfirmacion({
  abierto,
  titulo,
  mensaje,
  textoConfirmar = "Sí, continuar",
  textoCancelar = "Cancelar",
  onConfirmar,
  onCancelar,
}: {
  abierto: boolean;
  titulo: string;
  mensaje: string;
  textoConfirmar?: string;
  textoCancelar?: string;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
        <h3 className="text-lg font-bold">{titulo}</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{mensaje}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            onClick={onCancelar}
            className="min-h-12 rounded-2xl border border-slate-300 px-4 py-3 font-semibold dark:border-slate-600"
          >
            {textoCancelar}
          </button>
          <button
            onClick={onConfirmar}
            className="min-h-12 rounded-2xl bg-emerald-500 px-4 py-3 font-semibold text-white active:bg-emerald-600"
          >
            {textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Aviso({ texto, tipo = "ok" }: { texto: string; tipo?: "ok" | "error" | "info" }) {
  if (!texto) return null;
  const clases =
    tipo === "error"
      ? "bg-red-50 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-200 dark:border-red-800"
      : tipo === "info"
        ? "bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950 dark:text-sky-200 dark:border-sky-800"
        : "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800";
  return <div className={`rounded-2xl border px-4 py-3 text-sm leading-relaxed ${clases}`}>{texto}</div>;
}

export const claseInput =
  "w-full min-h-12 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 dark:border-slate-600 dark:bg-slate-800 dark:focus:ring-emerald-900";

export function Campo({
  etiqueta,
  children,
  ayuda,
}: {
  etiqueta: string;
  children: React.ReactNode;
  ayuda?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{etiqueta}</span>
      {children}
      {ayuda ? <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{ayuda}</span> : null}
    </label>
  );
}

export function Interruptor({
  activo,
  onCambiar,
  etiqueta,
}: {
  activo: boolean;
  onCambiar: (v: boolean) => void;
  etiqueta: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      onClick={() => onCambiar(!activo)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${activo ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"}`}
    >
      <span
        className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${activo ? "left-7" : "left-1"}`}
      />
    </button>
  );
}

export function useAvisoTemporal(): [string, (t: string) => void] {
  const [texto, setTexto] = useState("");
  const mostrar = (t: string) => {
    setTexto(t);
    window.setTimeout(() => setTexto(""), 6000);
  };
  return [texto, mostrar];
}

export function formatoFechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatoDinero(n: number | null): string {
  if (n === null || n === undefined) return "—";
  return "$" + n.toLocaleString("es-MX") + " MXN";
}
