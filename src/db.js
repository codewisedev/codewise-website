import { cleanBody } from './rich.js';

export const TYPES = ['article', 'project', 'licence', 'experience', 'section'];

export const DEFAULT_SETTINGS = {
  name: 'Code Wise', headline: 'Software engineer building scalable systems in Go and Node.js', about: '', photo: '', location: '',
  email: '', linkedin: 'https://www.linkedin.com/in/mohamadreyhani/', github: '', website: '',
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
const ORDER = 'ORDER BY sort DESC, date DESC, id DESC';

export async function getSettings(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(results.map((r) => [r.key, r.value])) };
}

export async function settingStatements(env, input) {
  if (typeof input?.about === 'string') input = { ...input, about: await cleanBody(input.about) };
  return Object.keys(DEFAULT_SETTINGS).filter((k) => typeof input?.[k] === 'string').map((k) =>
    env.DB.prepare('INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2').bind(k, input[k].trim()));
}

// Lists skip article and project bodies; those are only needed on their own page.
export async function publicEntries(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, type, slug, title, summary, cover, tags, data, date, updated,
       CASE WHEN type IN ('experience', 'section') THEN body ELSE '' END AS body
     FROM entries WHERE status = 'published' ${ORDER}`).all();
  const out = Object.fromEntries(TYPES.map((t) => [t, []]));
  for (const r of results) out[r.type]?.push(parse(r));
  return out;
}

export const allEntries = async (env) =>
  (await env.DB.prepare(`SELECT * FROM entries ${ORDER}`).all()).results.map(parse);

export const findEntry = async (env, type, slug) =>
  parse(await env.DB.prepare('SELECT * FROM entries WHERE type = ? AND slug = ?').bind(type, slug).first());

// Keeps letters from any script, so Persian or Arabic titles get readable addresses too.
export const slugify = (s) =>
  String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80);

const text = (v, max) => String(v ?? '').trim().slice(0, max);

export async function cleanEntry(input) {
  if (!TYPES.includes(input?.type)) throw new Invalid('Unknown content type.');
  const title = text(input.title, 200);
  if (!title) throw new Invalid('Add a title first.');
  if (String(input.body ?? '').length > 800000) throw new Invalid('This text is too long to save. Split it into two entries.');
  const data = {};
  for (const [k, v] of Object.entries(input.data ?? {}).slice(0, 20)) data[k.slice(0, 40)] = text(v, 500);
  return {
    type: input.type, title, slug: slugify(input.slug || title) || crypto.randomUUID().slice(0, 8),
    summary: text(input.summary, 600), body: await cleanBody(String(input.body ?? '').trim()), cover: text(input.cover, 500),
    tags: text(input.tags, 300), data: JSON.stringify(data),
    status: input.status === 'published' ? 'published' : 'draft',
    sort: Math.trunc(Number(input.sort)) || 0,
    date: /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : new Date().toISOString().slice(0, 10),
  };
}

export class Invalid extends Error {}

const COLS = ['type', 'slug', 'title', 'summary', 'body', 'cover', 'tags', 'data', 'status', 'sort', 'date', 'updated'];
const values = (e) => [...COLS.slice(0, -1).map((c) => e[c]), new Date().toISOString()];

export const insertEntry = async (env, e) =>
  parse(await env.DB.prepare(`INSERT INTO entries (${COLS}) VALUES (${COLS.map(() => '?')}) RETURNING *`).bind(...values(e)).first());

export const updateEntry = async (env, id, e) =>
  parse(await env.DB.prepare(`UPDATE entries SET ${COLS.map((c) => `${c} = ?`)} WHERE id = ? RETURNING *`).bind(...values(e), id).first());

export const upsertStatement = (env, e) =>
  env.DB.prepare(`INSERT INTO entries (${COLS}) VALUES (${COLS.map(() => '?')})
    ON CONFLICT(type, slug) DO UPDATE SET ${COLS.slice(2).map((c) => `${c} = excluded.${c}`)}`).bind(...values(e));
