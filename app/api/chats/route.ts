import { NextResponse } from "next/server";
import { exigirSesion } from "@/lib/auth";
import { agruparConversaciones } from "@/lib/chats";
import { logDesdeFila, pedidoDesdeFila } from "@/lib/db";
import { supabaseServidor } from "@/lib/supabase-server";
import { whatsappConfigurado } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

// Lista de conversaciones de WhatsApp (pestaña Chats), agrupada por
// teléfono canónico desde mensajes_log. API interna: exige sesión del
// trabajador; sin Supabase responde 501 y el panel usa la semilla demo.

export async function GET(req: Request) {
  const rechazo = exigirSesion(req);
  if (rechazo) return rechazo;
  const sb = supabaseServidor();
  if (!sb) {
    return NextResponse.json(
      { demo: true, error: "Supabase no configurado: el panel está en modo demostración." },
      { status: 501 }
    );
  }
  const [mensajes, pedidos, pausados] = await Promise.all([
    sb
      .from("mensajes_log")
      .select("*")
      .neq("telefono", "")
      .order("creado_en", { ascending: false })
      .limit(1000),
    sb.from("pedidos").select("*").order("creado_en", { ascending: false }).limit(300),
    sb.from("chats_pausados").select("telefono"),
  ]);
  const error = mensajes.error || pedidos.error || pausados.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const conversaciones = agruparConversaciones(
    (mensajes.data || []).map(logDesdeFila),
    (pedidos.data || []).map(pedidoDesdeFila),
    (pausados.data || []).map((f) => f.telefono as string)
  );
  return NextResponse.json({
    conversaciones,
    whatsappConfigurado: whatsappConfigurado(),
  });
}
