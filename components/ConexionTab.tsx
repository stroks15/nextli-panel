"use client";

import { useEffect, useState } from "react";
import { generarCodigoNXT } from "@/lib/codigo-nxt";
import type { Panel } from "@/lib/store";
import type { ConfigWhatsApp } from "@/lib/types";
import { Aviso, Campo, DialogoConfirmacion, claseInput, useAvisoTemporal } from "./ui";

export default function ConexionTab({ panel }: { panel: Panel }) {
  const [config, setConfig] = useState<ConfigWhatsApp | null>(null);
  const [estadoServidor, setEstadoServidor] = useState<{
    supabaseConfigurado: boolean;
    whatsappConfigurado: boolean;
    webhookUrl: string;
  } | null>(null);
  const [telefonoPrueba, setTelefonoPrueba] = useState("");
  const [aviso, mostrarAviso] = useAvisoTemporal();
  const [error, setError] = useState("");
  const [confirmarRestablecer, setConfirmarRestablecer] = useState(false);

  useEffect(() => {
    if (panel.datos && !config) setConfig(panel.datos.config);
  }, [panel.datos, config]);

  useEffect(() => {
    fetch("/api/conexion")
      .then((r) => r.json())
      .then(setEstadoServidor)
      .catch(() => undefined);
  }, []);

  if (!config) return null;
  const set = (k: keyof ConfigWhatsApp, v: string) =>
    setConfig((c) => (c ? { ...c, [k]: v } : c));
  const webhookUrl =
    estadoServidor?.webhookUrl ||
    (typeof window !== "undefined" ? `${window.location.origin}/api/webhook/whatsapp` : "");

  const copiar = async (texto: string, etiqueta: string) => {
    await navigator.clipboard.writeText(texto).catch(() => undefined);
    mostrarAviso(`${etiqueta} copiado.`);
  };

  const probarEnvio = async () => {
    setError("");
    if (!telefonoPrueba.trim()) {
      setError("Escribe un número de WhatsApp para la prueba (el tuyo).");
      return;
    }
    const r = await fetch("/api/conexion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion: "probar", telefono: telefonoPrueba }),
    });
    const j = await r.json().catch(() => ({}));
    if (j.ok) mostrarAviso("Mensaje de prueba enviado. Revisa tu WhatsApp.");
    else setError(j.error || "No se pudo enviar el mensaje de prueba.");
  };

  return (
    <section className="space-y-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="font-bold">Estado de la conexión</h2>
        <ul className="mt-3 space-y-2 text-sm">
          <li>
            {panel.modoReal ? "🟢" : "🟡"} Base de datos Supabase:{" "}
            {panel.modoReal
              ? "configurada (modo real)"
              : "sin configurar; el panel trabaja en modo demostración con datos locales"}
          </li>
          <li>
            {estadoServidor?.whatsappConfigurado ? "🟢" : "🟡"} WhatsApp Cloud API:{" "}
            {estadoServidor?.whatsappConfigurado
              ? "credenciales presentes en el servidor"
              : "faltan Phone Number ID y Access Token en el servidor; los mensajes se registran pero no se envían"}
          </li>
        </ul>
        {!panel.modoReal && (
          <button
            onClick={() => setConfirmarRestablecer(true)}
            className="mt-4 min-h-12 rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold dark:border-slate-600"
          >
            Restablecer datos de demostración
          </button>
        )}
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="font-bold">Datos de WhatsApp Cloud API (Meta)</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Estos datos se obtienen en Meta for Developers. El Access Token nunca se muestra
          completo y en producción debe vivir en las variables de entorno del servidor
          (WHATSAPP_ACCESS_TOKEN), no en esta pantalla.
        </p>
        <div className="mt-4 grid gap-3">
          <Campo etiqueta="Phone Number ID">
            <input className={claseInput} value={config.phoneNumberId} onChange={(e) => set("phoneNumberId", e.target.value)} placeholder="123456789012345" />
          </Campo>
          <Campo etiqueta="WhatsApp Business Account ID (WABA ID)">
            <input className={claseInput} value={config.wabaId} onChange={(e) => set("wabaId", e.target.value)} placeholder="123456789012345" />
          </Campo>
          <Campo etiqueta="Access Token (solo referencia local; en producción va en el servidor)">
            <input
              className={claseInput}
              type="password"
              autoComplete="off"
              value={config.accessToken}
              onChange={(e) => set("accessToken", e.target.value)}
              placeholder="••••••••••••"
            />
          </Campo>
          <Campo etiqueta="Verify Token (lo pegas en Meta al configurar el webhook)">
            <div className="flex gap-2">
              <input className={claseInput} value={config.verifyToken} onChange={(e) => set("verifyToken", e.target.value)} />
              <button
                onClick={() => set("verifyToken", "nextli-" + generarCodigoNXT().slice(4).toLowerCase())}
                className="min-h-12 shrink-0 rounded-2xl border border-slate-300 px-3 font-semibold dark:border-slate-600"
              >
                Generar
              </button>
              <button
                onClick={() => copiar(config.verifyToken, "Verify Token")}
                className="min-h-12 shrink-0 rounded-2xl border border-slate-300 px-3 font-semibold dark:border-slate-600"
              >
                Copiar
              </button>
            </div>
          </Campo>
          <Campo etiqueta="URL del webhook (pégala en Meta)">
            <div className="flex gap-2">
              <input className={claseInput} readOnly value={webhookUrl} />
              <button
                onClick={() => copiar(webhookUrl, "URL del webhook")}
                className="min-h-12 shrink-0 rounded-2xl border border-slate-300 px-3 font-semibold dark:border-slate-600"
              >
                Copiar
              </button>
            </div>
          </Campo>
          <button
            onClick={() => {
              panel.guardarConfig(config);
              mostrarAviso("Configuración guardada en este dispositivo.");
            }}
            className="min-h-14 rounded-2xl bg-emerald-500 px-5 py-3 font-bold text-white active:bg-emerald-600"
          >
            Guardar configuración
          </button>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="font-bold">Prueba de envío</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
          <input
            className={claseInput}
            inputMode="tel"
            placeholder="Tu número de WhatsApp (55 1234 5678)"
            value={telefonoPrueba}
            onChange={(e) => setTelefonoPrueba(e.target.value)}
          />
          <button onClick={probarEnvio} className="min-h-14 rounded-2xl bg-emerald-500 px-6 py-3 font-bold text-white active:bg-emerald-600">
            Enviar prueba
          </button>
        </div>
        {error && (
          <div className="mt-3">
            <Aviso tipo="error" texto={error} />
          </div>
        )}
        {aviso && (
          <div className="mt-3">
            <Aviso texto={aviso} />
          </div>
        )}
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="font-bold">Cómo conectar en Meta, paso a paso</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <li>Entra a developers.facebook.com con la cuenta de NEXTLI y crea una app tipo «Empresa».</li>
          <li>Agrega el producto «WhatsApp» y crea o vincula la cuenta de WhatsApp Business (WABA) con el número de NEXTLI.</li>
          <li>En «WhatsApp → Configuración de la API» copia el Phone Number ID y el WhatsApp Business Account ID, y pégalos arriba.</li>
          <li>Genera un token de acceso permanente con un usuario del sistema (permisos whatsapp_business_messaging y whatsapp_business_management) y guárdalo en el servidor como WHATSAPP_ACCESS_TOKEN. Nunca lo compartas por chat.</li>
          <li>En «WhatsApp → Configuración → Webhook» pega la URL del webhook de arriba y el Verify Token, y suscribe el campo «messages».</li>
          <li>Para escribirle al cliente fuera de la ventana de 24 horas desde su último mensaje, Meta exige plantillas de mensaje aprobadas: crea y manda a aprobar las plantillas de cada etapa (confirmado, recolección, despedida, entrega, cierre) con el mismo texto empático de la pestaña Auto-Bot.</li>
          <li>Publica el panel en Vercel con las variables de entorno del archivo .env.example y aplica la migración SQL en Supabase (ver README). Después usa «Enviar prueba» para confirmar.</li>
        </ol>
      </div>

      <DialogoConfirmacion
        abierto={confirmarRestablecer}
        titulo="Restablecer demostración"
        mensaje="Se borrarán los cambios de prueba guardados en este dispositivo y volverán los pedidos de ejemplo. No afecta ningún dato real."
        textoConfirmar="Sí, restablecer"
        onCancelar={() => setConfirmarRestablecer(false)}
        onConfirmar={() => {
          setConfirmarRestablecer(false);
          panel.restablecerDemo();
          mostrarAviso("Datos de demostración restablecidos.");
        }}
      />
    </section>
  );
}
