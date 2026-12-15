import { NextResponse } from "next/server";
import { buscarAutoBot } from "@/lib/bot-engine";
import { extraerCodigoNXT, generarCodigoNXT } from "@/lib/codigo-nxt";
import { botDesdeFila, pedidoAFila, pedidoDesdeFila } from "@/lib/db";
import {
  clasificarMensaje,
  esConfirmacionTrabajador,
  parsearMensajeConfigurador,
} from "@/lib/parser";
import { textoEstadoParaCliente } from "@/lib/plantillas";
import { modoRealServidor } from "@/lib/auth";
import { supabaseServidor } from "@/lib/supabase-server";
import { telefonoCanonico } from "@/lib/telefono";
import {
  enviarMedioWhatsApp,
  enviarTextoWhatsApp,
  firmaValida,
} from "@/lib/whatsapp";
import type { Pedido } from "@/lib/types";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// Webhook de WhatsApp Cloud API (Meta).
//  GET  : verificación (hub.challenge) con el Verify Token de la variable
//         WHATSAPP_VERIFY_TOKEN (sin valor por defecto: si falta, falla).
//  POST : mensajes entrantes. En modo real exige WHATSAPP_APP_SECRET y
//         valida la firma X-Hub-Signature-256 (fail-closed: sin secreto,
//         403). Clasifica cada mensaje:
//         - Pedido del configurador -> registro en «Por confirmar»
//           (nunca activo sin confirmación oficial).
//         - Consulta con código NXT -> responde estado, sin crear pedido.
//         - Dudas/precios -> bandeja «Por confirmar» + auto-bot si aplica.
//         - Emocional/pregunta abierta -> pausa el chat (silencio
//           respetuoso) y marca «Requiere acompañamiento humano».
//         - Palabra clave -> motor de auto-bots (prioridad y cooldown).
//         También detecta mensajes salientes del trabajador (campo
//         smb_message_echoes, cuando el número usa coexistencia con la app
//         de WhatsApp Business): si trae la frase exacta «Pedido confirmado»
//         con el código NXT, el pedido pasa a activo.
// Sin Supabase configurado responde 200 y solo registra en consola (demo).
// ---------------------------------------------------------------------------

export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const esperado = process.env.WHATSAPP_VERIFY_TOKEN || "";
  if (esperado && mode === "subscribe" && token === esperado && challenge) {
    return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return NextResponse.json({ error: "Verificación no válida" }, { status: 403 });
}

type Sb = NonNullable<ReturnType<typeof supabaseServidor>>;

async function log(sb: Sb | null, direccion: string, telefono: string, codigo: string, texto: string) {
  if (sb) await sb.from("mensajes_log").insert({ direccion, telefono, codigo, texto });
  else console.log(`[webhook demo] ${direccion} ${telefono} ${codigo}: ${texto}`);
}

async function buscarPedidoPorCodigo(sb: Sb, codigo: string): Promise<Pedido | null> {
  const { data } = await sb.from("pedidos").select("*").eq("codigo", codigo).maybeSingle();
  return data ? pedidoDesdeFila(data) : null;
}

async function chatPausado(sb: Sb, telefono: string): Promise<boolean> {
  // La pausa se guarda con teléfono canónico (52 + 10 dígitos) para que
  // coincida panel <-> webhook aunque Meta entregue 521... y el trabajador
  // capture 55...
  const canonico = telefonoCanonico(telefono);
  const { data } = await sb
    .from("chats_pausados")
    .select("telefono")
    .in("telefono", [canonico, telefono])
    .limit(1);
  if (data && data.length) return true;
  // Respaldo: algún pedido abierto de este teléfono con el bot pausado.
  const { data: pedidos } = await sb
    .from("pedidos")
    .select("telefono, bot_pausado")
    .eq("bot_pausado", true)
    .neq("estado", "finalizado")
    .limit(100);
  return (pedidos || []).some((p) => telefonoCanonico(p.telefono) === canonico);
}

