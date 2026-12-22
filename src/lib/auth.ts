// Anmeldung mit Mail-Code über Supabase Auth. Bewusst ohne SDK: vier Aufrufe genügen.
import { SUPABASE_KEY, SUPABASE_URL } from '../config';

export type Session = { access: string; refresh: string; expires: number; email: string };
type TokenReply = { access_token: string; refresh_token: string; expires_in: number; user?: { email?: string } };

const KEY = 'kt.auth';
const OTP = 'kt.otp';
export const OTP_MINUTES = 10; // gleich wie «Email OTP Expiration» in Supabase
const CODE_RE = /^\d{6,10}$/;

const read = <T,>(k: string): T | undefined => {
  try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as T | null) ?? undefined; } catch { return undefined; }
};
// Immer aus dem Speicher lesen: ein zweiter Tab kann inzwischen erneuert oder abgemeldet haben.
export const session = () => read<Session>(KEY);

export class AuthError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
async function call<T>(path: string, body: unknown, access?: string): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(access ? { Authorization: `Bearer ${access}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 204) return {} as T;
  // Eine abgebrochene Erfolgsantwort muss ein Fehler sein, sonst würde eine leere Sitzung gespeichert.
  if (res.ok) return (await res.json()) as T;
  const err = (await res.json().catch(() => ({}))) as { error_code?: string; msg?: string; message?: string };
  throw new AuthError(res.status, err.error_code ?? '', err.msg ?? err.message ?? `Fehler ${res.status}`);
}
const store = (r: TokenReply, email: string): Session => {
  if (!r.access_token || !r.refresh_token) throw new Error('Unvollständige Antwort');
  const s = { access: r.access_token, refresh: r.refresh_token, expires: Date.now() + r.expires_in * 1000, email: r.user?.email ?? email };
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
};

export const cleanCode = (t: string) => t.replace(/\D/g, '');
export const validCode = (t: string) => CODE_RE.test(cleanCode(t));

/** Angefragter Code. Überlebt den Wechsel in die Mail-App, auch wenn das Handy die App dabei beendet. */
export function waiting(): string {
  const o = read<{ email: string; at: number }>(OTP);
  return o && Date.now() - o.at < OTP_MINUTES * 60e3 ? o.email : '';
}
export const stopWaiting = () => localStorage.removeItem(OTP);

export async function requestCode(raw: string): Promise<string> {
  const email = raw.trim().toLowerCase();
  await call('otp', { email, create_user: true });
  localStorage.setItem(OTP, JSON.stringify({ email, at: Date.now() }));
  return email;
}
export async function verifyCode(email: string, code: string): Promise<void> {
  store(await call<TokenReply>('verify', { type: 'email', email, token: cleanCode(code) }), email);
  stopWaiting();
}
export async function signOut(): Promise<void> {
  const s = session();
  localStorage.removeItem(KEY);
  stopWaiting();
  if (s) await call('logout?scope=local', {}, s.access).catch(() => { /* offline: lokal ist abgemeldet */ });
}

const locked = <T,>(f: () => Promise<T>): Promise<T> => (navigator.locks ? navigator.locks.request('kt.auth', f) as Promise<T> : f());

/**
 * Gültiges Token oder '' ohne Sitzung. Netz- und Serverfehler werden geworfen und beenden die Sitzung nicht.
 * rejected: ein Token, das der Server gerade abgelehnt hat.
 */
export async function accessToken(rejected?: string): Promise<string> {
  const fresh = (s: Session) => s.access !== rejected && s.expires - Date.now() > 60e3;
  const s = session();
  if (!s) return '';
  if (fresh(s)) return s.access;
  return locked(async () => {
    const cur = session();
    if (!cur) return '';
    if (fresh(cur)) return cur.access;
    try {
      const r = await call<TokenReply>('token?grant_type=refresh_token', { refresh_token: cur.refresh });
      if (!session()) return ''; // inzwischen abgemeldet
      return store(r, cur.email).access;
    } catch (e) {
      if (e instanceof AuthError && [400, 401, 403].includes(e.status)) { localStorage.removeItem(KEY); return ''; }
      throw e;
    }
  });
}

export function authMessage(e: unknown): string {
  if (!(e instanceof AuthError)) return 'Keine Verbindung. Bitte mit Internet nochmals versuchen.';
  if (e.message.includes('not a member')) return 'Diese Adresse ist nicht freigegeben. Frag die Person, die dich eingeladen hat.';
  if (e.status === 429) return 'Zu viele Versuche. Bitte kurz warten und dann nochmals versuchen.';
  if (e.code === 'otp_expired') return 'Der Code ist falsch oder abgelaufen.';
  if (e.code === 'validation_failed' || e.code === 'email_address_invalid') return 'Diese Mailadresse ist ungültig.';
  if (e.status >= 500 || e.code === 'email_address_not_authorized') return 'Die Mail konnte nicht verschickt werden. Bitte später nochmals versuchen.';
  return `Das hat nicht geklappt (${e.message}).`;
}
