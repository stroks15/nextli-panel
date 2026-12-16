-- ============================================================================
-- NEXTLI · Panel operativo — Migración 0004_saludo_bienvenida
--
-- Idempotente: siembra el auto-bot «Saludo de bienvenida» solo si no existe.
-- Coincidencia exacta («hola», «buenos días», etc.) para que mensajes como
-- «Hola, ¿cuánto cuesta?» sigan yendo al bot de precios, y cooldown de
-- 720 minutos (12 horas) por contacto para no repetir el saludo.
-- Aprobado por Edgar el 2026-12-16. No altera ninguna otra tabla.
--
-- Cómo aplicarla: Supabase → SQL Editor → pegar este archivo → Run.
-- ============================================================================

insert into public.plantillas_bot
  (id, nombre, tipo, etapa, disparadores, coincidencia, prioridad, cooldown_minutos, activo, plantilla, plantilla_original, mensaje_primero, es_base)
values
  ('semilla-saludo', 'Saludo de bienvenida', 'palabra_clave', null, array['hola','buen día','buen dia','buenos días','buenos dias','buenas tardes','buenas noches'], 'exacta', 15, 720, true, 'Hola, gracias por escribir a NEXTLI. Te acompañamos con calma y respeto. Puedes escribir tu código de pedido (NXT-XXXX-XXXX) para conocer su estado, pedir el catálogo de urnas o preguntar por nuestros servicios y precios. Y si prefieres, cuéntanos con tus palabras qué necesitas y una persona de nuestro equipo te atiende.', 'Hola, gracias por escribir a NEXTLI. Te acompañamos con calma y respeto. Puedes escribir tu código de pedido (NXT-XXXX-XXXX) para conocer su estado, pedir el catálogo de urnas o preguntar por nuestros servicios y precios. Y si prefieres, cuéntanos con tus palabras qué necesitas y una persona de nuestro equipo te atiende.', true, false)
on conflict (id) do nothing;
