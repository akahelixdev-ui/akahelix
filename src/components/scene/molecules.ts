import { damp, easeOut, random, TAU, type Scene, type V3 } from "./engine";
import { C } from "./palette";

/** Glass molecules around the words in the middle; they give way to the pointer. */
export function moleculeScene(): Scene {
  const r = random(33);
  const list = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 13) * TAU + r() * 0.4;
    const far = 1 + r() * 0.35;
    const arms = Array.from({ length: 2 + Math.floor(r() * 3) }, () => {
      const t = r() * TAU;
      const u = r() * 2 - 1;
      const w = Math.sqrt(1 - u * u);
      const l = 1 + r() * 0.7;
      return { v: [Math.cos(t) * w * l, u * l, Math.sin(t) * w * l] as V3, s: 0.24 + r() * 0.26 };
    });
    return { a, far, z: -3.5 + r() * 5, s: 0.42 + r() * 0.34, arms, p: r() * TAU, push: [0, 0] };
  });
  return {
    draw(d, f) {
      const wide = f.w / f.h;
      for (const m of list) {
        const k = easeOut(f.age / 1.8);
        const x = Math.cos(m.a) * (wide < 1 ? 3.6 : 2.6 + wide * 2.1) * m.far * (1.6 - 0.6 * k);
        const y =
          Math.sin(m.a) * (wide < 1 ? 5.4 : 4) * m.far * (1.6 - 0.6 * k) +
          Math.sin(f.t * 0.5 + m.p) * 0.3;
        const dx = x / (3 * wide) - f.px;
        const dy = -y / 3.4 - f.py;
        const near = f.mouse ? Math.exp(-(dx * dx + dy * dy) * 5) : 0;
        m.push[0] = damp(m.push[0]!, Math.sign(dx) * near * 1.5, 3, f.dt);
        m.push[1] = damp(m.push[1]!, -Math.sign(dy) * near * 1.2, 3, f.dt);
        const q = f.t * 0.16 + m.p;
        d.place(
          [x + m.push[0]!, y + m.push[1]!, m.z],
          [0.3 * Math.sin(q), 0.95 * Math.sin(q), 0, Math.cos(q)].map(
            (v, _, l) => v / Math.hypot(...l),
          ) as unknown as [number, number, number, number],
        );
        d.ball(0, 0, 0, m.s, C.blue, { glow: 0.12 });
        for (const h of m.arms) {
          d.rod([0, 0, 0], h.v, 0.085, C.pale);
          d.ball(h.v[0], h.v[1], h.v[2], h.s, h.s > 0.36 ? C.sky : C.white);
        }
      }
      return {
        eye: [f.px * 0.4, 0, 14],
        at: [0, 0, 0],
        fov: 34,
        fog: [13, 22],
        light: [-0.5, 1, 0.8],
        shadow: { at: [0, 0, 0], r: 9 },
      };
    },
  };
}
