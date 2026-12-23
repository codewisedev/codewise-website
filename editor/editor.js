// The visual editor used in /admin. Run "npm run build:editor" after changing anything in this folder.
import { Editor, Extension, Mark, Node } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { BubbleMenu } from '@tiptap/extension-bubble-menu';
import { Suggestion } from '@tiptap/suggestion';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { common, createLowlight } from 'lowlight';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import { icons } from './icons.js';

const lowlight = createLowlight({ ...common, dockerfile });
const LANGS = { '': 'Plain text', go: 'Go', javascript: 'JavaScript', typescript: 'TypeScript', json: 'JSON', bash: 'Shell', sql: 'SQL', python: 'Python', yaml: 'YAML', dockerfile: 'Dockerfile', xml: 'HTML and XML', css: 'CSS', rust: 'Rust', java: 'Java', csharp: 'C#', cpp: 'C++', php: 'PHP', graphql: 'GraphQL', diff: 'Diff', markdown: 'Markdown' };

function h(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k in n) n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter((x) => x != null && x !== false)); return n;
}
const icon = (name) => { const t = document.createElement('template'); t.innerHTML = icons[name]; const s = t.content.querySelector('svg'); s.setAttribute('aria-hidden', 'true'); return s; };

// ---- text direction: Persian and Arabic run right to left, everything else left to right, block by block
const RTL = /[\u0591-\u08FF\uFB1D-\uFDFD\uFE70-\uFEFC]/, STRONG = /[\p{L}]/u;
const direction = (text) => { const c = text.match(STRONG)?.[0]; return c ? (RTL.test(c) ? 'rtl' : 'ltr') : null; };
const DIR_NODES = ['paragraph', 'heading', 'bulletList', 'orderedList', 'taskList', 'listItem', 'taskItem', 'blockquote', 'callout', 'table', 'tableCell', 'tableHeader'];
const DIR_TAGS = 'p,h2,h3,h4,ul,ol,li,blockquote,aside,table,td,th,figcaption';
const Direction = Extension.create({
  name: 'direction',
  addGlobalAttributes: () => [{ types: ['paragraph', 'heading'], attributes: {
    dir: { default: null, parseHTML: (e) => e.getAttribute('data-dir'), renderHTML: (a) => (a.dir ? { 'data-dir': a.dir } : {}) },
    align: { default: null, parseHTML: (e) => e.getAttribute('data-align') || ({ center: 'center', right: 'end', justify: 'justify' })[e.style.textAlign] || null, renderHTML: (a) => (a.align ? { 'data-align': a.align } : {}) },
  } }],
  addProseMirrorPlugins() {
    const make = (doc) => { const d = []; doc.descendants((n, pos) => { if (!DIR_NODES.includes(n.type.name)) return n.isBlock && !n.isAtom; const dir = n.attrs.dir || direction(n.textContent); if (dir) d.push(Decoration.node(pos, pos + n.nodeSize, { dir })); }); return DecorationSet.create(doc, d); };
    const key = new PluginKey('direction');
    return [new Plugin({ key, state: { init: (_, s) => make(s.doc), apply: (tr, old) => (tr.docChanged ? make(tr.doc) : old) }, props: { decorations: (s) => key.getState(s) } })];
  },
});

