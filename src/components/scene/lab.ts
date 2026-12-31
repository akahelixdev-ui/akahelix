import {
  clamp,
  damp,
  easeOut,
  mix,
  mulQ,
  smooth,
  TAU,
  turn,
  type Draw,
  type Project,
  type Quat,
  type RGB,
  type Scene,
  type V3,
} from "./engine";
import { C } from "./palette";

/* The floor plan of the CEO's drawing, 600 by 414, built in three dimensions. */
const X = (x: number) => (x - 300) / 60;
const Z = (y: number) => (y - 220) / 60;

const WALLS: [number, number, number, number][] = [
  [40, 40, 560, 40],
  [40, 40, 40, 212],
  [40, 244, 40, 400],
  [40, 400, 560, 400],
  [560, 40, 560, 400],
  [40, 205, 180, 205],
  [216, 205, 450, 205],
  [486, 205, 560, 205],
  [250, 40, 250, 104],
  [250, 134, 250, 205],
  [40, 250, 268, 250],
  [304, 250, 498, 250],
  [534, 250, 560, 250],
  [330, 250, 330, 400],
];
export const ROOMS: { name: string; at: V3 }[] = [
  { name: "Pre-PCR", at: [X(150), 0.02, Z(178)] },
  { name: "Post-PCR", at: [X(400), 0.02, Z(178)] },
  { name: "Cytogenetics", at: [X(232), 0.02, Z(296)] },
  { name: "Records", at: [X(512), 0.02, Z(318)] },
];
const PEOPLE: [number, number, number][] = [
  [104, 128, 0.4],
  [352, 132, 2.1],
  [490, 142, 3.6],
  [166, 312, 1.2],
  [440, 316, 5],
];
const TICKS: [number, number][] = [
  [185, 90],
  [470, 90],
  [150, 330],
  [440, 330],
];

export type LabState = {
  /** stages done, 0 to 8 */
  stage: number;
};

