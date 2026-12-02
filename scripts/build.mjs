/**
 * Bundles Universe Engine into self-contained files:
 *   dist/index.html     complete page for local use
 *   dist/artifact.html  the same page as a fragment, for hosts that add their own document skeleton
 * All scripts, styles and fonts are inlined, so no network access is needed to run it.
 */
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'package.json'));
// NODE_PATH lets the build use globally installed packages when there is no local node_modules.
const nodePaths = (process.env.NODE_PATH ?? '').split(path.delimiter).filter(Boolean);
const resolve = (id) => require.resolve(id, { paths: [root, ...nodePaths] });
const packageDir = (name) => path.dirname(resolve(`${name}/package.json`));
const { build } = require(resolve('esbuild'));
const tailwind = require(resolve('tailwindcss'));
const compile = tailwind.compile ?? tailwind.default.compile;
const dev = process.argv.includes('--dev');

const js = await build({
  entryPoints: [path.join(root, 'src/app/main.tsx')], bundle: true, write: false, format: 'iife', target: 'es2022', jsx: 'automatic',
  minify: !dev, sourcemap: false, legalComments: 'eof', nodePaths, define: { 'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production') }, logLevel: 'warning',
});
const script = js.outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1');

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) out.push(...(e.isDirectory() ? await walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  return out;
}
const candidates = new Set();
for (const file of (await walk(path.join(root, 'src'))).filter((f) => f.endsWith('.tsx')))
  for (const line of (await readFile(file, 'utf8')).split('\n')) if (line.includes('className')) for (const t of line.split(/[\s"'`{}()<>=;,?]+/)) if (t) candidates.add(t);
const tw = packageDir('tailwindcss');
const compiler = await compile(await readFile(path.join(root, 'src/styles/app.css'), 'utf8'), {
  base: root,
  loadStylesheet: async (id) => { const file = path.join(tw, id.replace(/^tailwindcss\//, '')); return { path: file, base: path.dirname(file), content: await readFile(file, 'utf8') }; },
});
const css = compiler.build([...candidates]);

const dataUri = async (file, type) => `data:${type};base64,${(await readFile(file)).toString('base64')}`;
let fonts = '';
for (const [family, file, weight] of [['UE Inter', 'inter-400', 400], ['UE Inter', 'inter-500', 500], ['UE Inter', 'inter-600', 600], ['UE Montserrat', 'montserrat-500', 500], ['UE Montserrat', 'montserrat-700', 700]])
  fonts += `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};font-display:swap;src:url(${await dataUri(path.join(root, 'assets/fonts', file + '.woff'), 'font/woff')}) format("woff")}\n`;
const katexDir = path.join(packageDir('katex'), 'dist');
let katex = await readFile(path.join(katexDir, 'katex.min.css'), 'utf8');
for (const m of [...katex.matchAll(/src:url\((fonts\/[^)]+\.woff2)\) format\("woff2"\)[^;}]*/g)])
  katex = katex.replace(m[0], `src:url(${await dataUri(path.join(katexDir, m[1]), 'font/woff2')}) format("woff2")`);
if (/url\(fonts\//.test(katex)) throw new Error('A KaTeX font reference was not inlined.');

const style = (fonts + katex + css).replace(/<\/(style)/gi, '<\\/$1');
const body = `<div id="root"></div>\n<noscript>Universe Engine needs JavaScript.</noscript>\n<script>${script}</script>`;
const head = `<title>Universe Engine</title>\n<style>${style}</style>`;
await mkdir(path.join(root, 'dist'), { recursive: true });
const page = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<meta name="description" content="Explore the universe. Experiment with science. Understand how everything works.">\n<meta name="theme-color" content="#050813">\n<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='7' fill='%236fe3ff'/%3E%3C/svg%3E">\n${head}\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
await writeFile(path.join(root, 'dist/index.html'), page);
await writeFile(path.join(root, 'dist/artifact.html'), `<meta name="claude:viewport-fit-sides" content="cover">\n${head}\n${body}\n`);
const kb = (n) => `${(n / 1024).toFixed(0)} kB`;
console.log(`built dist/index.html ${kb(page.length)} (script ${kb(script.length)}, styles and fonts ${kb(style.length)})`);
