# NEXTLI · Panel operativo y auto-bot de WhatsApp

Panel web mobile-first para **NEXTLI Servicios Funerarios**: gestor de pedidos
activos con botones secuenciales de un solo toque, bandeja «Por confirmar»,
auto-bots de WhatsApp editables con adjuntos, simulador, seguimiento público
por código de pedido y conexión con WhatsApp Cloud API (Meta).

El número de pedido es el mismo que ya genera el configurador en producción:
**`NXT-XXXX-XXXX`** aleatorio (sin 0/O ni 1/I/L). Es el código que el cliente
recibe por WhatsApp y en su nota de remisión PDF, y con ese mismo código
consulta su estado. No es secuencial: nadie puede adivinar el pedido de otra
persona.

## Modos de trabajo

- **Modo demostración** (sin configurar nada): datos de ejemplo guardados en
  el navegador (localStorage), insignia «Modo demostración» en pantalla y
  ningún mensaje real se envía; todo queda registrado en el log. Ideal para
  probar la interfaz y el simulador.
- **Modo real**: al poner las variables de entorno de Supabase y WhatsApp, los
  pedidos viven en Supabase y los mensajes salen por WhatsApp Cloud API.

## Probar en local

Requisitos: Node.js 20 o superior.

```bash
cd nextli-panel
npm install
npm run dev
```

Abre http://localhost:3000 — arranca en modo demostración con pedidos de
ejemplo. La vista pública de seguimiento de ejemplo está en
http://localhost:3000/seguimiento/NXT-7K3P-9Q2M

Para producción local: `npm run build` y luego `npm run start`.

## Estructura

```
nextli-panel/
├── app/
│   ├── page.tsx                          Panel (4 pestañas, navegación inferior)
│   ├── seguimiento/[pedido]/page.tsx     Vista pública del tutor por código NXT
│   └── api/
│       ├── webhook/whatsapp/route.ts     Webhook Meta: verificación, firma,
│       │                                 clasificador, estatus, auto-bots, medios
│       ├── pedidos/route.ts              Pedidos (crear/avanzar/deshacer) + envío WA
│       ├── plantillas/route.ts           CRUD de auto-bots y adjuntos
│       ├── seguimiento/[pedido]/route.ts Seguimiento público (campos seguros)
│       └── conexion/route.ts             Estado de conexión y prueba de envío
├── components/
│   ├── PedidosTab.tsx        Tarjetas, bandeja Por confirmar, nuevo pedido, PDF
│   ├── AutoBotTab.tsx        Editor de bots, adjuntos y simulador
│   ├── SeguimientoTab.tsx    Buscar pedido, línea de tiempo, actividad
│   ├── ConexionTab.tsx       Credenciales Meta, webhook, prueba, guía paso a paso
│   └── ui.tsx                Diálogos propios, insignias, campos grandes
├── lib/
│   ├── codigo-nxt.ts         Generar/validar/normalizar NXT-XXXX-XXXX
│   ├── parser.ts             Parser del mensaje del configurador + clasificador
│   ├── plantillas.ts         Plantillas base empáticas y texto de estado
│   ├── bot-engine.ts         Motor por palabra clave (prioridad y cooldown)
│   ├── flujo.ts              Máquina de estados secuencial
│   ├── pdf-nota.ts           Lectura de nota de remisión PDF en el navegador
│   ├── adjuntos.ts           Validación de adjuntos (límites WhatsApp)
│   ├── whatsapp.ts           Graph API: texto, medios, firma X-Hub-Signature-256
│   ├── store.ts              Datos: demo localStorage o API real
│   ├── seed.ts               Datos semilla del modo demostración
│   └── db.ts / supabase-server.ts
├── supabase/migrations/0001_panel_nextli.sql
├── .env.example
└── README.md
```

## Cómo funciona el flujo de pedidos

1. El cliente completa el configurador y envía su información por WhatsApp.
   El webhook detecta el mensaje estructurado («LEVANTAMIENTO DE ORDEN») y lo
   registra en la bandeja **Por confirmar** con todos los campos extraídos.
   También puedes crear el pedido a mano o leyendo la nota de remisión en PDF
   (100 % en el navegador; como ese PDF es una imagen, se prellena el código
   NXT desde el nombre del archivo y el resto se captura en el formulario).
