"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  HeartHandshake,
  Link2,
  LoaderCircle,
  LogOut,
  MessageCircle,
  Moon,
  PawPrint,
  RefreshCw,
  ShieldAlert,
  Sun,
} from "lucide-react";
import AutoBotTab from "@/components/AutoBotTab";
import ChatsTab from "@/components/ChatsTab";
import ConexionTab from "@/components/ConexionTab";
import PedidosTab from "@/components/PedidosTab";
import SeguimientoTab from "@/components/SeguimientoTab";
import { Aviso, claseInput } from "@/components/ui";
import { usePanel } from "@/lib/store";

const PESTANAS = [
  { id: "pedidos", etiqueta: "Pedidos", Icono: PawPrint },
  { id: "chats", etiqueta: "Chats", Icono: MessageCircle },
  { id: "autobot", etiqueta: "Auto-Bot", Icono: Bot },
  { id: "seguimiento", etiqueta: "Seguimiento", Icono: HeartHandshake },
  { id: "conexion", etiqueta: "Conexión", Icono: Link2 },
] as const;

type Pestana = (typeof PESTANAS)[number]["id"];

interface EstadoSesion {
  modoReal: boolean;
  faltaPanelPassword: boolean;
  requiereLogin: boolean;
  autenticado: boolean;
}

function pestanaDesdeHash(): Pestana {
  const h = window.location.hash.replace("#", "");
  return (PESTANAS.some((p) => p.id === h) ? h : "pedidos") as Pestana;
}

function PantallaAcceso({ onEntrar }: { onEntrar: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const entrar = async () => {
    setEnviando(true);
    setError("");
    try {
      const r = await fetch("/api/sesion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || "No se pudo iniciar sesión.");
      }
      onEntrar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo iniciar sesión.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
          <PawPrint className="h-5 w-5" aria-hidden /> NEXTLI
        </p>
        <h1 className="mt-2 text-2xl font-extrabold">Panel operativo</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          Este panel contiene datos de familias en duelo. Escribe la contraseña de trabajador
          para entrar; la sesión queda guardada en este dispositivo por 7 días.
        </p>
        <form
          className="mt-5 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void entrar();
          }}
        >
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">Contraseña de trabajador</span>
            <input
              className={claseInput}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••"
            />
          </label>
          {error && <Aviso tipo="error" texto={error} />}
          <button
            type="submit"
            disabled={enviando || !password}
            className="min-h-14 rounded-2xl bg-emerald-500 px-5 py-3 text-base font-bold text-white active:bg-emerald-600 disabled:opacity-60"
          >
            {enviando ? "Entrando…" : "Entrar al panel"}
          </button>
        </form>
      </div>
    </main>
  );
}

function PantallaCerrada() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 shadow-sm dark:border-amber-800 dark:bg-amber-950">
        <p className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
          <ShieldAlert className="h-6 w-6" aria-hidden /> Panel cerrado por seguridad
        </p>
        <p className="mt-3 text-sm leading-relaxed text-amber-900 dark:text-amber-200">
          La base de datos ya está conectada, pero falta configurar la contraseña de trabajador.
          Agrega la variable <strong>PANEL_PASSWORD</strong> en Vercel (Settings → Environment
          Variables), vuelve a desplegar y entra con esa contraseña. Mientras tanto no se muestra
          ningún dato real.
        </p>
      </div>
    </main>
  );
}

