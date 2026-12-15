"use client";

import { useEffect, useState } from "react";
import AutoBotTab from "@/components/AutoBotTab";
import ConexionTab from "@/components/ConexionTab";
import PedidosTab from "@/components/PedidosTab";
import SeguimientoTab from "@/components/SeguimientoTab";
import { usePanel } from "@/lib/store";

const PESTANAS = [
  { id: "pedidos", etiqueta: "Pedidos", icono: "🐾" },
  { id: "autobot", etiqueta: "Auto-Bot", icono: "💬" },
  { id: "seguimiento", etiqueta: "Seguimiento", icono: "🕊️" },
  { id: "conexion", etiqueta: "Conexión", icono: "🔗" },
] as const;

type Pestana = (typeof PESTANAS)[number]["id"];

export default function PaginaPanel() {
  const panel = usePanel();
  const [pestana, setPestana] = useState<Pestana>("pedidos");
  const [oscuro, setOscuro] = useState(false);

  useEffect(() => {
    const guardado = localStorage.getItem("nextli-panel-tema");
    const prefiereOscuro =
      guardado === "oscuro" ||
      (!guardado && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setOscuro(prefiereOscuro);
    document.documentElement.classList.toggle("dark", prefiereOscuro);
  }, []);

  const cambiarTema = () => {
    const nuevo = !oscuro;
    setOscuro(nuevo);
    document.documentElement.classList.toggle("dark", nuevo);
    localStorage.setItem("nextli-panel-tema", nuevo ? "oscuro" : "claro");
  };

  const porConfirmar = panel.datos?.pedidos.filter((p) => p.estado === "por_confirmar").length || 0;

  return (
    <div className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-28 pt-5">
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            NEXTLI <span className="text-emerald-600 dark:text-emerald-400">Panel operativo</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Pedidos activos y auto-bot de WhatsApp, con acompañamiento y respeto en cada paso.
          </p>
          {!panel.modoReal && (
            <span className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
              Modo demostración · datos de ejemplo en este dispositivo, no se envía nada real
            </span>
          )}
        </div>
        <button
          onClick={cambiarTema}
          aria-label="Cambiar modo oscuro"
          className="min-h-12 shrink-0 rounded-2xl border border-slate-300 px-4 py-2 text-lg dark:border-slate-600"
        >
          {oscuro ? "☀️" : "🌙"}
        </button>
      </header>

      {panel.cargando || !panel.datos ? (
        <p className="py-16 text-center text-slate-500">Cargando el panel…</p>
      ) : (
        <main>
          {pestana === "pedidos" && <PedidosTab panel={panel} />}
          {pestana === "autobot" && <AutoBotTab panel={panel} />}
          {pestana === "seguimiento" && <SeguimientoTab panel={panel} />}
          {pestana === "conexion" && <ConexionTab panel={panel} />}
        </main>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
        <div className="mx-auto grid max-w-3xl grid-cols-4">
          {PESTANAS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPestana(p.id)}
              className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 py-2 text-xs font-bold ${
                pestana === p.id
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <span className="text-xl leading-none">{p.icono}</span>
              {p.etiqueta}
              {p.id === "pedidos" && porConfirmar > 0 && (
                <span className="absolute right-1/2 top-1 translate-x-8 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                  {porConfirmar}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
