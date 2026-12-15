import { NextResponse } from "next/server";
import { exigirSesion } from "@/lib/auth";
import { esCodigoNXTValido } from "@/lib/codigo-nxt";
import { botAFila, botDesdeFila, eventoDesdeFila, logDesdeFila, pedidoAFila, pedidoDesdeFila } from "@/lib/db";
import { estadoAnterior, siguientePaso } from "@/lib/flujo";
import { botDeEtapa } from "@/lib/bot-engine";
import { autoBotsBase, autoBotsPalabraClaveSemilla, renderizarPlantilla } from "@/lib/plantillas";
import { supabaseServidor } from "@/lib/supabase-server";
import { telefonoCanonico } from "@/lib/telefono";
import { enviarMedioWhatsApp, enviarTextoWhatsApp } from "@/lib/whatsapp";
import type { Pedido } from "@/lib/types";

export const dynamic = "force-dynamic";

// API interna del panel (modo real). Requiere sesión del trabajador.
// Sin Supabase configurado responde 501 y el panel trabaja en demostración.

function sinSupabase() {
  return NextResponse.json(
    { demo: true, error: "Supabase no configurado: el panel está en modo demostración." },
    { status: 501 }
  );
}

type Sb = NonNullable<ReturnType<typeof supabaseServidor>>;

/** Si no hay ningún auto-bot, siembra base + palabras clave (idempotente). */
async function sembrarBotsSiVacio(sb: Sb) {
  const { count, error } = await sb
    .from("plantillas_bot")
    .select("id", { count: "exact", head: true });
  if (error || (count ?? 0) > 0) return;
  const semilla = [...autoBotsBase(), ...autoBotsPalabraClaveSemilla()];
  await sb
    .from("plantillas_bot")
    .upsert(semilla.map(botAFila), { onConflict: "id", ignoreDuplicates: true });
}

export async function GET(req: Request) {
  const rechazo = exigirSesion(req);
  if (rechazo) return rechazo;
  const sb = supabaseServidor();
  if (!sb) return sinSupabase();
  await sembrarBotsSiVacio(sb);
  const [pedidos, eventos, bots, adjuntos, log, config] = await Promise.all([
    sb.from("pedidos").select("*").order("creado_en", { ascending: false }).limit(300),
    sb.from("pedido_eventos").select("*").order("creado_en", { ascending: false }).limit(300),
    sb.from("plantillas_bot").select("*").order("prioridad", { ascending: true }),
    sb.from("bot_adjuntos").select("*").order("orden", { ascending: true }),
    sb.from("mensajes_log").select("*").order("creado_en", { ascending: false }).limit(200),
    sb.from("config_whatsapp").select("*").eq("id", 1).maybeSingle(),
  ]);
  const error = pedidos.error || eventos.error || bots.error || adjuntos.error || log.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    pedidos: (pedidos.data || []).map(pedidoDesdeFila),
    eventos: (eventos.data || []).map(eventoDesdeFila),
    bots: (bots.data || []).map((b) => botDesdeFila(b, adjuntos.data || [])),
    log: (log.data || []).map(logDesdeFila),
    config: {
      phoneNumberId: config.data?.phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID || "",
      wabaId: config.data?.waba_id || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
      // El Verify Token real vive en la variable de entorno; solo se
      // muestra a una sesión válida (esta ruta ya exigió sesión).
      verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || "",
    },
  });
}

async function registrarLog(
  sb: Sb,
  direccion: string,
  telefono: string,
  codigo: string,
  texto: string
) {
  await sb.from("mensajes_log").insert({ direccion, telefono, codigo, texto });
}

/** Sincroniza la pausa del chat con chats_pausados (lo respeta el webhook). */
async function sincronizarPausa(sb: Sb, pedido: Pedido, pausado: boolean) {
  const canonico = telefonoCanonico(pedido.telefono);
  if (!canonico) return;
  if (pausado) {
    await sb
      .from("chats_pausados")
      .upsert({ telefono: canonico, motivo: "Pausa manual desde el panel" });
  } else {
    await sb.from("chats_pausados").delete().eq("telefono", canonico);
  }
}

