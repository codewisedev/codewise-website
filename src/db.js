import { cleanBody } from './rich.js';
import { cleanContact, Invalid } from './contact.js';

export { Invalid };

export const TYPES = ['article', 'project', 'licence', 'experience', 'section'];

export const DEFAULT_SETTINGS = {
  name: 'Code Wise', headline: 'Software engineer building scalable systems in Go and Node.js', about: '', photo: '', location: '',
  email: '', phone: '', linkedin: 'https://www.linkedin.com/in/mohamadreyhani/', telegram: '', youtube: '', x: '', instagram: '', discord: '', medium: '', whatsapp: '', github: '', website: '',
  skills: '', languages: '', description: '', lang: 'en',
  product_title: 'Meet Wise, my coding assistant',
  product_text: 'Hand off the work. Keep the final say. Wise puts Claude Code or Codex on your tasks, in a safe copy of your code, and nothing ships until you approve. Free, open source, no tracking.',
  product_url: 'https://github.com/codewisedev/wise', product_button: 'Get Wise on GitHub',
  product_tasks: 'Fix the login redirect\nAdd pagination to the orders API\nWrite tests for the payment flow\nSpeed up the search query\nDocument the backup steps\nRetry failed webhooks\nCache the product catalog\nClean up old migrations\nAdd dark mode to settings',
};

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, slug TEXT NOT NULL,
    title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
    cover TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'draft', sort INTEGER NOT NULL DEFAULT 0,
    date TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL, UNIQUE(type, slug))`,
  `CREATE INDEX IF NOT EXISTS entries_list ON entries (type, status, sort, date)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS logins (ip TEXT PRIMARY KEY, tries INTEGER NOT NULL, reset INTEGER NOT NULL)`,
];

let ready;
// Tables are created on the first request, so there is no migration step to run.
export function ensureSchema(env) {
  ready ??= env.DB.batch(SCHEMA.map((q) => env.DB.prepare(q))).catch((e) => { ready = undefined; throw e; });
  return ready;
}

const parse = (row) => row && { ...row, data: JSON.parse(row.data || '{}') };
// Articles: pinned ones first, then the latest. Everything else: the order set by dragging in the panel.
const ORDER = "ORDER BY CASE type WHEN 'article' THEN sort > 0 ELSE sort END DESC, date DESC, id DESC";

export async function getSettings(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(results.map((r) => [r.key, r.value])) };
}

export async function settingStatements(env, input) {
  input = cleanContact(input);
  if (typeof input?.about === 'string') input = { ...input, about: await cleanBody(input.about) };
  return Object.keys(DEFAULT_SETTINGS).filter((k) => typeof input?.[k] === 'string').map((k) =>
    env.DB.prepare('INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2').bind(k, input[k].trim()));
}

// Lists skip article and project bodies; those are only needed on their own page.
export async function publicEntries(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, type, slug, title, summary, cover, tags, data, sort, date, updated,
       CASE WHEN type IN ('experience', 'section') THEN body ELSE '' END AS body
     FROM entries WHERE status = 'published' ${ORDER}`).all();
  const out = Object.fromEntries(TYPES.map((t) => [t, []]));
  for (const r of results) out[r.type]?.push(parse(r));
  return out;
}

export const allEntries = async (env) =>
  (await env.DB.prepare(`SELECT * FROM entries ${ORDER}`).all()).results.map(parse).map((e) => {
    if (e.type === 'experience') for (const k of ['start', 'end']) if (e.data[k]) e.data[k] = isoDate(e.data[k]);
    return e;
  });

export const findEntry = async (env, type, slug) =>
  parse(await env.DB.prepare('SELECT * FROM entries WHERE type = ? AND slug = ?').bind(type, slug).first());

// Keeps letters from any script, so Persian or Arabic titles get readable addresses too.
export const slugify = (s) =>
  String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80);

const text = (v, max) => String(v ?? '').trim().slice(0, max);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// Dates used to be typed by hand, such as "Jul 2025". Those become the first day of that month; other text is kept.
export const isoDate = (v) => {
  const s = String(v ?? '').trim(), m = s.match(/^([a-z]{3})[a-z]*\.? (\d{4})$/i), i = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
  if (i >= 0) return `${m[2]}-${String(i + 1).padStart(2, '0')}-01`;
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s) ? `${s}-01` : s;
};
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// A comma separated list without empty or repeated items.
const names = (v) => {
  const seen = new Set();
  return text(v, 600).split(',').map((x) => x.trim()).filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).join(', ');
};

