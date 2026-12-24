// The Supabase project both apps share. Address and publishable key come from the build (VITE_SUPABASE_URL and
// VITE_SUPABASE_PUBLISHABLE_KEY: `.env.local` here, repository secrets when deployed), never from the code. Without them the app
// has no account at all and works as it is.
export interface CloudConfig {
  url: string;
  key: string;
  /** Only Nghe Nối Âm's file opened from disk needs it (auth.ts is shared). */
  webAppUrl: string;
}

export function parseConfig(url: unknown, key: unknown): CloudConfig | null {
  if (typeof url !== 'string' || typeof key !== 'string' || !key.trim() || /\s/.test(key.trim())) return null;
  // a secret key opens everybody's data and must never reach a browser
  if (/^sb_secret_/i.test(key.trim()) || roleOf(key) === 'service_role') return null;
  try {
    const u = new URL(url.trim());
    const here = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    return u.protocol === 'https:' || (here && u.protocol === 'http:') ? { url: u.origin, key: key.trim(), webAppUrl: '' } : null;
  } catch {
    return null;
  }
}
function roleOf(key: string): unknown {
  try {
    return (JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { role?: unknown }).role;
  } catch {
    return null;
  }
}
export const cloud = parseConfig(import.meta.env?.VITE_SUPABASE_URL, import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY);