export function labScene(
  state: LabState,
  labels: (project: Project, shown: number) => void,
): Scene {
  const k = [0, 0, 0, 0, 0, 0, 0, 0];

  return {
    draw(d, f) {
      for (let i = 0; i < 8; i++)
        k[i] = damp(k[i]!, state.stage > i ? 1 : 0, state.stage > i ? 2.1 : 5, f.dt);
      /** How far the j-th piece of a stage has arrived. */
      const come = (stage: number, j = 0, of = 1) =>
        easeOut(clamp(k[stage - 1]! * 1.9 - (j / of) * 0.85));
      const drop = (c: number) => (1 - c) * 1.5;
      const sway = f.still ? -0.62 : -0.62 + Math.sin(f.t * 0.16) * 0.12 + f.px * 0.3;
      d.place([0, 0, 0], turn("y", sway + 0.62));

      base(d, f.t, come(1), come(3));
      papers(d, f.t, come, drop);

      // walls grow out of the floor
      WALLS.forEach(([a, b, c, e], i) => {
        const g = come(3, i, WALLS.length);
        if (g < 0.01) return;
        const front = b === 400 && e === 400;
        const low = front || (a === 560 && c === 560) ? 0.13 : 0.42;
        const h = low * g;
        const t = 0.05;
        const hx = Math.abs(c - a) / 120 + t;
        const hz = Math.abs(e - b) / 120 + t;
        d.slab(X((a + c) / 2), h, Z((b + e) / 2), hx, h, hz, C.white, { bevel: 0.02 });
        d.slab(X((a + c) / 2), h * 2 + 0.012, Z((b + e) / 2), hx, 0.014, hz, C.blue, {
          bevel: 0.01,
          glow: 0.5,
        });
      });
      // the one-way flow, through the hatch, from before PCR to after it
      const flow = come(3, 1, 1) * (k[2] ?? 0);
      for (let i = 0; i < 9; i++) {
        const s = (f.t * 0.16 + i / 9) % 1;
        const x = mix(X(150), X(420), s);
        d.ball(x, 0.42, Z(119), 0.05, C.ice, {
          glow: 2,
          a: flow * smooth(0, 0.15, s) * smooth(1, 0.85, s),
        });
      }

      binders(d, come);
      molecular(d, f.t, come, drop);
      cyto(d, f.t, come, drop);

      PEOPLE.forEach(([x, z, a], i) => {
        const g = come(7, i, 5);
        if (g < 0.01) return;
        const px = X(x) + Math.sin(f.t * 0.35 + a) * 0.16;
        const pz = Z(z) + Math.cos(f.t * 0.28 + a) * 0.07;
        const y = drop(g);
        d.disc(px, 0.03, pz, 0.2 * g, 0.012, C.ice, { glow: 0.7, a: 0.9 });
        const top = (0.62 + Math.sin(f.t * 1.1 + a) * 0.03) * g + y;
        d.rod([px, 0.05 + y, pz], [px, top, pz], 0.016 * g, C.blue, { glow: 0.6 });
        d.ball(px, top, pz, 0.12 * g, C.blue, { glow: 0.5 });
        d.light(px, top, pz, 0.7, C.sky, 0.4 * g);
      });

      TICKS.forEach(([x, z], i) => {
        const g = come(8, i, 4);
        if (g < 0.01) return;
        const y = 1.28 + Math.sin(f.t * 1.3 + i) * 0.05 + (1 - g) * 0.8;
        const face = mulQ(turn("y", 0.62 - sway - 0.62), turn("x", Math.PI / 2 - 0.62));
        const p: V3 = [X(x), y, Z(z)];
        d.disc(p[0], p[1], p[2], 0.27 * g, 0.035, C.blue, { q: face, glow: 0.5 });
        const put = (u: number, v: number): V3 => {
          // on the disc's face: right is u, up is v
          const c = Math.cos(-sway);
          const s = Math.sin(-sway);
          const lift = Math.cos(0.62);
          const n = Math.sin(0.62) * 0.055;
          const fz = -v * Math.sin(0.62) + Math.cos(0.62) * 0.055;
          return [p[0] + u * c + fz * s, p[1] + v * lift + n, p[2] - u * s + fz * c];
        };
        d.rod(put(-0.11 * g, 0), put(-0.03 * g, -0.09 * g), 0.026 * g, C.white, { glow: 0.8 });
        d.rod(put(-0.03 * g, -0.09 * g), put(0.13 * g, 0.1 * g), 0.026 * g, C.white, { glow: 0.8 });
        d.light(p[0], p[1], p[2], 1.1, C.sky, 0.35 * g);
      });

      const away = 14.4;
      const dir: V3 = [0, 0.86 - f.py * 0.1, 1];
      const l = Math.hypot(dir[0], dir[1], dir[2]);
      return {
        eye: [0, (dir[1] / l) * away, (dir[2] / l) * away],
        at: [0, 0.05, 0.1],
        fov: 25,
        fit: 1.9,
        light: [-0.55, 1, 0.42],
        shadow: { at: [0, 0, 0], r: 6.2 },
        sky: [0.7, 0.8, 1.15],
        ground: [0.06, 0.1, 0.34],
      };
    },
    after(project) {
      labels(project, k[2] ?? 0);
    },
  };
}

type Come = (stage: number, j?: number, of?: number) => number;

