import type { AstroCookies } from 'astro';
import { createClient } from '@supabase/supabase-js';

export const ADMIN_EMAIL = 'administracion@alianzava.com';
export const ADMIN_COOKIE = 'ava-admin-session';
export function authClient() {
  return createClient(import.meta.env.PUBLIC_SUPABASE_URL, import.meta.env.PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
export async function isAdmin(cookies: AstroCookies) {
  const token = cookies.get(ADMIN_COOKIE)?.value;
  if (!token) return false;
  try {
    const { data, error } = await authClient().auth.getUser(token);
    return !error && data.user?.email?.toLowerCase() === ADMIN_EMAIL && !!data.user.email_confirmed_at;
  } catch { return false; }
}
