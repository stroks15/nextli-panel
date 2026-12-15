import { NextResponse } from "next/server";
import { normalizarCodigoNXT } from "@/lib/codigo-nxt";
import { pedidoDesdeFila } from "@/lib/db";
import { eventosSemilla, pedidosSemilla } from "@/lib/seed";
import { supabaseServidor } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

// Seguimiento público: solo campos seguros, buscado por código NXT.
// Nunca expone teléfono, dirección ni datos de pago. Incluye la fecha de
// cada paso (estado + marca de tiempo) para la línea de tiempo.

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ pedido: string }> }
) {
  const { pedido: codigoCrudo } = await params;
  const codigo = normalizarCodigoNXT(decodeURIComponent(codigoCrudo));
  if (!codigo) {
    return NextResponse.json({ error: "Código de pedido no válido" }, { status: 400 });
  }
  const sb = supabaseServidor();
  if (!sb) {
    // Modo demostración: responde con el pedido semilla si coincide.
    const demo = pedidosSemilla().find((p) => p.codigo === codigo);
    if (!demo) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    return NextResponse.json({
      demo: true,
      codigo: demo.codigo,
      mascota: demo.mascota,
      tutor: demo.tutor,
      servicio: demo.servicio,
      estado: demo.estado,
      dedicatoria: demo.dedicatoria,
      actualizadoEn: demo.actualizadoEn,
      creadoEn: demo.creadoEn,
      eventos: eventosSemilla()
        .filter((e) => e.codigo === codigo)
        .map((e) => ({ estado: e.estado, creadoEn: e.creadoEn })),
    });
  }
  const { data, error } = await sb
    .from("pedidos")
    .select("*")
    .eq("codigo", codigo)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
  const p = pedidoDesdeFila(data);
  const { data: eventos } = await sb
    .from("pedido_eventos")
    .select("estado, creado_en")
    .eq("pedido_id", p.id)
    .order("creado_en", { ascending: true });
  return NextResponse.json({
    codigo: p.codigo,
    mascota: p.mascota,
    tutor: p.tutor,
    servicio: p.servicio,
    estado: p.estado,
    dedicatoria: p.dedicatoria,
    actualizadoEn: p.actualizadoEn,
    creadoEn: p.creadoEn,
    eventos: (eventos || []).map((e) => ({ estado: e.estado, creadoEn: e.creado_en })),
  });
}