function base(d: Draw, t: number, one: number, built: number) {
  // the empty room, measured
  d.slab(0, -0.12, 0, 4.7, 0.09, 3.35, C.deep, { a: 1, bevel: 0.05 });
  const n = 21;
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const a = 0.22 + 0.25 * smooth(0.12, 0, Math.abs(((t * 0.12) % 1.3) - s - 0.1));
    d.slab(mix(-4.6, 4.6, s), -0.027, 0, 0.007, 0.004, 3.25, C.sky, { glow: a, bevel: 0.002 });
  }
  for (let i = 0; i < 15; i++)
    d.slab(0, -0.027, mix(-3.25, 3.25, i / 14), 4.6, 0.004, 0.007, C.sky, {
      glow: 0.22,
      bevel: 0.002,
    });
  const dash = (x: number, z: number, long: boolean, i: number, of: number) => {
    const g = clamp(one * 2 - i / of);
    if (g > 0)
      d.slab(x, 0.01, z, long ? 0.085 * g : 0.022, 0.012, long ? 0.022 : 0.085 * g, C.white, {
        glow: 1.1,
        bevel: 0.008,
        a: 1 - built * 0.999,
      });
  };
  for (let i = 0; i < 30; i++) {
    dash(mix(X(44), X(556), i / 29), Z(40), true, i, 30);
    dash(mix(X(44), X(556), i / 29), Z(400), true, i, 30);
  }
  for (let i = 0; i < 21; i++) {
    dash(X(40), mix(Z(44), Z(396), i / 20), false, i, 21);
    dash(X(560), mix(Z(44), Z(396), i / 20), false, i, 21);
  }
  // two measuring lines in the air
  const up = 0.5 + one * 0.55;
  const w = X(560) * one;
  const h = Z(400) * one;
  if (one > 0.02) {
    d.rod([-w, up, Z(24)], [w, up, Z(24)], 0.012, C.ice, { glow: 1.4 });
    d.rod([X(576), up, -h], [X(576), up, h], 0.012, C.ice, { glow: 1.4 });
    for (const e of [-1, 1]) {
      d.rod([w * e, up - 0.13, Z(24)], [w * e, up + 0.13, Z(24)], 0.012, C.ice, { glow: 1.4 });
      d.rod([X(576), up - 0.13, h * e], [X(576), up + 0.13, h * e], 0.012, C.ice, { glow: 1.4 });
    }
  }
  if (built > 0.01) {
    const floor = (a: number, b: number, c: number, e: number, col: RGB) =>
      d.slab(X((a + c) / 2), 0.0, Z((b + e) / 2), (c - a) / 120, 0.014, (e - b) / 120, col, {
        bevel: 0.005,
        a: 1,
      });
    if (built > 0.35) {
      floor(40, 40, 250, 205, C.pale);
      floor(250, 40, 560, 205, C.white);
      floor(40, 205, 560, 250, C.sky);
      floor(40, 250, 330, 400, C.white);
      floor(330, 250, 560, 400, C.pale);
    }
  }
}

function papers(d: Draw, t: number, come: Come, drop: (c: number) => number) {
  // certificate and permit files at the entrance
  for (let i = 0; i < 3; i++) {
    const g = come(2, i, 3);
    if (g < 0.01) continue;
    const x = X(70 + i * 34);
    const y = 0.62 + Math.sin(t * 1.2 + i * 0.9) * 0.05 + drop(g);
    const z = Z(228);
    const q: Quat = mulQ(turn("y", 0.12), turn("x", -0.35));
    const s = g;
    d.slab(x, y, z, 0.2 * s, 0.27 * s, 0.018, C.white, { q, bevel: 0.015, glow: 0.12 });
    for (let l = 0; l < 3; l++)
      d.slab(
        x - (l === 2 ? 0.035 : 0),
        y + (0.14 - l * 0.085) * s,
        z + 0.03 - (0.14 - l * 0.085) * 0.35,
        (l === 2 ? 0.09 : 0.13) * s,
        0.012,
        0.008,
        C.blue,
        { q, bevel: 0.004 },
      );
    d.ball(x + 0.1 * s, y - 0.17 * s, z + 0.1, 0.045 * s, C.blue, { glow: 0.5 });
  }
}

