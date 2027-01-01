/**
 * A walk through the finished laboratory, at eye level.
 *
 * It is the same computed model as the photographs in lab.ts, completed with full walls, windows and
 * a ceiling (`walk.bin`, `walk.webp`; walk.py makes both). The light in the rooms was worked out
 * beforehand for every corner of the model; what shines and reflects is added here while walking.
 * The first picture has exactly the camera of the photograph, so the walk begins inside the overview.
 */
import modelFile from "../../assets/lab/walk.bin?url";
import sheetFile from "../../assets/lab/walk.webp?url";
import { clamp, damp, mix, smooth, type V3 } from "./engine";
import { HEAD, programs } from "./gl";
import { overview } from "./lab";

/* ---------- the model ---------- */

type Model = {
  corners: number;
  place: Uint16Array;
  look: Uint8Array;
  solid: Uint32Array;
  glass: Uint32Array;
  signs: number;
  signPlace: Uint16Array;
  signSpot: Uint16Array;
  signLook: Uint8Array;
  materials: number[][];
  lamps: number[][];
  floor: Floor;
  sheet: ImageBitmap;
};
/** The floor in squares; `free` is 1 where a visitor can stand. */
type Floor = { x: number; z: number; step: number; w: number; h: number; free: Uint8Array };

export const canWalk = () =>
  typeof DecompressionStream !== "undefined" && typeof WebGL2RenderingContext !== "undefined";

let loading: Promise<Model> | undefined;
export const loadModel = () =>
  (loading ??= read().catch((e) => {
    loading = undefined;
    throw e;
  }));

async function read(): Promise<Model> {
  const [packed, picture] = await Promise.all([fetch(modelFile), fetch(sheetFile)]);
  if (!packed.ok || !picture.ok || !packed.body) throw new Error("The model did not arrive");
  const [data, sheet] = await Promise.all([
    new Response(packed.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(),
    picture.blob().then((b) => createImageBitmap(b)),
  ]);
  const size = new DataView(data).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))) as {
    n: number;
    i: number;
    t: number;
    m: number[][];
    lamps: number[][];
    free: [number, number, number, number, number];
  };
  let at = 4 + size;
  const words = (n: number) => {
    const a = new Uint16Array(data, at, n);
    at += n * 2;
    return a;
  };
  const bytes = (n: number) => {
    const a = new Uint8Array(data, at, n);
    at += n;
    return a;
  };
  const { n } = head;
  const code = words(head.i);
  const xyz = [words(n), words(n), words(n)];
  const signPlace = words(head.t * 3);
  const signSpot = words(head.t * 2);
  const small = Array.from({ length: 7 }, () => bytes(n)); // two for the direction, three for light, material, group
  // every list holds the step from one corner to the next
  const place = new Uint16Array(n * 4);
  const look = new Uint8Array(n * 8);
  xyz.forEach((a, k) => {
    for (let i = 0, v = 0; i < n; i++) place[i * 4 + k] = v = (v + a[i]!) & 65535;
  });
  small.forEach((a, k) => {
    for (let i = 0, v = 0; i < n; i++) look[i * 8 + k] = v = (v + a[i]!) & 255;
  });
  for (let i = 0; i < n; i++) place[i * 4 + 3] = look[i * 8 + 5]! + look[i * 8 + 6]! * 256;
  const solid = new Uint32Array(head.i);
  const glass: number[] = [];
  let s = 0;
  for (let i = 0, top = 0; i < head.i; i += 3) {
    const t = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      t[k] = top - code[i + k]!;
      top = Math.max(top, t[k]! + 1);
    }
    if (head.m[look[t[0]! * 8 + 5]!]![9] === 9) glass.push(...t);
    else for (const v of t) solid[s++] = v;
  }
  const light = bytes(head.t * 3);
  const kind = bytes(head.t);
  const signLook = new Uint8Array(head.t * 4);
  for (let i = 0; i < head.t; i++)
    signLook.set([light[i * 3]!, light[i * 3 + 1]!, light[i * 3 + 2]!, kind[i]!], i * 4);
  const [x, z, step, w, h] = head.free;
  const bits = bytes(Math.ceil((w * h) / 8));
  const free = Uint8Array.from({ length: w * h }, (_, i) => (bits[i >> 3]! >> (i & 7)) & 1);
  return {
    corners: n,
    place,
    look,
    solid: solid.slice(0, s),
    glass: Uint32Array.from(glass),
    signs: head.t,
    signPlace: signPlace.slice(),
    signSpot: signSpot.slice(),
    signLook,
    materials: head.m,
    lamps: head.lamps,
    floor: { x, z, step, w, h, free },
    sheet,
  };
}

/* ---------- rooms and ways ---------- */

