const app = document.getElementById('app'), toastBox = document.getElementById('toast');
const TYPES = {
  article: { many: 'Articles', one: 'article', empty: 'No articles yet. Write the first one; it stays a draft until you publish it.' },
  project: { many: 'Projects', one: 'project', empty: 'No projects yet. Add one with a cover image and a short summary.' },
  experience: { many: 'Experience', one: 'position', empty: 'No positions yet. Add your jobs and education here.' },
  licence: { many: 'Licences', one: 'licence', empty: 'No licences yet. Add licences and certifications with a link to the credential.' },
  section: { many: 'Other sections', one: 'section', empty: 'No extra sections yet. Use these for anything else on the home page, such as talks, awards or services.' },
};
const EXTRA = {
  project: [['role', 'Your role'], ['client', 'Client'], ['year', 'Year'], ['url', 'Project link', 'https://']],
  experience: [['org', 'Company or school'], ['location', 'Location'], ['start', 'Start', '2021'], ['end', 'End', 'Leave empty if current']],
  licence: [['issuer', 'Issued by'], ['credential', 'Credential ID'], ['issued', 'Issued', 'May 2024'], ['expires', 'Expires'], ['url', 'Credential link', 'https://']],
};
let state, dirty = false, tab = 'article';

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter((x) => x != null && x !== false)); return n;
}
let timer;
function toast(msg, bad) { toastBox.textContent = msg; toastBox.className = bad ? 'bad' : ''; clearTimeout(timer); timer = setTimeout(() => (toastBox.textContent = ''), bad ? 7000 : 3000); }

async function call(path, method = 'GET', body, type) {
  let r;
  try { r = await fetch('/api/' + path, { method, headers: body === undefined ? {} : { 'Content-Type': type ?? 'application/json' }, body: body === undefined ? undefined : type ? body : JSON.stringify(body) }); }
  catch { throw new Error('No connection. Your text is still here; try again.'); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 401 && path !== 'login' ? 'Your session ended. Sign in again in another tab, then save here.' : out.error || 'That did not work. Try again.');
  return out;
}
async function run(button, fn) { button.disabled = true; try { await fn(); } catch (e) { toast(e.message, true); } finally { button.disabled = false; } }
const leave = () => !dirty || confirm('Leave without saving your changes?');
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

const field = (label, input, hint) => el('label', {}, el('span', {}, label), input, hint && el('small', {}, hint));
const mark = () => (dirty = true);
const input = (value, props = {}) => el('input', { value: value ?? '', oninput: mark, dir: 'auto', ...props });

// Photos are shrunk in the browser before upload, so pages stay fast.
async function upload(file) {
  let blob = file;
  if (/^image\/(jpeg|png|webp|avif)$/.test(file.type)) {
    const bmp = await createImageBitmap(file).catch(() => null);
    if (bmp) {
      const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)), c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const small = await new Promise((r) => c.toBlob(r, 'image/webp', .85));
      if (small && small.type === 'image/webp' && (small.size < file.size || k < 1)) blob = small;
    }
  }
  const row = await call('media?name=' + encodeURIComponent(file.name), 'POST', blob, blob.type);
  state.media.unshift(row); return '/media/' + row.id;
}
function pick(done, accept = 'image/*') {
  const f = el('input', { type: 'file', accept, onchange: async () => { if (!f.files[0]) return; toast('Uploading'); try { const u = await upload(f.files[0]); toast('Uploaded'); done(u, f.files[0].name); } catch (e) { toast(e.message, true); } } });
  f.click();
}
function imageField(label, value, hint) {
  const box = input(value, { placeholder: 'Upload, or paste an image link', dir: 'ltr' }), img = el('img', { className: 'thumb', alt: '' });
  const show = () => { img.hidden = !box.value; if (box.value) img.src = box.value; }; box.addEventListener('input', show); show();
  return { box, node: el('div', { className: 'col' }, field(label, box, hint), img, el('div', { className: 'rowb' }, el('button', { type: 'button', onclick: () => pick((u) => { box.value = u; mark(); show(); }) }, 'Upload image'))) };
}
const isHtml = (t) => /^\s*<(p|h[1-6]|ul|ol|blockquote|pre|table|figure|aside|hr|iframe|img|div)\b/i.test(t);
const toHtml = async (md) => (await call('preview', 'POST', { body: md })).html;
let editors = [];
const store = { get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch { /* storage is full or off */ } } };

