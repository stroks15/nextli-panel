"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  Send,
  ServerCog,
} from "lucide-react";
import { generarCodigoNXT } from "@/lib/codigo-nxt";
import type { Panel } from "@/lib/store";
import SimuladorClientes from "./SimuladorClientes";
import { Aviso, Campo, DialogoConfirmacion, claseInput, useAvisoTemporal } from "./ui";

interface EstadoServidor {
  modoReal: boolean;
  supabaseConfigurado: boolean;
  whatsappConfigurado: boolean;
  webhookUrl: string;
  verifyToken: string;
  verifyTokenConfigurado: boolean;
  accessTokenConfigurado: boolean;
  appSecretConfigurado: boolean;
  panelPasswordConfigurado: boolean;
  config: { phoneNumberId: string; wabaId: string };
}

function FilaEstado({ ok, texto }: { ok: boolean; texto: string }) {
  return (
    <li className="flex items-start gap-2">
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
      ) : (
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" aria-hidden />
      )}
      <span>{texto}</span>
    </li>
  );
}

export default function ConexionTab({ panel }: { panel: Panel }) {
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [cargado, setCargado] = useState(false);
  const [estadoServidor, setEstadoServidor] = useState<EstadoServidor | null>(null);
  const [errorEstado, setErrorEstado] = useState("");
  const [candidatoVerify, setCandidatoVerify] = useState("");
  const [telefonoPrueba, setTelefonoPrueba] = useState("");
  const [aviso, mostrarAviso] = useAvisoTemporal();
  const [error, setError] = useState("");
  const [confirmarRestablecer, setConfirmarRestablecer] = useState(false);

  useEffect(() => {
    if (panel.datos && !cargado) {
      setPhoneNumberId(panel.datos.config.phoneNumberId || "");
      setWabaId(panel.datos.config.wabaId || "");
      setCargado(true);
    }
  }, [panel.datos, cargado]);

  useEffect(() => {
    fetch("/api/conexion", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) {
          const j = (await r.json().catch(() => ({}))) as { error?: string };
          throw new Error(j.error || `HTTP ${r.status}`);
        }
        return r.json() as Promise<EstadoServidor>;
      })
      .then(setEstadoServidor)
      .catch((e) =>
        setErrorEstado(
          `No se pudo leer el estado del servidor: ${e instanceof Error ? e.message : "error"}`
        )
      );
  }, []);

  const webhookUrl =
    estadoServidor?.webhookUrl ||
    (typeof window !== "undefined" ? `${window.location.origin}/api/webhook/whatsapp` : "");

  const copiar = async (texto: string, etiqueta: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      mostrarAviso(`${etiqueta} copiado.`);
    } catch {
      mostrarAviso(`No se pudo copiar automáticamente; cópialo a mano: ${texto}`, "info");
    }
  };

  const guardar = async () => {
    setError("");
    try {
      await panel.guardarConfig({
        phoneNumberId,
        wabaId,
        verifyToken: estadoServidor?.verifyToken || "",
      });
      mostrarAviso(
        panel.modoReal
          ? "Configuración guardada en el servidor (tabla config_whatsapp)."
          : "Configuración guardada solo en este dispositivo (modo demostración)."
      );
    } catch (e) {
      setError(`No se pudo guardar: ${e instanceof Error ? e.message : "error desconocido"}`);
    }
  };

  const probarEnvio = async () => {
    setError("");
    if (!telefonoPrueba.trim()) {
      setError("Escribe un número de WhatsApp para la prueba (el tuyo).");
      return;
    }
    try {
      const r = await fetch("/api/conexion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "probar", telefono: telefonoPrueba }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (j.ok) mostrarAviso("Mensaje de prueba enviado. Revisa tu WhatsApp.");
      else setError(j.error || "No se pudo enviar el mensaje de prueba.");
    } catch (e) {
      setError(`No se pudo enviar la prueba: ${e instanceof Error ? e.message : "error de red"}`);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="flex items-center gap-2 font-bold">
          <ServerCog className="h-5 w-5 text-emerald-600" aria-hidden /> Estado de la conexión
        </h2>
        {errorEstado && (
          <div className="mt-3">
            <Aviso tipo="error" texto={errorEstado} />
          </div>
        )}
        <ul className="mt-3 space-y-2 text-sm">
          <FilaEstado
            ok={panel.modoReal}
            texto={
              panel.modoReal
                ? "Base de datos Supabase: configurada (modo real, con login de trabajador)."
                : "Base de datos Supabase: sin configurar; el panel trabaja en modo demostración con datos locales."
            }
          />
          <FilaEstado
            ok={Boolean(estadoServidor?.whatsappConfigurado)}
            texto={
              estadoServidor?.whatsappConfigurado
                ? "WhatsApp Cloud API: credenciales presentes en el servidor."
                : "WhatsApp Cloud API: faltan Phone Number ID y Access Token en el servidor; los mensajes se registran pero no se envían."
            }
          />
          <FilaEstado
            ok={Boolean(estadoServidor?.appSecretConfigurado)}
            texto={
              estadoServidor?.appSecretConfigurado
                ? "App Secret configurado: el webhook valida la firma de Meta."
                : "App Secret sin configurar: en modo real el webhook rechaza mensajes hasta poner WHATSAPP_APP_SECRET en Vercel."
            }
          />
          <FilaEstado
            ok={Boolean(estadoServidor?.verifyTokenConfigurado)}
            texto={
              estadoServidor?.verifyTokenConfigurado
                ? "Verify Token configurado en el servidor."
                : "Verify Token sin configurar: pon WHATSAPP_VERIFY_TOKEN en Vercel y pega el mismo valor en Meta."
            }
          />
        </ul>
        {!panel.modoReal && (
          <button
            onClick={() => setConfirmarRestablecer(true)}
            className="mt-4 flex min-h-12 items-center gap-2 rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold dark:border-slate-600"
          >
            <RefreshCw className="h-4 w-4" aria-hidden /> Restablecer datos de demostración
          </button>
        )}
      </div>

      {/* Solo en demostración: teléfono WhatsApp del cliente simulado.
          En modo real no aparece, para no fingir conversaciones. */}
      {!panel.modoReal && <SimuladorClientes panel={panel} />}

      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="font-bold">Se guarda en el panel (Supabase)</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Estos dos datos se obtienen en Meta for Developers y se guardan en el servidor
          {panel.modoReal ? " (tabla config_whatsapp)" : " — en demostración, solo en este dispositivo"}.
        </p>
        <div className="mt-4 grid gap-3">
          <Campo etiqueta="Phone Number ID">
            <input
              className={claseInput}
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="123456789012345"
            />
          </Campo>
          <Campo etiqueta="WhatsApp Business Account ID (WABA ID)">
            <input
              className={claseInput}
              value={wabaId}
              onChange={(e) => setWabaId(e.target.value)}
              placeholder="123456789012345"
            />
          </Campo>
          <button
            onClick={() => void guardar()}
            className="min-h-14 rounded-2xl bg-emerald-500 px-5 py-3 font-bold text-white active:bg-emerald-600"
          >
            Guardar configuración
          </button>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="flex items-center gap-2 font-bold">
          <KeyRound className="h-5 w-5 text-emerald-600" aria-hidden /> Va en variables de Vercel
          (nunca en el panel)
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          Por seguridad, el <strong>Access Token</strong> (WHATSAPP_ACCESS_TOKEN), el{" "}
          <strong>App Secret</strong> (WHATSAPP_APP_SECRET), el <strong>Verify Token</strong>{" "}
          (WHATSAPP_VERIFY_TOKEN) y la <strong>contraseña del panel</strong> (PANEL_PASSWORD)
          viven solo en Vercel → Settings → Environment Variables. Nunca se guardan en la base de
          datos ni en este dispositivo, y no se comparten por chat.
        </p>
        <div className="mt-4 grid gap-3">
          <Campo
            etiqueta="Verify Token que el servidor realmente usa"
            ayuda={
              estadoServidor?.verifyToken
                ? "Este es el valor de WHATSAPP_VERIFY_TOKEN en el servidor: pega exactamente este en Meta al configurar el webhook."
                : "Aún no está configurado en el servidor. Genera un candidato abajo, ponlo en Vercel como WHATSAPP_VERIFY_TOKEN, redespliega y pega el mismo valor en Meta."
            }
          >
            <div className="flex gap-2">
              <input
                className={claseInput}
                readOnly
                value={estadoServidor?.verifyToken || "— sin configurar en el servidor —"}
              />
              <button
                onClick={() =>
                  estadoServidor?.verifyToken &&
                  void copiar(estadoServidor.verifyToken, "Verify Token")
                }
                disabled={!estadoServidor?.verifyToken}
                className="flex min-h-12 shrink-0 items-center gap-1 rounded-2xl border border-slate-300 px-3 font-semibold disabled:opacity-50 dark:border-slate-600"
              >
                <Copy className="h-4 w-4" aria-hidden /> Copiar
              </button>
            </div>
          </Campo>
          {!estadoServidor?.verifyToken && (
            <Campo
              etiqueta="Candidato de Verify Token (para poner en Vercel)"
              ayuda="Solo es una sugerencia generada aquí; no queda guardada en ningún lado hasta que la pongas en Vercel."
            >
              <div className="flex gap-2">
                <input className={claseInput} readOnly value={candidatoVerify} placeholder="Pulsa Generar" />
                <button
                  onClick={() =>
                    setCandidatoVerify("nextli-" + generarCodigoNXT().slice(4).toLowerCase())
                  }
                  className="min-h-12 shrink-0 rounded-2xl border border-slate-300 px-3 font-semibold dark:border-slate-600"
                >
                  Generar
                </button>
                <button
                  onClick={() => candidatoVerify && void copiar(candidatoVerify, "Candidato de Verify Token")}
                  disabled={!candidatoVerify}
                  className="flex min-h-12 shrink-0 items-center gap-1 rounded-2xl border border-slate-300 px-3 font-semibold disabled:opacity-50 dark:border-slate-600"
                >
                  <Copy className="h-4 w-4" aria-hidden /> Copiar
                </button>
              </div>
            </Campo>
          )}
          <Campo etiqueta="URL del webhook (pégala en Meta)">
            <div className="flex gap-2">
              <input className={claseInput} readOnly value={webhookUrl} />
              <button
                onClick={() => void copiar(webhookUrl, "URL del webhook")}
                className="flex min-h-12 shrink-0 items-center gap-1 rounded-2xl border border-slate-300 px-3 font-semibold dark:border-slate-600"
              >
                <Copy className="h-4 w-4" aria-hidden /> Copiar
              </button>
            </div>
          </Campo>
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
          <button
            onClick={() => void probarEnvio()}
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3 font-bold text-white active:bg-emerald-600"
          >
            <Send className="h-5 w-5" aria-hidden /> Enviar prueba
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

      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="font-bold">Cómo conectar en Meta, paso a paso</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <li>Entra a developers.facebook.com con la cuenta de NEXTLI y crea una app tipo «Empresa».</li>
          <li>Agrega el producto «WhatsApp» y crea o vincula la cuenta de WhatsApp Business (WABA) con el número de NEXTLI.</li>
          <li>En «WhatsApp → Configuración de la API» copia el Phone Number ID y el WhatsApp Business Account ID, y guárdalos arriba en el panel.</li>
          <li>Genera un token de acceso permanente con un usuario del sistema (permisos whatsapp_business_messaging y whatsapp_business_management) y ponlo en Vercel como WHATSAPP_ACCESS_TOKEN. El App Secret de la app va como WHATSAPP_APP_SECRET y tu Verify Token como WHATSAPP_VERIFY_TOKEN. Nunca los compartas por chat.</li>
          <li>En «WhatsApp → Configuración → Webhook» pega la URL del webhook de arriba y el mismo Verify Token, y suscribe el campo «messages».</li>
          <li>Para escribirle al cliente fuera de la ventana de 24 horas desde su último mensaje, Meta exige plantillas de mensaje aprobadas: crea y manda a aprobar las plantillas de cada etapa (confirmado, recolección, despedida, entrega, cierre) con el mismo texto empático de la pestaña Auto-Bot.</li>
          <li>Con las variables puestas en Vercel y la migración SQL aplicada en Supabase (ver README), usa «Enviar prueba» para confirmar.</li>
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
          mostrarAviso("Datos de demostración restablecidos.", "info");
        }}
      />
    </section>
  );
}
