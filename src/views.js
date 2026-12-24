import { esc, safeUrl } from './markdown.js';
import { rich, plain } from './rich.js';
import { isoDate } from './db.js';
import { SOCIAL, telUrl } from './contact.js';
import { ICONS } from './icons.js';

const list = (s) => String(s ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const has = (s) => String(s ?? '').trim() !== '';
const day = (d, lang) => {
  const t = new Date(d + 'T00:00:00Z');
  return isNaN(t) ? '' : new Intl.DateTimeFormat(lang === 'fa' ? 'fa-IR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(t);
};
const month = (d, lang) => {
  const iso = isoDate(d), t = new Date(iso.length === 10 ? iso + 'T00:00:00Z' : NaN);
  return isNaN(t) ? String(d) : new Intl.DateTimeFormat(lang === 'fa' ? 'fa-IR' : 'en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(t);
};
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
// Every link that leads to another page opens in a new tab. Links within the page being read scroll, and mail links open the mail app.
const newTabs = (html, home) => html.replace(/<a\b[^>]*>/g, (tag) => {
  const href = tag.match(/ href="([^"]*)"/)?.[1] ?? '';
  if (!href || /^(#|mailto:|tel:)/i.test(href) || (home && /^\/(#|$)/.test(href))) return tag;
  return `${tag.replace(/ (target|rel)="[^"]*"/g, '').slice(0, -1)} target="_blank" rel="noopener" aria-describedby="newtab">`;
});
const link = (href, label, cls = '') => safeUrl(href) ? `<a${cls ? ` class="${cls}"` : ''} href="${esc(safeUrl(href))}">${esc(label)}</a>` : '';

function layout({ s, items, url, title, description, image, body, home, extra = '', noindex }) {
  const site = s.name || 'Personal site';
  const full = home ? (s.headline ? `${site}: ${s.headline}` : site) : `${title} | ${site}`;
  const canonical = url.origin + url.pathname;
  const nav = [
    (has(s.about) || has(s.skills)) && ['/#about', 'About'], items.project.length && ['/#projects', 'Projects', '/projects'],
    items.article.length && ['/#articles', 'Articles', '/articles'], items.experience.length && ['/#experience', 'Experience'],
    items.licence.length && ['/#licences', 'Licences'], ['/#contact', 'Contact'],
  ].filter(Boolean);
  const img = image && safeUrl(image) ? new URL(image, url.origin).href : '';
  return newTabs(`<!doctype html>
<html lang="${esc(s.lang)}"${s.lang === 'fa' ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description || s.description || s.headline || site)}">
<meta name="theme-color" content="#06171a">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canonical)}">`}
<meta property="og:title" content="${esc(home ? full : title)}"><meta property="og:type" content="${home ? 'website' : 'article'}">
<meta property="og:description" content="${esc(description || s.description || s.headline)}">
${img ? `<meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="alternate" type="application/rss+xml" title="${esc(site)}" href="/rss.xml">
<link rel="icon" href="/assets/icon.svg?v=3" type="image/svg+xml">
<link rel="preload" href="/assets/pixel.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/colours.css">
<link rel="stylesheet" href="/assets/site.css?v=9">
<link rel="stylesheet" href="/assets/prose.css">
<script src="/assets/site.js?v=3" defer></script>
${extra}
</head>
<body class="${home ? 'home' : 'inner'}">
<a class="skip" href="#main">Skip to content</a>
<header class="nav">
  <a class="brand" href="/" dir="auto">${esc(site)}</a>
  <button class="menu" aria-expanded="false" aria-controls="links">Menu</button>
  <nav id="links">${nav.map(([h, l, page]) => `<a href="${h}"${page && url.pathname.startsWith(page) ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
</header>
${body}
<button type="button" class="up" aria-label="Back to top" title="Back to top"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 14V3M3 8l5-5 5 5"/></svg></button>
<span id="newtab" hidden>Opens in a new tab</span>
</body>
</html>`, home);
}

const cover = (e, eager) => safeUrl(e.cover)
  ? `<img src="${esc(safeUrl(e.cover))}" alt="" ${eager ? '' : 'loading="lazy"'}>`
  : `<span class="noimg" aria-hidden="true">${esc([...e.title][0])}</span>`;

const projectCard = (p) => `<li><a class="project" href="/projects/${encodeURIComponent(p.slug)}">
  <span class="shot">${cover(p)}</span>
  <span class="ptext" dir="auto"><strong>${esc(p.title)}</strong>${has(p.summary) ? `<span>${esc(p.summary)}</span>` : ''}</span></a></li>`;

const articleRow = (a, s) => `<li><a class="row" href="/articles/${encodeURIComponent(a.slug)}">
  <span class="date"><time datetime="${esc(a.date)}">${esc(day(a.date, s.lang))}</time>${a.sort > 0 ? '<span class="pin">Pinned</span>' : ''}</span>
  <span class="atext" dir="auto"><strong>${esc(a.title)}</strong>${has(a.summary) ? `<span>${esc(a.summary)}</span>` : ''}</span></a></li>`;

const social = (s) => Object.entries(SOCIAL).filter(([k]) => safeUrl(s[k])).map(([k, { label }]) =>
  `<a class="icon" href="${esc(safeUrl(s[k]))}" aria-label="${label}" title="${label}"><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${ICONS[k]}</svg></a>`).join('');
// On the home page the profiles are right above the footer, in Contact.
const footer = (s, home) => `<footer class="foot"><span dir="auto">${esc(s.name)}</span><span>${home ? '' : social(s)}<a href="/rss.xml">RSS</a></span></footer>`;

// The animated task cards around the robot. They illustrate the product, so screen readers skip them.
const stage = (tasks) => `<div class="stage" aria-hidden="true" data-tasks="${esc(JSON.stringify(tasks))}">${Array.from({ length: 6 }, () => `<div class="fly"><div class="arc"><div class="task">
  <p class="name" dir="auto"></p><p class="state"><i></i><span></span></p>
  <div class="work"><b></b><b></b><b></b></div><div class="check"><span class="plus"></span><span class="minus"></span><button type="button" tabindex="-1">Approve</button></div></div></div></div>`).join('')}</div>
  <button type="button" class="pause">Pause animation</button>`;

export function homePage({ s, items, url }) {
  const words = s.name.trim().split(/\s+/), first = words[0] ?? '', rest = words.slice(1).join(' ');
  const n = Math.max([...first].length, [...rest].length, 4);
  const { project, article, experience, licence, section } = items;
  const more = (n, max, href, label) => n > max ? `<p class="more"><a class="btn" href="${href}">${label}</a></p>` : '';
  const panels = [
    project.length && `<section id="projects"><h2>Projects</h2><ul class="projects">${project.slice(0, 6).map(projectCard).join('')}</ul>${more(project.length, 6, '/projects', `See all ${project.length} projects`)}</section>`,
    article.length && `<section id="articles"><h2>Articles</h2><ul class="rows">${article.slice(0, 5).map((a) => articleRow(a, s)).join('')}</ul>${more(article.length, 5, '/articles', `Read all ${article.length} articles`)}</section>`,
    experience.length && `<section id="experience"><h2>Experience</h2><ol class="jobs">${experience.map((e) => `<li>
      <p class="when">${esc([e.data.start && month(e.data.start, s.lang), e.data.end ? month(e.data.end, s.lang) : e.data.start ? 'Present' : ''].filter(Boolean).join(' to '))}</p>
      <div dir="auto"><div class="post">${safeUrl(e.cover) ? `<img class="logo" src="${esc(safeUrl(e.cover))}" alt="" loading="lazy">` : ''}<div><h3>${esc(e.title)}</h3><p class="org">${esc([e.data.org, e.data.location].filter(Boolean).join(', '))}</p></div></div>${has(e.body) ? `<div class="prose">${rich(e.body)}</div>` : ''}</div></li>`).join('')}</ol></section>`,
    licence.length && `<section id="licences"><h2>Licences and certifications</h2><ul class="licences">${licence.map((l) => `<li dir="auto">
      ${safeUrl(l.cover) ? `<a class="scan" href="${esc(safeUrl(l.cover))}"><img src="${esc(safeUrl(l.cover))}" alt="${esc(`Certificate: ${l.title}`)}" loading="lazy"></a>` : ''}<h3>${esc(l.title)}</h3><p>${esc(l.data.issuer)}</p>
      <p class="dim">${esc([l.data.issued && `Issued ${l.data.issued}`, l.data.expires && `expires ${l.data.expires}`].filter(Boolean).join(', '))}</p>
      ${has(l.data.credential) ? `<p class="dim">Credential ${esc(l.data.credential)}</p>` : ''}
      ${link(l.data.url, 'View credential')}</li>`).join('')}</ul></section>`,
    ...section.map((x) => `<section id="${esc(x.slug)}"><h2 dir="auto">${esc(x.title)}</h2><div class="prose">${rich(x.body)}</div></section>`),
  ].filter(Boolean);
  const promo = has(s.product_title), tasks = promo ? String(s.product_tasks).split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 12) : [];
  const facts = [['Based in', s.location], ['Skills', list(s.skills).join(', ')]].filter(([, v]) => has(v));

  const reach = [
    has(s.phone) && ['Phone', `<a href="${esc(telUrl(s.phone))}" dir="ltr">${esc(s.phone)}</a>`],
    has(s.email) && ['Email', `<a href="mailto:${esc(s.email)}" dir="ltr">${esc(s.email)}</a>`],
    has(s.languages) && ['Languages', `<span dir="auto">${esc(list(s.languages).join(', '))}</span>`],
  ].filter(Boolean), profiles = social(s);

  const body = `<canvas id="robot" aria-hidden="true"></canvas>
<main id="main">
<section class="hero${promo ? ' promo' : ''}" style="--n:${n}">
  <h1 aria-label="${esc(s.name)}"><span class="l" aria-hidden="true">${esc(first)}</span><span class="r" aria-hidden="true">${esc(rest)}</span></h1>
  ${tasks.length ? stage(tasks) : ''}
  <div class="intro"><div class="who"><p class="line" dir="auto">${esc(s.headline)}</p>
  <p class="acts">${project.length ? `<a class="btn${promo ? '' : ' solid'}" href="#projects">See projects</a>` : ''}${article.length ? '<a class="btn" href="#articles">Read articles</a>' : ''}</p></div>
  ${promo ? `<div class="pitch" dir="auto"><h2>${esc(s.product_title)}</h2><p>${esc(s.product_text)}</p>
  <p class="acts">${link(s.product_url, s.product_button || 'Learn more', 'btn solid get')}</p></div>` : ''}</div>
</section>
${has(s.about) || facts.length ? `<section class="about" id="about"><div><h2>About</h2>${has(s.about) ? `<div class="prose big">${rich(s.about)}</div>` : ''}
  ${facts.length ? `<dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd dir="auto">${esc(v)}</dd></div>`).join('')}</dl>` : ''}</div></section>` : ''}
${panels.length ? `<div class="sheet">${panels.join('')}</div>` : ''}
<section class="contact" id="contact"><div><h2>Contact</h2>
  ${reach.length ? `<dl>${reach.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
  ${profiles ? `<p class="acts">${profiles}</p>` : ''}</div></section>
</main>${footer(s, true)}`;
  return layout({ s, items, url, home: true, image: s.photo, body, extra: ld({ '@context': 'https://schema.org', '@type': 'Organization', name: s.name, description: s.headline || undefined, url: url.origin, email: s.email || undefined, telephone: s.phone || undefined, sameAs: Object.keys(SOCIAL).map((k) => s[k]).filter(has) }) });
}

export function listPage({ s, items, url, type }) {
  const p = type === 'project', title = p ? 'Projects' : 'Articles', all = items[type];
  const tags = [...new Set(all.flatMap((a) => list(a.tags)))], key = p ? 'skill' : 'tag', tag = url.searchParams.get(key) ?? '';
  const shown = tag ? all.filter((a) => list(a.tags).includes(tag)) : all;
  const path = p ? '/projects' : '/articles';
  const body = `<main id="main" class="page"><h1>${title}</h1>
  ${tags.length > 1 ? `<nav class="tags" aria-label="Filter by ${key}"><a href="${path}"${tag ? '' : ' aria-current="true"'}>All</a>${tags.map((t) => `<a href="${path}?${key}=${encodeURIComponent(t)}"${t === tag ? ' aria-current="true"' : ''} dir="auto">${esc(t)}</a>`).join('')}</nav>` : ''}
  ${shown.length ? `<ul class="${p ? 'projects' : 'rows'}">${shown.map((e) => p ? projectCard(e) : articleRow(e, s)).join('')}</ul>` : `<p>Nothing here yet. <a href="${tag ? path : '/'}">${tag ? 'Show everything' : 'Go to the home page'}</a>.</p>`}
  </main>${footer(s)}`;
  return layout({ s, items, url, title, body });
}

export function entryPage({ s, items, url, e }) {
  const p = e.type === 'project', d = e.data, draft = e.status !== 'published';
  const siblings = items[e.type], next = siblings[siblings.findIndex((x) => x.id === e.id) + 1];
  const facts = p ? [['Role', d.role]].filter(([, v]) => has(v)) : [];
  const minutes = Math.max(1, Math.round(plain(rich(e.body)).split(' ').length / 220));
  const body = `<main id="main" class="page entry">
  ${draft ? '<p class="draft">Draft preview. Only you can see this page.</p>' : ''}
  <article><header dir="auto"><h1>${esc(e.title)}</h1>${has(e.summary) ? `<p class="lede">${esc(e.summary)}</p>` : ''}
  ${p ? '' : `<p class="dim"><time datetime="${esc(e.date)}">${esc(day(e.date, s.lang))}</time>, ${minutes} minute read</p>`}
  ${facts.length ? `<dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd dir="auto">${esc(v)}</dd></div>`).join('')}</dl>` : ''}
  ${p ? link(d.url, 'Visit the project', 'btn solid') : ''}</header>
  ${safeUrl(e.cover) ? `<div class="cover">${cover(e, true)}</div>` : ''}
  <div class="prose">${rich(e.body)}</div>
  ${has(e.tags) ? `${p ? '<h2 class="skills">Skills</h2>' : ''}<p class="tags">${list(e.tags).map((t) => `<a href="/${e.type}s?${p ? 'skill' : 'tag'}=${encodeURIComponent(t)}" dir="auto">${esc(t)}</a>`).join('')}</p>` : ''}</article>
  <nav class="next"><a href="/#${e.type}s">Back to ${e.type}s</a>${!draft && next ? `<a href="/${e.type}s/${encodeURIComponent(next.slug)}" dir="auto">Next: ${esc(next.title)}</a>` : ''}</nav>
  </main>${footer(s)}`;
  return layout({ s, items, url, title: e.title, description: e.summary, image: e.cover, body, noindex: draft,
    extra: p ? '' : ld({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: e.title, datePublished: e.date, dateModified: e.updated, author: { '@type': 'Organization', name: s.name } }) });
}

export const missingPage = ({ s, items, url }) => layout({ s, items, url, title: 'Page not found', noindex: true,
  body: `<main id="main" class="page"><h1>Page not found</h1><p class="lede">The address may have changed. <a href="/">Go to the home page</a>.</p></main>${footer(s)}` });

export const rss = ({ s, items, url }) => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${esc(s.name)}</title><link>${url.origin}</link><description>${esc(s.description || s.headline || s.name)}</description>
${items.article.slice(0, 30).map((a) => { const l = `${url.origin}/articles/${encodeURIComponent(a.slug)}`; return `<item><title>${esc(a.title)}</title><link>${l}</link><guid>${l}</guid><pubDate>${new Date(a.date).toUTCString()}</pubDate><description>${esc(a.summary)}</description></item>`; }).join('\n')}
</channel></rss>`;

export const sitemap = ({ items, url }) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['/', '/projects', '/articles'].map((p) => `<url><loc>${url.origin}${p}</loc></url>`).join('')}
${[...items.project, ...items.article].map((e) => `<url><loc>${url.origin}/${e.type}s/${encodeURIComponent(e.slug)}</loc><lastmod>${e.updated.slice(0, 10)}</lastmod></url>`).join('\n')}
</urlset>`;