// The visual editor loads when first needed. Unsaved text is also kept in this browser, so a crash or an expired session loses nothing.
function editor(value, { tall = true, label = 'Text', key, onSave } = {}) {
  let rt, current = value ?? '', timer, gone = false; const id = 'draft:' + key;
  const holder = el('div', { className: 'rt-wait' }, 'Loading the text editor'), node = el('div', { className: 'col' }, holder);
  const field = {
    node, value: () => (rt ? rt.value() : current),
    saved: () => { clearTimeout(timer); store.set(id, null); },
    destroy: () => { gone = true; clearTimeout(timer); rt?.destroy(); },
  };
  editors.push(field);
  (async () => {
    try {
      const [{ createEditor }, html] = await Promise.all([import('/admin/editor.js'), current && !isHtml(current) ? toHtml(current) : current]);
      if (gone) return;
      rt = createEditor({ html, tall, label, upload, toast, toHtml, onSave, pick: (done) => pick(done), onChange: () => { mark(); clearTimeout(timer); timer = setTimeout(() => store.set(id, { html: rt.value(), at: Date.now() }), 800); } });
      holder.replaceWith(rt.node);
      const old = store.get(id);
      if (old && old.html !== rt.value()) {
        const note = el('div', { className: 'notice' }, el('span', {}, `You have unsaved text from ${new Date(old.at).toLocaleString()}.`),
          el('button', { type: 'button', onclick: () => { rt.set(old.html); note.remove(); } }, 'Restore it'), el('button', { type: 'button', onclick: () => { store.set(id, null); note.remove(); } }, 'Discard it'));
        node.prepend(note);
      }
    } catch (e) { console.error(e); holder.replaceChildren('The text editor did not load. ', el('button', { type: 'button', onclick: () => location.reload() }, 'Reload the page')); }
  })();
  return field;
}

function frame(content) {
  for (const x of editors) if (!content.flat(9).some((n) => n?.contains?.(x.node))) x.destroy();
  editors = editors.filter((x) => content.flat(9).some((n) => n?.contains?.(x.node)));
  const go = (id, label, count) => el('button', { type: 'button', 'aria-current': tab === id ? 'page' : null, onclick: () => { if (leave()) { dirty = false; tab = id; draw(); } } }, label, count == null ? '' : el('small', {}, String(count)));
  app.replaceChildren(el('div', { className: 'shell' }, el('nav', { className: 'side', 'aria-label': 'Editor' },
    go('profile', 'Profile and about'), Object.entries(TYPES).map(([k, t]) => go(k, t.many, state.entries.filter((e) => e.type === k).length)), go('media', 'Files', state.media.length), go('backup', 'Import and export'),
    el('span', { className: 'gap' }), el('a', { className: 'button', href: '/', target: '_blank' }, 'View site'),
    el('button', { type: 'button', onclick: async () => { if (!leave()) return; dirty = false; await call('logout', 'POST').catch(() => {}); location.reload(); } }, 'Sign out')), el('main', {}, content)));
  scrollTo(0, 0);
}
const head = (title, ...b) => el('div', { className: 'head' }, el('h1', {}, title), b);

function draw() {
  if (tab === 'profile') return profile();
  if (tab === 'media') return media();
  if (tab === 'backup') return backup();
  const t = TYPES[tab], rows = state.entries.filter((e) => e.type === tab);
  frame([head(t.many, el('button', { className: 'main', type: 'button', onclick: () => edit({ type: tab, data: {} }) }, 'New ' + t.one)),
    rows.length ? el('ul', { className: 'items' }, rows.map((e) => el('li', {}, el('button', { type: 'button', onclick: () => edit(e) }, el('span', { dir: 'auto' }, e.title), el('span', { className: e.status === 'published' ? 'on' : 'off' }, e.status === 'published' ? 'Published' : 'Draft'), el('time', {}, e.date))))) : el('p', { className: 'empty' }, t.empty)]);
}

