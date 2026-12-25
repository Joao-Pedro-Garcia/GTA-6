// Gera dist/index.html (arquivo único, abre com duplo clique). --serve: servidor local com recompilação.
import esbuild from 'esbuild'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function build(minify = true) {
  const tx = fs.readdirSync(root + '/assets/pack').filter((f) => f.endsWith('.webp')).sort(); fs.writeFileSync(root + '/src/world/texfiles.js', '// gerado por tools/build.mjs\n' + tx.map((f) => `export { default as ${f.slice(0, -5)} } from '../../assets/pack/${f}';`).join('\n') + '\n');
  const r = await esbuild.build({ loader: { '.bin': 'binary', '.webp': 'dataurl' }, entryPoints: [root + '/src/main.js'], bundle: true, minify, format: 'iife', write: false, target: 'es2022', charset: 'utf8', legalComments: 'none' });
  const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script'), css = fs.readFileSync(root + '/src/ui.css', 'utf8'), html = fs.readFileSync(root + '/src/index.html', 'utf8');
  const out = html.replace('/*CSS*/', () => css).replace('/*JS*/', () => js); fs.mkdirSync(root + '/dist', { recursive: true }); fs.writeFileSync(root + '/dist/index.html', out); return out.length;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--serve')) { const port = +process.env.PORT || 5173; http.createServer(async (q, s) => { try { if (q.url === '/' || q.url.startsWith('/?')) await build(false); s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(fs.readFileSync(root + '/dist/index.html')); } catch (e) { s.statusCode = 500; s.end(String(e)); } }).listen(port, () => console.log(`MARÉ NEON em http://localhost:${port}`)); }
  else console.log('dist/index.html', ((await build()) / 1024).toFixed(0) + ' KB');
}