function binders(d: Draw, come: Come) {
  const g = come(4);
  if (g < 0.01) return;
  const z = Z(383);
  d.slab(X(445), 0.09 * g, z, 1.68, 0.09 * g, 0.17, C.white, { bevel: 0.015 });
  for (let i = 0; i < 14; i++) {
    const c = come(4, i, 14);
    if (c < 0.01) continue;
    const h = i % 3 ? 0.2 : 0.235;
    d.slab(
      X(355 + i * 13.8),
      0.18 + h * c + (1 - c) * 0.9,
      z,
      0.09,
      h * c,
      0.14,
      i % 4 === 1 ? C.white : C.blue,
      { bevel: 0.015 },
    );
    d.slab(
      X(355 + i * 13.8),
      0.18 + h * 1.25 * c + (1 - c) * 0.9,
      z + 0.143,
      0.05,
      0.05,
      0.006,
      i % 4 === 1 ? C.blue : C.white,
      { bevel: 0.004 },
    );
  }
  d.slab(X(500), 0.17 * g, Z(330), 0.42, 0.17 * g, 0.24, C.white, { bevel: 0.02 });
}

const bench = (d: Draw, a: number, c: number, y: number, g: number, deep = 0.3) => {
  d.slab(X((a + c) / 2), 0.13 * g, Z(y), (c - a) / 120, 0.13 * g, deep, C.white, { bevel: 0.02 });
  d.slab(X((a + c) / 2), 0.27 * g, Z(y), (c - a) / 120 + 0.02, 0.018, deep + 0.02, C.slate, {
    bevel: 0.01,
  });
};
function wells(d: Draw, x: number, y: number, z: number, g: number, t: number) {
  d.slab(x, y, z, 0.24 * g, 0.035, 0.17 * g, C.white, { bevel: 0.015 });
  for (let c = 0; c < 6; c++)
    for (let r = 0; r < 4; r++) {
      const w = 0.5 + 0.5 * Math.sin(t * 2.2 + c * 0.9 + r * 0.5);
      d.disc(
        x + (c - 2.5) * 0.07 * g,
        y + 0.038,
        z + (r - 1.5) * 0.07 * g,
        0.025 * g,
        0.006,
        C.blue,
        { glow: w * 0.9 },
      );
    }
}

function molecular(d: Draw, t: number, come: Come, drop: (c: number) => number) {
  const g = come(5);
  if (g < 0.01) return;
  bench(d, 52, 232, 68, g);
  bench(d, 264, 546, 68, g);
  const top = 0.29;
  // hood
  let c = come(5, 0, 6);
  let y = top + drop(c);
  d.slab(X(91), y + 0.25 * c, Z(62), 0.42, 0.25 * c, 0.2, C.white, { bevel: 0.03 });
  d.slab(X(91), y + 0.2 * c, Z(75), 0.35, 0.14 * c, 0.02, C.sky, { bevel: 0.01, glow: 0.7 });
  // plate before PCR
  c = come(5, 1, 6);
  wells(d, X(175), top + 0.035 + drop(c), Z(70), c, t);
  // two cyclers
  for (const [i, x] of [
    [2, 288],
    [3, 338],
  ] as const) {
    c = come(5, i, 6);
    y = top + drop(c);
    d.slab(X(x), y + 0.13 * c, Z(68), 0.19, 0.13 * c, 0.23, C.white, { bevel: 0.04 });
    d.slab(X(x), y + 0.275 * c, Z(63), 0.15, 0.03, 0.16, C.blue, { bevel: 0.03 });
    d.slab(X(x), y + 0.13 * c, Z(82), 0.1, 0.05, 0.01, C.ice, {
      bevel: 0.01,
      glow: 0.6 + 0.6 * Math.sin(t * 1.6 + i),
    });
  }
  c = come(5, 4, 6);
  wells(d, X(393), top + 0.035 + drop(c), Z(72), c, t + 2);
  // sequencer, with its trace running
  c = come(5, 5, 6);
  y = top + drop(c);
  d.slab(X(488), y + 0.27 * c, Z(64), 0.52, 0.27 * c, 0.24, C.white, { bevel: 0.05 });
  d.slab(X(468), y + 0.3 * c, Z(79), 0.27, 0.16 * c, 0.012, C.night, { bevel: 0.01 });
  for (let i = 0; i < 13; i++) {
    const h = 0.03 + 0.1 * Math.abs(Math.sin(i * 1.7 + Math.floor(t * 3 + i * 0.3) * 1.3));
    d.slab(
      X(468) + (i - 6) * 0.038,
      y + 0.17 * c + h * c,
      Z(80) + 0.01,
      0.012,
      h * c,
      0.006,
      C.ice,
      { glow: 1.4, bevel: 0.005 },
    );
  }
  d.disc(X(520), y + 0.32 * c, Z(79), 0.06, 0.012, C.blue, {
    q: turn("x", Math.PI / 2),
    glow: 0.8,
  });
}