function edit(e) {
  dirty = false;
  const t = TYPES[e.type], own = ['article', 'project'].includes(e.type), live = () => e.status === 'published';
  const title = input(e.title, { className: 'title', maxLength: 200 }), slug = input(e.slug, { dir: 'ltr', placeholder: 'Made from the title' });
  const summary = el('textarea', { value: e.summary ?? '', oninput: mark, dir: 'auto', maxLength: 600 }), tags = input(e.tags, { placeholder: 'design, research' });
  const date = input(e.date || new Date().toLocaleDateString('en-CA'), { type: 'date', dir: 'ltr' }), sort = input(e.sort ?? 0, { type: 'number' });
  const body = e.type === 'licence' ? null : editor(e.body, { tall: own || e.type === 'section', key: `${e.type}:${e.id ?? 'new'}`, onSave: () => save(e.status === 'published' ? 'published' : 'draft') }), cover = own ? imageField('Cover image', e.cover) : null;
  const extra = (EXTRA[e.type] ?? []).map(([k, l, p]) => [k, l, input(e.data?.[k], { placeholder: p ?? '' })]);
  const top = el('div', { className: 'head stick' }), end = el('div', {});
  let busy = false;
  async function save(status) {
    if (busy) return; busy = true; for (const b of top.querySelectorAll('button')) b.disabled = true;
    try {
      const was = live(), data = { ...e.data, ...Object.fromEntries(extra.map(([k, , i]) => [k, i.value])) };
      dirty = false;             // anything typed while this saves marks it unsaved again
      const row = await call(e.id ? 'entries/' + e.id : 'entries', e.id ? 'PUT' : 'POST', { type: e.type, title: title.value, slug: slug.value, summary: summary.value, body: body?.value() ?? '', cover: cover?.box.value ?? '', tags: tags.value, date: date.value, sort: sort.value, status, data });
      state.entries = e.id ? state.entries.map((x) => (x.id === row.id ? row : x)) : [row, ...state.entries];
      if (!dirty) body?.saved();
      e = row; slug.value = row.slug;
      toast(status === 'published' ? (was ? 'Changes published' : 'Published') : was ? 'Unpublished' : 'Draft saved');
    } catch (err) { dirty = true; toast(err.message, true); } finally { busy = false; paint(); }
  }
  const btn = (label, status, main) => el('button', { type: 'button', className: main ? 'main' : '', onclick: () => save(status) }, label);
  const paint = () => {
    top.replaceChildren(...[el('h1', {}, (e.id ? 'Edit ' : 'New ') + t.one), el('button', { type: 'button', onclick: () => { if (leave()) { if (dirty) body?.saved(); dirty = false; draw(); } } }, 'Back to list'),
      e.id && own && el('a', { className: 'button', href: `/${e.type}s/${encodeURIComponent(e.slug)}`, target: '_blank' }, live() ? 'View page' : 'Preview page'),
      btn(live() ? 'Unpublish' : 'Save draft', 'draft'), btn(live() ? 'Publish changes' : 'Publish', 'published', true)].filter(Boolean));
    end.replaceChildren(...(e.id ? [del] : []));
  };
  const del = el('button', { type: 'button', className: 'danger', onclick: () => { if (confirm(`Delete "${e.title}"? This cannot be undone.`)) run(del, async () => { await call('entries/' + e.id, 'DELETE'); state.entries = state.entries.filter((x) => x.id !== e.id); body?.saved(); dirty = false; toast('Deleted'); draw(); }); } }, 'Delete');
  paint();
  frame([top,
    el('div', { className: 'form' },
      el('div', { className: 'col' }, field(e.type === 'experience' ? 'Position or degree' : 'Title', title), own && field('Summary', summary, 'Shown in lists, search results and shared links.'),
        extra.length ? el('div', { className: 'two' }, extra.map(([, l, i]) => field(l, i))) : null, body?.node),
      el('div', { className: 'col' }, cover?.node, own && field('Topics', tags, 'Separate with commas.'), own && field('Date', date), own && field('Page address', slug, 'Changing this breaks links people already have.'),
        field('Priority', sort, 'Higher numbers come first. Equal numbers sort newest first.'), end))]);
}

function profile() {
  dirty = false;
  const s = state.settings, i = {}, f = (k, l, h, p) => field(l, (i[k] = input(s[k], p)), h), about = editor(s.about, { tall: false, label: 'About', key: 'about', onSave: () => b.click() }), photo = imageField('Sharing image', s.photo, 'Shown when someone shares your home page.');
  i.lang = el('select', { onchange: mark }, [['en', 'English, left to right'], ['fa', 'Persian, right to left']].map(([v, l]) => el('option', { value: v, selected: s.lang === v }, l)));
  i.product_tasks = el('textarea', { value: s.product_tasks, oninput: mark, dir: 'auto', rows: 6 }); i.product_text = el('textarea', { value: s.product_text, oninput: mark, dir: 'auto' });
  const b = el('button', { type: 'button', className: 'main', onclick: () => run(b, async () => { state.settings = await call('settings', 'PUT', { ...Object.fromEntries(Object.entries(i).map(([k, n]) => [k, n.value])), about: about.value(), photo: photo.box.value }); dirty = false; about.saved(); toast('Changes published'); }) }, 'Publish changes');
  frame([head('Profile and about', b), el('div', { className: 'form' }, el('div', { className: 'col' }, f('name', 'Name', 'The first word goes left of the robot, the rest goes right.'), f('headline', 'Headline', 'One line on what you do.'), el('div', { className: 'col' }, el('strong', {}, 'About'), about.node), el('h2', {}, 'Promotion in the hero'), f('product_title', 'Promotion title', 'Leave empty to hide the promotion and its animation.'), field('Promotion text', i.product_text), el('div', { className: 'two' }, f('product_button', 'Button text'), f('product_url', 'Button link', null, { dir: 'ltr' })), field('Tasks on the moving cards', i.product_tasks, 'One per line, up to 12. Leave empty to hide the cards.'), el('h2', {}, 'Details'), f('skills', 'Skills', 'Separate with commas.'), f('languages', 'Languages', 'Separate with commas.'), f('description', 'Search description', 'One or two sentences for search engines.')),
    el('div', { className: 'col' }, f('location', 'Location'), f('email', 'Public email', 'Anyone visiting the site can see it.', { type: 'email', dir: 'ltr' }), f('linkedin', 'LinkedIn link', null, { dir: 'ltr' }), f('github', 'GitHub link', null, { dir: 'ltr' }), f('website', 'Other link', null, { dir: 'ltr' }), field('Page direction', i.lang), photo.node))]);
}