function PanelApp({
  modoReal,
  onSalir,
}: {
  modoReal: boolean;
  onSalir: () => void;
}) {
  const panel = usePanel(modoReal);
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

  // Pestañas con hash en la URL: el botón atrás del teléfono regresa entre
  // pestañas y el enlace se puede compartir (#pedidos, #autobot, …).
  useEffect(() => {
    setPestana(pestanaDesdeHash());
    const onHash = () => setPestana(pestanaDesdeHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const cambiarPestana = (id: Pestana) => {
    if (window.location.hash !== `#${id}`) window.location.hash = id;
    setPestana(id);
  };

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
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight">
            <PawPrint className="h-7 w-7 text-emerald-600 dark:text-emerald-400" aria-hidden />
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
        <div className="flex shrink-0 gap-2">
          <button
            onClick={cambiarTema}
            aria-label={oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            className="flex min-h-12 items-center rounded-2xl border border-slate-300 px-3 py-2 dark:border-slate-600"
          >
            {oscuro ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
          </button>
          {panel.modoReal && (
            <button
              onClick={onSalir}
              aria-label="Salir del panel"
              className="flex min-h-12 items-center gap-1 rounded-2xl border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-600"
            >
              <LogOut className="h-5 w-5" aria-hidden /> Salir
            </button>
          )}
        </div>
      </header>

      {panel.error && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          <span className="flex-1">{panel.error}</span>
          <button
            onClick={() => void panel.reintentar()}
            className="flex min-h-11 items-center gap-1 rounded-xl bg-red-600 px-3 py-2 font-bold text-white"
          >
            <RefreshCw className="h-4 w-4" aria-hidden /> Reintentar
          </button>
        </div>
      )}

      {panel.cargando && !panel.datos ? (
        <p className="flex items-center justify-center gap-2 py-16 text-slate-500">
          <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> Cargando el panel…
        </p>
      ) : panel.datos ? (
        <main>
          {pestana === "pedidos" && <PedidosTab panel={panel} />}
          {pestana === "chats" && <ChatsTab panel={panel} />}
          {pestana === "autobot" && <AutoBotTab panel={panel} />}
          {pestana === "seguimiento" && <SeguimientoTab panel={panel} />}
          {pestana === "conexion" && <ConexionTab panel={panel} />}
        </main>
      ) : (
        !panel.error && <p className="py-16 text-center text-slate-500">Sin datos todavía.</p>
      )}

      <nav
        aria-label="Secciones del panel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {PESTANAS.map(({ id, etiqueta, Icono }) => (
            <button
              key={id}
              onClick={() => cambiarPestana(id)}
              aria-current={pestana === id ? "page" : undefined}
              className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 py-2 text-xs font-bold ${
                pestana === id
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Icono className="h-6 w-6" aria-hidden />
              {etiqueta}
              {id === "pedidos" && porConfirmar > 0 && (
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

export default function PaginaPanel() {
  const [sesion, setSesion] = useState<EstadoSesion | null>(null);
  const [errorSesion, setErrorSesion] = useState("");

  const revisarSesion = useCallback(async () => {
    try {
      const r = await fetch("/api/sesion", { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setSesion((await r.json()) as EstadoSesion);
      setErrorSesion("");
    } catch {
      setErrorSesion("No se pudo verificar la sesión. Revisa tu conexión e inténtalo de nuevo.");
    }
  }, []);

  useEffect(() => {
    void revisarSesion();
  }, [revisarSesion]);

  const salir = async () => {
    await fetch("/api/sesion", { method: "DELETE" }).catch(() => undefined);
    await revisarSesion();
  };

  if (!sesion) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
        {errorSesion ? (
          <div className="grid gap-3">
            <Aviso tipo="error" texto={errorSesion} />
            <button
              onClick={() => void revisarSesion()}
              className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 font-bold text-white"
            >
              <RefreshCw className="h-5 w-5" aria-hidden /> Reintentar
            </button>
          </div>
        ) : (
          <p className="flex items-center justify-center gap-2 py-16 text-slate-500">
            <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden /> Cargando el panel…
          </p>
        )}
      </main>
    );
  }

  if (sesion.faltaPanelPassword) return <PantallaCerrada />;
  if (sesion.requiereLogin && !sesion.autenticado) {
    return <PantallaAcceso onEntrar={() => void revisarSesion()} />;
  }
  return <PanelApp modoReal={sesion.modoReal} onSalir={() => void salir()} />;
}
