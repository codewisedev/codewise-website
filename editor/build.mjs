import { build } from 'esbuild';
await build({ entryPoints: ['editor/editor.js'], outfile: 'public/admin/editor.js', bundle: true, minify: true, format: 'esm', target: 'es2022', loader: { '.svg': 'text' }, legalComments: 'linked', logLevel: 'info' });
