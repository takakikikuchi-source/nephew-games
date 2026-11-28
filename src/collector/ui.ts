// 画面の 共通部品：メッセージ・えらぶボタン・小さな部品。
import { rb } from '../common/text';
import { TYPES, type MoveType } from './data/types';

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T => {
  const e = root.querySelector<T>(sel);
  if (!e) throw new Error(`not found: ${sel}`);
  return e;
};
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function chip(t: MoveType): string {
  if (t === 'none') return '<span class="chip none">ふつう</span>';
  return `<span class="chip" style="background:${TYPES[t].color}">${rb(TYPES[t].name)}</span>`;
}
export const stars = (n: number) => `<span class="stars">${'★'.repeat(n)}</span>`;
export const hpColor = (r: number) => (r > 0.5 ? 'var(--hp)' : r > 0.2 ? 'var(--hpm)' : 'var(--hpl)');

// ---------- メッセージ（タップ／Aで すすむ） ----------
let advanceFn: (() => void) | null = null;
export function advance(): boolean {
  if (advanceFn) {
    advanceFn();
    return true;
  }
  return false;
}

export function say(text: string, opts: { auto?: number; box?: HTMLElement } = {}): Promise<void> {
  const box = opts.box ?? $('#msg');
  box.hidden = false;
  box.classList.remove('more');
  box.innerHTML = rb(text);
  return new Promise((res) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      advanceFn = null;
      res();
    };
    if (opts.auto != null) {
      const t = setTimeout(finish, opts.auto);
      advanceFn = () => {
        clearTimeout(t);
        finish();
      };
    } else {
      box.classList.add('more');
      advanceFn = finish;
    }
  });
}
export async function sayAll(lines: string[], box?: HTMLElement): Promise<void> {
  for (const l of lines) await say(l, { box });
}
export function hideMsg(): void {
  const b = document.getElementById('msg');
  if (b) b.hidden = true;
}

// ---------- えらぶ（下の パネルに ボタン） ----------
export interface Choice<T> {
  label: string;
  sub?: string;
  value: T;
  disabled?: boolean;
  cls?: string;
}
let chooseCancel: (() => void) | null = null;
export function choose<T>(prompt: string | null, list: Choice<T>[], panel = $('#cmd'), cols = 2): Promise<T> {
  if (prompt != null) {
    const box = $('#msg');
    box.hidden = false;
    box.classList.remove('more');
    box.innerHTML = rb(prompt);
  }
  panel.innerHTML = `<div class="choices" style="--cols:${cols}">${list
    .map((c, i) => `<button class="cbtn ${c.cls ?? ''}" data-i="${i}" ${c.disabled ? 'disabled' : ''}><span class="l">${rb(c.label)}</span>${c.sub ? `<span class="s">${rb(c.sub)}</span>` : ''}</button>`)
    .join('')}</div>`;
  // えらんでいる あいだは 十字キーを かくして、ボタンを 大きく 見せる
  document.body.classList.add('choosing');
  return new Promise<T>((res) => {
    const done = (v: T) => {
      chooseCancel = null;
      document.body.classList.remove('choosing');
      res(v);
    };
    panel.querySelectorAll<HTMLButtonElement>('button[data-i]').forEach((b) => {
      b.onclick = () => done(list[Number(b.dataset.i)].value);
    });
    const back = list.find((c) => c.cls?.includes('back'));
    chooseCancel = back ? () => done(back.value) : null;
  });
}
export function cancelChoice(): boolean {
  if (chooseCancel) {
    const f = chooseCancel;
    chooseCancel = null;
    f();
    return true;
  }
  return false;
}

// ---------- まどの 上に 出す 画面（モーダル） ----------
export function modal(html: string, cls = ''): HTMLElement {
  const m = document.createElement('div');
  m.className = `modal ${cls}`;
  m.innerHTML = `<div class="modal-in">${rb(html)}</div>`;
  $('#stage').appendChild(m);
  return m;
}
