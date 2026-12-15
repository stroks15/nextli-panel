import crypto from "crypto";
import type { AdjuntoBot } from "./types";

// Envío por WhatsApp Cloud API (Meta Graph API) y validación de firma del
// webhook. Sin credenciales en variables de entorno, las funciones devuelven
// { ok:false, demo:true } y el panel registra el mensaje en el log sin
// enviar nada real.

export interface ResultadoEnvio {
  ok: boolean;
  demo?: boolean;
  error?: string;
  id?: string;
}

function credenciales() {
  return {
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN || "",
    version: process.env.WHATSAPP_GRAPH_VERSION || "v21.0",
  };
}

export function whatsappConfigurado(): boolean {
  const c = credenciales();
  return Boolean(c.phoneNumberId && c.accessToken);
}

async function graphPost(body: unknown): Promise<ResultadoEnvio> {
  const { phoneNumberId, accessToken, version } = credenciales();
  if (!phoneNumberId || !accessToken) return { ok: false, demo: true };
  try {
    const r = await fetch(
      `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );
    const data = (await r.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { message?: string };
    };
    if (!r.ok) return { ok: false, error: data.error?.message || `HTTP ${r.status}` };
    return { ok: true, id: data.messages?.[0]?.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error de red" };
  }
}

export function normalizarTelefonoWhatsApp(raw: string): string {
  const d = (raw || "").replace(/\D/g, "");
  if (d.length === 10) return "52" + d;
  return d;
}

export async function enviarTextoWhatsApp(
  telefono: string,
  texto: string
): Promise<ResultadoEnvio> {
  return graphPost({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: normalizarTelefonoWhatsApp(telefono),
    type: "text",
    text: { body: texto },
  });
}

/**
 * Envía un adjunto por enlace público HTTPS (Supabase Storage).
 * Tipos Graph API: document | video | image | audio.
 */
export async function enviarMedioWhatsApp(
  telefono: string,
  adjunto: AdjuntoBot
): Promise<ResultadoEnvio> {
  if (!adjunto.url) return { ok: false, demo: true, error: "Adjunto sin URL pública" };
  const medio: Record<string, unknown> = { link: adjunto.url };
  if (adjunto.caption && adjunto.tipo !== "audio") medio.caption = adjunto.caption;
  if (adjunto.tipo === "document") medio.filename = adjunto.nombre;
  return graphPost({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: normalizarTelefonoWhatsApp(telefono),
    type: adjunto.tipo,
    [adjunto.tipo]: medio,
  });
}

/**
 * Sube un archivo a /{phone-number-id}/media y devuelve el media id.
 * Útil cuando el archivo no tiene URL pública; el panel prefiere enlaces
 * públicos de Supabase Storage, pero esta vía queda lista.
 */
export async function subirMedioWhatsApp(
  archivo: Blob,
  nombre: string,
  mime: string
): Promise<{ ok: boolean; id?: string; error?: string; demo?: boolean }> {
  const { phoneNumberId, accessToken, version } = credenciales();
  if (!phoneNumberId || !accessToken) return { ok: false, demo: true };
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", mime);
  form.append("file", archivo, nombre);
  try {
    const r = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/media`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });
    const data = (await r.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!r.ok) return { ok: false, error: data.error?.message || `HTTP ${r.status}` };
    return { ok: true, id: data.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error de red" };
  }
}

/** Valida la firma X-Hub-Signature-256 con el App Secret de Meta.
 *  Fail-closed: sin WHATSAPP_APP_SECRET devuelve false; el webhook decide
 *  si está en demo (sin datos reales) o rechaza con 403 en modo real. */
export function firmaValida(cuerpoCrudo: string, firma: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET || "";
  if (!secret) return false;
  if (!firma) return false;
  const esperado =
    "sha256=" + crypto.createHmac("sha256", secret).update(cuerpoCrudo, "utf8").digest("hex");
  const a = Buffer.from(esperado);
  const b = Buffer.from(firma);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
