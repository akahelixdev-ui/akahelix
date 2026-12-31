import { clamp, damp, easeOut, smooth, type Project, type Scene, type V3 } from "./engine";
import { C } from "./palette";

export type Stop = { lon: number; lat: number; name: string };
export type RouteState = { hot: number };

const COLS = 240;
const ROWS = 96;
export const place = (lon: number, lat: number): V3 => [
  ((lon + 140) / 300 - 0.5) * 15,
  0,
  (0.5 - (lat + 48) / 120) * 6,
];

/** The world as a plate of dots; the route rises from place to place and light runs along it. */
export function routeScene(
  land: Uint8Array,
  stops: Stop[],
  state: RouteState,
  labels: (project: Project) => void,
): Scene {
  const dots: [number, number][] = [];
  for (let y = 0; y < ROWS; y += 1)
    for (let x = y % 2; x < COLS; x += 2) {
      const i = y * COLS + x;
      if ((land[i >> 3] ?? 0) & (1 << (i & 7)))
        dots.push([((x + 0.5) / COLS - 0.5) * 15, ((y + 0.5) / ROWS - 0.5) * 6]);
    }
  const at = stops.map((s) => place(s.lon, s.lat));
  const hot = stops.map(() => 0);
  const arc = (i: number, u: number): V3 => {
    const a = at[i]!;
    const b = at[i + 1]!;
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    return [
      a[0] + (b[0] - a[0]) * u,
      4 * u * (1 - u) * (0.12 + l * 0.17) + 0.05,
      a[2] + (b[2] - a[2]) * u,
    ];
  };
  return {
    detail: "coarse",
    draw(d, f) {
      const go = easeOut(f.age / 5.5) * (stops.length - 1);
      const lap = (f.t * 0.75) % (stops.length + 1);
      const head = lap < stops.length - 1 ? arc(Math.floor(lap), lap % 1) : null;
      for (const [x, z] of dots) {
        const m = head ? Math.exp(-((x - head[0]) ** 2 + (z - head[2]) ** 2) * 1.6) : 0;
        const w = 0.02 * Math.sin(f.t * 1.2 + x * 0.9 + z * 1.3);
        d.slab(x, w + m * 0.09, z, 0.036, 0.018, 0.036, C.sky, {
          bevel: 0.015,
          glow: 0.05 + m * 2,
        });
      }
      for (let i = 0; i < stops.length - 1; i++) {
        const e = clamp(go - i);
        if (!e) break;
        const lit = state.hot === i + 1;
        const n = 26;
        let last = arc(i, 0);
        for (let j = 1; j <= n; j++) {
          const u = (j / n) * e;
          const p = arc(i, u);
          d.rod(last, p, lit ? 0.045 : 0.02, lit ? C.white : C.ice, { glow: lit ? 1.6 : 0.8 });
          last = p;
        }
      }
      if (head && f.age > 4 && !f.still) {
        d.ball(head[0], head[1], head[2], 0.09, C.white, { glow: 2 });
        d.light(head[0], head[1], head[2], 1.5, C.ice, 0.8);
      }
      at.forEach((p, i) => {
        hot[i] = damp(hot[i]!, state.hot === i ? 1 : 0, 8, f.dt);
        const on = smooth(0, 0.2, go - i + 0.2);
        const h = hot[i]!;
        d.rod([p[0], 0.02, p[2]], [p[0], (0.16 + h * 0.4) * on, p[2]], 0.02, C.white, {
          glow: 0.6,
        });
        d.ball(p[0], (0.2 + h * 0.45) * on, p[2], (0.07 + h * 0.07) * on, C.white, {
          glow: 0.5 + h * 2,
        });
        const ring = (f.t * 0.5 + i * 0.3) % 1;
        d.disc(p[0], 0.03, p[2], 0.08 + ring * 0.3, 0.004, C.ice, {
          glow: 1,
          a: on * (1 - ring) * 0.55,
        });
      });
      const back = 11.2;
      return {
        eye: [f.px * 1.4, back * 0.66, back * 0.75],
        at: [0, 0, 0.4],
        fov: 34,
        light: [-0.5, 1, 0.4],
      };
    },
    after(project) {
      labels(project);
    },
  };
}
