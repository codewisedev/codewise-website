// Article text is stored as HTML from the visual editor. Older entries and imports may be Markdown; both are supported.
import { markdown, safeUrl } from './markdown.js';

export const isHtml = (s) => /^\s*<(p|h[1-6]|ul|ol|blockquote|pre|table|figure|aside|hr|iframe|img|div)\b/i.test(s ?? '');
export const rich = (s) => (isHtml(s) ? s : markdown(s));
export const plain = (s) => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim();

const VIDEO = /^https:\/\/(www\.youtube-nocookie\.com\/embed\/[\w-]{6,20}|player\.vimeo\.com\/video\/\d{5,15}|www\.aparat\.com\/video\/video\/embed\/videohash\/\w{4,12}\/vt\/frame)$/;
const oneOf = (...v) => (x) => (v.includes(x) ? x : null);
const number = (x) => (/^\d{1,3}$/.test(x) ? x : null);
const url = (x) => safeUrl(x) || null;
const text = (x) => x;
const DIR = { dir: oneOf('rtl', 'ltr', 'auto'), 'data-dir': oneOf('rtl', 'ltr') };
const BLOCK = { ...DIR, 'data-align': oneOf('center', 'end', 'justify') };
const CELL = { ...DIR, colspan: number, rowspan: number };
const ALLOW = {
  p: BLOCK, h2: BLOCK, h3: BLOCK, h4: BLOCK, br: {}, hr: {}, strong: {}, b: {}, em: {}, i: {}, u: {}, s: {}, del: {}, sub: {}, sup: {}, mark: {},
  a: { href: url, title: text }, blockquote: DIR, pre: {}, code: { class: (x) => (/^language-[\w-]+$/.test(x) ? x : null) },
  span: { 'data-color': oneOf('main', 'second', 'grey'), class: (x) => (/^hljs-[\w-]+( [a-z]+_)*$/.test(x) ? x : null) },
  ul: { ...DIR, 'data-type': oneOf('taskList') }, ol: { ...DIR, start: number }, li: { ...DIR, 'data-type': oneOf('taskItem'), 'data-checked': oneOf('true', 'false') }, div: DIR,
  table: DIR, thead: {}, tbody: {}, tr: {}, th: CELL, td: CELL,
  figure: { 'data-size': oneOf('small', 'medium', 'wide') }, figcaption: DIR, img: { src: url, alt: text, title: text },
  aside: { ...DIR, 'data-callout': oneOf('note', 'tip', 'warning') }, iframe: { src: (x) => (VIDEO.test(x) ? x : null) },
};

// Keeps only the tags and attributes listed above. Anything else is removed together with its contents.
const cleaner = {
  element(el) {
    if (el.tagName === 'h1') el.tagName = 'h2';
    const rules = Object.hasOwn(ALLOW, el.tagName) ? ALLOW[el.tagName] : null;
    if (!rules) return void el.remove();
    for (const [name, value] of [...el.attributes]) {
      const ok = Object.hasOwn(rules, name) ? rules[name](value) : null;
      if (ok == null) el.removeAttribute(name); else if (ok !== value) el.setAttribute(name, ok);
    }
    if (el.tagName === 'img') { if (!el.getAttribute('src')) return void el.remove(); el.setAttribute('loading', 'lazy'); }
    if (el.tagName === 'a' && /^http/i.test(el.getAttribute('href') ?? '')) el.setAttribute('rel', 'noopener');
    if (el.tagName === 'iframe') {
      if (!el.getAttribute('src')) return void el.remove();
      for (const [k, v] of [['title', 'Video'], ['loading', 'lazy'], ['allowfullscreen', ''], ['allow', 'fullscreen; picture-in-picture; encrypted-media'], ['referrerpolicy', 'strict-origin-when-cross-origin']]) el.setAttribute(k, v);
    }
  },
};
export async function cleanBody(s) {
  if (!isHtml(s)) return s;
  return new HTMLRewriter().on('*', cleaner).onDocument({ comments: (c) => { c.remove(); } }).transform(new Response(s)).text();
}
