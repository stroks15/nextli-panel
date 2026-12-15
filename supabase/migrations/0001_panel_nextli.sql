-- ============================================================================
-- NEXTLI · Panel operativo, pedidos activos y auto-bot de WhatsApp
-- Migración 0001_panel_nextli
--
-- Se aplica en el MISMO proyecto de Supabase que ya usa el configurador
-- (config.js). NO altera ninguna tabla existente (nextli_settings,
-- nextli_inventory_secret, inventario compartido, etc.): solo crea tablas,
-- índices, políticas y un bucket nuevos.
--
-- Cómo aplicarla: Supabase → SQL Editor → pegar este archivo → Run.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Pedidos
-- codigo: identificador público único NXT-XXXX-XXXX (el mismo que genera el
-- configurador y que el cliente recibe por WhatsApp y en su nota PDF).
-- ---------------------------------------------------------------------------
create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique
    check (codigo ~ '^NXT-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$'),
  estado text not null default 'por_confirmar'
    check (estado in ('por_confirmar','confirmado','en_recoleccion','recolectado','en_cremacion','en_entrega','finalizado')),
  tutor text not null default '',
  telefono text not null default '',
  direccion text not null default '',
  mascota text not null default '',
  especie text not null default 'Perro',
  raza text not null default '',
  color text not null default '',
  peso text not null default '',
  servicio text not null default 'Cremación individual'
    check (servicio in ('Cremación individual','Cremación comunitaria','Eutanasia asistida')),
  urna text not null default '',
  color_vinilo text not null default '',
  paquete_plus boolean not null default false,
  certificado text not null default '',
  dedicatoria text not null default '' check (char_length(dedicatoria) <= 60),
  edad_mascota text not null default '',
  fecha_partida text not null default '',
  estado_pago text not null default 'No pagado'
    check (estado_pago in ('No pagado','Pago liquidado','Pago del 50%','Otro')),
  total numeric(12,2),
  notas text not null default '',
  origen text not null default 'manual',
  bot_pausado boolean not null default false,
  requiere_humano boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists pedidos_estado_idx on public.pedidos (estado);
create index if not exists pedidos_telefono_idx on public.pedidos (telefono);
create index if not exists pedidos_creado_idx on public.pedidos (creado_en desc);

-- ---------------------------------------------------------------------------
-- Eventos de cada pedido (marca de tiempo por cambio de estado)
-- ---------------------------------------------------------------------------
create table if not exists public.pedido_eventos (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos (id) on delete cascade,
  codigo text not null default '',
  estado text not null,
  mensaje text not null default '',
  creado_en timestamptz not null default now()
);

create index if not exists pedido_eventos_pedido_idx
  on public.pedido_eventos (pedido_id, creado_en desc);

