-- Panel NEXTLI · 0003: permisos de tabla para el servidor del panel.
-- Causa: las tablas se crearon sin GRANT y en este proyecto compartido los
-- privilegios por defecto fueron restringidos, por lo que el servidor del
-- panel (service_role) recibía «permission denied for table pedidos».
-- Solo se otorga acceso a service_role (servidor, tras login del panel) y a
-- authenticated (políticas RLS existentes). anon sigue sin acceso directo.

grant select, insert, update, delete on table
  public.pedidos,
  public.pedido_eventos,
  public.plantillas_bot,
  public.bot_adjuntos,
  public.mensajes_log,
  public.chats_pausados,
  public.config_whatsapp
to service_role;

grant select, insert, update, delete on table
  public.pedidos,
  public.pedido_eventos,
  public.plantillas_bot,
  public.bot_adjuntos,
  public.mensajes_log,
  public.chats_pausados,
  public.config_whatsapp
to authenticated;

-- anon no debe tener acceso directo (la RLS ya bloqueaba filas sin política,
-- pero se retira también el privilegio de tabla por defensa en profundidad).
revoke all on table
  public.pedidos,
  public.pedido_eventos,
  public.plantillas_bot,
  public.bot_adjuntos,
  public.mensajes_log,
  public.chats_pausados,
  public.config_whatsapp
from anon;

-- Las tablas del panel usan uuid por defecto; no necesitan secuencias.