function cyto(d: Draw, t: number, come: Come, drop: (c: number) => number) {
  const g = come(6);
  if (g < 0.01) return;
  bench(d, 120, 318, 374, g, 0.27);
  // incubator
  let c = come(6, 0, 4);
  let y = drop(c);
  d.slab(X(82), y + 0.42 * c, Z(368), 0.44, 0.42 * c, 0.33, C.white, { bevel: 0.05 });
  d.slab(X(82), y + 0.42 * c, Z(388), 0.36, 0.34 * c, 0.012, C.sky, { bevel: 0.02, glow: 0.35 });
  d.rod([X(82), y + 0.22 * c, Z(389.5)], [X(82), y + 0.62 * c, Z(389.5)], 0.015, C.white);
  // two microscopes
  for (const [i, x0] of [
    [1, 146],
    [2, 188],
  ] as const) {
    c = come(6, i, 4);
    y = 0.29 + drop(c);
    const x = X(x0);
    const z = Z(376);
    d.slab(x, y + 0.03, z, 0.14 * c, 0.03, 0.17 * c, C.blue, { bevel: 0.02 });
    d.rod([x, y + 0.06, z - 0.12 * c], [x, y + 0.42 * c, z - 0.12 * c], 0.04 * c, C.white);
    d.rod([x, y + 0.42 * c, z - 0.12 * c], [x, y + 0.42 * c, z + 0.03], 0.045 * c, C.white);
    d.rod([x, y + 0.5 * c, z + 0.12 * c], [x, y + 0.2 * c, z + 0.01], 0.038 * c, C.blue);
    d.disc(x, y + 0.15 * c, z + 0.02, 0.085 * c, 0.012, C.white);
    d.light(x, y + 0.14 * c, z + 0.02, 0.35, C.ice, 0.6 * c * (0.7 + 0.3 * Math.sin(t * 2 + i)));
  }
  // the screen with a karyotype
  c = come(6, 3, 4);
  y = 0.29 + drop(c);
  const x = X(268);
  const z = Z(368);
  d.slab(x, y + 0.36 * c, z, 0.48, 0.29 * c, 0.022, C.night, { bevel: 0.02 });
  d.rod([x, y, z], [x, y + 0.1, z], 0.05, C.white);
  for (let i = 0; i < 10; i++) {
    const h = 0.075 - (i % 5) * 0.009;
    const cy = y + (i < 5 ? 0.49 : 0.23) * c;
    const lit = 0.7 + smooth(0.8, 1, Math.sin(t * 1.4 - (i / 10) * TAU)) * 1.4;
    for (const e of [-1, 1])
      d.rod(
        [x + ((i % 5) - 2) * 0.17 + e * 0.028, cy - h * c, z + 0.035],
        [x + ((i % 5) - 2) * 0.17 + e * 0.028, cy + h * c, z + 0.035],
        0.017,
        i % 3 ? C.ice : C.white,
        { glow: lit },
      );
  }
}