-- ---------------------------------------------------------------------------
-- Auto-bots: plantillas base de etapa y respuestas por palabra clave
-- ---------------------------------------------------------------------------
create table if not exists public.plantillas_bot (
  id text primary key,
  nombre text not null,
  tipo text not null check (tipo in ('etapa','palabra_clave')),
  etapa text,
  disparadores text[] not null default '{}',
  coincidencia text not null default 'contiene'
    check (coincidencia in ('exacta','contiene','empieza_con')),
  prioridad int not null default 50,
  cooldown_minutos int not null default 0,
  activo boolean not null default true,
  plantilla text not null default '',
  plantilla_original text not null default '',
  mensaje_primero boolean not null default true,
  es_base boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table if not exists public.bot_adjuntos (
  id uuid primary key default gen_random_uuid(),
  bot_id text not null references public.plantillas_bot (id) on delete cascade,
  nombre text not null,
  tipo text not null check (tipo in ('document','video','image','audio')),
  mime text not null default '',
  tamano bigint not null default 0,
  url text not null default '',
  storage_path text not null default '',
  caption text not null default '',
  orden int not null default 0,
  creado_en timestamptz not null default now()
);

create index if not exists bot_adjuntos_bot_idx on public.bot_adjuntos (bot_id, orden);

-- ---------------------------------------------------------------------------
-- Registro de mensajes (entrantes, salientes y del sistema)
-- ---------------------------------------------------------------------------
create table if not exists public.mensajes_log (
  id uuid primary key default gen_random_uuid(),
  direccion text not null check (direccion in ('entrante','saliente','sistema')),
  telefono text not null default '',
  codigo text not null default '',
  texto text not null default '',
  creado_en timestamptz not null default now()
);

create index if not exists mensajes_log_telefono_idx
  on public.mensajes_log (telefono, creado_en desc);

-- ---------------------------------------------------------------------------
-- Chats con el bot en pausa (silencio respetuoso / pausa manual)
-- ---------------------------------------------------------------------------
create table if not exists public.chats_pausados (
  telefono text primary key,
  motivo text not null default '',
  creado_en timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Configuración de WhatsApp (sin el Access Token: ese vive solo en las
-- variables de entorno del servidor, nunca en la base de datos)
-- ---------------------------------------------------------------------------
create table if not exists public.config_whatsapp (
  id int primary key check (id = 1),
  phone_number_id text not null default '',
  waba_id text not null default '',
  verify_token text not null default '',
  actualizado_en timestamptz not null default now()
);

insert into public.config_whatsapp (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------------
create or replace function public.panel_touch_actualizado()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en = now();
  return new;
end;
$$;

drop trigger if exists pedidos_touch on public.pedidos;
create trigger pedidos_touch
  before update on public.pedidos
  for each row execute function public.panel_touch_actualizado();

drop trigger if exists plantillas_bot_touch on public.plantillas_bot;
create trigger plantillas_bot_touch
  before update on public.plantillas_bot
  for each row execute function public.panel_touch_actualizado();

-- ---------------------------------------------------------------------------
-- RLS: el panel autenticado tiene acceso completo; anon no tiene acceso
-- directo a ninguna tabla. La vista pública de seguimiento se sirve desde
-- el servidor (service role) exponiendo solo campos seguros por código NXT.
-- El webhook también trabaja con service role en el servidor.
-- ---------------------------------------------------------------------------
alter table public.pedidos enable row level security;
alter table public.pedido_eventos enable row level security;
alter table public.plantillas_bot enable row level security;
alter table public.bot_adjuntos enable row level security;
alter table public.mensajes_log enable row level security;
alter table public.chats_pausados enable row level security;
alter table public.config_whatsapp enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'pedidos','pedido_eventos','plantillas_bot','bot_adjuntos',
    'mensajes_log','chats_pausados','config_whatsapp'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', t || '_panel_autenticado', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (true) with check (true)',
      t || '_panel_autenticado', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Bucket de Storage para adjuntos de los auto-bots.
-- Lectura pública (WhatsApp necesita descargar el archivo por enlace HTTPS);
-- escritura solo para usuarios autenticados del panel.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('bot-adjuntos', 'bot-adjuntos', true)
on conflict (id) do nothing;

drop policy if exists bot_adjuntos_lectura_publica on storage.objects;
create policy bot_adjuntos_lectura_publica
  on storage.objects for select
  to public
  using (bucket_id = 'bot-adjuntos');

drop policy if exists bot_adjuntos_escritura_panel on storage.objects;
create policy bot_adjuntos_escritura_panel
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'bot-adjuntos');

drop policy if exists bot_adjuntos_borrado_panel on storage.objects;
create policy bot_adjuntos_borrado_panel
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'bot-adjuntos');

-- ---------------------------------------------------------------------------
-- Semilla: plantillas base empáticas (editables desde el panel)
-- ---------------------------------------------------------------------------
insert into public.plantillas_bot
  (id, nombre, tipo, etapa, prioridad, plantilla, plantilla_original, es_base)
values
  ('base-confirmado', 'Pedido confirmado', 'etapa', 'confirmado', 10,
   'Hola, {tutor}. Tu pedido {pedido} ha quedado confirmado. Sabemos que despedir a {mascota} es un momento profundamente sensible; a partir de ahora te acompañaremos paso a paso con calma, respeto y claridad. Puedes consultar su estado cuando lo necesites escribiendo tu número de pedido {pedido} aquí mismo.',
   'Hola, {tutor}. Tu pedido {pedido} ha quedado confirmado. Sabemos que despedir a {mascota} es un momento profundamente sensible; a partir de ahora te acompañaremos paso a paso con calma, respeto y claridad. Puedes consultar su estado cuando lo necesites escribiendo tu número de pedido {pedido} aquí mismo.',
   true),
  ('base-en-recoleccion', 'En recolección', 'etapa', 'en_recoleccion', 11,
   '{tutor}, nuestro equipo ya va en camino para recibir a {mascota} ({pedido}). Tómate el tiempo que necesites para despedirte a tu ritmo; al llegar te avisaremos con discreción y cuidado.',
   '{tutor}, nuestro equipo ya va en camino para recibir a {mascota} ({pedido}). Tómate el tiempo que necesites para despedirte a tu ritmo; al llegar te avisaremos con discreción y cuidado.',
   true),
  ('base-recolectado', 'Recolectado (en espera de despedida)', 'etapa', 'recolectado', 12,
   '{mascota} ya se encuentra con nosotros en un espacio tranquilo y resguardado ({pedido}). Permanece en espera para recibir el amor, la calma y el respeto que merece antes de iniciar su despedida. Te escribiremos en cuanto comience el siguiente paso.',
   '{mascota} ya se encuentra con nosotros en un espacio tranquilo y resguardado ({pedido}). Permanece en espera para recibir el amor, la calma y el respeto que merece antes de iniciar su despedida. Te escribiremos en cuanto comience el siguiente paso.',
   true),
  ('base-en-cremacion', 'Inicio de proceso de despedida (cremación)', 'etapa', 'en_cremacion', 13,
   'En este momento iniciamos con todo respeto el proceso de despedida de {mascota} ({pedido}). Honramos el lugar que ocupó en tu vida y cuidamos cada detalle con seriedad. Cuando concluya, te avisaremos con tranquilidad.',
   'En este momento iniciamos con todo respeto el proceso de despedida de {mascota} ({pedido}). Honramos el lugar que ocupó en tu vida y cuidamos cada detalle con seriedad. Cuando concluya, te avisaremos con tranquilidad.',
   true),
  ('base-en-entrega', 'En entrega', 'etapa', 'en_entrega', 14,
   '{tutor}, vamos en camino para entregarte a {mascota} junto con los recuerdos elegidos de tu servicio ({pedido}). No tienes que apresurarte al recibirnos; estaremos ahí con el mismo respeto de principio a fin.',
   '{tutor}, vamos en camino para entregarte a {mascota} junto con los recuerdos elegidos de tu servicio ({pedido}). No tienes que apresurarte al recibirnos; estaremos ahí con el mismo respeto de principio a fin.',
   true),
  ('base-finalizado', 'Cierre (entrega concluida)', 'etapa', 'finalizado', 15,
   'Hemos concluido la entrega de {mascota} ({pedido}). Agradecemos la confianza de permitirnos acompañarte en una despedida tan importante. El duelo no tiene un calendario fijo; si más adelante necesitas revisar algún dato o tu certificado, aquí seguimos para apoyarte.',
   'Hemos concluido la entrega de {mascota} ({pedido}). Agradecemos la confianza de permitirnos acompañarte en una despedida tan importante. El duelo no tiene un calendario fijo; si más adelante necesitas revisar algún dato o tu certificado, aquí seguimos para apoyarte.',
   true),
  ('base-certificado-digital', 'Certificado digital (cremación comunitaria)', 'etapa', 'finalizado', 16,
   '{tutor}, el proceso de despedida de {mascota} ({pedido}) ha concluido con el mismo respeto y cuidado de principio a fin. Te compartimos su certificado digital para que puedas guardarlo y volver a él cuando lo necesites. Agradecemos la confianza de permitirnos acompañarte; si más adelante necesitas revisar algún dato, aquí seguimos para apoyarte.',
   '{tutor}, el proceso de despedida de {mascota} ({pedido}) ha concluido con el mismo respeto y cuidado de principio a fin. Te compartimos su certificado digital para que puedas guardarlo y volver a él cuando lo necesites. Agradecemos la confianza de permitirnos acompañarte; si más adelante necesitas revisar algún dato, aquí seguimos para apoyarte.',
   true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Semilla: auto-bots de palabras clave (el panel no nace vacío; editables
-- y pausables desde la pestaña Auto-Bot)
-- ---------------------------------------------------------------------------
insert into public.plantillas_bot
  (id, nombre, tipo, etapa, disparadores, coincidencia, prioridad, cooldown_minutos, activo, plantilla, plantilla_original, mensaje_primero, es_base)
values
  ('semilla-catalogo', 'Catálogo de urnas', 'palabra_clave', null, array['catálogo','catalogo','urnas','modelos de urna'], 'contiene', 20, 60, true, 'Hola, {tutor}. Con gusto te compartimos nuestro catálogo de urnas para que puedas verlas con calma, sin prisa y sin compromiso. Si alguna te hace sentir que honra la memoria de tu compañero, cuéntanos y te acompañamos en el siguiente paso.', 'Hola, {tutor}. Con gusto te compartimos nuestro catálogo de urnas para que puedas verlas con calma, sin prisa y sin compromiso. Si alguna te hace sentir que honra la memoria de tu compañero, cuéntanos y te acompañamos en el siguiente paso.', true, false),
  ('semilla-precios', 'Precios y servicios', 'palabra_clave', null, array['precio','precios','cuesta','costo','cotización','cotizacion'], 'contiene', 30, 30, true, 'Hola. Sabemos que buscar esta información suele llegar en un momento difícil, así que te la compartimos con claridad: la cremación individual es desde $1,750 MXN y la cremación comunitaria de $800 a $1,100 MXN con certificado digital. También contamos con eutanasia asistida con médicos veterinarios. Si quieres, cuéntanos el peso aproximado de tu compañero y te orientamos sin compromiso.', 'Hola. Sabemos que buscar esta información suele llegar en un momento difícil, así que te la compartimos con claridad: la cremación individual es desde $1,750 MXN y la cremación comunitaria de $800 a $1,100 MXN con certificado digital. También contamos con eutanasia asistida con médicos veterinarios. Si quieres, cuéntanos el peso aproximado de tu compañero y te orientamos sin compromiso.', true, false),
  ('semilla-eutanasia', 'Eutanasia asistida', 'palabra_clave', null, array['eutanasia','dormir','descanso asistido'], 'contiene', 25, 60, true, 'Hola. La eutanasia asistida la realizan médicos veterinarios con un trato sereno y respetuoso, pensando primero en que tu compañero no sufra y en que tú puedas despedirte a tu ritmo. Si deseas, una persona de nuestro equipo puede platicarlo contigo con calma y sin compromiso.', 'Hola. La eutanasia asistida la realizan médicos veterinarios con un trato sereno y respetuoso, pensando primero en que tu compañero no sufra y en que tú puedas despedirte a tu ritmo. Si deseas, una persona de nuestro equipo puede platicarlo contigo con calma y sin compromiso.', true, false),
  ('semilla-ubicacion', 'Ubicación y cobertura', 'palabra_clave', null, array['ubicación','ubicacion','dónde están','donde estan','cobertura','zona','a domicilio','recolección a domicilio'], 'contiene', 35, 60, true, 'Hola. Para no hacerte salir en un momento tan sensible, nuestro equipo puede recoger a tu compañero en tu domicilio y, en la cremación individual, entregártelo de regreso con sus recuerdos. Cuéntanos tu colonia o código postal y una persona de nuestro equipo te confirma la cobertura y los tiempos con calma.', 'Hola. Para no hacerte salir en un momento tan sensible, nuestro equipo puede recoger a tu compañero en tu domicilio y, en la cremación individual, entregártelo de regreso con sus recuerdos. Cuéntanos tu colonia o código postal y una persona de nuestro equipo te confirma la cobertura y los tiempos con calma.', true, false),
  ('semilla-faq', 'Preguntas frecuentes', 'palabra_clave', null, array['cómo funciona','como funciona','qué incluye','que incluye','horario','horarios','cuánto tarda','cuanto tarda'], 'contiene', 40, 60, true, 'Hola. Te acompañamos paso a paso: confirmamos tu pedido, recogemos a tu compañero con discreción, cuidamos su proceso de despedida con respeto y te avisamos en cada etapa por este mismo chat. Si escribes tu número de pedido (formato NXT-XXXX-XXXX) te compartimos su estado al momento. Para tiempos y detalles de tu caso, una persona de nuestro equipo te ayuda enseguida.', 'Hola. Te acompañamos paso a paso: confirmamos tu pedido, recogemos a tu compañero con discreción, cuidamos su proceso de despedida con respeto y te avisamos en cada etapa por este mismo chat. Si escribes tu número de pedido (formato NXT-XXXX-XXXX) te compartimos su estado al momento. Para tiempos y detalles de tu caso, una persona de nuestro equipo te ayuda enseguida.', true, false)
on conflict (id) do nothing;