const [BACK, FRONT, LEFT, RIGHT] = [-0.95, 0.75, -1.55, 1.75]; // the inner walls
/** 0 corridor, 1 Pre-PCR, 2 Post-PCR, 3 Cytogenetics, 4 Records: the order of TOUR */
export const roomAt = (x: number, z: number) =>
  z < BACK ? (x < LEFT ? 1 : 2) : z > FRONT ? (x < RIGHT ? 3 : 4) : 0;
const inDoor = (x: number, z: number) =>
  Math.abs(z - BACK) < 0.3
    ? (x > -3.05 && x < -2.1) || (x > 4.75 && x < 5.75)
    : (x > 0.15 && x < 1.15) || (x > 4.75 && x < 5.75);

type Spot = [x: number, z: number];

function ways(floor: Floor) {
  const { w, h, step, free } = floor;
  const cell = (x: number, z: number) => {
    const i = Math.floor((x - floor.x) / step);
    const k = Math.floor((z - floor.z) / step);
    return i < 0 || k < 0 || i >= w || k >= h ? -1 : k * w + i;
  };
  const spot = (c: number): Spot => [
    floor.x + ((c % w) + 0.5) * step,
    floor.z + (Math.floor(c / w) + 0.5) * step,
  ];
  const open = (x: number, z: number) => free[cell(x, z)] === 1;
  const clear = (a: Spot, b: Spot) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (step * 0.5));
    for (let i = 1; i <= n; i++)
      if (!open(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n))) return false;
    return true;
  };
  /** The free place with the lowest `cost`. */
  const best = (cost: (x: number, z: number) => number): Spot => {
    let [low, at] = [Infinity, 0];
    for (let c = 0; c < free.length; c++) {
      if (!free[c]) continue;
      const v = cost(...spot(c));
      if (v < low) [low, at] = [v, c];
    }
    return spot(at);
  };
  /** The shortest way from a to b around the furniture, in straight pieces. */
  const way = (a: Spot, b: Spot): Spot[] => {
    const [from, to] = [cell(...a), cell(...b)];
    if (from < 0 || to < 0 || !free[to]) return [];
    const near = new Int32Array(w * h).fill(-1);
    const row = [to];
    near[to] = to;
    for (let i = 0; i < row.length && near[from]! < 0; i++) {
      const c = row[i]!;
      for (const d of [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1]) {
        const e = c + d;
        if (!free[e] || near[e]! >= 0) continue;
        near[e] = c;
        row.push(e);
      }
    }
    if (near[from]! < 0) return [];
    const path: Spot[] = [];
    for (let c = from; c !== to;) path.push(spot((c = near[c]!)));
    const short: Spot[] = [];
    let here = a;
    for (let i = 0; i < path.length;) {
      let k = i;
      for (let j = i; j < path.length; j += 2) if (clear(here, path[j]!)) k = j;
      if (clear(here, path.at(-1)!)) k = path.length - 1;
      short.push((here = path[k]!));
      i = k + 1;
    }
    return short;
  };
  return { open, best, way };
}

/* ---------- pictures ---------- */

