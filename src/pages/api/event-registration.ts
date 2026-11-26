import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { supabaseAdmin } from '../../lib/supabaseAdmin';
import { registrationOpen, validateRegistration } from '../../lib/events';
import { verifyTurnstile } from '../../lib/turnstile';

const json = (message: string, status: number) => new Response(JSON.stringify({ message }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export const POST: APIRoute = async ({ request, url }) => {
  if (request.headers.get('origin') !== url.origin) return json('Solicitud no permitida.', 403);
  if (!request.headers.get('content-type')?.includes('application/json')) return json('Formato no válido.', 415);
  try {
    const body = await request.text();
    if (body.length > 4096) return json('Solicitud demasiado grande.', 413);
    const input = JSON.parse(body);
    if (!input || typeof input !== 'object') return json('Datos no válidos.', 400);
    if (input.website) return json('Registro recibido.', 200);
    let fields;
    try { fields = validateRegistration(input); } catch (error) { return json((error as Error).message, 400); }
    const event = (await getCollection('events')).find(e => e.slug === input.eventSlug && !e.data.draft);
    if (!event || !event.data.registrationRequired || event.data.registrationLink || !registrationOpen(event.data)) return json('El registro para este evento no está disponible.', 400);
    const verification = await verifyTurnstile(input['cf-turnstile-response'], import.meta.env.TURNSTILE_SECRET_KEY, url.hostname);
    if (verification === 'unavailable') return json('La verificación de seguridad no está disponible. Intenta nuevamente en unos minutos.', 503);
    if (verification !== 'valid') return json('Completa nuevamente la verificación de seguridad antes de enviar.', 400);
    const { error } = await supabaseAdmin.from('event_registrations').insert({ event_slug: event.slug, ...fields });
    // Same response for duplicates, without exposing who has already registered.
    if (error && error.code !== '23505') return json('No pudimos guardar el registro. Intenta nuevamente en unos minutos.', 503);
    return json('Registro recibido. Te contactaremos por WhatsApp con los detalles del evento.', 200);
  } catch { return json('No pudimos procesar la solicitud. Revisa tus datos e intenta nuevamente.', 400); }
};
