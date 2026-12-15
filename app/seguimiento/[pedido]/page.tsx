"use client";

import { use, useEffect, useState } from "react";
import { LineaTiempo } from "@/components/SeguimientoTab";
import { textoEstadoParaCliente } from "@/lib/plantillas";
import type { EstadoPedido, Pedido } from "@/lib/types";

// Vista pública de seguimiento para el tutor: /seguimiento/NXT-XXXX-XXXX
// Sin distracciones, con la línea de tiempo y la dedicatoria registrada.

interface DatosSeguimiento {
  codigo: string;
  mascota: string;
  tutor: string;
  servicio: string;
  estado: EstadoPedido;
  dedicatoria: string;
  actualizadoEn: string;
  creadoEn?: string;
  eventos?: { estado: EstadoPedido; creadoEn: string }[];
  demo?: boolean;
}

export default function PaginaSeguimiento({
  params,
}: {
  params: Promise<{ pedido: string }>;
}) {
  const { pedido: codigoCrudo } = use(params);
  const codigo = decodeURIComponent(codigoCrudo).toUpperCase();
  const [datos, setDatos] = useState<DatosSeguimiento | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  // Modo oscuro también en la vista pública (misma preferencia del panel
  // o la del sistema del tutor).
  useEffect(() => {
    const guardado = localStorage.getItem("nextli-panel-tema");
    const oscuro =
      guardado === "oscuro" ||
      (!guardado && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", oscuro);
  }, []);

  useEffect(() => {
    (async () => {
      // Primero la API pública (modo real o semilla demo del servidor).
      try {
        const r = await fetch(`/api/seguimiento/${encodeURIComponent(codigo)}`, {
          cache: "no-store",
        });
        if (r.ok) {
          setDatos((await r.json()) as DatosSeguimiento);
          setCargando(false);
          return;
        }
      } catch {
        /* sigue al respaldo local */
      }
      // Respaldo modo demostración: pedidos guardados en este dispositivo.
      try {
        const guardado = localStorage.getItem("nextli-panel-demo-v1");
        if (guardado) {
          const panel = JSON.parse(guardado) as { pedidos: Pedido[] };
          const p = panel.pedidos.find((x) => x.codigo === codigo);
          if (p) {
            setDatos({
              codigo: p.codigo,
              mascota: p.mascota,
              tutor: p.tutor,
              servicio: p.servicio,
              estado: p.estado,
              dedicatoria: p.dedicatoria,
              actualizadoEn: p.actualizadoEn,
              creadoEn: p.creadoEn,
              demo: true,
            });
            setCargando(false);
            return;
          }
        }
      } catch {
        /* sin datos locales */
      }
      setError(
        "No encontramos un pedido con ese código. Revisa que sea el código completo que te compartimos (formato NXT-XXXX-XXXX)."
      );
      setCargando(false);
    })();
  }, [codigo]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col px-4 py-10">
      <header className="text-center">
        <p className="text-sm font-bold uppercase tracking-widest text-emerald-600">NEXTLI</p>
        <h1 className="mt-1 text-2xl font-extrabold">Seguimiento de tu pedido</h1>
        <p className="mt-1 font-mono text-sm text-slate-500 dark:text-slate-400">{codigo}</p>
      </header>

      {cargando && <p className="py-16 text-center text-slate-500">Buscando tu pedido…</p>}
      {error && (
        <div className="mt-8 rounded-3xl border border-amber-200 bg-amber-50 p-5 text-center text-sm leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          {error}
        </div>
      )}
      {datos && (
        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h2 className="text-xl font-bold">
            {datos.mascota} · {datos.servicio}
          </h2>
          <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-300">
            {textoEstadoParaCliente({
              ...datos,
              actualizadoEn: datos.actualizadoEn,
            } as Pedido)}
          </p>
          {datos.dedicatoria && (
            <p className="mt-3 text-center text-lg italic text-slate-500 dark:text-slate-400">
              “{datos.dedicatoria}”
            </p>
          )}
          <div className="mt-6">
            <LineaTiempo
              estado={datos.estado}
              comunitaria={datos.servicio === "Cremación comunitaria"}
              creadoEn={datos.creadoEn}
              eventos={datos.eventos}
            />
          </div>
          {datos.demo && (
            <p className="mb-3 rounded-2xl bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
              Vista de demostración con datos de ejemplo.
            </p>
          )}
          <a
            href={`https://wa.me/525521889698?text=${encodeURIComponent(
              `Hola, soy ${datos.tutor}. Quisiera hablar con una persona sobre mi pedido ${datos.codigo}.`
            )}`}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-14 items-center justify-center rounded-2xl bg-emerald-500 px-5 py-3 font-bold text-white"
          >
            Escribir por WhatsApp a una persona
          </a>
          <p className="mt-4 text-center text-xs leading-relaxed text-slate-400">
            Estamos contigo en este momento. Puedes volver a esta página cuando lo necesites.
          </p>
        </section>
      )}
    </main>
  );
}
