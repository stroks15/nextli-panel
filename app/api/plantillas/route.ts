import { NextResponse } from "next/server";
import { exigirSesion } from "@/lib/auth";
import { botAFila } from "@/lib/db";
import { supabaseServidor } from "@/lib/supabase-server";
import type { AutoBot } from "@/lib/types";

export const dynamic = "force-dynamic";

// CRUD de auto-bots (plantillas) y sus adjuntos en modo real.
// Requiere sesión del trabajador. Al quitar adjuntos o eliminar un bot,
// también se borran sus archivos del bucket «bot-adjuntos».

type Sb = NonNullable<ReturnType<typeof supabaseServidor>>;

async function borrarArchivos(sb: Sb, rutas: string[]) {
  const limpias = rutas.filter(Boolean);
  if (limpias.length) await sb.storage.from("bot-adjuntos").remove(limpias);
}

export async function POST(req: Request) {
  const rechazo = exigirSesion(req);
  if (rechazo) return rechazo;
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
    // Adjuntos: se reemplaza el conjunto; los archivos que ya no están se
    // borran del bucket para no dejar huérfanos.
    const { data: anteriores } = await sb
      .from("bot_adjuntos")
      .select("storage_path")
      .eq("bot_id", bot.id);
    const rutasNuevas = new Set(bot.adjuntos.map((a) => a.storagePath || ""));
    const rutasBorrar = (anteriores || [])
      .map((a) => a.storage_path as string)
      .filter((r) => r && !rutasNuevas.has(r));
    await sb.from("bot_adjuntos").delete().eq("bot_id", bot.id);
    if (bot.adjuntos.length) {
      const filas = bot.adjuntos.map((a, i) => ({
        bot_id: bot.id,
        nombre: a.nombre,
        tipo: a.tipo,
        mime: a.mime,
        tamano: a.tamano,
        url: a.url,
        storage_path: a.storagePath || "",
        caption: a.caption,
        orden: i,
      }));
      const { error: errAdj } = await sb.from("bot_adjuntos").insert(filas);
      if (errAdj) return NextResponse.json({ error: errAdj.message }, { status: 400 });
    }
    await borrarArchivos(sb, rutasBorrar);
    return NextResponse.json({ ok: true });
  }

  if (cuerpo.accion === "eliminar" && cuerpo.id) {
    const { data: adjuntos } = await sb
      .from("bot_adjuntos")
      .select("storage_path")
      .eq("bot_id", cuerpo.id);
    const { error } = await sb.from("plantillas_bot").delete().eq("id", cuerpo.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await borrarArchivos(sb, (adjuntos || []).map((a) => a.storage_path as string));
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
}