async function procesarEntrante(sb: Sb | null, telefono: string, texto: string) {
  const clasificacion = clasificarMensaje(texto);
  const codigo = extraerCodigoNXT(texto) || "";
  await log(sb, "entrante", telefono, codigo, texto);
  if (!sb) return; // demo: sin base de datos no se crea ni se responde nada real

  // Silencio respetuoso: si el chat está pausado, no responde el bot.
  if (await chatPausado(sb, telefono)) return;

  if (clasificacion === "pedido_configurador") {
    const campos = parsearMensajeConfigurador(texto, telefono);
    if (campos) {
      if (!campos.codigo) campos.codigo = generarCodigoNXT();
      const existente = await buscarPedidoPorCodigo(sb, campos.codigo);
      if (!existente) {
        // Entra a «Por confirmar»: NO es pedido activo todavía.
        await sb.from("pedidos").insert(pedidoAFila({ ...campos, estado: "por_confirmar" }));
        await log(sb, "sistema", telefono, campos.codigo, "Pedido del configurador registrado en Por confirmar.");
      }
    }
    return;
  }

  if (clasificacion === "consulta_estado" && codigo) {
    const pedido = await buscarPedidoPorCodigo(sb, codigo);
    if (pedido && !pedido.botPausado) {
      const respuesta = textoEstadoParaCliente(pedido);
      const r = await enviarTextoWhatsApp(telefono, respuesta);
      await log(sb, "saliente", telefono, codigo, `[${r.ok ? "enviado" : r.demo ? "WhatsApp sin configurar: no se envió" : "error de Meta: " + (r.error || "")}] ${respuesta}`);
    } else if (!pedido) {
      const respuesta =
        "Hola. No encontramos un pedido con ese número. Revisa que sea el código completo que te compartimos (formato NXT-XXXX-XXXX) o escríbenos y una persona de nuestro equipo te ayuda con calma.";
      const r = await enviarTextoWhatsApp(telefono, respuesta);
      await log(sb, "saliente", telefono, codigo, `[${r.ok ? "enviado" : r.demo ? "WhatsApp sin configurar: no se envió" : "error de Meta: " + (r.error || "")}] ${respuesta}`);
    }
    return;
  }

  if (clasificacion === "emocional") {
    // Pausa el bot en este chat y marca el pedido (si existe) para humano.
    await sb.from("chats_pausados").upsert({
      telefono: telefonoCanonico(telefono),
      motivo: "Expresión emocional o pregunta abierta: requiere acompañamiento humano",
    });
    if (codigo) {
      await sb
        .from("pedidos")
        .update({ bot_pausado: true, requiere_humano: true })
        .eq("codigo", codigo);
    } else {
      await sb
        .from("pedidos")
        .update({ bot_pausado: true, requiere_humano: true })
        .eq("telefono", telefono)
        .neq("estado", "finalizado");
    }
    await log(sb, "sistema", telefono, codigo, "Silencio respetuoso: bot pausado, requiere acompañamiento humano.");
    return;
  }

  // Dudas/precios: tarjeta atendible en la bandeja «Por confirmar» (sin
  // crear pedido activo) y auto-bot por palabra clave si aplica. Si ya hay
  // una consulta abierta reciente del mismo teléfono, no se duplica.
  if (clasificacion === "consulta_precio") {
    const canonico = telefonoCanonico(telefono);
    const { data: abiertas } = await sb
      .from("pedidos")
      .select("id, codigo, telefono, notas, creado_en")
      .eq("estado", "por_confirmar")
      .eq("origen", "consulta-whatsapp")
      .order("creado_en", { ascending: false })
      .limit(50);
    const reciente = (abiertas || []).find(
      (p) =>
        telefonoCanonico(p.telefono) === canonico &&
        Date.now() - new Date(p.creado_en).getTime() < 24 * 3600_000
    );
    if (reciente) {
      await sb
        .from("pedidos")
        .update({ notas: `${reciente.notas || ""}\n— ${texto}`.slice(-1000) })
        .eq("id", reciente.id);
      await log(sb, "sistema", telefono, reciente.codigo, "Nueva duda del mismo contacto: se agregó a su tarjeta de consulta en Por confirmar.");
    } else {
      const codigoConsulta = generarCodigoNXT();
      await sb.from("pedidos").insert(
        pedidoAFila({
          codigo: codigoConsulta,
          estado: "por_confirmar",
          tutor: "",
          telefono,
          mascota: "Consulta por WhatsApp",
          especie: "Perro",
          servicio: "Cremación individual",
          notas: `Consulta recibida por WhatsApp: «${texto}»`,
          origen: "consulta-whatsapp",
        })
      );
      await log(sb, "sistema", telefono, codigoConsulta, "Consulta de precios/dudas registrada como tarjeta en Por confirmar; no crea pedido activo.");
    }
  }
  const { data: botsFilas } = await sb.from("plantillas_bot").select("*");
  const { data: adjFilas } = await sb.from("bot_adjuntos").select("*");
  const bots = (botsFilas || []).map((b) => botDesdeFila(b, adjFilas || []));
  const pedidoRef: Partial<Pedido> = codigo
    ? (await buscarPedidoPorCodigo(sb, codigo)) || { codigo }
    : {};
  // Cooldown: último envío de cada bot a este teléfono según el log.
  const { data: envios } = await sb
    .from("mensajes_log")
    .select("texto, creado_en")
    .eq("telefono", telefono)
    .eq("direccion", "saliente")
    .order("creado_en", { ascending: false })
    .limit(50);
  const ultimoEnvio: Record<string, number> = {};
  for (const e of envios || []) {
    const m = String(e.texto).match(/^\[bot:([^\]]+)\]/);
    if (m && !ultimoEnvio[m[1]]) ultimoEnvio[m[1]] = new Date(e.creado_en).getTime();
  }
  const resultado = buscarAutoBot(texto, bots, pedidoRef, ultimoEnvio);
  if (resultado) {
    const { bot, mensaje } = resultado;
    let r;
    if (!bot.mensajePrimero && bot.adjuntos.length) {
      for (const a of bot.adjuntos) await enviarMedioWhatsApp(telefono, a);
      r = await enviarTextoWhatsApp(telefono, mensaje);
    } else {
      r = await enviarTextoWhatsApp(telefono, mensaje);
      if (r.ok) for (const a of bot.adjuntos) await enviarMedioWhatsApp(telefono, a);
    }
    const estadoEnvio = r.ok
      ? "enviado"
      : r.demo
        ? "WhatsApp sin configurar: no se envió"
        : `error de Meta: ${r.error || ""}`;
    await log(sb, "saliente", telefono, codigo, `[bot:${bot.id}] [${estadoEnvio}] ${mensaje}`);
  }
}

