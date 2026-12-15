import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Cliente Supabase de servidor (service role). Solo se usa en rutas API;
// la clave nunca llega al navegador. Sin variables de entorno devuelve null
// y el panel trabaja en modo demostración con datos locales.

let cliente: SupabaseClient | null = null;

export function supabaseServidor(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !key) return null;
  if (!cliente) cliente = createClient(url, key, { auth: { persistSession: false } });
  return cliente;
}

export function modoReal(): boolean {
  return supabaseServidor() !== null;
}
