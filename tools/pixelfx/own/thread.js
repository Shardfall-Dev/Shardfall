// Anniabreen's own: a needle at work: it dips through the cloth and draws a loose loop of thread after it, twice. Pixelfx painter.
import { clamp, fit } from "../vendor/src/core/index.js";

export const meta = {
  name: "Needle and thread", size: [44, 40], origin: [22, 26], duration: 1.1, loop: false, fps: 16,
  options: { palette: ["#3a2a22", "#6a4a3c", "#a07458", "#cfa884", "#ecd8bc", "#fffaf0"], needle: ["#525860", "#b6bec6", "#ffffff"] },
};
const at = (u) => [-13 + 26 * u + Math.sin(u * 12.6) * 4, 2 - Math.abs(Math.sin(u * 9.42)) * 15];

export function draw(p, t, o) {
  const C = fit(o.palette, 6), N = fit(o.needle, 3), k = clamp(t / 0.85), fade = clamp((meta.duration - t) / 0.25), tail = Math.max(0, k - 0.62);
  for (let i = 0; i < 90; i++) { const u = tail + ((k - tail) * i) / 90, [x, y] = at(u), sag = Math.sin((i / 90) * Math.PI) * 1.5; p.dot(x, y + sag, C[i % 9 < 5 ? 4 : 3], fade * clamp(i / 16 + 0.3)); }
  const [x, y] = at(k), [a, b] = at(clamp(k + 0.02)), l = Math.hypot(a - x, b - y) || 1, dx = l > 0.01 ? (a - x) / l : 1, dy = l > 0.01 ? (b - y) / l : 0;
  for (let i = 0; i < 7; i++) p.dot(x + dx * i, y + dy * i, i > 4 || (Math.floor(t * 16) % 5 === i % 5) ? N[2] : N[1], fade);
}
