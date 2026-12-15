import { NextResponse } from "next/server";
import { exigirSesion, modoRealServidor, passwordConfigurada } from "@/lib/auth";
import { supabaseServidor } from "@/lib/supabase-server";
import { enviarTextoWhatsApp, whatsappConfigurado } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

// Estado de conexión, configuración guardada y prueba de envío.
// Requiere sesión en modo real. Qué vive dónde:
// - En el panel (tabla config_whatsapp): Phone Number ID y WABA ID.
// - Solo en variables de entorno de Vercel: Access Token, App Secret,
//   Verify Token y PANEL_PASSWORD. Nunca se guardan en la base de datos
//   ni en el navegador. El Verify Token se muestra (con sesión) tal como
//   lo usa el servidor para pegarlo en Meta.

export async function GET(req: Request) {
  const rechazo = exigirSesion(req);
  if (rechazo) return rechazo;
  const origen = new URL(req.url).origin;
  const sb = supabaseServidor();
  let guardada = { phoneNumberId: "", wabaId: "" };
  if (sb) {
    const { data } = await sb.from("config_whatsapp").select("*").eq("id", 1).maybeSingle();
    guardada = {
      phoneNumberId: data?.phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID || "",
      wabaId: data?.waba_id || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
    };
  }
  return NextResponse.json({
    modoReal: modoRealServidor(),
    supabaseConfigurado: sb !== null,
    whatsappConfigurado: whatsappConfigurado(),
    webhookUrl: `${origen}/api/webhook/whatsapp`,
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || "",
    verifyTokenConfigurado: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
    accessTokenConfigurado: Boolean(process.env.WHATSAPP_ACCESS_TOKEN),
    appSecretConfigurado: Boolean(process.env.WHATSAPP_APP_SECRET),
    panelPasswordConfigurado: passwordConfigurada(),
    config: guardada,
  });
}

export async function POST(req: Request) {
  const rechazo = exigirSesion(req);
  if (rechazo) return rechazo;
  const cuerpo = (await req.json().catch(() => ({}))) as {
    accion?: string;
    telefono?: string;
    phoneNumberId?: string;
    wabaId?: string;
  };

  if (cuerpo.accion === "guardar") {
    const sb = supabaseServidor();
    if (!sb) {
      return NextResponse.json(
        { demo: true, error: "Supabase no configurado: la configuración solo se guarda en este dispositivo (demo)." },
        { status: 501 }
      );
    }
    const { error } = await sb.from("config_whatsapp").upsert({
      id: 1,
      phone_number_id: (cuerpo.phoneNumberId || "").trim(),
      waba_id: (cuerpo.wabaId || "").trim(),
      // verify_token queda vacío a propósito: el que manda es la variable
      // de entorno WHATSAPP_VERIFY_TOKEN.
      verify_token: "",
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (cuerpo.accion === "probar" && cuerpo.telefono) {
    const r = await enviarTextoWhatsApp(
      cuerpo.telefono,
      "Hola, este es un mensaje de prueba del panel NEXTLI. Si lo recibiste, la conexión de WhatsApp quedó lista."
    );
    if (r.demo) {
      return NextResponse.json({
        ok: false,
        demo: true,
        error:
          "WhatsApp aún no está configurado (faltan WHATSAPP_PHONE_NUMBER_ID y WHATSAPP_ACCESS_TOKEN en el servidor). No se envió nada.",
      });
    }
    if (!r.ok) {
      return NextResponse.json({ ok: false, error: `Meta rechazó el envío: ${r.error || "error desconocido"}` });
    }
    return NextResponse.json(r);
  }
  return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
}
