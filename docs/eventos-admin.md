# Eventos y administrador

## Activación

1. Supabase restaurado y conexión verificada. Se comprobó el guardado, la restricción de duplicados y el bloqueo de lectura y escritura pública; los datos de prueba fueron eliminados.
2. La tabla ya está creada y verificada. Para otros entornos, ejecutar `supabase/migrations/202611250001_event_registrations.sql` en el SQL Editor del proyecto correcto. La tabla tiene RLS y no permite acceso directo desde el cliente.
3. La cuenta `administracion@alianzava.com` ya existe en Supabase Auth y su correo está confirmado. Es la única cuenta autorizada. Configurar la contraseña de forma privada en Supabase. No hay registro público de administradores ni contraseña incluida en el código.
4. Configurar en el despliegue `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`. La clave de servicio solo se usa en el servidor.
5. Abrir `/admin`, iniciar sesión y probar un registro en un evento futuro. La sesión usa una cookie HttpOnly y vence con el token de Supabase; al vencer se solicita iniciar sesión nuevamente.

## Eventos

Los eventos se mantienen en `src/content/events/`. Para habilitar el formulario interno, usar `registrationRequired: true` sin `registrationLink`. Si se configura `registrationLink`, se conserva el registro externo. El formulario se cierra al terminar la fecha del evento (o `endDate`), en horario de Ciudad de México. Los borradores no aceptan registros. Actualmente todos los eventos publicados tienen fechas pasadas.

Se guardan nombre, correo, WhatsApp internacional, iglesia, evento y fecha de consentimiento. Un mismo correo solo se registra una vez por evento. El panel filtra por evento y pagina de 50 en 50. Solo la cuenta autorizada, verificada por Supabase en cada petición, puede consultar registros. El botón “Abrir invitación” abre WhatsApp con nombre, título, fecha, hora, lugar y enlace; el administrador confirma el envío en WhatsApp. Abrir el enlace no marca la invitación como enviada.

## Videos y hero

`src/lib/youtube.ts` consulta los feeds públicos de las dos playlists existentes y del canal de AVA. Ordena por fecha de publicación; los videos recientes del canal se clasifican por “Masterclass” o “Formación Pastoral” en su título. Los feeds solo incluyen una ventana reciente: mantener las playlists actualizadas es necesario para que una clase no desaparezca de la selección al salir del feed del canal. Si se crean playlists nuevas, actualizar sus IDs en `PLAYLISTS`.

La caché en memoria dura 15 minutos por instancia del servidor y se renueva al recibir visitas; no necesita cron ni API key. Si YouTube falla, se usa la última consulta de esa instancia o el reproductor de playlist. No se garantiza encontrar todos los videos históricos ni disponibilidad de reproducción de videos restringidos por YouTube.

El hero ocupa al menos 100vh (100svh en navegadores compatibles), puede crecer para que el contenido no se corte y conserva el fondo actual. El video queda pendiente de Sergio en un comentario del componente.

## Verificación y respaldo

Ejecutar `TZ=America/Mexico_City node --test tests/events.test.mjs` y `npm run build`.

Respaldo previo: `backups/antes-pendientes-2026-11-25.tar.gz`, excluido de Git. Incluye configuración privada; no publicarlo. No incluye dependencias, historial Git ni archivos compilados.

## Protección antispam con Cloudflare Turnstile

Crear un widget Turnstile en Cloudflare (modo Managed) y autorizar los hostnames reales del sitio, por ejemplo `alianzava.com` y `www.alianzava.com`. Para pruebas locales, autorizar también `localhost` o `127.0.0.1` en un widget de desarrollo.

Configurar estas variables en `.env.local` y en el proveedor de despliegue:

- `PUBLIC_TURNSTILE_SITE_KEY`: clave pública del widget.
- `TURNSTILE_SECRET_KEY`: clave secreta, solo servidor. Nunca usar un prefijo `PUBLIC_` para esta clave ni subirla a Git.