2. Ningún mensaje de dudas, cotización o precio crea un pedido activo.
3. El pedido pasa a **Pedidos activos** solo al enviar el mensaje oficial de
   **«Pedido confirmado»**: con el botón «Confirmar pedido» de la bandeja, o
   cuando el sistema detecta esa frase exacta con el código NXT en un mensaje
   saliente del trabajador (coexistencia con la app de WhatsApp Business).
4. Cada tarjeta muestra un solo botón de siguiente paso:
   Iniciar recolección → Marcar recolectado → Iniciar despedida (cremación) →
   Iniciar entrega → Finalizar acompañamiento. En cremación comunitaria el
   último paso es «Enviar certificado digital». Cada avance envía el mensaje
   empático de esa etapa por WhatsApp y guarda la marca de tiempo.
   «Deshacer último cambio» regresa el estado sin reenviar WhatsApp.
5. El cliente consulta su estado escribiendo su código `NXT-XXXX-XXXX` por
   WhatsApp o abriendo `/seguimiento/NXT-XXXX-XXXX`.
6. **Silencio respetuoso**: si el tutor escribe una pregunta abierta o una
   expresión emocional intensa, el bot se pausa en ese chat y la tarjeta se
   marca «Requiere acompañamiento humano» para que responda una persona.

## Pasar a modo real

### 1. Supabase (mismo proyecto del configurador)

1. Entra a tu proyecto de Supabase (el mismo de `config.js`:
   `https://gzdoqxhvwiivwqmkxcem.supabase.co`).
2. SQL Editor → pega `supabase/migrations/0001_panel_nextli.sql` → Run.
   Crea `pedidos`, `pedido_eventos`, `plantillas_bot`, `bot_adjuntos`,
   `mensajes_log`, `chats_pausados`, `config_whatsapp` y el bucket
   `bot-adjuntos`, con RLS activado. **No toca** las tablas existentes de
   inventario (`nextli_settings`, `nextli_inventory_secret`, etc.).
3. Settings → API: copia la llave **service_role** (solo servidor) y la
   llave pública.

### 2. Meta / WhatsApp Cloud API

Sigue la guía paso a paso dentro de la pestaña **Conexión** del panel:
crear la app, vincular la cuenta de WhatsApp Business (WABA) y el número,
copiar Phone Number ID y WABA ID, generar el token permanente con un usuario
del sistema, pegar la URL del webhook y el Verify Token, suscribir el campo
«messages» y mandar a aprobar las plantillas de cada etapa (Meta las exige
para escribir fuera de la ventana de 24 horas desde el último mensaje del
cliente).

### 3. Vercel

1. Sube esta carpeta a un repositorio (o impórtala) y crea el proyecto en
   Vercel con la configuración por defecto de Next.js.
2. En Settings → Environment Variables pega las variables de `.env.example`
   con tus valores reales.
3. Despliega. La URL del webhook para Meta será
   `https://TU-DOMINIO.vercel.app/api/webhook/whatsapp`.
4. En la pestaña Conexión usa «Enviar prueba» a tu propio número para
   confirmar que todo quedó conectado.

## Notas de seguridad

- El Access Token de WhatsApp y la llave service_role de Supabase viven solo
  en variables de entorno del servidor; nunca en el navegador ni en GitHub.
- Las tablas tienen RLS: el panel autenticado accede completo y el público no
  tiene acceso directo. El seguimiento público se sirve desde el servidor
  exponiendo solo campos seguros (mascota, servicio, estado, dedicatoria),
  nunca teléfono, dirección ni pagos.
- El webhook valida la firma `X-Hub-Signature-256` cuando
  `WHATSAPP_APP_SECRET` está configurado.
- El bucket `bot-adjuntos` es de lectura pública porque WhatsApp necesita
  descargar el archivo por enlace HTTPS; la escritura es solo del panel.
  No subas ahí documentos con datos personales de clientes.

## Qué queda pendiente de Edgar

1. Aplicar la migración SQL en Supabase (paso 1 de arriba).
2. Crear la app de Meta y la cuenta de WhatsApp Business con el número de
   NEXTLI; obtener Phone Number ID, WABA ID, token permanente y App Secret.
3. Mandar a aprobar en Meta las plantillas de mensaje de cada etapa.
4. Publicar en Vercel con las variables de entorno y pegar la URL del
   webhook + Verify Token en Meta.
5. Probar con un pedido real de principio a fin antes de usarlo con clientes.
