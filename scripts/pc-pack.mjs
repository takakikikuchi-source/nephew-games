// PC に そのまま 入れる セット： pc-pack/ に 入口ページ＋4本＋音楽室 を まとめる（ネットなしで うごく）
// つかいかた： node scripts/build.mjs のあとに node scripts/pc-pack.mjs
import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const out = path.join(root, 'pc-pack');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// 入口ページ（src/menu.html → play/index.html）と ゲームを そのまま コピー
for (const g of ['index', 'collector', 'truck', 'venom', 'shinkansen', 'musicroom']) fs.copyFileSync(path.join(root, 'play', `${g}.html`), path.join(out, `${g}.html`));
console.log('pc-pack ready:', fs.readdirSync(out).join(', '));
