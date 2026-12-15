import { NextResponse } from "next/server";
import { botAFila } from "@/lib/db";
import { supabaseServidor } from "@/lib/supabase-server";
import type { AutoBot } from "@/lib/types";

export const dynamic = "force-dynamic";

// CRUD de auto-bots (plantillas) y sus adjuntos en modo real.

export async function POST(req: Request) {
  const sb = supabaseServidor();
  if (!sb) {
    return NextResponse.json(
      { demo: true, error: "Supabase no configurado: modo demostración." },
      { status: 501 }
    );
  }
  const cuerpo = (await req.json().catch(() => ({}))) as {
    accion?: string;
    id?: string;
    bot?: AutoBot;
  };

  if (cuerpo.accion === "guardar" && cuerpo.bot) {
    const bot = cuerpo.bot;
    const { error } = await sb.from("plantillas_bot").upsert(botAFila(bot));
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    // Adjuntos: se reemplaza el conjunto completo del bot.
    await sb.from("bot_adjuntos").delete().eq("bot_id", bot.id);
    if (bot.adjuntos.length) {
      const filas = bot.adjuntos.map((a, i) => ({
        bot_id: bot.id,
        nombre: a.nombre,
        tipo: a.tipo,
        mime: a.mime,
        tamano: a.tamano,
        url: a.url,
        caption: a.caption,
        orden: i,
      }));
      const { error: errAdj } = await sb.from("bot_adjuntos").insert(filas);
      if (errAdj) return NextResponse.json({ error: errAdj.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }

  if (cuerpo.accion === "eliminar" && cuerpo.id) {
    const { error } = await sb.from("plantillas_bot").delete().eq("id", cuerpo.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
}