function media() {
  frame([head('Files', el('button', { type: 'button', className: 'main', onclick: () => pick(media, 'image/*,application/pdf') }, 'Upload file')),
    state.media.length ? el('ul', { className: 'media' }, state.media.map((m) => el('li', {}, m.mime === 'application/pdf' ? el('span', { className: 'doc' }, 'PDF') : el('img', { src: '/media/' + m.id, alt: '', loading: 'lazy' }), el('span', {}, m.name), el('small', {}, Math.ceil(m.size / 1024) + ' KB'),
      el('div', { className: 'rowb' }, el('button', { type: 'button', onclick: async () => { await navigator.clipboard.writeText('/media/' + m.id); toast('Link copied'); } }, 'Copy link'),
        el('button', { type: 'button', className: 'danger', onclick: async (ev) => { if (confirm(`Delete "${m.name}"? Pages that use it will lose it.`)) run(ev.target, async () => { await call('media/' + m.id, 'DELETE'); state.media = state.media.filter((x) => x.id !== m.id); media(); }); } }, 'Delete'))))) : el('p', { className: 'empty' }, 'No files yet. Upload images or certificate PDFs, then paste their link wherever you need it.')]);
}

function backup() {
  const b = el('button', { type: 'button', onclick: () => { const f = el('input', { type: 'file', accept: '.json', onchange: () => run(b, async () => {
    let d; try { d = JSON.parse(await f.files[0].text()); } catch { throw new Error('That file is not valid JSON.'); }
    const all = d.entries ?? [];
    if (!confirm(`Import ${all.length} entries? Entries with the same address, and any profile fields in the file, will be replaced.`)) return;
    await call('import', 'POST', { settings: d.settings });
    for (let i = 0; i < all.length; i += 25) await call('import', 'POST', { entries: all.slice(i, i + 25) });
    await load(); toast(`Imported ${all.length} entries`); }) }); f.click(); } }, 'Import a file');
  frame([head('Import and export'), el('div', { className: 'stack' }, el('p', {}, 'Export saves your profile and every entry, drafts included, to one JSON file. Uploaded images are not inside it.'), el('div', { className: 'rowb' },
    el('button', { type: 'button', className: 'main', onclick: () => { const u = URL.createObjectURL(new Blob([JSON.stringify({ settings: state.settings, entries: state.entries }, null, 2)], { type: 'application/json' })); el('a', { href: u, download: 'site-content.json' }).click(); setTimeout(() => URL.revokeObjectURL(u), 1e4); } }, 'Export content'), b))]);
}

async function load() { state = await call('content'); draw(); }
function signin(configured) {
  const p = el('input', { type: 'password', autocomplete: 'current-password', required: true }), b = el('button', { className: 'main' }, 'Sign in');
  app.replaceChildren(el('form', { className: 'login', onsubmit: (e) => { e.preventDefault(); run(b, async () => { await call('login', 'POST', { password: p.value }); await load(); }); } }, el('h1', {}, 'Site editor'), configured ? null : el('p', {}, 'No password is set yet. In Cloudflare, open this Worker, go to Settings, then Variables and Secrets, and add a secret named ADMIN_PASSWORD. Then reload this page.'), field('Password', p), b)); p.focus();
}
try { const me = await call('me'); me.admin ? await load() : signin(me.configured); } catch (e) { app.replaceChildren(el('p', { className: 'wait' }, e.message)); }
