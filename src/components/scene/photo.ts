/**
 * Photographs with several lamps. Each was taken once in the dark and once for every lamp alone.
 * Light simply adds up, so the film can turn the lamps up and down in any mixture, and shadows,
 * glass and steel stay right. `<shape>.webp` is the dark picture, -a, -b and -c are the lamps,
 * `-lines` holds the white lines of the laboratory drawing.
 */
import benchTallA from "@/assets/bench/tall-a.webp";
import benchTallB from "@/assets/bench/tall-b.webp";
import benchTallC from "@/assets/bench/tall-c.webp";
import benchTall from "@/assets/bench/tall.webp";
import benchWideA from "@/assets/bench/wide-a.webp";
import benchWideB from "@/assets/bench/wide-b.webp";
import benchWideC from "@/assets/bench/wide-c.webp";
import benchWide from "@/assets/bench/wide.webp";
import planTallA from "@/assets/plan/tall-a.webp";
import planTallB from "@/assets/plan/tall-b.webp";
import planTallC from "@/assets/plan/tall-c.webp";
import planTallLines from "@/assets/plan/tall-lines.webp";
import planTall from "@/assets/plan/tall.webp";
import planWideA from "@/assets/plan/wide-a.webp";
import planWideB from "@/assets/plan/wide-b.webp";
import planWideC from "@/assets/plan/wide-c.webp";
import planWideLines from "@/assets/plan/wide-lines.webp";
import planWide from "@/assets/plan/wide.webp";

import { damp, smooth, type Film, type Frame, type V3 } from "./engine";
import { FULL, HEAD, paint, pictures, programs } from "./gl";

type Shape = {
  name: string;
  /** width divided by height */
  ratio: number;
  /** dark, three lamps and, for a drawing, its lines */
  sources: string[];
  /** the point that stays in place when the frame crops the picture, 0 to 1 */
  hold: readonly [number, number];
};

const PRINT = `${HEAD}in vec2 uv; out vec4 color;
uniform sampler2D uPic0, uPic1, uPic2, uPic3, uPic4; uniform vec4 uView; uniform vec3 uLamp; uniform float uTime, uDrawn;
vec3 light(sampler2D s, vec2 p){ vec3 c = texture(s,p).rgb; return c*c; }
void main(){
  vec2 p = uView.xy + vec2(uv.x, 1.-uv.y)*uView.zw;
  vec3 c = light(uPic0,p) + 4.*(light(uPic1,p)*uLamp.x + light(uPic2,p)*uLamp.y + light(uPic3,p)*uLamp.z);
  if (uDrawn > 0.) { // the drawing appears from the middle of the sheet outwards
    float far = length((uv-.5)*vec2(1.,.7)) + .02*sin(uv.y*41.) + .02*sin(uv.x*37.);
    float ink = texture(uPic4,p).r*smoothstep(0., .1, uDrawn-far);
    c = mix(c, vec3(1.02,1.06,1.12)*c.b, ink);
  }
  c = (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c = pow(clamp(c,0.,1.), vec3(1./2.2));
  float n = fract(sin(dot(gl_FragCoord.xy+mod(floor(uTime*12.),64.)*17., vec2(12.9898,78.233)))*43758.5453);
  color = vec4(c + (n-.5)*.014, 1.);
}`;

/** `lamps` says how bright each lamp should be now, `drawn` how much of the drawing is there. */
function photo(
  key: string,
  shapes: { wide: Shape; tall: Shape; tallBelow: number },
  lamps: (f: Frame) => V3,
  drawn: (f: Frame) => number = () => 0,
): Film {
  const now: [number, number, number] = [0, 0, 0];
  return {
    film: (gl, again) => {
      const program = programs(gl)(FULL, PRINT);
      return (f, w, h) => {
        const s = f.w / f.h < shapes.tallBelow ? shapes.tall : shapes.wide;
        const pics = pictures(
          gl,
          `${key}-${s.name}`,
          s.sources.map((src) => ({ src })),
          again,
        );
        if (!pics) return false;
        lamps(f).forEach((goal, i) => {
          now[i] = f.still ? goal : damp(now[i]!, goal, 2.2, f.dt);
        });
        // fill the frame, and follow the pointer a little
        const ratio = f.w / f.h / s.ratio;
        const vw = Math.min(1, ratio) * 0.985;
        const vh = Math.min(1, 1 / ratio) * 0.985;
        const left = (1 - vw) * s.hold[0] + f.px * 0.006;
        const top = (1 - vh) * s.hold[1] + f.py * 0.006;
        paint(gl, program, pics, w, h, () => {
          program.f(
            "uView",
            Math.min(Math.max(left, 0), 1 - vw),
            Math.min(Math.max(top, 0), 1 - vh),
            vw,
            vh,
          );
          program.f("uLamp", ...now);
          program.f("uTime", f.t);
          program.f("uDrawn", drawn(f));
        });
        return undefined;
      };
    },
  };
}

/** How near two places are, 1 to 0. */
const near = (a: number, b: number, wide: number) => Math.exp(-(((a - b) / wide) ** 2));

/**
 * The drawing of a laboratory on blueprint paper, beside the two pairs of DNA letters drawn to
 * scale. Daylight wanders over the table; with a pointer it comes from that side.
 */
export const planFilm = () =>
  photo(
    "plan",
    {
      wide: {
        name: "wide",
        ratio: 1920 / 1050,
        hold: [0.5, 0.5],
        sources: [planWide, planWideA, planWideB, planWideC, planWideLines],
      },
      tall: {
        name: "tall",
        ratio: 900 / 1800,
        hold: [0.5, 0.5],
        sources: [planTall, planTallA, planTallB, planTallC, planTallLines],
      },
      tallBelow: 1.05,
    },
    (f) => {
      const at = f.still ? -0.75 : f.mouse ? f.px : -0.95 * Math.cos(f.t * 0.16);
      const born = smooth(0, 1.2, f.age);
      return [near(at, -1, 0.75), near(at, 0, 0.75) * 0.7, near(at, 1, 0.75)].map(
        (v) => (0.12 + v) * born,
      ) as unknown as V3;
    },
    (f) => (f.still ? 2 : 0.001 + smooth(0.5, 3.4, f.age) * 1.1),
  );

/**
 * Bedside, research bench, diagnostic laboratory: a stethoscope, DNA in a tube, a stained slide.
 * The light goes from one to the next in the order of the words beside it, or follows the pointer.
 */
export const benchFilm = () =>
  photo(
    "bench",
    {
      wide: {
        name: "wide",
        ratio: 1920 / 1000,
        hold: [1, 0.55],
        sources: [benchWide, benchWideA, benchWideB, benchWideC],
      },
      tall: {
        name: "tall",
        ratio: 900 / 1000,
        hold: [0.5, 0.6],
        sources: [benchTall, benchTallA, benchTallB, benchTallC],
      },
      tallBelow: 1.3,
    },
    (f) => {
      const wide = f.w / f.h >= 1.3;
      const places = wide ? [0.25, 0.42, 0.72] : [-0.45, 0.02, 0.5];
      const turn = (f.t / 4.5) % 3;
      return places.map((x, i) => {
        if (f.still) return 1;
        const born = smooth(0, 1.4, f.age - 0.3 - i * 0.7);
        const away = Math.min(Math.abs(turn - i - 0.5), 3 - Math.abs(turn - i - 0.5));
        const mine = f.mouse ? near(f.px, x, 0.16) : smooth(1, 0.35, away);
        return (0.5 + 0.75 * mine) * born;
      }) as unknown as V3;
    },
  );
