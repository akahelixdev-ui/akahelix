import { damp, easeOut, mulQ, turn, type Scene } from "./engine";
import { C } from "./palette";

/** The eleven parts of the book as the eleven bands of one chromosome. */
export function bandScene(bands: number[], state: { at: number }): Scene {
  const k = bands.map(() => 0);
  const total = bands.reduce((a, b) => a + b, 0);
  const TALL = 7.4;
  return {
    draw(d, f) {
      const own = Math.floor((f.t * 0.7) % (bands.length + 2));
      const lit = state.at >= 0 ? state.at : f.still ? -1 : own;
      d.place([0, 0, 0], mulQ(turn("z", -0.16 + f.px * 0.06), turn("y", f.t * 0.35 + f.px * 0.7)));
      let y = TALL / 2;
      bands.forEach((n, i) => {
        k[i] = damp(k[i]!, i === lit ? 1 : 0, 6, f.dt);
        const h = (n / total) * TALL;
        const born = easeOut((f.age - i * 0.09) / 1);
        const mid = y - h / 2;
        y -= h;
        const c = i % 2 ? C.blue : C.pale;
        const end = i === 0 || i === bands.length - 1;
        const waist = i === 4 ? 0.66 : 1;
        const w = (0.74 + k[i]! * 0.2) * waist * born;
        const lift = (1 - born) * 3;
        for (const s of [-1, 1]) {
          const x = s * (0.82 + Math.abs(mid) * 0.05);
          if (end)
            d.rod(
              [x, mid + lift + (i ? h / 2 - 0.62 : -h / 2 + 0.62) * 0.1, 0],
              [x, mid + lift, 0],
              Math.min(w, h * 0.78),
              c,
              { glow: 0.06 + k[i]! * 0.7 },
            );
          d.disc(x, mid + lift, 0, w, h / 2 - 0.035, c, { glow: 0.06 + k[i]! * 0.7 });
        }
        d.light(0, mid, 1, 4, C.sky, k[i]! * 0.3);
      });
      return {
        eye: [0, 0.4, 15],
        at: [0, 0, 0],
        fov: Math.max(34, (34 * 0.62) / Math.min(1, f.w / f.h) + 0),
        light: [-0.7, 0.9, 0.8],
        shadow: { at: [0, 0, 0], r: 5 },
      };
    },
  };
}
