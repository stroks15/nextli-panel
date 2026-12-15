import { NextResponse } from "next/server";
import { normalizarCodigoNXT } from "@/lib/codigo-nxt";
import { pedidoDesdeFila } from "@/lib/db";
import { pedidosSemilla } from "@/lib/seed";
import { supabaseServidor } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

// Seguimiento público: solo campos seguros, buscado por código NXT.
// Nunca expone teléfono, dirección ni datos de pago.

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
  return NextResponse.json({
    codigo: p.codigo,
    mascota: p.mascota,
    tutor: p.tutor,
    servicio: p.servicio,
    estado: p.estado,
    dedicatoria: p.dedicatoria,
    actualizadoEn: p.actualizadoEn,
    creadoEn: p.creadoEn,
  });
}
