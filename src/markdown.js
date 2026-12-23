import { Marked } from 'marked';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Only web, mail, phone and same-site addresses; anything else (javascript: and so on) is dropped.
export const safeUrl = (u) => {
  const s = String(u ?? '').trim();
  return /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(s) ? s : '';
};

const marked = new Marked({
  gfm: true,
  renderer: {
    html: ({ text }) => esc(text),
    heading({ tokens, depth }) {
      const d = Math.min(6, Math.max(2, depth));
      return `<h${d} dir="auto">${this.parser.parseInline(tokens)}</h${d}>\n`;
    },
    paragraph({ tokens }) { return `<p dir="auto">${this.parser.parseInline(tokens)}</p>\n`; },
    link({ href, title, tokens }) {
      const inner = this.parser.parseInline(tokens), url = safeUrl(href);
      if (!url) return inner;
      return `<a href="${esc(url)}"${title ? ` title="${esc(title)}"` : ''}${/^http/i.test(url) ? ' rel="noopener"' : ''}>${inner}</a>`;
    },
    image({ href, title, text }) {
      const url = safeUrl(href);
      return url ? `<img src="${esc(url)}" alt="${esc(text)}"${title ? ` title="${esc(title)}"` : ''} loading="lazy">` : esc(text);
    },
  },
});

export const markdown = (s) => marked.parse(String(s ?? ''));