export async function POST(req: Request) {
  const rechazo = exigirSesion(req);
  if (rechazo) return rechazo;
  const sb = supabaseServidor();
  if (!sb) return sinSupabase();
  const cuerpo = (await req.json().catch(() => ({}))) as {
    accion?: string;
    id?: string;
    pedido?: Pedido;
    cambios?: Partial<Pedido>;
    mensaje?: string;
    pausado?: boolean;
  };

  if (cuerpo.accion === "crear" && cuerpo.pedido) {
    if (cuerpo.pedido.codigo && !esCodigoNXTValido(cuerpo.pedido.codigo)) {
      return NextResponse.json(
        { error: "El código debe tener el formato NXT-XXXX-XXXX (sin 0/O ni 1/I/L)." },
        { status: 400 }
      );
    }
    const fila = pedidoAFila(cuerpo.pedido);
    const { data, error } = await sb.from("pedidos").insert(fila).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ pedido: pedidoDesdeFila(data) });
  }

  if (cuerpo.accion === "actualizar" && cuerpo.id && cuerpo.cambios) {
    const { data: fila } = await sb.from("pedidos").select("*").eq("id", cuerpo.id).single();
    if (!fila) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    const { error } = await sb
      .from("pedidos")
      .update(pedidoAFila(cuerpo.cambios))
      .eq("id", cuerpo.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    if (cuerpo.cambios.botPausado !== undefined) {
      await sincronizarPausa(sb, pedidoDesdeFila(fila), cuerpo.cambios.botPausado);
    }
    return NextResponse.json({ ok: true });
  }

  if (cuerpo.accion === "pausar" && cuerpo.id && typeof cuerpo.pausado === "boolean") {
    const { data: fila } = await sb.from("pedidos").select("*").eq("id", cuerpo.id).single();
    if (!fila) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    const pedido = pedidoDesdeFila(fila);
    const cambios: Record<string, unknown> = { bot_pausado: cuerpo.pausado };
    // Reactivar limpia «Requiere acompañamiento humano»: vuelve el bot.
    if (!cuerpo.pausado) cambios.requiere_humano = false;
    const { error } = await sb.from("pedidos").update(cambios).eq("id", cuerpo.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await sincronizarPausa(sb, pedido, cuerpo.pausado);
    await registrarLog(
      sb,
      "sistema",
      pedido.telefono,
      pedido.codigo,
      cuerpo.pausado
        ? `Bot pausado manualmente en el chat de ${pedido.codigo}.`
        : `Bot reactivado en el chat de ${pedido.codigo}; se limpió «Requiere acompañamiento humano».`
    );
    return NextResponse.json({ ok: true, botPausado: cuerpo.pausado });
  }

  if (cuerpo.accion === "descartar" && cuerpo.id) {
    const { data: fila } = await sb.from("pedidos").select("*").eq("id", cuerpo.id).single();
    if (!fila) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    const pedido = pedidoDesdeFila(fila);
    if (pedido.estado !== "por_confirmar") {
      return NextResponse.json(
        { error: "Solo se pueden descartar registros de la bandeja «Por confirmar»." },
        { status: 400 }
      );
    }
    const { error } = await sb.from("pedidos").delete().eq("id", cuerpo.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await registrarLog(
      sb,
      "sistema",
      pedido.telefono,
      pedido.codigo,
      `Registro ${pedido.codigo} descartado desde «Por confirmar» (consulta o pedido no confirmado).`
    );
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

    const { error: errEstado } = await sb
      .from("pedidos")
      .update({ estado: paso.estadoDestino })
      .eq("id", pedido.id);
    if (errEstado) return NextResponse.json({ error: errEstado.message }, { status: 400 });
    await sb.from("pedido_eventos").insert({
      pedido_id: pedido.id,
      codigo: pedido.codigo,
      estado: paso.estadoDestino,
      mensaje,
    });

    // Envío honesto: se reporta exactamente qué pasó con el WhatsApp.
    let envio: "enviado" | "demo" | "pausado" | "sin_telefono" | "error" = "enviado";
    let envioError = "";
    if (pedido.botPausado) {
      envio = "pausado";
    } else if (!pedido.telefono) {
      envio = "sin_telefono";
    } else {
      const adjuntos = bot?.adjuntos || [];
      const erroresAdjuntos: string[] = [];
      const enviarAdjuntos = async () => {
        for (const a of adjuntos) {
          const r = await enviarMedioWhatsApp(pedido.telefono, a);
          if (!r.ok && !r.demo) erroresAdjuntos.push(`${a.nombre}: ${r.error || "error"}`);
          if (r.demo) erroresAdjuntos.push(`${a.nombre}: sin URL pública o WhatsApp sin configurar`);
        }
      };
      let r;
      if (bot && !bot.mensajePrimero && adjuntos.length) {
        await enviarAdjuntos();
        r = await enviarTextoWhatsApp(pedido.telefono, mensaje);
      } else {
        r = await enviarTextoWhatsApp(pedido.telefono, mensaje);
        if (r.ok) await enviarAdjuntos();
      }
      if (r.ok) {
        envio = erroresAdjuntos.length ? "error" : "enviado";
        envioError = erroresAdjuntos.join("; ");
      } else if (r.demo) {
        envio = "demo";
      } else {
        envio = "error";
        envioError = r.error || "Error desconocido de Meta";
      }
    }
    const etiquetaEnvio =
      envio === "enviado"
        ? "enviado"
        : envio === "pausado"
          ? "bot pausado: no se envió"
          : envio === "sin_telefono"
            ? "sin teléfono: no se envió"
            : envio === "demo"
              ? "WhatsApp sin configurar: no se envió"
              : `error de Meta: ${envioError}`;
    await registrarLog(sb, "saliente", pedido.telefono, pedido.codigo, `[${etiquetaEnvio}] ${mensaje}`);
    return NextResponse.json({ ok: true, estado: paso.estadoDestino, mensaje, envio, envioError });
  }

  if (cuerpo.accion === "deshacer" && cuerpo.id) {
    const { data: fila } = await sb.from("pedidos").select("*").eq("id", cuerpo.id).single();
    if (!fila) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    const pedido = pedidoDesdeFila(fila);
    const anterior = estadoAnterior(pedido.estado, pedido.servicio);
    if (!anterior) return NextResponse.json({ error: "No hay cambio que deshacer" }, { status: 400 });
    const { error } = await sb.from("pedidos").update({ estado: anterior }).eq("id", pedido.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    // Borra el evento del paso deshecho para que la línea de tiempo y las
    // fechas por paso queden coherentes.
    const { data: ultimoEvento } = await sb
      .from("pedido_eventos")
      .select("id")
      .eq("pedido_id", pedido.id)
      .eq("estado", pedido.estado)
      .order("creado_en", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (ultimoEvento) await sb.from("pedido_eventos").delete().eq("id", ultimoEvento.id);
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