// ---- blocks of our own
const Picture = Node.create({
  name: 'picture', group: 'block', atom: true, draggable: true,
  addAttributes: () => ({ src: { default: '' }, alt: { default: '' }, caption: { default: '' }, size: { default: null } }),
  parseHTML: () => [
    { tag: 'figure', getAttrs: (e) => { const i = e.querySelector('img[src]'); return i ? { src: i.getAttribute('src'), alt: i.alt, caption: e.querySelector('figcaption')?.textContent ?? '', size: e.getAttribute('data-size') } : false; } },
    { tag: 'img[src]', getAttrs: (e) => (/^data:/.test(e.getAttribute('src')) ? false : { src: e.getAttribute('src'), alt: e.alt }) },
  ],
  renderHTML: ({ node: { attrs: a } }) => ['figure', a.size ? { 'data-size': a.size } : {}, ['img', { src: a.src, alt: a.alt }], ...(a.caption ? [['figcaption', {}, a.caption]] : [])],
});
export function videoUrl(s) {
  let m;
  if ((m = s.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,20})/))) return 'https://www.youtube-nocookie.com/embed/' + m[1];
  if ((m = s.match(/vimeo\.com\/(?:video\/)?(\d{5,15})/))) return 'https://player.vimeo.com/video/' + m[1];
  if ((m = s.match(/aparat\.com\/(?:v\/|video\/video\/embed\/videohash\/)(\w{4,12})/))) return `https://www.aparat.com/video/video/embed/videohash/${m[1]}/vt/frame`;
  return null;
}
const Video = Node.create({
  name: 'video', group: 'block', atom: true, draggable: true, addAttributes: () => ({ src: { default: '' } }),
  parseHTML: () => [{ tag: 'iframe[src]', getAttrs: (e) => { const src = videoUrl(e.getAttribute('src')); return src ? { src } : false; } }],
  renderHTML: ({ node }) => ['iframe', { src: node.attrs.src }],
  addNodeView: () => ({ node }) => ({ dom: h('div', { className: 'rt-video' }, h('iframe', { src: node.attrs.src, title: 'Video', referrerPolicy: 'strict-origin-when-cross-origin', tabIndex: -1 })) }),
});
const Callout = Node.create({
  name: 'callout', group: 'block', content: 'block+', defining: true,
  addAttributes: () => ({ kind: { default: 'note', parseHTML: (e) => e.getAttribute('data-callout') || 'note', renderHTML: (a) => ({ 'data-callout': a.kind }) } }),
  parseHTML: () => [{ tag: 'aside' }], renderHTML: ({ HTMLAttributes }) => ['aside', HTMLAttributes, 0],
});
const Colour = Mark.create({
  name: 'colour', addAttributes: () => ({ value: { default: 'main', parseHTML: (e) => e.getAttribute('data-color'), renderHTML: (a) => ({ 'data-color': a.value }) } }),
  parseHTML: () => [{ tag: 'span[data-color]' }], renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
});
const plainTable = Table.extend({ renderHTML: () => ['table', ['tbody', 0]] });
const cell = (T, tag) => T.extend({ addAttributes: () => ({ colspan: { default: 1 }, rowspan: { default: 1 } }), renderHTML: ({ node: { attrs: a } }) => [tag, { ...(a.colspan > 1 && { colspan: a.colspan }), ...(a.rowspan > 1 && { rowspan: a.rowspan }) }, 0] });
const Task = TaskItem.extend({ renderHTML: ({ node }) => ['li', { 'data-type': 'taskItem', 'data-checked': String(node.attrs.checked) }, ['div', 0]] });

// ---- what gets saved: the editor's HTML plus text direction and code colours
function finish(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  while (doc.body.lastElementChild?.matches('p') && !doc.body.lastElementChild.childNodes.length) doc.body.lastElementChild.remove();
  for (const n of doc.querySelectorAll(DIR_TAGS)) { const d = n.getAttribute('data-dir') || direction(n.textContent); if (d) n.setAttribute('dir', d); }
  for (const c of doc.querySelectorAll('pre>code')) {
    const lang = c.className.replace('language-', '');
    if (!lowlight.registered(lang)) continue;
    const put = (to, kids) => { for (const k of kids) { if (k.type === 'text') to.append(k.value); else { const s = doc.createElement('span'); s.className = (k.properties.className ?? []).join(' '); put(s, k.children); to.append(s); } } };
    const tree = lowlight.highlight(lang, c.textContent); c.textContent = ''; put(c, tree.children);
  }
  return doc.body.innerHTML;
}

