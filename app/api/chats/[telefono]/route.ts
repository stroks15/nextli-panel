import { NextResponse } from "next/server";
import { exigirSesion } from "@/lib/auth";
import { agruparConversaciones, hiloDeTelefono, variantesTelefono } from "@/lib/chats";
import { logDesdeFila, pedidoDesdeFila } from "@/lib/db";
import { supabaseServidor } from "@/lib/supabase-server";
import { telefonoCanonico } from "@/lib/telefono";
import { enviarTextoWhatsApp, whatsappConfigurado } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

// Hilo de una conversación y acciones del chat (enviar texto, pausar bot).
// API interna: exige sesión del trabajador. El teléfono de la ruta se
// normaliza a canónico (52 + 10 dígitos) y se buscan todas sus variantes
// en mensajes_log, porque el webhook guarda el wa_id de Meta (521…) y el
// panel captura el número local (55…).

type Sb = NonNullable<ReturnType<typeof supabaseServidor>>;

function sinSupabase() {
  return NextResponse.json(
    { demo: true, error: "Supabase no configurado: el panel está en modo demostración." },
    { status: 501 }
  );
}

async function datosDelChat(sb: Sb, canonico: string) {
  const [mensajes, pedidos, pausados] = await Promise.all([
    sb
      .from("mensajes_log")
      .select("*")
      .in("telefono", variantesTelefono(canonico))
      .order("creado_en", { ascending: true })
      .limit(500),
    sb.from("pedidos").select("*").order("creado_en", { ascending: false }).limit(300),
    sb.from("chats_pausados").select("telefono"),
  ]);
  const error = mensajes.error || pedidos.error || pausados.error;
  if (error) throw new Error(error.message);
  const log = (mensajes.data || []).map(logDesdeFila);
  const pedidosTodos = (pedidos.data || []).map(pedidoDesdeFila);
  const conversacion =
    agruparConversaciones(
      log,
      pedidosTodos,
      (pausados.data || []).map((f) => f.telefono as string)
    )[0] || null;
  return { log, pedidosTodos, conversacion };
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ telefono: string }> }
) {
  const rechazo = exigirSesion(req);
  if (rechazo) return rechazo;
  const sb = supabaseServidor();
  if (!sb) return sinSupabase();
  const { telefono } = await params;
  const canonico = telefonoCanonico(decodeURIComponent(telefono));
  if (!canonico) return NextResponse.json({ error: "Teléfono no válido." }, { status: 400 });
  try {
    const { log, conversacion } = await datosDelChat(sb, canonico);
    return NextResponse.json({
      telefono: canonico,
      conversacion,
      mensajes: hiloDeTelefono(log, canonico),
      whatsappConfigurado: whatsappConfigurado(),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Error al cargar la conversación." },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ telefono: string }> }
) {
  const rechazo = exigirSesion(req);
  if (rechazo) return rechazo;
  const sb = supabaseServidor();
  if (!sb) return sinSupabase();
  const { telefono } = await params;
  const canonico = telefonoCanonico(decodeURIComponent(telefono));
  if (!canonico) return NextResponse.json({ error: "Teléfono no válido." }, { status: 400 });
  const cuerpo = (await req.json().catch(() => ({}))) as {
    accion?: string;
    texto?: string;
    pausado?: boolean;
  };

  // Pausar/reactivar el bot en este chat (coherente con chats_pausados y
  // pedidos.bot_pausado; reactivar limpia «Requiere acompañamiento humano»).
  if (cuerpo.accion === "pausar" && typeof cuerpo.pausado === "boolean") {
    const pausado = cuerpo.pausado;
    if (pausado) {
      const { error } = await sb
        .from("chats_pausados")
        .upsert({ telefono: canonico, motivo: "Pausa manual desde la pestaña Chats" });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else {
      const { error } = await sb.from("chats_pausados").delete().eq("telefono", canonico);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const { data: pedidosFilas } = await sb
      .from("pedidos")
      .select("id, telefono, codigo")
      .neq("estado", "finalizado")
      .limit(300);
    const delChat = (pedidosFilas || []).filter(
      (p) => telefonoCanonico(p.telefono as string) === canonico
    );
    for (const p of delChat) {
      await sb
        .from("pedidos")
        .update(
          pausado
            ? { bot_pausado: true }
            : { bot_pausado: false, requiere_humano: false }
        )
        .eq("id", p.id);
    }
    await sb.from("mensajes_log").insert({
      direccion: "sistema",
      telefono: canonico,
      codigo: delChat[0]?.codigo || "",
      texto: pausado
        ? "Bot pausado manualmente desde la pestaña Chats."
        : "Bot reactivado desde la pestaña Chats; se limpió «Requiere acompañamiento humano».",
    });
    return NextResponse.json({ ok: true, botPausado: pausado });
  }

  // Enviar texto al cliente desde el panel.
  const texto = (cuerpo.texto || "").trim();
  if (!texto) return NextResponse.json({ error: "Escribe un mensaje." }, { status: 400 });
  if (texto.length > 4096) {
    return NextResponse.json(
      { error: "El mensaje es demasiado largo para WhatsApp (máximo 4096 caracteres)." },
      { status: 400 }
    );
  }
  if (!whatsappConfigurado()) {
    // Honesto: no se finge el envío ni se registra como saliente.
    return NextResponse.json(
      {
        error:
          "WhatsApp aún no está conectado (falta Kapso/Meta), así que el mensaje no se envió. Cuando se conecte, podrás responder desde aquí.",
        envio: "sin_configurar",
      },
      { status: 409 }
    );
  }
  const { conversacion } = await datosDelChat(sb, canonico).catch(() => ({
    conversacion: null,
  }));
  const codigo = conversacion?.codigo || "";
  const r = await enviarTextoWhatsApp(canonico, texto);
  if (r.ok) {
    await sb.from("mensajes_log").insert({
      direccion: "saliente",
      telefono: canonico,
      codigo,
      texto: `[enviado] ${texto}`,
    });
    return NextResponse.json({ ok: true, envio: "enviado", id: r.id || "" });
  }
  // Queda registrado con su estado claro, como el resto del panel.
  await sb.from("mensajes_log").insert({
    direccion: "saliente",
    telefono: canonico,
    codigo,
    texto: `[error de Meta: ${r.error || "error desconocido"}] ${texto}`,
  });
  return NextResponse.json(
    {
      error: `Meta rechazó el envío: ${r.error || "error desconocido"}. Si pasaron más de 24 h desde el último mensaje del cliente, se necesita una plantilla aprobada.`,
      envio: "error",
    },
    { status: 502 }
  );
}
