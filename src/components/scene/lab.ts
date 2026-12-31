/**
 * The laboratory of the home page, after each of its eight stages.
 *
 * One cutaway model in true metres (12.8 by 8.8 m): four rooms, benches and the usual instruments,
 * without any maker's name. It was lit and photographed nine times by our own renderer, once after
 * every stage, always from the same place. `<size>-<stage>.webp` is the picture. `-map.webp` tells for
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

/** The camera of the photographs. */
const EYE: V3 = [-5.4, 22.4, 22.2];
const AT: V3 = [0.22, 0, 0.36];
const FOV = 21.3;
const SHAPE = 1.6;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const AHEAD = unit(sub(AT, EYE));
const RIGHT = unit(cross(AHEAD, [0, 1, 0]));
const UP = cross(RIGHT, AHEAD);
const HALF = Math.tan((FOV * Math.PI) / 360);

/** Where a point of the turned model lies in the photograph, from 0 to 1 (y downwards). */
const place = (p: V3, yaw: number) => {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const [x, z] = [p[0] - AT[0], p[2] - AT[2]];
  const d = sub([AT[0] + c * x + s * z, p[1], AT[2] - s * x + c * z], EYE);
  const k = dot(d, AHEAD) * HALF;
  return { x: 0.5 + dot(d, RIGHT) / (k * SHAPE * 2), y: 0.5 - dot(d, UP) / (k * 2) };
};

/** Each name stands on the front wall of its room. */
export const ROOMS: { name: string; at: V3 }[] = [
  { name: "Pre-PCR", at: [-4.6, 2.17, -0.95] },
  { name: "Post-PCR", at: [3.1, 2.17, -0.95] },
  { name: "Cytogenetics", at: [-2.6, 0.44, 4.4] },
  { name: "Records", at: [4.1, 0.44, 4.4] },
];

/** The part of the model that a stage is about, and how close to go where the frame is tall. */
const LOOK: { at: V3; close: number }[] = [
  { at: [0, 0, 0], close: 1 },
  { at: [0, 0, 0], close: 1 },
  { at: [-3.6, 1.2, -0.2], close: 1.5 },
  { at: [0, 0, 0], close: 1 },
  { at: [3.6, 0.8, 2.2], close: 1.6 },
  { at: [-0.4, 1, -3], close: 1.3 },
  { at: [-2.6, 0.8, 2.3], close: 1.5 },
  { at: [0, 0, 0], close: 1 },
  { at: [0, 0, 0], close: 1 },
];

/** One way only: from the clean room through the hatch, never back. */
const FLOW = 9;
const flow = (k: number): V3 => [mix(-5.1, 3.7, k), 1.3, -2.7];

const v3 = (v: V3) => `vec3(${v.map((x) => x.toFixed(6)).join(",")})`;
const PRINT = `${HEAD}in vec2 uv; out vec4 color;
uniform sampler2D uPic0, uPic1, uPic2, uPic3;
uniform vec4 uView; uniform float uYaw, uStep, uSize; uniform vec3 uFlow[${FLOW}];
const vec3 E = ${v3(EYE)}, A = ${v3(AT)}, F = ${v3(AHEAD)}, R = ${v3(RIGHT)}, U = ${v3(UP)};
const float H = ${HALF.toFixed(6)}, S = ${SHAPE};
float cover(sampler2D m, vec2 p){ return smoothstep(.03, .97, texture(m, vec2(p.x, p.y/1.5)).r); }
float order(sampler2D m, vec2 p){ return texelFetch(m, ivec2(vec2(p.x*.5, (1.+p.y*.5)/1.5)*vec2(textureSize(m,0))), 0).r; }
float high(sampler2D m, vec2 p){ return texture(m, vec2(.5+p.x*.5, (1.+p.y*.5)/1.5)).r*4.2-.5; }
// where a point of the photograph lies after the model has turned
vec2 turned(vec2 p, float h){
  vec3 d = F + R*(p.x*2.-1.)*H*S + U*(1.-p.y*2.)*H;
  vec3 q = E + d*((h-E.y)/d.y) - A; float c = cos(uYaw), s = sin(uYaw);
  q = vec3(c*q.x+s*q.z, q.y, -s*q.x+c*q.z) + A - E; float k = dot(q,F)*H;
  return vec2(.5+dot(q,R)/(k*S*2.), .5-dot(q,U)/(k*2.));
}
vec2 source(sampler2D m, vec2 p){ vec2 q = p; for(int i=0;i<5;i++) q += p - turned(q, high(m, clamp(q,.001,.999))); return clamp(q,.001,.999); }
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
  let yaw = 0;
  const look = { x: 0.5, y: 0.5, zoom: 1 };
  return {
    film: (gl, again) => {
      const program = programs(gl)(FULL, PRINT);
      return (f, w, h) => {
        const size = w * Math.max(1, SHAPE / (w / h)) > 1300 && f.w > 640 ? "wide" : "small";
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

        // the whole model fits; in a tall frame the view moves closer for some stages
        const ratio = f.w / f.h;
        const tall = clamp((SHAPE / ratio - 1) / 0.5);
        const target = LOOK[goal]!;
        const zoom = mix(1, target.close, tall);
        const mid = place(target.at, 0);
        const near = zoom > 1 ? 1 : 0;
        const calm = f.still ? 1000 : 1.7;
        look.zoom = damp(look.zoom, zoom, calm, f.dt);
        look.x = damp(look.x, near ? mid.x : 0.5, calm, f.dt);
        look.y = damp(look.y, near ? mid.y : 0.5, calm, f.dt);
        yaw = f.still ? 0 : damp(yaw, Math.sin(f.t * 0.3) * 0.009 + f.px * 0.02, 3, f.dt);
        const vw = Math.max(1, ratio / SHAPE) / look.zoom;
        const vh = Math.max(1, SHAPE / ratio) / look.zoom;
        const inside = (c: number, v: number) => (v >= 1 ? 0.5 : clamp(c, v / 2, 1 - v / 2));
        const x = inside(look.x, vw) - vw / 2;
        const y = inside(look.y, vh) - vh / 2;

        paint(gl, program, [...base, ...(next ?? base)], w, h, () => {
          program.f("uView", x, y, vw, vh);
          program.f("uYaw", yaw);
          program.f("uStep", part);
          program.f("uSize", 0.0085);
          const run = smooth(2.8, 3, now);
          for (let i = 0; i < FLOW; i++) {
            const k = ((f.still ? 0 : f.t * 0.05) + i / FLOW) % 1;
            const p = place(flow(k), yaw);
            // out of sight for a moment behind the wall with the hatch
            const wall = smooth(0.06, 0.02, Math.abs(k - 0.44));
            const ends = smooth(0, 0.08, k) * smooth(1, 0.92, k);
            program.f(`uFlow[${i}]`, p.x, p.y, run * ends * (1 - wall));
          }
        });
        labels(
          (p) => {
            const q = place(p, yaw);
            return { x: ((q.x - x) / vw) * f.w, y: ((q.y - y) / vh) * f.h, z: 0 };
          },
          clamp(now - 2),
        );
        return undefined;
      };
    },
  };
}
