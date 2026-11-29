// マップを つくるための こまかい どうぐ
export function grid(w: number, h: number, fill = '.'): string[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
}
export function rect(g: string[][], x0: number, y0: number, x1: number, y1: number, c: string): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[y]?.[x] !== undefined) g[y][x] = c;
}
export function border(g: string[][], gates: [number, number][], c = '#', gateFill = '_'): void {
  const h = g.length;
  const w = g[0].length;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x === 0 || y === 0 || x === w - 1 || y === h - 1) g[y][x] = c;
  for (const [x, y] of gates) g[y][x] = gateFill;
}
export function dots(g: string[][], pts: number[][], c: string): void {
  for (const [x, y] of pts) if (g[y]?.[x] !== undefined) g[y][x] = c;
}
export const rows = (g: string[][]) => g.map((r) => r.join(''));
