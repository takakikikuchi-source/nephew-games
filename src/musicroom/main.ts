// ベノム・コレクター2の 音楽を ためしに きく ページ
import { unlockAudio } from '../common/sound';
import { music } from '../collector/music';

const LIST: [string, string, string][] = [
  ['start', 'まんなかの町', 'はじまり感'],
  ['meadow', '野原', 'のんびり・のんき'],
  ['mori', 'もりの町', '小鳥が鳴いている しずかな もり'],
  ['mori-tense', 'もりの モンスターエリア', 'もりの町の曲を きんちょう感に'],
  ['mori-dark', 'もりの ダンジョン', 'さらに くらく'],
  ['sabaku', 'さばくの町', 'たいこの 音楽'],
  ['sabaku-tense', 'さばくの モンスターエリア', ''],
  ['sabaku-dark', 'さばくの ダンジョン', ''],
  ['umi', 'うみの町', 'かいぞく（6/8拍子）・うみねこと なみ'],
  ['umi-tense', 'うみの モンスターエリア', ''],
  ['umi-dark', 'うみの ダンジョン', ''],
  ['jungle', 'ジャングルの町', 'ふかい ジャングル・どうぶつの なきごえ'],
  ['jungle-tense', 'ジャングルの モンスターエリア', ''],
  ['jungle-dark', 'ジャングルの ダンジョン', ''],
  ['tower', 'タワー', ''],
  ['battle', 'たたかい', 'はじめは あせる → きんちょう感'],
  ['boss', 'ボス戦', 'たたかいより はやく・つよく'],
  ['chimera', 'キメラ戦', 'こわい'],
  ['victory', 'かったとき', 'うれしい → ほっと'],
  ['ending', 'エンディング', 'ベノム感'],
];

const root = document.getElementById('list')!;
root.innerHTML = LIST.map(([id, name, desc]) => `<button class="tr" data-id="${id}"><b>${name}</b><span>${desc}</span></button>`).join('');
let cur = '';
root.querySelectorAll<HTMLButtonElement>('.tr').forEach((b) => {
  b.onclick = () => {
    unlockAudio();
    root.querySelectorAll('.tr').forEach((x) => x.classList.remove('on'));
    if (cur === b.dataset.id) {
      music.stop();
      cur = '';
      return;
    }
    cur = b.dataset.id!;
    b.classList.add('on');
    music.play(cur);
  };
});
document.getElementById('stop')!.onclick = () => {
  music.stop();
  cur = '';
  root.querySelectorAll('.tr').forEach((x) => x.classList.remove('on'));
};
