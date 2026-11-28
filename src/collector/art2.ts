// コレクター2で あたらしく 描いた 絵（SVG）。ドット絵に かえて つかう。
const wrap = (inner: string, label: string) => `<svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}">${inner}</svg>`;

// アカウミガメ（およいでいる ところを よこから）
export function turtleSvg(): string {
  return wrap(
    `<defs>
      <radialGradient id="tsh" cx="40%" cy="30%" r="75%"><stop offset="0" stop-color="#c9783e"/><stop offset=".6" stop-color="#9a4f24"/><stop offset="1" stop-color="#5e2e14"/></radialGradient>
      <radialGradient id="tsk" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#e8c49a"/><stop offset="1" stop-color="#a9784c"/></radialGradient>
    </defs>
    <ellipse cx="124" cy="196" rx="84" ry="10" fill="#000" opacity=".18"/>
    <path d="M70 150 Q40 168 28 196 Q58 190 84 166 Z" fill="url(#tsk)" stroke="#5a3a1e" stroke-width="2"/>
    <path d="M160 150 Q196 176 214 206 Q178 196 150 166 Z" fill="url(#tsk)" stroke="#5a3a1e" stroke-width="2"/>
    <path d="M90 108 Q56 70 30 64 Q46 96 82 124 Z" fill="url(#tsk)" stroke="#5a3a1e" stroke-width="2"/>
    <path d="M186 128 Q214 136 230 150 Q210 156 186 146 Z" fill="url(#tsk)" stroke="#5a3a1e" stroke-width="2"/>
    <ellipse cx="128" cy="132" rx="72" ry="44" fill="url(#tsh)" stroke="#3e1f0c" stroke-width="2.5"/>
    <path d="M70 132 Q128 98 186 132 M92 112 L104 152 M128 92 L128 172 M164 112 L152 152 M70 132 Q128 166 186 132" stroke="#4a240e" stroke-width="3" fill="none" opacity=".75"/>
    <path d="M60 138 Q128 184 196 138 Q190 156 128 170 Q66 156 60 138 Z" fill="#e8d2a8" stroke="#5a3a1e" stroke-width="2"/>
    <ellipse cx="44" cy="124" rx="26" ry="20" fill="url(#tsk)" stroke="#5a3a1e" stroke-width="2"/>
    <path d="M26 112 Q40 100 58 108 Q46 116 30 120 Z" fill="#9a4f24" opacity=".8"/>
    <circle cx="36" cy="120" r="5" fill="#1a120a"/><circle cx="34" cy="118" r="1.8" fill="#fff"/>
    <path d="M20 132 Q30 136 40 134" stroke="#5a3a1e" stroke-width="2.5" fill="none"/>
    <ellipse cx="104" cy="112" rx="22" ry="9" fill="#fff" opacity=".16" transform="rotate(-14 104 112)"/>`,
    'アカウミガメ',
  );
}

// キメラ（コブラの あたま・サソリの しっぽ・クモの あし・どくガエルの ひふ）
export function chimeraSvg(): string {
  return wrap(
    `<defs>
      <radialGradient id="chb" cx="40%" cy="35%" r="80%"><stop offset="0" stop-color="#ffd84a"/><stop offset=".55" stop-color="#e0631c"/><stop offset="1" stop-color="#5a1a3a"/></radialGradient>
      <linearGradient id="chs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a2a5a"/><stop offset="1" stop-color="#140c24"/></linearGradient>
    </defs>
    <ellipse cx="124" cy="214" rx="96" ry="12" fill="#000" opacity=".22"/>
    ${[[70, 160, 30, 206], [92, 168, 70, 214], [158, 168, 180, 214], [178, 160, 214, 204], [84, 150, 40, 176], [166, 150, 210, 176]].map(([x1, y1, x2, y2]) => `<path d="M${x1} ${y1} Q${(x1 + x2) / 2} ${Math.min(y1, y2) - 26} ${x2} ${y2}" stroke="url(#chs)" stroke-width="7" fill="none" stroke-linecap="round"/>`).join('')}
    <path d="M178 140 Q226 120 222 70 Q218 36 186 40 Q206 56 200 80 Q192 110 168 122 Z" fill="url(#chs)" stroke="#0c0614" stroke-width="2"/>
    <path d="M186 40 L170 26 L196 30 Z" fill="#c21f3a" stroke="#0c0614" stroke-width="2"/>
    <ellipse cx="124" cy="148" rx="64" ry="38" fill="url(#chb)" stroke="#2a0c1a" stroke-width="2.5"/>
    ${[[96, 136, 9], [126, 128, 11], [154, 142, 8], [112, 160, 7], [144, 162, 9]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#1a0a24" opacity=".75"/>`).join('')}
    <path d="M78 128 Q64 96 70 70 Q76 50 96 50" stroke="url(#chs)" stroke-width="20" fill="none" stroke-linecap="round"/>
    <path d="M60 30 Q96 8 132 30 Q128 66 96 76 Q64 66 60 30 Z" fill="url(#chs)" stroke="#0c0614" stroke-width="2"/>
    <path d="M70 34 Q96 22 122 34 Q118 58 96 64 Q74 58 70 34 Z" fill="#e0631c" opacity=".85"/>
    <ellipse cx="96" cy="60" rx="16" ry="12" fill="#2a1a3a" stroke="#0c0614" stroke-width="2"/>
    <circle cx="88" cy="56" r="3.5" fill="#ffe14d"/><circle cx="104" cy="56" r="3.5" fill="#ffe14d"/>
    <path d="M94 72 L92 84 M98 72 L100 84" stroke="#c21f3a" stroke-width="2.5" stroke-linecap="round"/>`,
    'キメラ',
  );
}

export const CUSTOM_ART: Record<string, () => string> = { umigame: turtleSvg, chimera: chimeraSvg };
