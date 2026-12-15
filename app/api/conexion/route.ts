import { NextResponse } from "next/server";
import { supabaseServidor } from "@/lib/supabase-server";
import { enviarTextoWhatsApp, whatsappConfigurado } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

// Estado de conexión y prueba de envío (pestaña Conexión).

export async function GET(req: Request) {
  const origen = new URL(req.url).origin;
  return NextResponse.json({
    supabaseConfigurado: supabaseServidor() !== null,
    whatsappConfigurado: whatsappConfigurado(),
    webhookUrl: `${origen}/api/webhook/whatsapp`,
    verifyTokenConfigurado: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
  });
}

export async function POST(req: Request) {
  const cuerpo = (await req.json().catch(() => ({}))) as {
    accion?: string;
    telefono?: string;
  };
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
    return NextResponse.json(r);
  }
  return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
}
