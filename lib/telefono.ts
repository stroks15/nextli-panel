// Normalización de teléfonos mexicanos para que la pausa de chat coincida
// entre el panel (el trabajador captura «55 1234 5678») y el webhook
// (Meta entrega el wa_id como «5215512345678» o «525512345678»).
// Forma canónica: 52 + 10 dígitos.

export function telefonoCanonico(raw: string): string {
  const d = (raw || "").replace(/\D/g, "");
  if (d.length === 10) return "52" + d;
  if (d.length === 13 && d.startsWith("521")) return "52" + d.slice(3);
  if (d.length === 12 && d.startsWith("52")) return d;
  return d;
}
