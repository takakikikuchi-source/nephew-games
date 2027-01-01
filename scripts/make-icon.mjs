// デスクトップの アイコン： src/pwa/icon.svg → src/pwa/icon.ico（16〜256 の 大きさを 1つの ファイルに）
// つかいかた： node scripts/make-icon.mjs （絵を かえた ときだけ）
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const svg = fs.readFileSync(path.join(root, 'src/pwa/icon.svg'), 'utf8');
const sizes = [16, 24, 32, 48, 64, 128, 256];
const b = await chromium.launch({ channel: 'msedge', headless: true });
const p = await b.newPage({ deviceScaleFactor: 1 });
const pngs = [];
for (const s of sizes) {
  await p.setViewportSize({ width: s, height: s });
  await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${s}" height="${s}" `)}</body></html>`);
  pngs.push(await p.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } }));
}
await b.close();
// ICO： 見出し 6 バイト ＋ 1まい 16 バイト ＋ PNG の 中身
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((s, i) => {
  const e = 6 + i * 16;
  head.writeUInt8(s >= 256 ? 0 : s, e);
  head.writeUInt8(s >= 256 ? 0 : s, e + 1);
  head.writeUInt8(0, e + 2);
  head.writeUInt8(0, e + 3);
  head.writeUInt16LE(1, e + 4);
  head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(pngs[i].length, e + 8);
  head.writeUInt32LE(off, e + 12);
  off += pngs[i].length;
});
fs.writeFileSync(path.join(root, 'src/pwa/icon.ico'), Buffer.concat([head, ...pngs]));
console.log('icon.ico', off, 'bytes');
