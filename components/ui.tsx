"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { EstadoPedido } from "@/lib/types";
import { etiquetaEstado } from "@/lib/types";

// Piezas de interfaz compartidas: diálogos propios accesibles (rol dialog,
// Escape, foco inicial y trampa de Tab sencilla), insignias de estado y
// campos grandes pensados para celular. Sin alert() del navegador.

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

/** Comportamiento de diálogo: Escape cierra, foco inicial y Tab contenido. */
function useDialogoAccesible(abierto: boolean, onCerrar: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    const nodo = ref.current;
    const enfocables = () =>
      nodo
        ? Array.from(
            nodo.querySelectorAll<HTMLElement>(
              'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
            )
          ).filter((el) => !el.hasAttribute("disabled"))
        : [];
    const primero = enfocables()[0];
    (primero || nodo)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCerrar();
      } else if (e.key === "Tab") {
        const lista = enfocables();
        if (!lista.length) return;
        const primeroEl = lista[0];
        const ultimoEl = lista[lista.length - 1];
        if (e.shiftKey && document.activeElement === primeroEl) {
          e.preventDefault();
          ultimoEl.focus();
        } else if (!e.shiftKey && document.activeElement === ultimoEl) {
          e.preventDefault();
          primeroEl.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previo?.focus?.();
    };
  }, [abierto, onCerrar]);
  return ref;
}

export function DialogoConfirmacion({
  abierto,
  titulo,
  mensaje,
  textoConfirmar = "Sí, continuar",
  textoCancelar = "Cancelar",
  peligro = false,
  onConfirmar,
  onCancelar,
}: {
  abierto: boolean;
  titulo: string;
  mensaje: string;
  textoConfirmar?: string;
  textoCancelar?: string;
  peligro?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const ref = useDialogoAccesible(abierto, onCancelar);
  const idTitulo = useId();
  if (!abierto) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
      onClick={onCancelar}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl outline-none dark:bg-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id={idTitulo} className="text-lg font-bold">
          {titulo}
        </h3>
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
            className={`min-h-12 rounded-2xl px-4 py-3 font-semibold text-white ${
              peligro ? "bg-red-600 active:bg-red-700" : "bg-emerald-500 active:bg-emerald-600"
            }`}
          >
            {textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Modal de formulario accesible (nuevo pedido, editor de auto-bot). */
export function ModalFormulario({
  titulo,
  onCerrar,
  children,
}: {
  titulo: string;
  onCerrar: () => void;
  children: React.ReactNode;
}) {
  const ref = useDialogoAccesible(true, onCerrar);
  const idTitulo = useId();
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-black/50 p-3" onClick={onCerrar}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className="mx-auto my-4 w-full max-w-xl rounded-3xl bg-white p-5 shadow-xl outline-none dark:bg-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id={idTitulo} className="text-lg font-bold">
          {titulo}
        </h3>
        {children}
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
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={`rounded-2xl border px-4 py-3 text-sm leading-relaxed ${clases}`}>
      {texto}
    </div>
  );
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

export function useAvisoTemporal(): [
  { texto: string; tipo: "ok" | "error" | "info" },
  (t: string, tipo?: "ok" | "error" | "info") => void,
] {
  const [aviso, setAviso] = useState<{ texto: string; tipo: "ok" | "error" | "info" }>({
    texto: "",
    tipo: "ok",
  });
  const mostrar = (t: string, tipo: "ok" | "error" | "info" = "ok") => {
    setAviso({ texto: t, tipo });
    window.setTimeout(() => setAviso({ texto: "", tipo: "ok" }), 9000);
  };
  return [aviso, mostrar];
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
