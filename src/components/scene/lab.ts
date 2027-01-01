/**
 * The laboratory of the home page, after each of its eight stages.
 *
 * One cutaway model in true metres (12.8 by 8.8 m): four rooms, benches and the usual instruments,
 * without any maker's name. It was lit and photographed nine times by our own renderer, once after
 * every stage, always from the same two places. `<size>-<stage>.webp` is the picture. `-map.webp` tells for
 * each point how far the model covers the page (upper part), when it arrives and how high it lies
 * (lower part, left and right). So every piece can rise from the floor in its turn, and the whole
 * model can lean a little with the pointer. An illustration, not a building plan.
 */
import { clamp, damp, mix, smooth, type Film, type Project, type V3 } from "./engine";
import { FULL, HEAD, paint, pictures, programs } from "./gl";

const FILES = import.meta.glob<string>("../../assets/lab/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
});
const file = (name: string) => FILES[`../../assets/lab/${name}.webp`]!;

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * A camera of the photographs. It stands squarely in front of the model, so the long edges are level.
 * `up` is its height in degrees, `shape` the width of the picture by its height.
 */
const camera = (up: number, z: number, fov: number, shape: number) => {
  const a = (up * Math.PI) / 180;
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const eye: V3 = [0, AWAY * s, z + AWAY * c];
  const ahead: V3 = [0, -s, -c];
  const above: V3 = [0, c, -s];
  return { up: a, eye, ahead, above, half: Math.tan((fov * Math.PI) / 360), shape };
};
const AWAY = 28;
/** Narrow frames get a view from higher up, which fills them better. */
const CAMERAS = {
  wide: camera(44, -0.41184, 20.4188, 2200 / 1294),
  tall: camera(57, -0.11554, 21.6878, 1400 / 919),
};
type Shot = (typeof CAMERAS)["wide"];
const viewFor = (ratio: number) => (ratio < 1.5 ? "tall" : "wide");
/** The camera of the photograph for a frame of this shape; `half` is for the whole height of the frame. */
export const overview = (ratio: number) => {
  const shot = CAMERAS[viewFor(ratio)];
  return { ...shot, half: shot.half * Math.max(1, shot.shape / ratio) };
};

/**
 * Where a point of the model lies in the photograph, from 0 to 1 (y downwards), when the viewer steps
 * `lean` metres to the side. Level lines stay level.
 */
const place = (shot: Shot, p: V3, lean: number) => {
  const d: V3 = [p[0] - shot.eye[0], p[1] - shot.eye[1], p[2] - shot.eye[2]];
  const k = dot(d, shot.ahead);
  const x = (d[0] - lean) / k + lean / AWAY;
  return {
    x: 0.5 + x / (shot.half * shot.shape * 2),
    y: 0.5 - dot(d, shot.above) / (k * shot.half * 2),
  };
};

/** Each name stands on the front wall of its room. */
export const ROOMS: { name: string; at: V3 }[] = [
  { name: "Pre-PCR", at: [-4.6, 2.17, -0.95] },
  { name: "Post-PCR", at: [3.1, 2.17, -0.95] },
  { name: "Cytogenetics", at: [-2.6, 0.44, 4.4] },
  { name: "Records", at: [4.1, 0.44, 4.4] },
];

/** One way only: from the clean room through the hatch, never back. */
const FLOW = 9;
const flow = (k: number): V3 => [mix(-5.1, 3.7, k), 1.3, -2.7];

const PRINT = `${HEAD}in vec2 uv; out vec4 color;
uniform sampler2D uPic0, uPic1, uPic2, uPic3;
uniform vec4 uView; uniform float uLean, uStep, uSize, H, S; uniform vec3 E, F, U; uniform vec3 uFlow[${FLOW}];
float cover(sampler2D m, vec2 p){ return smoothstep(.03, .97, texture(m, vec2(p.x, p.y/1.5)).r); }
float order(sampler2D m, vec2 p){ return texelFetch(m, ivec2(vec2(p.x*.5, (1.+p.y*.5)/1.5)*vec2(textureSize(m,0))), 0).r; }
float high(sampler2D m, vec2 p){ return texture(m, vec2(.5+p.x*.5, (1.+p.y*.5)/1.5)).r*4.2-.5; }
// how far a point of the photograph moves when the viewer steps aside: near and far parts part a little
float aside(vec2 p, float h){
  vec3 d = F + vec3(1.,0.,0.)*(p.x*2.-1.)*H*S + U*(1.-p.y*2.)*H;
  return uLean*(1./${AWAY}. - d.y/(h-E.y))/(H*S*2.); // along F, d is one long
}
vec2 source(sampler2D m, vec2 p){ vec2 q = p; for(int i=0;i<5;i++) q.x = p.x - aside(q, high(m, clamp(q,.001,.999))); return clamp(q,.001,.999); }
void main(){
  vec2 p = uView.xy + vec2(uv.x, 1.-uv.y)*uView.zw;
  vec2 a = source(uPic1, p); vec4 c = vec4(texture(uPic0,a).rgb, cover(uPic1,a));
  if(uStep > 0.){
    vec2 b = source(uPic3, p); vec4 n = vec4(texture(uPic2,b).rgb, cover(uPic3,b)); float v = order(uPic3,b);
    if(v > .5){ // a new piece rises; a line of light runs along its edge
      float o = (v-.54)/.46, t = uStep*1.06; c = mix(c, n, smoothstep(o, o+.03, t));
      float l = exp(-pow((t-o-.015)/.016, 2.))*smoothstep(1., .9, uStep)*n.a; c.rgb += vec3(.24,.46,1.)*l*.42;
    } else { float o = v/.46*.62; c = mix(c, n, smoothstep(o, o+.36, uStep)); }
  }
  for(int i=0;i<${FLOW};i++){ vec2 d = (p-uFlow[i].xy)*vec2(S,1.)/uSize; float r = dot(d,d); c.rgb += uFlow[i].z*(vec3(.95,.98,1.)*exp(-r*9.)*.95 + vec3(.16,.42,1.)*exp(-r*1.1)*.6)*c.a; }
  color = min(c, 1.)*step(abs(p.x-.5), .4985)*step(abs(p.y-.5), .4985);
}`;

