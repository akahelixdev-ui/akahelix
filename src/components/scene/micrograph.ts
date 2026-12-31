/**
 * Two views down the microscope for "What we cover". Both pictures were computed for this site; they
 * show no patient and no real specimen.
 *
 * spread: the 46 chromosomes of one cell with true relative lengths and arm ratios, stained blue,
 * with a red and a green FISH probe on chromosome 17. One chromosome after the other finds its
 * partner; the pointer chooses.
 * section: a tissue section after immunohistochemistry, brown where the antibody has bound. The slide
 * moves slowly under the lens while the light of the scanner passes.
 */
import section from "@/assets/cover/section.webp";
import places from "@/assets/cover/spread.json";
import spreadMap from "@/assets/cover/spread-map.png";
import spread from "@/assets/cover/spread.webp";

import { damp, smooth, type Film } from "./engine";
import { FULL, HEAD, paint, pictures, programs } from "./gl";

const LOOK = `${HEAD}in vec2 uv; out vec4 color; uniform vec4 uView; uniform float uFocus, uTime;
vec2 place(){ return uView.xy + vec2(uv.x, 1.-uv.y)*uView.zw; }
float grain(){ return fract(sin(dot(gl_FragCoord.xy+mod(floor(uTime*12.),64.)*17., vec2(12.9898,78.233)))*43758.5453)-.5; }
`;
/** `uPair`: the chromosome that is chosen now and the one before, `uPick`: how far each is lit. */
const SPREAD = `${LOOK}uniform sampler2D uPic0, uPic1; uniform vec2 uPair, uPick;
float is(vec2 p, float id){ return 1.-step(.5, abs(texture(uPic1,p).r*255. - id*10.)); }
float body(vec2 p, float id){ vec2 e = 1./vec2(textureSize(uPic1,0)); float s = 0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) s += is(p+vec2(x,y)*e*.8, id); return s/9.; }
void main(){
  vec2 p = place(); vec3 c = textureLod(uPic0, p, max(uFocus*4.5, log2(uView.z*float(textureSize(uPic0,0).x)*fwidth(uv.x)))).rgb;
  float on = body(p,uPair.x)*uPick.x + body(p,uPair.y)*uPick.y, all = max(uPick.x,uPick.y);
  c *= mix(1., .78, all*(1.-on));
  c = c*(1.+on*.75) + on*c.b*vec3(.10,.30,.10);
  color = vec4(c + grain()*.022, 1.);
}`;
const SECTION = `${LOOK}uniform sampler2D uPic0; uniform float uScan;
void main(){
  vec2 p = place(); float d = uv.x-uScan;
  float lod = log2(uView.z*float(textureSize(uPic0,0).x)*fwidth(uv.x));
  vec3 c = textureLod(uPic0, p, max(lod, uFocus*4.5)).rgb;
  float beam = exp(-d*d*1600.), wake = exp(-max(-d,0.)*7.)*step(d,0.);
  vec2 q = uv-.5; c *= 1.-dot(q,q)*.22;
  c = mix(c, c*c*(3.-2.*c), wake*.45) * (1.+wake*.05) + beam*vec3(.05,.09,.16)*c;
  color = vec4(c + grain()*.012, 1.);
}`;

/** The part of a picture of this shape that fills the frame, `zoom` of it, moved by x and y. */
const view = (shape: number, frame: number, zoom: number, x: number, y: number) => {
  const w = Math.min(1, frame / shape) * zoom;
  const h = Math.min(1, shape / frame) * zoom;
  return [(1 - w) * (0.5 + x), (1 - h) * (0.5 + y), w, h] as const;
};

function spreadFilm(): Film {
  let now = 17;
  let before = 0;
  const lit = [0, 0];
  let changed = -9;
  return {
    hover: true,
    film: (gl, again) => {
      const program = programs(gl)(FULL, SPREAD);
      return (f, w, h) => {
        const pics = pictures(
          gl,
          "spread",
          [{ src: spread }, { src: spreadMap, exact: true }],
          again,
        );
        if (!pics) return false;
        const v = view(
          1500 / 1040,
          f.w / f.h,
          0.74,
          f.px * 0.1 + Math.sin(f.t * 0.11) * 0.08,
          f.py * 0.1,
        );
        let pick = now;
        if (f.mouse) {
          const x = v[0] + (f.mouse[0] / f.w) * v[2];
          const y = v[1] + (f.mouse[1] / f.h) * v[3];
          let far = 0.09;
          for (const [px, py, id] of places as [number, number, number][]) {
            const m = Math.hypot((px - x) * 1.44, py - y);
            if (m < far) {
              far = m;
              pick = id;
            }
          }
        } else if (!f.still && f.t - changed > 2.4) pick = (now % 22) + 1;
        if (pick !== now) {
          before = now;
          now = pick;
          lit[1] = lit[0]!;
          lit[0] = 0;
          changed = f.t;
        }
        const ready = f.still ? 1 : smooth(1.2, 2, f.age);
        lit[0] = f.still ? 1 : damp(lit[0]!, ready, 5, f.dt);
        lit[1] = f.still ? 0 : damp(lit[1]!, 0, 6, f.dt);
        paint(gl, program, pics, w, h, () => {
          program.f("uView", ...v);
          program.f("uPair", now, before);
          program.f("uPick", lit[0]!, lit[1]!);
          program.f("uFocus", f.still ? 0 : 1 - smooth(0, 1.4, f.age));
          program.f("uTime", f.t);
        });
        return undefined;
      };
    },
  };
}

function sectionFilm(): Film {
  return {
    film: (gl, again) => {
      const program = programs(gl)(FULL, SECTION);
      return (f, w, h) => {
        const pics = pictures(gl, "section", [{ src: section }], again);
        if (!pics) return false;
        const x = Math.sin(f.t * 0.07) * 0.42 + f.px * 0.08;
        const y = Math.cos(f.t * 0.053) * 0.4 + f.py * 0.08;
        paint(gl, program, pics, w, h, () => {
          program.f("uView", ...view(1800 / 1240, f.w / f.h, 0.52, x, y));
          program.f("uScan", f.still ? 2 : ((f.t * 0.15) % 1.35) - 0.1);
          program.f("uFocus", f.still ? 0 : 1 - smooth(0, 1.4, f.age));
          program.f("uTime", f.t);
        });
        return undefined;
      };
    },
  };
}

export const micrograph = (kind: "karyotype" | "slide") =>
  kind === "karyotype" ? spreadFilm() : sectionFilm();
