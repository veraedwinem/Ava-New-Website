import type { APIRoute } from 'astro';
import { ADMIN_COOKIE, ADMIN_EMAIL, authClient } from '../../../lib/adminAuth';
export const POST: APIRoute = async ({ request, url, cookies, redirect }) => {
  if (request.headers.get('origin') !== url.origin) return new Response('Solicitud no permitida', { status: 403 });
  try {
    const form = await request.formData();
    const email = String(form.get('email') ?? '').trim().toLowerCase();
    const password = String(form.get('password') ?? '');
    if (email !== ADMIN_EMAIL || password.length > 256) return redirect('/admin?error=login', 303);
    const { data, error } = await authClient().auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user?.email_confirmed_at || data.user.email?.toLowerCase() !== ADMIN_EMAIL) return redirect('/admin?error=login', 303);
    cookies.set(ADMIN_COOKIE, data.session.access_token, { path: '/', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'strict', maxAge: data.session.expires_in });
    return redirect('/admin', 303);
  } catch { return redirect('/admin?error=login', 303); }
};
