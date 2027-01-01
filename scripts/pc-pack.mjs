// PC に そのまま 入れる セット： pc-pack/ に 入口ページ＋4本＋音楽室 を まとめる（ネットなしで うごく）
// つかいかた： node scripts/build.mjs のあとに node scripts/pc-pack.mjs
import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const out = path.join(root, 'pc-pack');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// 入口ページは 本番ページ（artifact/index.html）を もとに、PC 用の 文に かえる
let body = fs.readFileSync(path.join(root, 'artifact/index.html'), 'utf8');
const rep = (a, b) => {
  if (!body.includes(a)) throw new Error('missing: ' + a.slice(0, 60));
  body = body.replace(a, b);
};
rep(/<title>[^<]*<\/title>\n/.exec(body)[0], '');
rep(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>\n/.exec(body)[0], '');
rep(/<p class="lead">[^<]*<\/p>/.exec(body)[0], '<p class="lead">クリックすると ゲームが はじまります。おわったら ブラウザの「←」で この ページに もどれるよ。おとが でるので、おとの おおきさに きを つけてね。</p>');
rep(/<div class="notes">[\s\S]*?<\/div>/.exec(body)[0], `<div class="notes">
    <span><b>🎵 <a href="musicroom.html">ベノム・コレクター2の 音楽を きく</a></b>（ゲームを あそばなくても、ぜんぶの 曲を きけます）</span>
    <span><b>セーブ</b>は この パソコンの ブラウザの 中に のこります（ブラウザの「閲覧データを削除」を すると きえます）。ベノムモンスターと しんかんせんは「セーブを ファイルに ほぞん」も つかえます。</span>
    <span><b>ベノム・コレクター2：</b>やじるしキーで あるく、Enter か Z で けってい、Esc か X で もどる。マウスでも あそべます。</span>
    <span><b>こしがや運送：</b>↑ アクセル、↓ ブレーキ、← → ハンドル（マウスで ハンドルを まわしても OK）。P・R・D で ギア、Z・X で ウインカー、M で ナビ、V で してん、T で てんき、スペースで クラクション。けしきを マウスで ひっぱると 左右が 見えます。</span>
    <span><b>しんかんせん：</b>アクセルは W（つよく）／S（よわく）、ブレーキは ↓（つよく）／↑（ゆるめる）。D でドア、A でアナウンス、スペースで警笛。</span>
  </div>`);
body = body.replace(/<meta name="claude:[^>]*>\n/, '');
const style = /<style>[\s\S]*?<\/style>/.exec(body)[0];
body = body.replace(style, '');
const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>甥っ子ゲーム</title>
${style}
</head>
<body>
${body.trim()}
</body>
</html>
`;
fs.writeFileSync(path.join(out, 'index.html'), html);
for (const g of ['collector', 'truck', 'venom', 'shinkansen', 'musicroom']) fs.copyFileSync(path.join(root, 'play', `${g}.html`), path.join(out, `${g}.html`));
console.log('pc-pack ready:', fs.readdirSync(out).join(', '));