const TOP = 2.72;
const COMMON = `${HEAD}uniform mat4 uSee; uniform vec3 uEye; uniform float uGrow, uDoor, uMarks;
const vec3 LOW = vec3(-8., -.5, -5.5); // the corner of the model's space, 16 m wide
`;
const BODY = `${COMMON}layout(location=0) in vec4 aPlace; layout(location=1) in vec2 aTurn; layout(location=2) in vec3 aLight;
uniform highp sampler2D uStuff;
out vec3 P, N, L; flat out vec4 A, B; flat out vec3 G; flat out float O;
void main(){
  int id = int(aPlace.w+.5), m = id&255, g = id>>8;
  vec3 p = LOW + aPlace.xyz*(16./65535.);
  vec3 n = vec3(aTurn, 1.-abs(aTurn.x)-abs(aTurn.y)); if(n.z < 0.) n.xy = (1.-abs(n.yx))*vec2(n.x<0.?-1.:1., n.y<0.?-1.:1.); n = normalize(n);
  O = 0.;
  if(g == 1) p.y = 2.172+(p.y-2.172)*uGrow;
  if(g == 5) p.y = .442+(p.y-.442)*uGrow;
  if(g == 2){ vec2 q = p.xz-vec2(-6.4,-.67); float c = cos(uDoor), s = sin(uDoor); mat2 r = mat2(c,-s,s,c); p.xz = vec2(-6.4,-.67)+r*q; n.xz = r*n.xz; }
  if(g == 4) O = uMarks;
  A = texelFetch(uStuff, ivec2(0,m), 0); B = texelFetch(uStuff, ivec2(1,m), 0); G = texelFetch(uStuff, ivec2(2,m), 0).rgb;
  P = p; N = n; vec3 l = aLight*aLight*4.; float e = dot(l,vec3(.3,.6,.1)); L = l*pow(max(e,.001)/1.25,.45); // a little more depth in the shadows
  gl_Position = uSee*vec4(p,1.);
  bool gone = (g == 3 && uEye.y > ${TOP - 0.02}) || (g == 4 && uMarks > .99) || (g == 6 && uGrow > .6) || ((g == 1 || g == 5) && uGrow < .01);
  if(gone) gl_Position = vec4(2.,2.,2.,1.);
}`;
const TONE = `vec3 tone(vec3 c){ c = max(c,0.)*.58; c = c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.), vec3(1./2.2)); }
`;
const STUFF = `${COMMON}${TONE}in vec3 P, N, L; flat in vec4 A, B; flat in vec3 G; flat in float O; out vec4 color;
uniform sampler2D uLamps, uMirror; uniform vec3 uPass; // 1 while the mirror picture is painted; width and height of the picture (0 = no mirror)
float room(vec2 p){ return p.y < ${BACK} ? (p.x < ${LEFT} ? 1. : 2.) : p.y > ${FRONT} ? (p.x < ${RIGHT} ? 3. : 4.) : 0.; }
float rnd(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float soft(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x), mix(rnd(i+vec2(0,1)),rnd(i+vec2(1,1)),f.x), f.y); }
void main(){
  if(O > rnd(gl_FragCoord.xy) || (uPass.x > .5 && P.y < .02)) discard;
  float rough = A.w, metal = B.x, kind = B.z; vec3 paint = A.rgb, v = uEye-P; float far = length(v); v /= far;
  vec3 n = normalize(N); if(dot(n,v) < 0.) n = -n;
  float px = far*.0016;
  if(kind == 1.){ // the drawing under the model
    vec2 g = abs(fract(P.xz*2.+.5)-.5)/2., b = abs(fract(P.xz*.5+.5)-.5)*2.; color = vec4(tone(vec3(.012,.055,.42)+vec3(.05,.09,.2)*(.35*smoothstep(px*2.,px,min(g.x,g.y))+.5*smoothstep(px*2.5,px,min(b.x,b.y)))),1.); return;
  }
  if(kind == 2.){ // oak
    vec2 q = abs(n.y) > .6 ? P.xz : abs(n.x) > .6 ? P.yz*vec2(1.,1.) : P.yx; float k = soft(q*vec2(3.,70.))*.5+soft(q*vec2(9.,230.))*.3+soft(q*vec2(1.2,14.))*.2; paint *= mix(vec3(.74,.70,.64), vec3(1.12), mix(k,.5,smoothstep(1.5,7.,far)));
  }
  if(kind == 3.){ // sheet flooring: fine flecks and welded joints every 2 m
    float k = soft(P.xz*70.)*.6+soft(P.xz*23.)*.4; paint *= vec3(.62,.69,.80); paint *= 1.+(k-.5)*.16*smoothstep(6.,1.,far); vec2 j = abs(fract(P.xz/vec2(2.,2.4)+.27)-.5)*vec2(2.,2.4); paint *= 1.-.10*smoothstep(.004+px,.002,min(j.x,j.y)); rough = .2;
  }
  float nv = max(dot(n,v),0.), light = dot(L,vec3(.3,.6,.1));
  vec3 f0 = mix(vec3(B.y), paint, metal), shine = f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
  vec3 r = reflect(-v,n), glow;
  float here = room(P.xz+n.xz*.08);
  if(r.y > .03){
    float t = (${TOP}-P.y)/r.y; vec2 q = P.xz+r.xz*t; float lod = rough*4.+log2(1.+t*rough*4.);
    float lamp = textureLod(uLamps, (q-vec2(-6.6,-4.6))/vec2(13.2,9.2), lod).r*step(abs(room(q)-here),.5);
    glow = mix(vec3(.62), vec3(.85), smoothstep(.0,.6,r.y))+lamp*vec3(11.,11.1,10.9);
  } else glow = mix(vec3(.62), vec3(.42), smoothstep(.03,-.5,r.y));
  glow *= clamp(light,.12,1.3)*mix(.75,1.,uGrow);
  if(kind == 3. && uPass.y > 0. && n.y > .9){ // the room stands upside down in the polished floor, softer with distance
    vec2 s = gl_FragCoord.xy/uPass.yz; vec3 m = textureLod(uMirror, s, 1.6).rgb*.5+textureLod(uMirror, s, 3.4).rgb*.5; m *= m; m = m/max(1.12-m,.12); glow = mix(glow, m*1.1, .85*uGrow);
  }
  if(kind == 9. && P.z > 4.3){ // satin windows let daylight in and keep the street out
    color = vec4(tone(vec3(.86,.98,1.12)*mix(1.5,2.5,smoothstep(.95,2.2,P.y))),1.)*mix(.35,.97,uGrow); return;
  }
  if(kind == 9.){ vec3 c = tone(shine*glow*1.3+vec3(.01,.018,.022)); float a = clamp(.07+shine.g*.75,0.,.8); color = vec4(c*max(a,.35),a); return; }
  vec3 c = paint*(1.-metal)*L*(1.-shine)+shine*glow+G*.9;
  color = vec4(tone(c),1.);
}`;
const SIGN = `${COMMON}layout(location=0) in vec3 aPlace; layout(location=1) in vec2 aSpot; layout(location=2) in vec4 aLight; out vec2 S; out vec3 L; flat out float K;
void main(){ S = aSpot; L = aLight.rgb*aLight.rgb*4.; K = aLight.a; gl_Position = uSee*vec4(LOW+aPlace*16.,1.); }`;
const PRINT = `${COMMON}${TONE}in vec2 S; in vec3 L; flat in float K; out vec4 color; uniform sampler2D uSheet;
void main(){ vec3 c = pow(texture(uSheet,S).rgb, vec3(2.2)); color = vec4(tone(K > .5 ? c*1.9+.02 : c*L),1.); }`;