export type LabState = {
  /** stages done, 0 to 8 */
  stage: number;
};

export function labFilm(state: LabState, labels: (project: Project, shown: number) => void): Film {
  /** how many stages stand, with the part of the one being built */
  let now = -1;
  let lean = 0;
  return {
    film: (gl, again) => {
      const program = programs(gl)(FULL, PRINT);
      return (f, w, h) => {
        const ratio = f.w / f.h;
        const view = viewFor(ratio);
        const shot = CAMERAS[view];
        const size = view === "wide" && w < 1250 ? "small" : view;
        const get = (n: number) =>
          pictures(
            gl,
            `lab-${size}-${n}`,
            [{ src: file(`${size}-${n}`) }, { src: file(`${size}-${n}-map`) }],
            again,
          );
        // the stage that is asked for comes first, then its neighbours, then the rest
        const goal = state.stage;
        if (now < 0 || f.still) {
          if (!get(goal)) return false;
          now = goal;
        }
        const low = clamp(goal < now ? Math.ceil(now) - 1 : Math.floor(now), 0, 7);
        const [from, to] = [get(low), get(low + 1)];
        const ready = now === low ? from : now === low + 1 ? to : from && to;
        if (!f.still && from && to) for (let n = 0; n <= 8; n++) if (!get(n)) break;
        if (goal !== now && ((from && to) || f.still)) {
          const far = Math.abs(goal - now);
          const step = f.dt * (goal > now ? 0.62 : 1.5) * (1 + Math.max(0, far - 1) * 0.9);
          // one stage at a time, so that no picture is needed before it has arrived
          now =
            goal > now
              ? Math.min(goal, now + step, low + 1.001)
              : Math.max(goal, now - step, low - 0.001);
          if (Math.abs(goal - now) < 0.002) now = goal;
        }
        if (!ready) return false;
        const at = Math.min(Math.floor(now), 8);
        const base = get(at);
        const next = at < 8 ? get(at + 1) : base;
        if (!base) return false;
        const part = next ? now - at : 0;

        // the whole model always fits; it leans with the pointer
        lean = f.still ? 0 : damp(lean, Math.sin(f.t * 0.3) * 0.35 + f.px * 0.8, 3, f.dt);
        const vw = Math.max(1, ratio / shot.shape);
        const vh = Math.max(1, shot.shape / ratio);
        const x = (1 - vw) / 2;
        const y = (1 - vh) / 2;

        paint(gl, program, [...base, ...(next ?? base)], w, h, () => {
          program.f("uView", x, y, vw, vh);
          program.f("uLean", lean);
          program.f("H", shot.half);
          program.f("S", shot.shape);
          program.f("E", ...shot.eye);
          program.f("F", ...shot.ahead);
          program.f("U", ...shot.above);
          program.f("uStep", part);
          program.f("uSize", 0.0085);
          const run = smooth(2.8, 3, now);
          for (let i = 0; i < FLOW; i++) {
            const k = ((f.still ? 0 : f.t * 0.05) + i / FLOW) % 1;
            const p = place(shot, flow(k), lean);
            // out of sight for a moment behind the wall with the hatch
            const wall = smooth(0.06, 0.02, Math.abs(k - 0.44));
            const ends = smooth(0, 0.08, k) * smooth(1, 0.92, k);
            program.f(`uFlow[${i}]`, p.x, p.y, run * ends * (1 - wall));
          }
        });
        labels(
          (p) => {
            const q = place(shot, p, lean);
            return { x: ((q.x - x) / vw) * f.w, y: ((q.y - y) / vh) * f.h, z: 0 };
          },
          clamp(now - 2),
        );
        return undefined;
      };
    },
  };
}
