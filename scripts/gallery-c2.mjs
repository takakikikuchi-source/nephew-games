// コレクター2で ふえた 30しゅるいの 絵を ならべる（絵 と ドット絵）
// 使い方: node scripts/gallery-c2.mjs [タグ] → test-output/gallery-c2-<タグ>.png
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const tag = process.argv[2] ?? 'now';
const entry = `
import { SPECIES } from './src/collector/data/species';
import { hasNewArt, newArtSvg } from './src/collector/art3';
import { monSprite } from './src/collector/sprites';
const g = document.getElementById('g');
(async () => {
  for (const id of Object.keys(SPECIES).filter(hasNewArt)) {
    const row = document.createElement('div'); row.className = 'row';
    row.innerHTML = '<div class="nm">' + SPECIES[id].name + '</div>' + [1, 2, 3].map((s) => '<div class="c">' + newArtSvg(id, s) + '</div>').join('');
    for (const s of [1, 3]) { const c = await monSprite(id, s, 48); c.className = 'px'; row.appendChild(c); }
    g.appendChild(row);
  }
  document.body.dataset.done = '1';
})();
`;
const r = await build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' }, bundle: true, format: 'iife', write: false, target: 'es2020', loader: { '.png': 'dataurl' } });
const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#f4efe3;font:11px sans-serif}
#g{display:grid;grid-template-columns:repeat(3,auto);gap:4px 12px;padding:8px;width:max-content}
.row{display:flex;align-items:center;gap:2px}
.nm{width:64px;font-weight:700}
.c{width:84px;height:84px;background:linear-gradient(#e9f2df,#cfe0b8);border-radius:8px}
.c svg{width:100%;height:100%;display:block}
.px{width:84px;height:84px;image-rendering:pixelated;background:#7cb85c;border-radius:6px}
</style><div id="g"></div><script>${r.outputFiles[0].text}</script>`;
const file = path.join(root, 'test-output', `gallery-c2-${tag}.html`);
await fs.writeFile(file, html);
const b = await chromium.launch({ channel: 'msedge', headless: true });
const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file:///' + file.split(path.sep).join('/'));
await p.waitForSelector('body[data-done]', { timeout: 60000 });
await p.screenshot({ path: path.join(root, 'test-output', `gallery-c2-${tag}.png`), fullPage: true });
console.log(errs.length ? errs : 'ok');
await b.close();