/* ---------- the walk ---------- */

export type Mark = { x: number; y: number; near: number };
export type WalkEvents = {
  /** after every new picture: the room, the place and direction of the visitor, the markers in the window */
  seen: (now: { room: number; x: number; z: number; yaw: number; marks: (Mark | null)[] }) => void;
  /** the way in is over and the visitor can walk */
  arrived: () => void;
  /** the first step or turn of the visitor's own */
  moved: () => void;
  /** the picture cannot be shown any more */
  lost: () => void;
};
type Pose = { eye: V3; yaw: number; pitch: number; tan: number; sx: number; sy: number };

const EYES = 1.62;
const RAD = Math.PI / 180;
/** a smooth curve through values at given times */
const curve = (keys: [number, ...number[]][], t: number) => {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1]![0]) i++;
  const [a, b] = [keys[i]!, keys[i + 1]!];
  const [o, p] = [keys[i - 1] ?? a, keys[i + 2] ?? b];
  const d = b[0] - a[0];
  const k = clamp((t - a[0]) / d);
  return a.slice(1).map((v, c) => {
    const [w, before, after] = [b[c + 1]!, o[c + 1]!, p[c + 1]!];
    const m0 = i ? ((w - before) / (b[0] - o[0])) * d : 0;
    const m1 = p === b ? 0 : ((after - v) / (p[0] - a[0])) * d;
    const [k2, k3] = [k * k, k * k * k];
    return (
      v * (2 * k3 - 3 * k2 + 1) + m0 * (k3 - 2 * k2 + k) + w * (3 * k2 - 2 * k3) + m1 * (k3 - k2)
    );
  });
};
const towards = (from: V3, to: readonly number[]) => {
  const [x, y, z] = [to[0]! - from[0], to[1]! - from[1], to[2]! - from[2]];
  return { yaw: Math.atan2(x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) };
};
/** the shorter way round */
const turnTo = (from: number, to: number) => {
  const d = (((to - from) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2);
  return from + d - Math.PI;
};

export function startWalk(
  canvas: HTMLCanvasElement,
  model: Model,
  stops: V3[],
  frame: () => DOMRect | undefined,
  calm: boolean,
  tell: WalkEvents,
) {
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: "high-performance",
  });
  if (!gl) return null;
  const make = programs(gl);
  const [stuff, print] = [make(BODY, STUFF), make(SIGN, PRINT)];
  const body = gl.createVertexArray();
  gl.bindVertexArray(body);
  const fill = (data: ArrayBufferView<ArrayBuffer>, target: number = gl.ARRAY_BUFFER) => {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, data, gl.STATIC_DRAW);
  };
  const attribute = (
    i: number,
    size: number,
    type: number,
    norm: boolean,
    step: number,
    at = 0,
  ) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, type, norm, step, at);
  };
  fill(model.place as Uint16Array<ArrayBuffer>);
  attribute(0, 4, gl.UNSIGNED_SHORT, false, 8);
  fill(model.look as Uint8Array<ArrayBuffer>);
  attribute(1, 2, gl.BYTE, true, 8);
  attribute(2, 3, gl.UNSIGNED_BYTE, true, 8, 2);
  const parts = new Uint32Array(model.solid.length + model.glass.length);
  parts.set(model.solid);
  parts.set(model.glass, model.solid.length);
  fill(parts, gl.ELEMENT_ARRAY_BUFFER);
  const signs = gl.createVertexArray();
  gl.bindVertexArray(signs);
  fill(model.signPlace as Uint16Array<ArrayBuffer>);
  attribute(0, 3, gl.UNSIGNED_SHORT, true, 6);
  fill(model.signSpot as Uint16Array<ArrayBuffer>);
  attribute(1, 2, gl.UNSIGNED_SHORT, true, 4);
  fill(model.signLook as Uint8Array<ArrayBuffer>);
  attribute(2, 4, gl.UNSIGNED_BYTE, true, 4);
  gl.bindVertexArray(null);

  const texture = (unit: number, small: number, large: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, large);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  // colour and roughness; metal, mirror, kind; own light
  texture(0, gl.NEAREST, gl.NEAREST);
  const count = model.materials.length;
  const table = new Float32Array(count * 12);
  model.materials.forEach(([r, g, b, rough, metal, f0, er, eg, eb, kind], i) =>
    table.set([r!, g!, b!, rough!, metal!, f0!, kind!, 0, er!, eg!, eb!, 0], i * 12),
  );
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 3, count, 0, gl.RGBA, gl.FLOAT, table);
  // the lamps in the ceiling, for reflections
  texture(1, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  const [lw, lh] = [512, 356];
  const lamps = new Uint8Array(lw * lh);
  for (const [x, z, a, b] of model.lamps as [number, number, number, number][])
    for (let k = 0; k < lh; k++)
      for (let i = 0; i < lw; i++) {
        const dx = Math.abs(((i + 0.5) / lw) * 13.2 - 6.6 - x);
        const dz = Math.abs(((k + 0.5) / lh) * 9.2 - 4.6 - z);
        if (dx < a && dz < b) lamps[k * lw + i] = 255;
      }
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, lw, lh, 0, gl.RED, gl.UNSIGNED_BYTE, lamps);
  gl.generateMipmap(gl.TEXTURE_2D);
  texture(2, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, model.sheet);
  gl.generateMipmap(gl.TEXTURE_2D);
  const finer = gl.getExtension("EXT_texture_filter_anisotropic");
  if (finer) gl.texParameterf(gl.TEXTURE_2D, finer.TEXTURE_MAX_ANISOTROPY_EXT, 8);

  // the room seen in the floor, at a third of the size; phones do without
  const mirror = gl.createFramebuffer();
  const depth = gl.createRenderbuffer();
  let [mw, mh] = [0, 0];
  texture(3, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  const picture = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture;
  const mirrorSize = (w: number, h: number) => {
    if (w === mw && h === mh) return;
    [mw, mh] = [w, h];
    gl.activeTexture(gl.TEXTURE3);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  };

  const floor = ways(model.floor);
  const touch = window.matchMedia("(pointer: coarse)").matches;
  let [width, height] = [1, 1];
  let scale = Math.min(window.devicePixelRatio || 1, touch ? 1.6 : 2);
  const wide = () => {
    // about 74 degrees from side to side on a desktop, never too narrow on a phone
    const ratio = width / height;
    return clamp(0.86 / ratio, 0.56, 0.86);
  };

  // the visitor
  let mode: "in" | "walk" | "out" = "in";
  let x = -5.3;
  let z = -0.1;
  let yaw = 90 * RAD;
  let pitch = -2 * RAD;
  let [vx, vz] = [0, 0];
  let part = 0; // of the flight
  let path: Spot[] = [];
  let aim: { yaw: number; pitch: number } | null = null; // to look at
  let whole = 0; // length of the way, to look ahead while walking
  let touched = false;
  const keys = new Set<string>();
  const pad = { x: 0, y: 0 };
  let done: (() => void) | null = null;
  let last: Pose | null = null;

  const own = () => {
    if (!touched) tell.moved();
    touched = true;
    path = [];
    aim = null;
  };

  /** The camera of the photograph, for a window of which the photograph fills only a part. */
  const outside = (): Pose => {
    const box = frame() ?? new DOMRect(0, 0, width, height);
    const { eye, half, up } = overview(box.width / box.height);
    return {
      eye,
      yaw: 0,
      pitch: -up,
      tan: half * (height / box.height),
      sx: ((box.left + box.width / 2) / width) * 2 - 1,
      sy: 1 - ((box.top + box.height / 2) / height) * 2,
    };
  };
  const inside = (): Pose => ({ eye: [x, EYES, z], yaw, pitch, tan: wide(), sx: 0, sy: 0 });
  /** From the overview through the entrance. */
  const flight = (t: number): Pose => {
    const a = outside();
    const far = curve(
      [
        [0, ...a.eye],
        [0.44, -10.4, 7.4, 6.2],
        [0.68, -9.3, 2.35, 0.9],
        [0.84, -7.6, EYES, -0.06],
        [1, -5.3, EYES, -0.1],
      ],
      t,
    ) as unknown as V3;
    const reach = a.eye[1] / Math.sin(-a.pitch);
    const aimAt = curve(
      [
        [0, 0, a.eye[1] - Math.sin(-a.pitch) * reach, a.eye[2] - Math.cos(a.pitch) * reach],
        [0.44, -3.4, 0.6, 0.1],
        [0.68, -3.2, 1.3, -0.1],
        [0.84, -1, 1.5, -0.1],
        [1, 1, EYES - 0.22, -0.1],
      ],
      t,
    );
    const open = smooth(0.05, 0.75, t);
    return {
      eye: far,
      ...towards(far, aimAt),
      tan: Math.exp(mix(Math.log(a.tan), Math.log(wide()), open)),
      sx: a.sx * (1 - smooth(0, 0.5, t)),
      sy: a.sy * (1 - smooth(0, 0.5, t)),
    };
  };
  let start: Pose | null = null;
  /** Straight up through the ceiling and back to the overview. */
  const back = (t: number): Pose => {
    const b = outside();
    const a = start!;
    const k = smooth(0, 1, t);
    const lift = smooth(0, 0.75, t);
    const side = smooth(0.12, 1, t);
    return {
      eye: [
        mix(a.eye[0], b.eye[0], side),
        mix(a.eye[1], b.eye[1], lift),
        mix(a.eye[2], b.eye[2], side),
      ],
      yaw: mix(a.yaw, turnTo(a.yaw, b.yaw), smooth(0, 0.8, t)),
      pitch: mix(a.pitch, b.pitch, smooth(0, 0.7, t)),
      tan: Math.exp(mix(Math.log(a.tan), Math.log(b.tan), k)),
      sx: b.sx * side,
      sy: b.sy * side,
    };
  };

  const axes = (p: Pose) => {
    const [s, c, u, d] = [Math.sin(p.yaw), Math.cos(p.yaw), Math.sin(p.pitch), Math.cos(p.pitch)];
    const ahead: V3 = [d * s, u, -d * c];
    const right: V3 = [c, 0, s];
    const above: V3 = [-u * s, d, u * c];
    return { ahead, right, above };
  };
  const see = (p: Pose) => {
    const { ahead, right, above } = axes(p);
    const far = 90;
    const near = Math.max(0.05, p.eye[1] - 6); // high above, nothing is close
    const [kx, ky] = [1 / (p.tan * (width / height)), 1 / p.tan];
    const [A, B] = [(far + near) / (far - near), (-2 * far * near) / (far - near)];
    const rows = [
      right.map((v, i) => v * kx + p.sx * ahead[i]!),
      above.map((v, i) => v * ky + p.sy * ahead[i]!),
      ahead.map((v) => v * A),
      [...ahead],
    ];
    const m = new Float32Array(16);
    rows.forEach((r, j) => {
      for (let i = 0; i < 3; i++) m[i * 4 + j] = r[i]!;
      m[12 + j] = -(r[0]! * p.eye[0] + r[1]! * p.eye[1] + r[2]! * p.eye[2]) + (j === 2 ? B : 0);
    });
    return m;
  };
  const project = (m: Float32Array, p: V3) => {
    const [a, b, w] = [0, 1, 3].map(
      (j) => m[j]! * p[0] + m[4 + j]! * p[1] + m[8 + j]! * p[2] + m[12 + j]!,
    ) as [number, number, number];
    return { x: ((a / w + 1) / 2) * width, y: ((1 - b / w) / 2) * height, far: w };
  };

  const draw = (p: Pose, grow: number, door: number, marks: number) => {
    const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    const m = see(p);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    const set = (q: typeof stuff, view: Float32Array, eye: V3) => {
      q.use();
      q.m("uSee", view);
      q.f("uEye", ...eye);
      q.f("uGrow", grow);
      q.f("uDoor", door);
      q.f("uMarks", marks);
    };
    const glossy = !touch && grow > 0.05 && scale >= 1;
    stuff.use();
    stuff.i("uStuff", 0);
    stuff.i("uLamps", 1);
    stuff.i("uMirror", 3);
    gl.bindVertexArray(body);
    if (glossy) {
      const under = m.map((v, i) => (i >= 4 && i < 8 ? -v : v)); // the world upside down below the floor
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror);
      mirrorSize(Math.ceil(w / 3), Math.ceil(h / 3));
      gl.viewport(0, 0, mw, mh);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      set(stuff, under, [p.eye[0], -p.eye[1], p.eye[2]]);
      stuff.f("uPass", 1, 0, 0);
      // a texture cannot be read while it is painted
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.drawElements(gl.TRIANGLES, model.solid.length, gl.UNSIGNED_INT, 0);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    set(print, m, p.eye);
    set(stuff, m, p.eye);
    stuff.f("uPass", 0, glossy ? w : 0, glossy ? h : 0);
    gl.drawElements(gl.TRIANGLES, model.solid.length, gl.UNSIGNED_INT, 0);
    print.use();
    print.i("uSheet", 2);
    gl.bindVertexArray(signs);
    gl.drawArrays(gl.TRIANGLES, 0, model.signs);
    stuff.use();
    gl.bindVertexArray(body);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, model.glass.length, gl.UNSIGNED_INT, model.solid.length * 4);
    gl.depthMask(true);
    const room = roomAt(p.eye[0], p.eye[2]);
    tell.seen({
      room,
      x: p.eye[0],
      z: p.eye[2],
      yaw: p.yaw,
      marks: stops.map((s) => {
        if (mode !== "walk" || roomAt(s[0], s[2]) !== room) return null;
        const q = project(m, s);
        const [mx, my] = [20, 60];
        if (q.far < 0.3 || q.x < mx || q.x > width - mx || q.y < my || q.y > height - 90)
          return null;
        return { x: q.x, y: q.y, near: q.far };
      }),
    });
  };

  const walk = (dt: number) => {
    const side = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0) + pad.x;
    const on =
      (keys.has("w") || keys.has("arrowup") ? 1 : 0) -
      (keys.has("s") || keys.has("arrowdown") ? 1 : 0) -
      pad.y;
    const spin = (keys.has("arrowright") ? 1 : 0) - (keys.has("arrowleft") ? 1 : 0);
    if (side || on || spin) own();
    yaw += spin * 1.5 * dt;
    let [gx, gz] = [0, 0];
    const long = Math.max(1, Math.hypot(side, on));
    const speed = keys.has("shift") ? 2.6 : 1.55;
    gx = ((Math.sin(yaw) * on + Math.cos(yaw) * side) / long) * speed;
    gz = ((-Math.cos(yaw) * on + Math.sin(yaw) * side) / long) * speed;
    const goal = path[0];
    if (goal) {
      const left = Math.hypot(goal[0] - x, goal[1] - z);
      const rest = path.reduce(
        (sum, q, i) =>
          sum + (i ? Math.hypot(q[0] - path[i - 1]![0], q[1] - path[i - 1]![1]) : left),
        0,
      );
      if (left < 0.06) path.shift();
      else {
        const v = Math.min(whole > 5 ? 2.5 : 1.8, 0.35 + rest * 2.2);
        const step = Math.min(v, left / dt);
        [gx, gz] = [((goal[0] - x) / left) * step, ((goal[1] - z) / left) * step];
        // look where the way goes, and in good time to where it ends
        const look =
          aim && rest < 1.3 ? aim : { yaw: Math.atan2(goal[0] - x, z - goal[1]), pitch: -0.05 };
        if (rest > 0.5 || aim) {
          yaw = damp(yaw, turnTo(yaw, look.yaw), 3.6, dt);
          pitch = damp(pitch, look.pitch, 3, dt);
        }
      }
      [vx, vz] = [damp(vx, gx, 9, dt), damp(vz, gz, 9, dt)];
      if (left < 0.25) [vx, vz] = [gx, gz];
    } else {
      [vx, vz] = [damp(vx, gx, 10, dt), damp(vz, gz, 10, dt)];
      if (aim) {
        yaw = damp(yaw, turnTo(yaw, aim.yaw), 4, dt);
        pitch = damp(pitch, aim.pitch, 4, dt);
        if (Math.abs(turnTo(yaw, aim.yaw) - yaw) + Math.abs(aim.pitch - pitch) < 0.002) aim = null;
      }
    }
    // slide along whatever is in the way
    const [nx, nz] = [x + vx * dt, z + vz * dt];
    if (floor.open(nx, nz)) [x, z] = [nx, nz];
    else if (floor.open(nx, z)) [x, vz] = [nx, 0];
    else if (floor.open(x, nz)) [z, vx] = [nz, 0];
    else [vx, vz] = [0, 0];
  };

  let beat = 0;
  let before = 0;
  let slow = 0;
  let first = true;
  const same = (a: Pose, b: Pose) =>
    Math.abs(a.yaw - b.yaw) + Math.abs(a.pitch - b.pitch) + Math.abs(a.tan - b.tan) < 1e-5 &&
    a.eye.every((v, i) => Math.abs(v - b.eye[i]!) < 1e-4);
  const tick = (now: number) => {
    beat = requestAnimationFrame(tick);
    const gap = before ? (now - before) / 1000 : 0;
    before = now;
    const dt = Math.min(gap, 0.05);
    if (gap > 0 && gap < 0.3) slow = damp(slow, gap, 2, dt);
    if (slow > 0.03 && scale > 0.8) {
      // fewer pixels rather than a jerky walk
      scale = Math.max(0.8, scale * 0.85);
      slow = 0.016;
      last = null;
    }
    if (mode === "walk") {
      walk(dt);
      const p = inside();
      if (last && same(p, last)) return;
      draw((last = p), 1, -98 * RAD, 1);
      return;
    }
    part = Math.min(1, part + (first ? 0 : dt) / (mode === "in" ? 4.6 : 2.4));
    first = false;
    if (mode === "in") {
      if (part < 1)
        draw(
          flight(smooth(0, 1, part)),
          smooth(0.3, 0.62, part),
          -98 * RAD * smooth(0.52, 0.76, part),
          smooth(0.02, 0.2, part),
        );
      else {
        mode = "walk";
        last = null;
        pitch = -0.035;
        tell.arrived();
      }
    } else {
      draw(back(part), smooth(0.75, 0.3, part), 0, smooth(0.95, 0.75, part));
      if (part === 1) {
        done?.();
        done = null;
      }
    }
  };

  const measure = () => {
    const box = canvas.getBoundingClientRect();
    [width, height] = [Math.max(1, box.width), Math.max(1, box.height)];
    last = null;
  };
  const watch = new ResizeObserver(measure);
  watch.observe(canvas);
  measure();
  const lost = (e: Event) => {
    e.preventDefault();
    tell.lost();
  };
  canvas.addEventListener("webglcontextlost", lost);

  /** Walks to a place and then looks to `to`; without motion the visitor simply stands there. */
  const goThere = (spot: Spot, to: { yaw: number; pitch: number } | null) => {
    path = floor.way([x, z], spot);
    whole = path.reduce(
      (s, q, i) => s + Math.hypot(q[0] - (path[i - 1]?.[0] ?? x), q[1] - (path[i - 1]?.[1] ?? z)),
      0,
    );
    aim = to;
    if (calm) {
      [x, z] = spot;
      if (to) ({ yaw, pitch } = to);
      path = [];
      aim = null;
    }
  };

  /** The place on the floor below a point of the window, not through a wall. */
  const pointed = (px: number, py: number): Spot | null => {
    const p = inside();
    const { ahead, right, above } = axes(p);
    const [a, b] = [
      ((px / width) * 2 - 1) * p.tan * (width / height),
      (1 - (py / height) * 2) * p.tan,
    ];
    const d = [0, 1, 2].map((i) => ahead[i]! + right[i]! * a + above[i]! * b) as [
      number,
      number,
      number,
    ];
    const flat = Math.hypot(d[0], d[2]);
    const reach = Math.min(d[1] < -0.02 ? (EYES / -d[1]) * flat : 6, 9);
    if (d[1] > 0.12) return null;
    let [cx, cz] = [x, z];
    let room = roomAt(x, z);
    for (let s = 0.05; s < reach; s += 0.05) {
      const [qx, qz] = [x + (d[0] / flat) * s, z + (d[2] / flat) * s];
      const r = roomAt(qx, qz);
      if (r !== room && !inDoor(qx, qz)) break;
      [cx, cz, room] = [qx, qz, r];
    }
    return floor.best((u, v) => Math.hypot(u - cx, v - cz) + (roomAt(u, v) === room ? 0 : 1.5));
  };

  return {
    begin() {
      if (calm) {
        mode = "walk";
        beat = requestAnimationFrame(tick);
        tell.arrived();
      } else beat = requestAnimationFrame(tick);
    },
    /** Back to the overview. */
    leave: () =>
      new Promise<void>((ready) => {
        if (calm) return ready();
        start = mode === "in" ? flight(smooth(0, 1, part)) : inside();
        mode = "out";
        part = 0;
        done = ready;
      }),
    stop() {
      cancelAnimationFrame(beat);
      watch.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
    key(name: string, down: boolean) {
      if (down) keys.add(name);
      else keys.delete(name);
    },
    letGo: () => keys.clear(),
    push(a: number, b: number) {
      [pad.x, pad.y] = [a, b];
    },
    /** Turns the head by a distance in the window. */
    turn(dx: number, dy: number) {
      if (mode !== "walk") return;
      own();
      const k = (p: number) => (p / height) * 2 * wide() * 1.15;
      yaw -= k(dx);
      pitch = clamp(pitch + k(dy), -1.2, 1.1);
    },
    /** Walks to the place under the pointer. */
    walkTo(px: number, py: number) {
      if (mode !== "walk") return;
      own();
      const spot = pointed(px, py);
      if (spot) goThere(spot, null);
    },
    room(stand: readonly [number, number, number]) {
      if (mode !== "walk") return;
      const spot = floor.best((u, v) => Math.hypot(u - stand[0], v - stand[1]));
      goThere(spot, { yaw: stand[2] * RAD, pitch: -0.06 });
    },
    /** Steps up to a thing and looks at it. */
    inspect(at: V3, from?: Spot) {
      if (mode !== "walk") return;
      const room = roomAt(at[0], at[2]);
      const spot = floor.best((u, v) => {
        if (roomAt(u, v) !== room) return 1e6;
        if (from) return Math.hypot(u - from[0], v - from[1]);
        const d = Math.hypot(u - at[0], v - at[2]);
        // about 1.4 m away, not too far to walk, and rather in front than from the side
        return Math.abs(d - 1.4) * 3 + Math.hypot(u - x, v - z) * 0.12 + Math.abs(u - at[0]) * 0.5;
      });
      const look = towards([spot[0], EYES, spot[1]], at);
      // on a phone the explanation covers the lower part of the window
      if (width < 640) look.pitch -= Math.atan(wide() * 0.4);
      goThere(spot, look);
    },
  };
}
export type Walk = NonNullable<ReturnType<typeof startWalk>>;