async function procesarSalienteTrabajador(sb: Sb | null, telefono: string, texto: string) {
  const codigo = esConfirmacionTrabajador(texto);
  await log(sb, "saliente", telefono, codigo || "", texto);
  if (!sb || !codigo) return;
  const pedido = await buscarPedidoPorCodigo(sb, codigo);
  if (pedido && pedido.estado === "por_confirmar") {
    await sb.from("pedidos").update({ estado: "confirmado" }).eq("id", pedido.id);
    await sb.from("pedido_eventos").insert({
      pedido_id: pedido.id,
      codigo,
      estado: "confirmado",
      mensaje: texto,
    });
    await log(sb, "sistema", telefono, codigo, "Pedido confirmado por frase exacta del trabajador: pasa a Pedidos activos.");
  }
}

/** Respaldo IA opcional (Gemini/Groq) para mensajes libres. Solo si hay llave. */
async function extraerConIA(texto: string): Promise<Partial<Pedido> | null> {
  const gemini = process.env.GEMINI_API_KEY;
  const groq = process.env.GROQ_API_KEY;
  if (!gemini && !groq) return null;
  const prompt =
    "Extrae datos de un pedido de cremación de mascotas del siguiente mensaje de WhatsApp. " +
    "Responde SOLO JSON con claves: tutor, telefono, direccion, mascota, especie, raza, color, peso, servicio, urna, dedicatoria. " +
    "Si un dato no aparece, deja cadena vacía. Mensaje: " + texto;
  try {
    let respuesta = "";
    if (gemini) {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${gemini}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        }
      );
      const j = await r.json();
      respuesta = j?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    } else {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${groq}` },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [{ role: "user", content: prompt }],
        }),
      });
      const j = await r.json();
      respuesta = j?.choices?.[0]?.message?.content || "";
    }
    const m = respuesta.match(/\{[\s\S]*\}/);
    if (!m) return null;
    const datos = JSON.parse(m[0]) as Partial<Pedido>;
    if (!datos.mascota && !datos.tutor) return null;
    return { ...datos, origen: "whatsapp-ia", estado: "por_confirmar" };
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const cuerpoCrudo = await req.text();
  if (modoRealServidor()) {
    // Fail-closed: en modo real, sin App Secret no se acepta ningún POST.
    if (!process.env.WHATSAPP_APP_SECRET) {
      return NextResponse.json(
        { error: "Webhook cerrado: falta WHATSAPP_APP_SECRET en el servidor." },
        { status: 403 }
      );
    }
    if (!firmaValida(cuerpoCrudo, req.headers.get("x-hub-signature-256"))) {
      return NextResponse.json({ error: "Firma no válida" }, { status: 401 });
    }
  }
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(cuerpoCrudo);
  } catch {
    return NextResponse.json({ ok: true });
  }
  const sb = supabaseServidor();
  const entries = (payload.entry as Record<string, unknown>[]) || [];
  for (const entry of entries) {
    const changes = (entry.changes as Record<string, unknown>[]) || [];
    for (const change of changes) {
      const value = (change.value as Record<string, unknown>) || {};
      const mensajes = (value.messages as Record<string, unknown>[]) || [];
      for (const msg of mensajes) {
        const telefono = String(msg.from || "");
        const texto =
          msg.type === "text"
            ? String((msg.text as Record<string, unknown>)?.body || "")
            : msg.type === "document"
              ? `[Documento recibido: ${String((msg.document as Record<string, unknown>)?.filename || "archivo")}]`
              : `[Mensaje tipo ${String(msg.type || "desconocido")}]`;
        // Mensaje libre con intención de pedido y respaldo IA disponible:
        // se intenta extraer y entra a Por confirmar (nunca activo directo).
        if (
          sb &&
          msg.type === "text" &&
          clasificarMensaje(texto) === "otro" &&
          /cremaci|pedido|quiero|necesito/i.test(texto)
        ) {
          const extraido = await extraerConIA(texto);
          if (extraido) {
            const codigo = extraerCodigoNXT(texto) || generarCodigoNXT();
            const existente = await buscarPedidoPorCodigo(sb, codigo);
            if (!existente) {
              await sb
                .from("pedidos")
                .insert(pedidoAFila({ ...extraido, codigo, telefono, estado: "por_confirmar" }));
              await log(sb, "sistema", telefono, codigo, "Pedido extraído con IA registrado en Por confirmar.");
              continue;
            }
          }
        }
        await procesarEntrante(sb, telefono, texto);
      }
      // Ecos de mensajes salientes (coexistencia con la app de WhatsApp
      // Business): detección de «Pedido confirmado» + código NXT.
      const ecos = (value.smb_message_echoes as Record<string, unknown>[]) || [];
      for (const eco of ecos) {
        const telefono = String(eco.to || "");
        const texto =
          eco.type === "text" ? String((eco.text as Record<string, unknown>)?.body || "") : "";
        if (texto) await procesarSalienteTrabajador(sb, telefono, texto);
      }
    }
  }
  return NextResponse.json({ ok: true });
}
