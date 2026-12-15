import { NextResponse } from "next/server";
import { botDesdeFila, eventoDesdeFila, logDesdeFila, pedidoAFila, pedidoDesdeFila } from "@/lib/db";
import { estadoAnterior, siguientePaso } from "@/lib/flujo";
import { botDeEtapa } from "@/lib/bot-engine";
import { renderizarPlantilla } from "@/lib/plantillas";
import { supabaseServidor } from "@/lib/supabase-server";
import { enviarMedioWhatsApp, enviarTextoWhatsApp } from "@/lib/whatsapp";
import type { Pedido } from "@/lib/types";

export const dynamic = "force-dynamic";

// API interna del panel (modo real). Sin Supabase configurado responde 501
// y el panel trabaja en modo demostración con datos locales.

function sinSupabase() {
  return NextResponse.json(
    { demo: true, error: "Supabase no configurado: el panel está en modo demostración." },
    { status: 501 }
  );
}

export async function GET() {
  const sb = supabaseServidor();
  if (!sb) return sinSupabase();
  const [pedidos, eventos, bots, adjuntos, log, config] = await Promise.all([
    sb.from("pedidos").select("*").order("creado_en", { ascending: false }).limit(300),
    sb.from("pedido_eventos").select("*").order("creado_en", { ascending: false }).limit(300),
    sb.from("plantillas_bot").select("*").order("prioridad", { ascending: true }),
    sb.from("bot_adjuntos").select("*").order("orden", { ascending: true }),
    sb.from("mensajes_log").select("*").order("creado_en", { ascending: false }).limit(200),
    sb.from("config_whatsapp").select("*").eq("id", 1).maybeSingle(),
  ]);
  const error = pedidos.error || eventos.error || bots.error || log.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    pedidos: (pedidos.data || []).map(pedidoDesdeFila),
    eventos: (eventos.data || []).map(eventoDesdeFila),
    bots: (bots.data || []).map((b) => botDesdeFila(b, adjuntos.data || [])),
    log: (log.data || []).map(logDesdeFila),
    config: {
      phoneNumberId: config.data?.phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID || "",
      wabaId: config.data?.waba_id || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
      accessToken: "",
      verifyToken: config.data?.verify_token || process.env.WHATSAPP_VERIFY_TOKEN || "",
    },
  });
}

async function registrarLog(
  sb: NonNullable<ReturnType<typeof supabaseServidor>>,
  direccion: string,
  telefono: string,
  codigo: string,
  texto: string
) {
  await sb.from("mensajes_log").insert({ direccion, telefono, codigo, texto });
}

export async function POST(req: Request) {
  const sb = supabaseServidor();
  if (!sb) return sinSupabase();
  const cuerpo = (await req.json().catch(() => ({}))) as {
    accion?: string;
    id?: string;
    pedido?: Pedido;
    cambios?: Partial<Pedido>;
    mensaje?: string;
  };

  if (cuerpo.accion === "crear" && cuerpo.pedido) {
    const fila = pedidoAFila(cuerpo.pedido);
    const { data, error } = await sb.from("pedidos").insert(fila).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ pedido: pedidoDesdeFila(data) });
  }

  if (cuerpo.accion === "actualizar" && cuerpo.id && cuerpo.cambios) {
    const { error } = await sb
      .from("pedidos")
      .update(pedidoAFila(cuerpo.cambios))
      .eq("id", cuerpo.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (cuerpo.accion === "avanzar" && cuerpo.id) {
    const { data: fila, error } = await sb
      .from("pedidos")
      .select("*")
      .eq("id", cuerpo.id)
      .single();
    if (error || !fila) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    const pedido = pedidoDesdeFila(fila);
    const paso = siguientePaso(pedido);
    if (!paso) return NextResponse.json({ error: "El pedido ya concluyó" }, { status: 400 });

    const { data: botsFilas } = await sb.from("plantillas_bot").select("*");
    const { data: adjFilas } = await sb.from("bot_adjuntos").select("*");
    const bots = (botsFilas || []).map((b) => botDesdeFila(b, adjFilas || []));
    const bot = botDeEtapa(bots, paso.estadoDestino, pedido.servicio === "Cremación comunitaria");
    const mensaje =
      cuerpo.mensaje ||
      (bot ? renderizarPlantilla(bot.plantilla, pedido) : `Actualización de tu pedido ${pedido.codigo}.`);

    await sb.from("pedidos").update({ estado: paso.estadoDestino }).eq("id", pedido.id);
    await sb.from("pedido_eventos").insert({
      pedido_id: pedido.id,
      codigo: pedido.codigo,
      estado: paso.estadoDestino,
      mensaje,
    });

    // Envío por WhatsApp (si el chat no está pausado): mensaje y adjuntos
    // en el orden configurado en el auto-bot.
    let envio = "sin enviar";
    if (!pedido.botPausado && pedido.telefono) {
      const adjuntos = bot?.adjuntos || [];
      if (bot && !bot.mensajePrimero && adjuntos.length) {
        for (const a of adjuntos) await enviarMedioWhatsApp(pedido.telefono, a);
        const r = await enviarTextoWhatsApp(pedido.telefono, mensaje);
        envio = r.ok ? "enviado" : r.demo ? "demo" : `error: ${r.error}`;
      } else {
        const r = await enviarTextoWhatsApp(pedido.telefono, mensaje);
        envio = r.ok ? "enviado" : r.demo ? "demo" : `error: ${r.error}`;
        for (const a of adjuntos) await enviarMedioWhatsApp(pedido.telefono, a);
      }
    }
    await registrarLog(
      sb,
      "saliente",
      pedido.telefono,
      pedido.codigo,
      `[${envio}] ${mensaje}`
    );
    return NextResponse.json({ ok: true, estado: paso.estadoDestino, mensaje, envio });
  }

  if (cuerpo.accion === "deshacer" && cuerpo.id) {
    const { data: fila } = await sb.from("pedidos").select("*").eq("id", cuerpo.id).single();
    if (!fila) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    const pedido = pedidoDesdeFila(fila);
    const anterior = estadoAnterior(pedido.estado);
    if (!anterior) return NextResponse.json({ error: "No hay cambio que deshacer" }, { status: 400 });
    await sb.from("pedidos").update({ estado: anterior }).eq("id", pedido.id);
    await registrarLog(
      sb,
      "sistema",
      pedido.telefono,
      pedido.codigo,
      `Se deshizo el último cambio de ${pedido.codigo} (sin reenviar WhatsApp).`
    );
    return NextResponse.json({ ok: true, estado: anterior });
  }

  return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
}

