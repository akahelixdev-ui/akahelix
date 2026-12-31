import {
  clamp,
  easeOut,
  mulQ,
  random,
  smooth,
  TAU,
  turn,
  type RGB,
  type Scene,
  type V3,
} from "./engine";
import { C } from "./palette";

type Options = {
  /** where the middle of the molecule sits for wide and for narrow scenes */
  wide?: V3;
  narrow?: V3;
  tilt?: number;
  zoom?: number;
};

const PER_TURN = 10.5;
const PITCH = 3.7;
const HALF = 13;
const PAIRS: [RGB, RGB][] = [
  [C.white, C.sky],
  [C.sky, C.white],
  [C.ice, C.blue],
  [C.blue, C.ice],
];

/** DNA being read: a ring of light travels along the molecule, opens it and lights each base pair. */
export function helixScene({
  wide = [3.6, 0, 0],
  narrow = [0.9, -3.6, -3],
  tilt = -0.5,
  zoom = 1,
}: Options = {}): Scene {
  const r = random(7);
  const step = PITCH / PER_TURN;
  const n = Math.floor((HALF * 2) / step);
  const pairs = Array.from({ length: n }, () => PAIRS[Math.floor(r() * 4)]!);
  const dust = Array.from({ length: 90 }, () => [
    (r() - 0.5) * 22,
    (r() - 0.5) * 16,
    (r() - 0.6) * 14,
    r() * TAU,
    0.05 + r() * r() * 0.4,
  ]);

  return {
    draw(d, f) {
      const small = f.w / f.h < 0.95;
      const o: V3 = small
        ? narrow
        : [wide[0] + clamp(1.75 - f.w / f.h, 0, 0.5) * 2, wide[1], wide[2]];
      const spin = f.t * 0.22 + f.scroll * 2.4;
      const q = mulQ(
        mulQ(turn("z", tilt + f.px * 0.05), turn("x", 0.24 + f.py * 0.08)),
        turn("y", spin + f.px * 0.35),
      );
      d.place(o, q);

      const grown = easeOut(f.age / 2.6) * HALF * 2.1 - HALF;
      const span = HALF * 1.5;
      const head = ((f.t * 1.5 + 9) % span) - span / 2;

      const strand = (y: number, side: 0 | 1): V3 => {
        const near = Math.exp(-((y - head) ** 2) / 1.4);
        const a = (y / PITCH) * TAU + (side ? 2.25 : 0);
        const w = 1.42 + near * 0.42;
        return [Math.cos(a) * w, y, Math.sin(a) * w];
      };

      for (const side of [0, 1] as const) {
        let last: V3 | null = null;
        for (let i = 0; i <= n * 2; i++) {
          const y = -HALF + (i * step) / 2;
          if (y > grown) break;
          const p = strand(y, side);
          if (last) d.rod(last, p, 0.15, side ? C.pale : C.sky);
          last = p;
        }
      }
      for (let i = 0; i < n; i++) {
        const y = -HALF + i * step;
        const k = smooth(0, 1.2, grown - y);
        if (!k) break;
        const a = strand(y, 0);
        const b = strand(y, 1);
        const near = Math.exp(-((y - head) ** 2) / 0.9);
        const [one, two] = pairs[i]!;
        const m = 0.47 - near * 0.12;
        const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
        const glow = near * 1.7;
        d.rod(a, at(m * k), 0.085, one, { glow });
        d.rod(b, at(1 - m * k), 0.085, two, { glow });
        d.ball(a[0], a[1], a[2], 0.25 * k, C.white, { glow: near * 0.5 });
        d.ball(b[0], b[1], b[2], 0.25 * k, C.pale, { glow: near * 0.5 });
      }

      // the reading ring
      const on = smooth(1.6, 3, f.age) * smooth(0, 1.5, span / 2 - Math.abs(head));
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU + f.t * 0.8;
        const w = 2.55;
        d.ball(Math.cos(a) * w, head, Math.sin(a) * w, 0.028, C.ice, { glow: 2.4, a: on });
      }
      d.light(0, head, 0, 5.5, C.sky, 0.32 * on);

      d.place();
      for (const [x, y, z, a, s] of dust as [number, number, number, number, number][])
        d.light(
          x + Math.sin(f.t * 0.13 + a) * 0.8,
          ((y + f.t * 0.12 + 8) % 16) - 8,
          z,
          s,
          C.pale,
          0.5 + 0.4 * Math.sin(f.t + a * 3),
        );

      const back = (small ? 17 : 13.5) / zoom - clamp(f.scroll - 0.5) * 3;
      return {
        eye: [f.px * 0.7, -f.py * 0.5, back],
        at: [0, 0, 0],
        fov: 38,
        fog: [back - 1, back + 8.5],
        light: [-0.5, 0.8, 0.9],
        shadow: { at: o, r: 8.5 },
      };
    },
  };
}
