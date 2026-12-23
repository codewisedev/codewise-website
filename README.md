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

Use Import and export for a backup of all text. Uploaded files are not included in it.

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
| `src/auth.js` | Sign-in and sessions |
| `public/assets/site.css` | Colours, type and layout |
| `public/assets/site.js` | The point robot and the menu |
| `public/admin/` | The editor |
| `tools/robot.c` | Generates the robot model; only needed to reshape it |

Fonts: Pixelify Sans, Hanken Grotesk and Vazirmatn, all under the SIL Open Font License.
