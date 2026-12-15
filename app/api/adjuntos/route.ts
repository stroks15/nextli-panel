import crypto from "crypto";
import { NextResponse } from "next/server";
import { validarAdjunto } from "@/lib/adjuntos";
import { exigirSesion } from "@/lib/auth";
import { supabaseServidor } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

// Adjuntos reales de auto-bots: el servidor (service_role) sube el archivo
// al bucket público «bot-adjuntos» de Supabase Storage y devuelve su URL
// pública, que es la que WhatsApp descarga al enviar. Requiere sesión.
// Nota: en Vercel el cuerpo de la petición tiene límite (~4.5 MB); para
// archivos más grandes la subida fallará con error visible (ver README).

const BUCKET = "bot-adjuntos";

function nombreSeguro(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .slice(-80);
}

export async function POST(req: Request) {
  const rechazo = exigirSesion(req);
  if (rechazo) return rechazo;
  const sb = supabaseServidor();
  if (!sb) {
    return NextResponse.json(
      { demo: true, error: "Supabase no configurado: modo demostración, el adjunto solo se registra localmente." },
      { status: 501 }
    );
  }

  const tipoContenido = req.headers.get("content-type") || "";

  // Quitar un adjunto: borra el archivo del bucket.
  if (tipoContenido.includes("application/json")) {
    const cuerpo = (await req.json().catch(() => ({}))) as {
      accion?: string;
      storagePath?: string;
      url?: string;
    };
    if (cuerpo.accion === "eliminar") {
      let ruta = cuerpo.storagePath || "";
      if (!ruta && cuerpo.url) {
        const marca = `/storage/v1/object/public/${BUCKET}/`;
        const i = cuerpo.url.indexOf(marca);
        if (i >= 0) ruta = decodeURIComponent(cuerpo.url.slice(i + marca.length));
      }
      if (!ruta) return NextResponse.json({ ok: true, mensaje: "Sin archivo en el bucket." });
      const { error } = await sb.storage.from(BUCKET).remove([ruta]);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
  }

  // Subir un adjunto nuevo.
  const form = await req.formData().catch(() => null);
  const archivo = form?.get("archivo");
  const botId = String(form?.get("botId") || "sin-bot");
  if (!(archivo instanceof File)) {
    return NextResponse.json({ error: "No llegó ningún archivo." }, { status: 400 });
  }
  const validacion = validarAdjunto(archivo.name, archivo.type, archivo.size);
  if (!validacion.ok) return NextResponse.json({ error: validacion.error }, { status: 400 });

  const ruta = `${nombreSeguro(botId)}/${crypto.randomUUID()}-${nombreSeguro(archivo.name)}`;
  const bytes = Buffer.from(await archivo.arrayBuffer());
  const { error } = await sb.storage.from(BUCKET).upload(ruta, bytes, {
    contentType: archivo.type || "application/octet-stream",
    upsert: false,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const { data } = sb.storage.from(BUCKET).getPublicUrl(ruta);
  return NextResponse.json({
    adjunto: {
      id: crypto.randomUUID(),
      nombre: archivo.name,
      tipo: validacion.limite.tipo,
      mime: archivo.type,
      tamano: archivo.size,
      url: data.publicUrl,
      storagePath: ruta,
      caption: "",
      orden: 0,
    },
  });
}
