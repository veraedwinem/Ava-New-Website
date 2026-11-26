import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabaseAdmin';
import { verifyTurnstile } from '../../lib/turnstile';
import { validateMentorship } from '../../lib/mentorship';
import { notifyMentorship } from '../../lib/mentorshipNotification';
const json = (message: string, status: number) => new Response(JSON.stringify({message}), {status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export const POST: APIRoute = async ({request,url}) => {
  if (request.headers.get('origin') !== url.origin) return json('Solicitud no permitida.',403);
  if (!request.headers.get('content-type')?.includes('application/json')) return json('Formato no válido.',415);
  try {
    const body = await request.text();
    if (body.length > 12000) return json('Solicitud demasiado grande.',413);
    const input = JSON.parse(body);
    if (!input || typeof input !== 'object' || Array.isArray(input)) return json('Datos no válidos.',400);
    if (input.website) return json('Solicitud recibida.',200);
    let fields;
    try { fields = validateMentorship(input); } catch(error) { return json((error as Error).message,400); }
    const verified = await verifyTurnstile(input['cf-turnstile-response'],import.meta.env.TURNSTILE_SECRET_KEY,url.hostname,fetch,'mentorship_request');
    if (verified === 'unavailable') return json('La verificación de seguridad no está disponible. Intenta más tarde.',503);
    if (verified !== 'valid') return json('Completa nuevamente la verificación de seguridad.',400);
    const { data: saved, error } = await supabaseAdmin.from('mentorship_requests').insert(fields).select('id').single();
    if (error && error.code !== '23505') return json('No pudimos guardar tu solicitud. Intenta nuevamente más tarde.',503);
    // Duplicate requests do not generate another notification.
    if (!error && saved) {
      const notification = await notifyMentorship({ id: saved.id, ...fields }, {
        apiKey: import.meta.env.RESEND_API_KEY,
        from: import.meta.env.RESEND_FROM_EMAIL,
      });
      if (notification !== 'sent') console.error('mentorship_notification', { requestId: saved.id, status: notification });
    }
    return json('Solicitud recibida. El equipo de AVA revisará tu información y se pondrá en contacto contigo.',200);
  } catch { return json('No pudimos procesar la solicitud. Revisa tus datos e intenta nuevamente.',400); }
};