Reiniciar el servidor local y volver a compilar/desplegar después de configurarlas. Sin claves, el registro se bloquea. El backend valida el token con Siteverify, incluyendo el hostname y la acción `event_registration`, antes de insertar en Supabase. Un error de red o configuración tampoco permite insertar. El cliente renueva la verificación después de cada envío y retira los widgets al navegar con Astro.

Pruebas: `node --test tests/turnstile.test.mjs`. La prueba real con Cloudflare requiere las claves del widget; las pruebas automatizadas simulan las respuestas válidas, tokens inválidos, expiración, hostname/acción incorrectos y fallos de servicio.

## Mentoría y diseño editorial

Eventos y recursos individuales usan `src/components/Editorial/Hero.astro` y `src/assets/styles/editorial.css`: portada en dos columnas en escritorio, imagen completa para carteles, índice lateral en recursos, registro junto al contenido de eventos y composición apilada en móvil. El índice de recursos se inicia cerrado en móvil.

`/staff` reemplaza el Jotform por un formulario propio de tres pasos. Conserva los campos de contacto, fecha de nacimiento, iglesia/dirección, contexto ministerial, objetivos y modalidad; agrega consentimiento explícito. Las solicitudes se almacenan en `mentorship_requests` y se consultan desde `/admin/mentorias`, con el mismo administrador autorizado.

Antes de activar el envío, ejecutar `supabase/migrations/202611250002_mentorship_requests.sql`. Se verificó que la tabla aún no existe en el proyecto al implementar esta función. No se importaron respuestas históricas de Jotform. Se permite una solicitud por correo; los duplicados reciben una confirmación genérica para no revelar solicitudes existentes.

Turnstile usa la acción `mentorship_request`, separada de `event_registration`. Las claves ya están presentes en el entorno local, pero la prueba del navegador devolvió `110200` (dominio no autorizado) para `127.0.0.1`; autorizar ese hostname en el widget de desarrollo para completar la prueba local. No se desactiva la protección como alternativa.

Verificaciones: `TZ=America/Mexico_City node --test tests/*.test.mjs`; compilación con `npm run build`; inspección en navegador a 390, 768 y 1440 px y navegación de los tres pasos. Respaldo previo al rediseño: `backups/antes-editorial-2026-11-25.tar.gz`.

## Aviso de nuevas solicitudes por Resend

Al guardar una solicitud nueva de mentoría, el servidor envía un correo a `coordinacion@alianzava.com`. Incluye nombre, correo, WhatsApp, iglesia y enlace a `/admin/mentorias`. Los datos de nacimiento y evaluación ministerial se consultan en el panel autenticado. Responder al correo dirige la respuesta al solicitante.

Variables del servidor (en `.env.local` y en el despliegue):

```dotenv
RESEND_API_KEY=re_TU_CLAVE
RESEND_FROM_EMAIL="Alianza Vida Abundante <notificaciones@alianzava.com>"
```

`RESEND_FROM_EMAIL` es opcional: el remitente indicado arriba es el predeterminado. El dominio del remitente debe estar verificado en Resend y la clave debe tener permiso para enviar desde él. Ninguna de estas variables lleva prefijo `PUBLIC_`. Reiniciar el servidor local y volver a desplegar al configurarlas. No se sobrescribieron las credenciales existentes ni se enviaron correos reales durante las pruebas.

Solo las inserciones nuevas disparan el aviso; los duplicados no envían otro correo. Se espera la respuesta de Resend y se reintentan una vez los fallos transitorios con la misma clave de idempotencia. Si faltan claves o ambos intentos fallan, la solicitud sigue guardada y el servidor registra `mentorship_notification` con el ID de solicitud y estado, sin claves ni datos personales. No hay cola de reintentos posteriores: revisar los logs y el administrador si el proveedor falla. La aceptación por Resend no garantiza entrega en la bandeja del destinatario.