export async function cleanEntry(input) {
  if (!TYPES.includes(input?.type)) throw new Invalid('Unknown content type.');
  const title = text(input.title, 200);
  if (!title) throw new Invalid('Add a title first.');
  if (String(input.body ?? '').length > 800000) throw new Invalid('This text is too long to save. Split it into two entries.');
  const data = {};
  for (const [k, v] of Object.entries(input.data ?? {}).slice(0, 20)) data[k.slice(0, 40)] = text(v, 500);
  if (input.type === 'project') { delete data.year; delete data.client; }
  if (input.type === 'experience') {
    for (const k of ['start', 'end']) if (data[k]) data[k] = isoDate(data[k]);
    if (ISO.test(data.start) && ISO.test(data.end) && data.end < data.start) throw new Invalid('The end date is before the start date.');
  }
  return {
    type: input.type, title, slug: slugify(input.slug || title) || crypto.randomUUID().slice(0, 8),
    summary: text(input.summary, 600), body: await cleanBody(String(input.body ?? '').trim()), cover: text(input.cover, 500),
    tags: names(input.tags), data: JSON.stringify(data),
    status: input.status === 'published' ? 'published' : 'draft',
    sort: input.type === 'article' ? Number(Number(input.sort) > 0) : Math.trunc(Number(input.sort)) || 0,
    date: ISO.test(input.date) ? input.date : new Date().toISOString().slice(0, 10),
  };
}

const COLS = ['type', 'slug', 'title', 'summary', 'body', 'cover', 'tags', 'data', 'status', 'sort', 'date', 'updated'];
const values = (e) => [...COLS.slice(0, -1).map((c) => e[c]), new Date().toISOString()];

// Ids the home page already uses, so an extra section cannot take them over.
const TAKEN = ['about', 'projects', 'articles', 'experience', 'licences', 'contact', 'main', 'links', 'robot', 'newtab'];
// The address comes from the title. If another entry has it, a number is added.
async function freeSlug(env, e, id = 0) {
  const base = slugify(e.title).slice(0, 72).replace(/-+$/, '') || crypto.randomUUID().slice(0, 8);
  const { results } = await env.DB.prepare('SELECT slug FROM entries WHERE type = ? AND id <> ?').bind(e.type, id).all();
  const used = new Set([...results.map((r) => r.slug), ...(e.type === 'section' ? TAKEN : [])]);
  let slug = base;
  for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

export async function insertEntry(env, e) {
  e.slug = await freeSlug(env, e);
  // New entries start at the top of their list.
  if (e.type !== 'article') e.sort = (await env.DB.prepare('SELECT COALESCE(MAX(sort), 0) + 1 AS top FROM entries WHERE type = ?').bind(e.type).first()).top;
  return parse(await env.DB.prepare(`INSERT INTO entries (${COLS}) VALUES (${COLS.map(() => '?')}) RETURNING *`).bind(...values(e)).first());
}

export async function updateEntry(env, id, e) {
  const old = await env.DB.prepare('SELECT type, slug, status, sort FROM entries WHERE id = ?').bind(id).first();
  if (!old || old.type !== e.type) return null;
  // A draft's address follows its title. Once published it stays, so links people already have keep working.
  e.slug = old.status === 'published' ? old.slug : await freeSlug(env, e, id);
  if (e.type !== 'article') e.sort = old.sort;
  return parse(await env.DB.prepare(`UPDATE entries SET ${COLS.map((c) => `${c} = ?`)} WHERE id = ? RETURNING *`).bind(...values(e), id).first());
}

// Saves the order of one list; the first id comes first.
export async function saveOrder(env, type, ids) {
  if (!TYPES.includes(type) || type === 'article') throw new Invalid('This list cannot be reordered.');
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || !ids.every(Number.isInteger)) throw new Invalid('The new order was not understood. Reload the page and try again.');
  // One statement, so the list is never left half sorted.
  await env.DB.prepare('UPDATE entries SET sort = ?1 - (SELECT key FROM json_each(?2) WHERE value = entries.id) WHERE type = ?3 AND id IN (SELECT value FROM json_each(?2))')
    .bind(ids.length, JSON.stringify(ids), type).run();
}

export const pinArticle = async (env, id, on) =>
  parse(await env.DB.prepare("UPDATE entries SET sort = ? WHERE id = ? AND type = 'article' RETURNING *").bind(on ? 1 : 0, id).first());

export const upsertStatement = (env, e) =>
  env.DB.prepare(`INSERT INTO entries (${COLS}) VALUES (${COLS.map(() => '?')})
    ON CONFLICT(type, slug) DO UPDATE SET ${COLS.slice(2).map((c) => `${c} = excluded.${c}`)}`).bind(...values(e));
