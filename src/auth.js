const enc = new TextEncoder();
const DAYS = 14;
const COOKIE = 'session';

const digest = (s) => crypto.subtle.digest('SHA-256', enc.encode(s));

async function same(a, b) {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}

// Sessions are signed with a key derived from the password: changing the password signs everyone out.
async function sign(env, value) {
  const key = await crypto.subtle.importKey('raw', await digest('session:' + env.ADMIN_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(value)));
  return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const cookie = (request, value, age) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;

export async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const raw = (request.headers.get('Cookie') ?? '').match(/(?:^|;\s*)session=(\d+)\.([0-9a-f]{64})/);
  if (!raw || Number(raw[1]) < Date.now()) return false;
  return same(raw[2], await sign(env, raw[1]));
}

export async function login(request, env, password) {
  if (!env.ADMIN_PASSWORD) return { error: 'No password is set yet. In Cloudflare, open this Worker, go to Settings, then Variables and Secrets, and add a secret named ADMIN_PASSWORD.', status: 503 };
  // Count the attempt before checking it, so parallel guesses cannot slip past the limit.
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const now = Date.now();
  const row = await env.DB.prepare(
    `INSERT INTO logins (ip, tries, reset) VALUES (?1, 1, ?2) ON CONFLICT(ip) DO UPDATE SET
       tries = CASE WHEN reset < ?3 THEN 1 ELSE tries + 1 END,
       reset = CASE WHEN reset < ?3 THEN ?2 ELSE reset END RETURNING tries`).bind(ip, now + 15 * 60e3, now).first();
  if (row.tries > 8) return { error: 'Too many attempts. Wait 15 minutes and try again.', status: 429 };
  if (!(await same(String(password ?? ''), env.ADMIN_PASSWORD))) return { error: 'That password is not right.', status: 401 };
  await env.DB.prepare('DELETE FROM logins WHERE ip = ? OR reset < ?').bind(ip, now).run();
  const exp = String(now + DAYS * 864e5);
  return { cookie: cookie(request, `${exp}.${await sign(env, exp)}`, DAYS * 86400) };
}

export const logoutCookie = (request) => cookie(request, '', 0);
