# Code Wise website and CMS

The Code Wise site with its own editor, running on Cloudflare's free plan.

- Public site: `/`, `/projects`, `/articles`, plus RSS and a sitemap
- Editor: `/admin`
- Text is stored in Cloudflare D1, uploaded files in Workers KV

## Put it online

You need [Node.js](https://nodejs.org) 22 or newer and a free [Cloudflare account](https://dash.cloudflare.com/sign-up). In this folder, run:

```sh
npm install
npx wrangler login
npm run deploy
npm run password
```

- `deploy` creates the database and the file store, then prints your address, such as `https://codewise-website.<your-subdomain>.workers.dev`. To change the first part, edit `name` in `wrangler.jsonc` before you deploy.
- `password` asks for the editor password. Use a long random one (16 characters or more) from a password manager. Run it again to change the password; that also signs out every device.

Then open `/admin` on your address and sign in.

If `deploy` says a database or namespace id is missing, create them by hand, add the printed ids to `wrangler.jsonc`, and deploy again:

```sh
npx wrangler d1 create personal-site
npx wrangler kv namespace create MEDIA
```

## Use your own domain

Add the domain to your Cloudflare account, then open Workers & Pages, choose this Worker, and add it under Settings, Domains & Routes.

## Write

Open `/admin`. New entries are drafts until you choose Publish. Drafts have a preview link that only works while you are signed in. A section appears on the home page and in the menu once it has published content. Deploying new code never touches your content.

The text editor works like a word processor. Type `/` for headings, lists, checklists, tables, code, callouts, images and videos. Paste from Word, Google Docs or Markdown, and drop images straight in. Persian and Arabic paragraphs run right to left on their own. Ctrl+S (or ⌘S) saves, and unsaved text is kept in your browser until you save it.

Projects, positions, licences and extra sections appear in the order you drag them into in the panel; new ones start at the top. Articles are always sorted by date, latest first, with pinned articles above the rest.

Phone, email, languages and social profiles are under Contact and social. A profile can be entered as a name or a link. Empty ones are not shown.

Page addresses are made from the title. A draft's address follows its title; after publishing it stays the same, so shared links keep working.

Use Import and export for a backup of all text. Uploaded files are not included in it.

## Promote a product in the hero

Under Profile and about, "Promotion in the hero" holds the title, text, button and the tasks on the moving cards. Leave the title empty to go back to a plain hero. The opening logo is drawn by `logoPoints` in `public/assets/site.js`.

## Run it on your computer

```sh
cp .dev.vars.example .dev.vars
npm run dev
```

## Where things are

| Path | What it does |
| --- | --- |
| `src/index.js` | Routes and the editor's API |
| `src/views.js` | Page templates |
| `src/db.js` | Tables and default profile |
| `src/contact.js` | Contact details and the list of social networks |
| `src/auth.js` | Sign-in and sessions |
| `public/assets/colours.css` | All the colours, in one place |
| `public/assets/site.css` | Type and layout |
| `public/assets/site.js` | The point robot and the menu |
| `public/admin/` | The panel |
| `editor/` | The text editor (Tiptap). Run `npm run build:editor` after changing it |
| `src/rich.js` | The list of formatting that may be saved |
| `public/assets/prose.css` | How article text looks, on the site and in the editor |
| `tools/robot.c` | Generates the robot model; only needed to reshape it |

Social icons: Bootstrap Icons, MIT licence.

Fonts: Pixelify Sans, Hanken Grotesk and Vazirmatn, all under the SIL Open Font License.