export function createEditor({ html = '', tall = true, label = 'Text', upload, pick, toHtml, toast, onChange, onSave }) {
  let ed, source = null, ctxKey = '', linking = false;
  const chain = () => ed.chain().focus();
  const area = h('div', { className: 'rt-area' }), context = h('div', { className: 'rt-context', hidden: true }), count = h('span', { className: 'rt-count' });
  const slash = h('div', { className: 'rt-slash', hidden: true, role: 'listbox', 'aria-label': 'Insert' });

  async function addImages(files, at) {
    for (const f of files) {
      toast('Uploading');
      try { const src = await upload(f), node = { type: 'picture', attrs: { src, alt: f.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ') } }; at == null ? chain().insertContent(node).run() : ed.chain().insertContentAt(Math.min(at, ed.state.doc.content.size), node).run(); toast('Image added'); }
      catch (e) { toast(e.message, true); }
    }
  }
  const pickImage = () => pick((src, name) => chain().insertContent({ type: 'picture', attrs: { src, alt: name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ') } }).run());
  let asking = false;
  const askVideo = () => { asking = true; linking = false; refresh(true); context.querySelector('input')?.focus(); };
  const askLink = () => { linking = true; asking = false; refresh(true); context.querySelector('input')?.focus(); };

  const BLOCKS = [
    ['Text', 'pilcrow', 'paragraph plain', () => chain().clearNodes().run()],
    ['Large heading', 'heading-2', 'h2 title', () => chain().setHeading({ level: 2 }).run()],
    ['Medium heading', 'heading-3', 'h3 subtitle', () => chain().setHeading({ level: 3 }).run()],
    ['Small heading', 'heading-4', 'h4', () => chain().setHeading({ level: 4 }).run()],
    ['Bulleted list', 'list', 'ul bullets', () => chain().toggleBulletList().run()],
    ['Numbered list', 'list-ordered', 'ol numbers', () => chain().toggleOrderedList().run()],
    ['Checklist', 'list-checks', 'todo task', () => chain().toggleTaskList().run()],
    ['Quote', 'quote', 'blockquote', () => chain().toggleBlockquote().run()],
    ['Callout', 'info', 'note tip warning box', () => chain().wrapIn('callout').run()],
    ['Code block', 'square-code', 'pre program', () => chain().toggleCodeBlock().run()],
    ['Table', 'table', 'grid rows columns', () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()],
    ['Image', 'image', 'photo picture upload', pickImage],
    ['Video', 'video', 'youtube vimeo aparat embed', askVideo],
    ['Divider', 'minus', 'line hr separator', () => chain().setHorizontalRule().run()],
  ];

  // "/" menu
  const Slash = Extension.create({ name: 'slash', addProseMirrorPlugins() {
    let items = [], at = 0, props;
    const paint = () => { slash.replaceChildren(...items.map((b, i) => h('button', { type: 'button', role: 'option', 'aria-selected': String(i === at), onmousedown: (e) => { e.preventDefault(); props.command(b); } }, icon(b[1]), b[0]))); slash.children[at]?.scrollIntoView({ block: 'nearest' }); };
    const show = (p) => { props = p; items = p.items; at = 0; slash.hidden = !items.length; paint(); const r = p.clientRect?.(); if (r) { const up = r.bottom + 330 > innerHeight; slash.style.left = Math.max(8, Math.min(r.left, innerWidth - 260)) + 'px'; slash.style.top = up ? 'auto' : r.bottom + 6 + 'px'; slash.style.bottom = up ? innerHeight - r.top + 6 + 'px' : 'auto'; } };
    return [Suggestion({ editor: this.editor, char: '/', allowSpaces: false,
      allow: ({ state, range }) => state.doc.resolve(range.from).parent.type.name === 'paragraph',
      items: ({ query }) => { const q = query.toLowerCase(); return BLOCKS.filter((b) => (b[0] + ' ' + b[2]).toLowerCase().includes(q)); },
      command: ({ editor, range, props: b }) => { editor.chain().focus().deleteRange(range).run(); b[3](); },
      render: () => ({ onStart: show, onUpdate: show, onExit: () => { slash.hidden = true; }, onKeyDown: ({ event: e }) => {
        if (slash.hidden) return false;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = (at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; paint(); return true; }
        if (e.key === 'Enter' || e.key === 'Tab') { props.command(items[at]); return true; }
        if (e.key === 'Escape') { slash.hidden = true; return true; } return false; } }) })];
  } });
  const Keys = Extension.create({ name: 'keys', addKeyboardShortcuts: () => ({ 'Mod-k': () => { askLink(); return true; }, 'Mod-s': () => { onSave?.(); return true; } }) });

  // toolbar
  const watch = [];
  const btn = (label, ic, run, on, able, keys) => { const b = h('button', { type: 'button', title: keys ? `${label} (${keys})` : label, 'aria-label': label, onmousedown: (e) => e.preventDefault(), onclick: run }, icon(ic)); if (on) b.setAttribute('aria-pressed', 'false'); watch.push(() => { if (on) b.setAttribute('aria-pressed', String(Boolean(on()))); if (able) b.disabled = !able(); }); return b; };
  const mod = /Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl+';
  const block = h('select', { 'aria-label': 'Text style', onchange: () => { const b = BLOCKS.find((x) => x[0] === block.value); b?.[3](); } }, BLOCKS.slice(0, 4).map((b) => h('option', { value: b[0] }, b[0])));
  watch.push(() => { block.value = [2, 3, 4].map((l, i) => ed.isActive('heading', { level: l }) && BLOCKS[i + 1][0]).find(Boolean) || 'Text'; });
  const colour = h('select', { 'aria-label': 'Text colour', onchange: () => { colour.value ? chain().setMark('colour', { value: colour.value }).run() : chain().unsetMark('colour').run(); } }, [['', 'Default colour'], ['main', 'Turquoise'], ['second', 'Saffron'], ['grey', 'Grey']].map(([v, t]) => h('option', { value: v }, t)));
  watch.push(() => { colour.value = ed.getAttributes('colour').value ?? ''; });
  const setBlock = (a) => { chain().updateAttributes('paragraph', a).updateAttributes('heading', a).run(); };
  const has = (a) => ed.isActive('paragraph', a) || ed.isActive('heading', a);
  const align = (v, label, ic) => btn(label, ic, () => setBlock({ align: has({ align: v }) ? null : v }), () => has({ align: v }));
  const inline = () => [
    btn('Bold', 'bold', () => chain().toggleBold().run(), () => ed.isActive('bold'), null, mod + 'B'), btn('Italic', 'italic', () => chain().toggleItalic().run(), () => ed.isActive('italic'), null, mod + 'I'),
    btn('Underline', 'underline', () => chain().toggleUnderline().run(), () => ed.isActive('underline'), null, mod + 'U'), btn('Strikethrough', 'strikethrough', () => chain().toggleStrike().run(), () => ed.isActive('strike')),
    btn('Inline code', 'code', () => chain().toggleCode().run(), () => ed.isActive('code'), null, mod + 'E'), btn('Highlight', 'highlighter', () => chain().toggleHighlight().run(), () => ed.isActive('highlight')),
    btn('Link', 'link', askLink, () => ed.isActive('link'), null, mod + 'K')];
  const insert = (name) => { const b = BLOCKS.find((x) => x[0] === name), type = { 'Bulleted list': 'bulletList', 'Numbered list': 'orderedList', Checklist: 'taskList', Quote: 'blockquote', 'Code block': 'codeBlock' }[name]; return btn(name, b[1], b[3], type && (() => ed.isActive(type))); };
  const group = (...b) => h('div', { className: 'rt-group' }, b.flat());
  const srcBtn = h('button', { type: 'button', title: 'Edit HTML', 'aria-label': 'Edit HTML', 'aria-pressed': 'false', onclick: () => toggleSource() }, icon('code-xml'));
  const fullBtn = h('button', { type: 'button', title: 'Full screen', 'aria-label': 'Full screen', 'aria-pressed': 'false', onclick: () => full(!root.classList.contains('rt-full')) }, icon('maximize-2'));
  const tools = h('div', { className: 'rt-tools', role: 'toolbar', 'aria-label': label + ' formatting' },
    group(btn('Undo', 'undo-2', () => chain().undo().run(), null, () => ed.can().undo(), mod + 'Z'), btn('Redo', 'redo-2', () => chain().redo().run(), null, () => ed.can().redo())),
    group(block), group(inline(), colour),
    group(btn('Superscript', 'superscript', () => chain().toggleSuperscript().run(), () => ed.isActive('superscript')), btn('Subscript', 'subscript', () => chain().toggleSubscript().run(), () => ed.isActive('subscript')), btn('Clear formatting', 'remove-formatting', () => chain().unsetAllMarks().clearNodes().run())),
    group(['Bulleted list', 'Numbered list', 'Checklist', 'Quote'].map(insert)),
    group(align('center', 'Centre', 'text-align-center'), align('end', 'Align to end', 'text-align-end'), align('justify', 'Justify', 'text-align-justify')),
    group(btn('Right to left', 'pilcrow-left', () => setBlock({ dir: has({ dir: 'rtl' }) ? null : 'rtl' }), () => has({ dir: 'rtl' })), btn('Left to right', 'pilcrow-right', () => setBlock({ dir: has({ dir: 'ltr' }) ? null : 'ltr' }), () => has({ dir: 'ltr' }))),
    tall && group(['Image', 'Video', 'Table', 'Code block', 'Callout', 'Divider'].map(insert)),
    h('div', { className: 'rt-group rt-last' }, srcBtn, fullBtn));
  const bubble = h('div', { className: 'rt-bubble', role: 'toolbar', 'aria-label': 'Selected text' }, inline());
  const bar = h('div', { className: 'rt-bar' }, tools, context), code = h('textarea', { className: 'rt-source', hidden: true, spellcheck: false, dir: 'ltr', 'aria-label': 'HTML', oninput: () => { source = code.value; onChange(); } });
  const hint = h('span', {}, 'Type / to insert a block. Paste or drop images anywhere.');
  const root = h('div', { className: 'rt' + (tall ? '' : ' rt-short') }, bar, area, code, h('div', { className: 'rt-foot' }, hint, count), slash);

  function full(on) { root.classList.toggle('rt-full', on); document.body.classList.toggle('rt-lock', on); fullBtn.setAttribute('aria-pressed', on); fullBtn.replaceChildren(icon(on ? 'minimize-2' : 'maximize-2')); ed.commands.focus(); }
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && slash.hidden && root.classList.contains('rt-full')) full(false); });
  function toggleSource() {
    const on = source == null;
    if (on) { source = value().replace(/(<\/(?:p|h\d|ul|ol|li|blockquote|pre|table|tr|figure|aside)>|<hr>)(?=<)/g, '$1\n'); code.value = source; } else { ed.commands.setContent(source); source = null; }
    code.hidden = !on; area.hidden = on; srcBtn.setAttribute('aria-pressed', on); context.hidden = true; ctxKey = '';
    for (const b of tools.querySelectorAll('button,select')) if (b !== srcBtn && b !== fullBtn) b.disabled = on;
    if (!on) refresh(true); else code.focus();
  }

  // second row: settings for whatever the cursor is in
  const say = (t, run, cls) => h('button', { type: 'button', className: cls ?? '', onmousedown: (e) => e.preventDefault(), onclick: run }, t);
  const choose = (label, value, options, run) => h('label', {}, label, h('select', { onchange: (e) => run(e.target.value) }, Object.entries(options).map(([v, t]) => h('option', { value: v, selected: v === (value ?? '') }, t))));
  const form = (label, value, placeholder, submit, done) => { const i = h('input', { value, placeholder, dir: 'ltr', 'aria-label': label, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(i.value.trim()); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } } }); return [i, say('Apply', () => submit(i.value.trim()))]; };
  function refresh(force) {
    if (source != null) return;
    for (const w of watch) w();
    const { selection: s } = ed.state, node = s.node, name = node?.type.name;
    const kind = asking ? 'ask' : linking || ed.isActive('link') ? 'link' : name === 'picture' || name === 'video' ? name : ed.isActive('codeBlock') ? 'code' : ed.isActive('table') ? 'table' : ed.isActive('callout') ? 'callout' : '';
    const key = kind + (node ? s.from : '') + (kind === 'link' ? ed.getAttributes('link').href : '') + (kind === 'code' || kind === 'callout' ? s.$from.start() : '');
    const c = ed.storage.characterCount; count.textContent = `${c.words()} words, ${c.characters()} characters`;
    if (key === ctxKey && !force) return; ctxKey = key; context.hidden = !kind; if (!kind) return void context.replaceChildren();
    const close = () => { linking = asking = false; refresh(true); ed.commands.focus(); }, set = (type, a) => ed.commands.updateAttributes(type, a);
    context.replaceChildren(...({
      ask: () => [...form('Video link', '', 'Paste a YouTube, Vimeo or Aparat link', (v) => { const src = videoUrl(v); if (!src) return toast('Use a link from YouTube, Vimeo or Aparat.', true); asking = false; chain().insertContent({ type: 'video', attrs: { src } }).run(); refresh(true); }, close), say('Cancel', close)],
      link: () => { const href = ed.getAttributes('link').href ?? ''; return [...form('Link address', href, 'https:// or /articles/…', (v) => {
        if (!v) { chain().extendMarkRange('link').unsetLink().run(); return close(); }
        if (!/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(v)) v = /^[^\s@]+@[^\s@]+\.\w+$/.test(v) ? 'mailto:' + v : 'https://' + v;
        if (ed.state.selection.empty && !ed.isActive('link')) chain().insertContent({ type: 'text', text: v, marks: [{ type: 'link', attrs: { href: v } }] }).run(); else chain().extendMarkRange('link').setLink({ href: v }).run(); close(); }, close),
        href && say('Remove link', () => { chain().extendMarkRange('link').unsetLink().run(); close(); }), linking && say('Cancel', close)].filter(Boolean); },
      picture: () => { const text = (label, k, ph) => h('label', { className: 'grow' }, label, h('input', { value: node.attrs[k] ?? '', placeholder: ph, dir: 'auto', oninput: (e) => { const p = ed.state.selection.from; set('picture', { [k]: e.target.value }); if (ed.state.selection.from !== p) ed.commands.setNodeSelection(p); } }));
        return [text('Caption', 'caption', 'Shown under the image'), text('Description', 'alt', 'For people who can’t see it'), choose('Size', node.attrs.size, { small: 'Small', medium: 'Medium', '': 'Full width' }, (v) => set('picture', { size: v || null })), say('Replace', () => pick((src) => set('picture', { src }))), say('Remove', () => chain().deleteSelection().run(), 'danger')]; },
      video: () => [say('Remove video', () => chain().deleteSelection().run(), 'danger')],
      code: () => [choose('Language', ed.getAttributes('codeBlock').language ?? '', LANGS, (v) => chain().updateAttributes('codeBlock', { language: v || null }).run())],
      callout: () => [choose('Callout', ed.getAttributes('callout').kind, { note: 'Note', tip: 'Tip', warning: 'Warning' }, (v) => chain().updateAttributes('callout', { kind: v }).run()), say('Remove box', () => chain().lift('callout').run())],
      table: () => [say('Row above', () => chain().addRowBefore().run()), say('Row below', () => chain().addRowAfter().run()), say('Column before', () => chain().addColumnBefore().run()), say('Column after', () => chain().addColumnAfter().run()), say('Header row', () => chain().toggleHeaderRow().run()), say('Merge or split', () => chain().mergeOrSplit().run()), say('Delete row', () => chain().deleteRow().run()), say('Delete column', () => chain().deleteColumn().run()), say('Delete table', () => chain().deleteTable().run(), 'danger')],
    })[kind]());
  }

  const looksMarkdown = (t) => /^(#{1,6} |[-*+] |\d+\. |> |```|\|.+\|$)/m.test(t) || /\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)/.test(t);
  const images = (list) => [...(list ?? [])].filter((f) => f.type.startsWith('image/'));
  ed = new Editor({
    element: area, content: html, injectCSS: false,
    extensions: [
      StarterKit.configure({ codeBlock: false, heading: { levels: [2, 3, 4] }, dropcursor: { color: 'var(--main)', width: 2 }, link: { openOnClick: false, autolink: true, linkOnPaste: true, defaultProtocol: 'https', protocols: ['http', 'https', 'mailto', 'tel'], HTMLAttributes: { rel: null, target: null, class: null } } }),
      CodeBlockLowlight.configure({ lowlight, defaultLanguage: null, enableTabIndentation: true, tabSize: 2 }), Highlight, Subscript, Superscript, TaskList, Task.configure({ nested: true }),
      plainTable.configure({ resizable: false }), TableRow, cell(TableHeader, 'th'), cell(TableCell, 'td'), Picture, Video, Callout, Colour, Direction, Slash, Keys, CharacterCount,
      Placeholder.configure({ placeholder: tall ? 'Write here, or type / to insert something' : 'Write here' }),
      BubbleMenu.configure({ element: bubble, shouldShow: ({ editor, state }) => !state.selection.empty && !state.selection.node && !editor.isActive('codeBlock') && source == null && editor.view.hasFocus() }),
    ],
    editorProps: {
      attributes: { class: 'prose', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label },
      handlePaste: (view, e) => {
        const d = e.clipboardData, files = images(d.files), text = d.getData('text/plain'), rich = d.getData('text/html');
        if (files.length && !text.trim()) { addImages(files); return true; }
        if (ed.isActive('codeBlock')) return false;
        if (!rich && /^https?:\/\/\S+$/.test(text.trim()) && videoUrl(text) && view.state.selection.empty && !view.state.selection.$from.parent.textContent) { chain().insertContent({ type: 'video', attrs: { src: videoUrl(text) } }).run(); return true; }
        if (!rich && looksMarkdown(text)) { toHtml(text).then((x) => chain().insertContent(x).run(), (err) => toast(err.message, true)); return true; }
        return false;
      },
      handleDrop: (view, e, _slice, moved) => { const files = images(e.dataTransfer?.files); if (moved || !files.length) return false; e.preventDefault(); addImages(files, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos); return true; },
    },
    onUpdate: () => onChange(), onTransaction: () => ed && refresh(), onSelectionUpdate: () => { if (linking || asking) { linking = asking = false; refresh(true); } },
  });
  refresh(true);
  function value() { return source ?? (ed.isEmpty ? '' : finish(ed.getHTML())); }
  return { node: root, value, set: (x) => { ed.commands.setContent(x); onChange(); }, destroy: () => { document.body.classList.remove('rt-lock'); ed.destroy(); } };
}
