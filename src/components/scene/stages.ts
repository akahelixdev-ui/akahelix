/**
 * The eight stages as eight stretches of one DNA molecule.
 *
 * The molecule is a true B-DNA double helix: every ball is one atom at its real place and size. It
 * was photographed once in the dark and once for the lamp of each stage. Light simply adds up, so the
 * chosen goal switches the lamps in any combination and the shadows and reflections stay right.
 * `<shape>.webp` is the dark picture; -a, -b and -c hold the lamps of stages 1 4 7, 2 5 8 and 3 6.
 */
import tallA from "@/assets/stages/tall-a.webp";
import tallB from "@/assets/stages/tall-b.webp";
import tallC from "@/assets/stages/tall-c.webp";
import tallDark from "@/assets/stages/tall.webp";
import wideA from "@/assets/stages/wide-a.webp";
import wideB from "@/assets/stages/wide-b.webp";
import wideC from "@/assets/stages/wide-c.webp";
import wideDark from "@/assets/stages/wide.webp";

import { damp, smooth, type Film } from "./engine";
import { FULL, HEAD, paint, pictures, programs } from "./gl";

export type StagesState = {
  /** for each of the eight stages: we run it, perhaps, or not needed */
  marks: ("y" | "m" | "n")[];
};
const LEVEL = { y: 1, m: 0.13, n: 0 };

/** Middle of a stage, as a share of the width; the same in both pictures. */
const FIRST = 0.0811;
const STEP = 0.11969;
export const stagePlace = (i: number) => FIRST + STEP * i;

const SHAPES = {
  wide: { shape: 1920 / 560, sources: [wideDark, wideA, wideB, wideC] },
  tall: { shape: 1040 / 560, sources: [tallDark, tallA, tallB, tallC] },
};

const PRINT = `${HEAD}in vec2 uv; out vec4 color;
uniform sampler2D uPic0, uPic1, uPic2, uPic3; uniform vec4 uView; uniform float uLamp[8], uTime;
void main(){
  vec2 p = uView.xy + vec2(uv.x, 1.-uv.y)*uView.zw; p.y = max(p.y, .1); // above it hang the shades of the lamps
  float s = (p.x - ${FIRST})/${STEP};
  vec3 c = texture(uPic0,p).rgb; c = c*c*.8;
  // each picture holds every third lamp: take the one that is nearest here
  int a = clamp(int(floor(s/3.+.5))*3, 0, 6), b = clamp(int(floor((s-1.)/3.+.5))*3+1, 1, 7), d = clamp(int(floor((s-2.)/3.+.5))*3+2, 2, 5);
  vec3 x = texture(uPic1,p).rgb, y = texture(uPic2,p).rgb, z = texture(uPic3,p).rgb;
  c += 4.*(x*x*uLamp[a] + y*y*uLamp[b] + z*z*uLamp[d]);
  c = (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c = pow(clamp(c,0.,1.), vec3(1./2.2));
  float n = fract(sin(dot(gl_FragCoord.xy+mod(floor(uTime*12.),64.)*17., vec2(12.9898,78.233)))*43758.5453);
  color = vec4(c + (n-.5)*.014, 1.);
}`;

/** The chosen goal switches the lamps, one after the other; a slow wave of light keeps them alive. */
export function stagesFilm(state: StagesState): Film {
  const lamp = [0, 0, 0, 0, 0, 0, 0, 0];
  let key = "";
  let since = 0;
  return {
    film: (gl, again) => {
      const program = programs(gl)(FULL, PRINT);
      return (f, w, h) => {
        const name = f.w / f.h < 2.5 ? "tall" : "wide";
        const s = SHAPES[name];
        const pics = pictures(
          gl,
          `stages-${name}`,
          s.sources.map((src) => ({ src })),
          again,
        );
        if (!pics) return false;
        const now = state.marks.join("");
        if (now !== key) {
          key = now;
          since = f.t;
        }
        for (let i = 0; i < 8; i++) {
          const goal = LEVEL[state.marks[i] ?? "n"];
          if (f.still) lamp[i] = goal;
          else if (f.t - since > i * 0.09) lamp[i] = damp(lamp[i]!, goal, 5, f.dt);
        }
        const born = (i: number) => (f.still ? 1 : smooth(0, 0.8, f.age - 0.2 - i * 0.16));
        const wave = (i: number) => 0.92 + 0.2 * Math.sin(f.t * 0.9 - i * 0.7);
        // all eight stages always fit the width; the molecule stays a little above the middle
        const high = s.shape / (f.w / f.h);
        const top = 0.43 - high * 0.475;
        paint(gl, program, pics, w, h, () => {
          program.f("uView", 0, top + f.py * 0.008, 1, high);
          program.f("uTime", f.t);
          lamp.forEach((v, i) => program.f(`uLamp[${i}]`, v * wave(i) * born(i)));
        });
        return undefined;
      };
    },
  };
}
