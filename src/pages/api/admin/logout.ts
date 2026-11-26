import type { APIRoute } from 'astro';
import { ADMIN_COOKIE } from '../../../lib/adminAuth';
export const POST: APIRoute = async ({ request, url, cookies, redirect }) => {
  if (request.headers.get('origin') !== url.origin) return new Response('Solicitud no permitida', { status: 403 });
  cookies.delete(ADMIN_COOKIE, { path: '/' });
  return redirect('/admin', 303);
};
