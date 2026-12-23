import { ensureSchema, getSettings, settingStatements, publicEntries, allEntries, findEntry, cleanEntry, insertEntry, updateEntry, saveOrder, pinArticle, upsertStatement, Invalid } from './db.js';
import { isAdmin, login, logoutCookie } from './auth.js';
import { markdown } from './markdown.js';
import * as view from './views.js';

const SECURITY = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self'; connect-src 'self'; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://www.aparat.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
};
const page = (body, status = 200, type = 'text/html') =>
  new Response(body, { status, headers: { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-cache', ...SECURITY } });
const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });

const MEDIA = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/avif': 'avif', 'application/pdf': 'pdf' };
const MAX_UPLOAD = 10 * 1024 * 1024;

async function api(request, env, url) {
  const { method } = request, path = url.pathname.slice(5);
  // Changes are only accepted from this site's own pages.
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) return json({ error: 'Request blocked: wrong origin.' }, 403);

  if (path === 'login' && method === 'POST') {
    const r = await login(request, env, (await request.json()).password);
    return r.error ? json({ error: r.error }, r.status) : json({ ok: true }, 200, { 'Set-Cookie': r.cookie });
  }
  if (path === 'logout' && method === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': logoutCookie(request) });

  const admin = await isAdmin(request, env);
  if (path === 'me' && method === 'GET') return json({ admin, configured: Boolean(env.ADMIN_PASSWORD) });
  if (!admin) return json({ error: 'Sign in to continue.' }, 401);

  if (path === 'content' && method === 'GET') {
    const [settings, entries, media] = await Promise.all([getSettings(env), allEntries(env), env.DB.prepare('SELECT * FROM media ORDER BY created DESC').all()]);
    return json({ settings, entries, media: media.results });
  }
  if (path === 'preview' && method === 'POST') return json({ html: markdown((await request.json()).body) });
  if (path === 'settings' && method === 'PUT') {
    const st = await settingStatements(env, await request.json());
    if (st.length) await env.DB.batch(st);
    return json(await getSettings(env));
  }
  if (path === 'import' && method === 'POST') {
    const { settings, entries = [] } = await request.json();
    if (!Array.isArray(entries) || entries.length > 25) throw new Invalid('Send at most 25 entries at a time.');
    const st = [...await settingStatements(env, settings), ...(await Promise.all(entries.map(cleanEntry))).map((e) => upsertStatement(env, e))];
    if (st.length) await env.DB.batch(st);
    return json({ ok: true, entries: entries.length });
  }
  if (path === 'entries' && method === 'POST') return json(await insertEntry(env, await cleanEntry(await request.json())), 201);

  if (path === 'order' && method === 'PUT') {
    const { type, ids } = await request.json();
    await saveOrder(env, type, ids);
    return json({ ok: true });
  }

  let m = path.match(/^entries\/(\d+)\/pin$/);
  if (m && method === 'PUT') {
    const row = await pinArticle(env, Number(m[1]), (await request.json()).on === true);
    return row ? json(row) : json({ error: 'That article no longer exists.' }, 404);
  }
  m = path.match(/^entries\/(\d+)$/);
  if (m && method === 'PUT') {
    const row = await updateEntry(env, Number(m[1]), await cleanEntry(await request.json()));
    return row ? json(row) : json({ error: 'That entry no longer exists.' }, 404);
  }
  if (m && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM entries WHERE id = ?').bind(Number(m[1])).run();
    return json({ ok: true });
  }
  if (path === 'media' && method === 'POST') {
    const mime = request.headers.get('Content-Type') ?? '', ext = MEDIA[mime];
    if (!ext) return json({ error: 'Use a JPG, PNG, WebP, GIF, AVIF or PDF file.' }, 415);
    if (Number(request.headers.get('Content-Length')) > MAX_UPLOAD) return json({ error: 'That file is over 10 MB.' }, 413);
    const bytes = await request.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > MAX_UPLOAD) return json({ error: 'That file is empty or over 10 MB.' }, 413);
    const row = { id: `${crypto.randomUUID().replaceAll('-', '').slice(0, 20)}.${ext}`, name: (url.searchParams.get('name') || 'file').slice(0, 120), mime, size: bytes.byteLength, created: new Date().toISOString() };
    await env.MEDIA.put(row.id, bytes, { metadata: { mime } });
    await env.DB.prepare('INSERT INTO media (id, name, mime, size, created) VALUES (?, ?, ?, ?, ?)').bind(row.id, row.name, row.mime, row.size, row.created).run();
    return json(row, 201);
  }
  m = path.match(/^media\/([0-9a-f]{20}\.\w+)$/);
  if (m && method === 'DELETE') {
    await env.MEDIA.delete(m[1]);
    await env.DB.prepare('DELETE FROM media WHERE id = ?').bind(m[1]).run();
    return json({ ok: true });
  }
  return json({ error: 'Not found.' }, 404);
}

async function media(env, id) {
  const { value, metadata } = await env.MEDIA.getWithMetadata(id, { type: 'stream', cacheTtl: 86400 });
  if (!value) return new Response('Not found', { status: 404 });
  return new Response(value, { headers: { 'Content-Type': metadata?.mime ?? 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) { await ensureSchema(env); return await api(request, env, url); }
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
      const file = url.pathname.match(/^\/media\/([0-9a-f]{20}\.\w+)$/);
      if (file) return await media(env, file[1]);
      if (url.pathname === '/robots.txt') return page(`User-agent: *\nDisallow: /admin\nDisallow: /api\nSitemap: ${url.origin}/sitemap.xml\n`, 200, 'text/plain');
      if (url.pathname.length > 1 && url.pathname.endsWith('/')) return Response.redirect(url.origin + url.pathname.replace(/\/+$/, '') + url.search, 301);

      await ensureSchema(env);
      const [s, items] = await Promise.all([getSettings(env), publicEntries(env)]);
      const ctx = { s, items, url };
      if (url.pathname === '/') return page(view.homePage(ctx));
      if (url.pathname === '/projects') return page(view.listPage({ ...ctx, type: 'project' }));
      if (url.pathname === '/articles') return page(view.listPage({ ...ctx, type: 'article' }));
      if (url.pathname === '/rss.xml') return page(view.rss(ctx), 200, 'application/rss+xml');
      if (url.pathname === '/sitemap.xml') return page(view.sitemap(ctx), 200, 'application/xml');
      const m = url.pathname.match(/^\/(project|article)s\/([^/]+)$/);
      if (m) {
        let slug = m[2];
        try { slug = decodeURIComponent(slug); } catch { /* keep as typed */ }
        const e = await findEntry(env, m[1], slug.normalize('NFKC'));
        if (e && (e.status === 'published' || await isAdmin(request, env))) return page(view.entryPage({ ...ctx, e }));
      }
      return page(view.missingPage(ctx), 404);
    } catch (e) {
      const isApi = url.pathname.startsWith('/api/');
      if (e instanceof Invalid) return json({ error: e.message }, 400);
      if (/UNIQUE constraint/.test(e?.message)) return json({ error: 'Another entry was just saved with the same title. Save again.' }, 409);
      if (isApi && e instanceof SyntaxError) return json({ error: 'The request was not valid JSON.' }, 400);
      console.error(e);
      return isApi ? json({ error: 'Something failed on the server. Try again.' }, 500) : new Response('This page could not load. Try again in a minute.', { status: 500 });
    }
  },
};
