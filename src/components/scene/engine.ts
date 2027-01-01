/**
 * A small 3D engine for the drawings of this site: plain WebGL 2, no library.
 *
 * Everything on screen is one of two bodies, a rounded box (which is also the ball, the rod and
 * the capsule) or a disc, plus soft points of light. A scene draws all of its bodies anew for each
 * frame, so scenes stay simple to read. One hidden WebGL canvas serves every scene on the page and
 * is copied into the scene's own canvas; scenes outside the window are not drawn.
 */

export type V3 = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];
export type RGB = readonly [number, number, number];

export type Camera = {
  eye: V3;
  at: V3;
  /** vertical field of view in degrees */
  fov: number;
  /** narrowest shape (width by height) that still shows everything; narrower scenes step back */
  fit?: number;
  /** moves the whole picture, in halves of the scene's width and height */
  shift?: readonly [number, number];
  /** distances at which bodies start and finish fading out */
  fog?: readonly [number, number];
  /** direction the main light comes from */
  light?: V3;
  /** ball around the bodies that cast shadows; left out: no shadows */
  shadow?: { at: V3; r: number };
  /** light from above and from below */
  sky?: RGB;
  ground?: RGB;
  /** light on the edges */
  rim?: RGB;
};

export type Frame = {
  /** seconds; stands still when motion is off */
  t: number;
  dt: number;
  /** seconds since the scene was first seen */
  age: number;
  /** size in CSS pixels */
  w: number;
  h: number;
  /** pointer, eased, -1 to 1 across the scene; 0 when it is elsewhere */
  px: number;
  py: number;
  /** pointer in CSS pixels, or null */
  mouse: readonly [number, number] | null;
  /** 0 when the scene enters at the bottom of the window, 1 when it leaves at the top */
  scroll: number;
  /** motion is off: draw the finished state */
  still: boolean;
};

export type Project = (p: V3) => { x: number; y: number; z: number };

export type Scene = {
  /** fine: smooth edges for few, large bodies; coarse: for thousands of small ones */
  detail?: "fine" | "coarse";
  draw: (d: Draw, f: Frame) => Camera;
  /** after drawing: place HTML labels, find what is under the pointer */
  after?: (project: Project, f: Frame) => void;
};

/**
 * A scene that does its own drawing on the shared hidden canvas, for a picture the bodies above
 * cannot give. `film` prepares it once and returns what paints a frame of w by h pixels. The renderer
 * puts the settings of WebGL back afterwards (`reset`). A film that still waits for its pictures
 * returns false; it is then not shown yet.
 */
export type Film = {
  /** `again` asks for a new frame, for example when a picture has arrived */
  film: (
    gl: WebGL2RenderingContext,
    again: () => void,
  ) => (f: Frame, w: number, h: number) => void | false;
  /** answers the pointer also when motion is off */
  hover?: boolean;
};

/* ---------- small maths ---------- */

export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 4);
/** Moves a value towards its goal, the same way at every frame rate. */
export const damp = (a: number, b: number, speed: number, dt: number) =>
  mix(a, b, 1 - Math.exp(-speed * dt));
export const mix3 = (a: V3, b: V3, k: number): V3 => [
  mix(a[0], b[0], k),
  mix(a[1], b[1], k),
  mix(a[2], b[2], k),
];
/** The same random numbers on every visit. */
export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const rgb = (hex: number): RGB => [
  linear(((hex >> 16) & 255) / 255),
  linear(((hex >> 8) & 255) / 255),
  linear((hex & 255) / 255),
];

export const NO_TURN: Quat = [0, 0, 0, 1];
export const turn = (axis: "x" | "y" | "z", angle: number): Quat => {
  const s = Math.sin(angle / 2);
  const c = Math.cos(angle / 2);
  return axis === "x" ? [s, 0, 0, c] : axis === "y" ? [0, s, 0, c] : [0, 0, s, c];
};
export const mulQ = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const rotate = (q: Quat, x: number, y: number, z: number): V3 => {
  const tx = 2 * (q[1] * z - q[2] * y);
  const ty = 2 * (q[2] * x - q[0] * z);
  const tz = 2 * (q[0] * y - q[1] * x);
  return [
    x + q[3] * tx + q[1] * tz - q[2] * ty,
    y + q[3] * ty + q[2] * tx - q[0] * tz,
    z + q[3] * tz + q[0] * ty - q[1] * tx,
  ];
};
/** Turns the upright axis into the given direction (length 1). */
const upTo = (x: number, y: number, z: number): Quat => {
  if (y < -0.9999) return [1, 0, 0, 0];
  const w = 1 + y;
  const n = 1 / Math.hypot(z, x, w);
  return [z * n, 0, -x * n, w * n];
};

type M4 = Float32Array;
const lookAt = (e: V3, a: V3): M4 => {
  let zx = e[0] - a[0];
  let zy = e[1] - a[1];
  let zz = e[2] - a[2];
  const zl = 1 / (Math.hypot(zx, zy, zz) || 1);
  zx *= zl;
  zy *= zl;
  zz *= zl;
  let xx = zz;
  let xz = -zx;
  const xl = Math.hypot(xx, xz);
  if (xl < 1e-5) xx = 1;
  else {
    xx /= xl;
    xz /= xl;
  }
  const yx = zy * xz;
  const yy = zz * xx - zx * xz;
  const yz = -zy * xx;
  // prettier-ignore
  return new Float32Array([
    xx, yx, zx, 0,
    0, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * e[0] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1,
  ]);
};
const times = (a: M4, b: M4): M4 => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!;
      o[c * 4 + r] = s;
    }
  return o;
};
const perspective = (fov: number, aspect: number, n: number, f: number): M4 => {
  const g = 1 / Math.tan((fov * Math.PI) / 360);
  const o = new Float32Array(16);
  o[0] = g / aspect;
  o[5] = g;
  o[10] = (f + n) / (n - f);
  o[11] = -1;
  o[14] = (2 * f * n) / (n - f);
  return o;
};
const box = (r: number): M4 => {
  const o = new Float32Array(16);
  o[0] = o[5] = 1 / r;
  o[10] = -1 / (2 * r);
  o[14] = -1;
  o[15] = 1;
  // near 0, far 4r, seen from 2r away
  return o;
};

/* ---------- what a scene can draw ---------- */

type Look = { glow?: number; a?: number; bevel?: number; q?: Quat };
const STRIDE = 17;

class Pile {
  data = new Float32Array(STRIDE * 512);
  n = 0;
  room() {
    if ((this.n + 1) * STRIDE > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    return this.n++ * STRIDE;
  }
}

export class Draw {
  bodies = new Pile();
  discs = new Pile();
  lights = new Pile();
  private q: Quat = NO_TURN;
  private o: V3 = [0, 0, 0];
  private s = 1;

  clear() {
    this.bodies.n = this.discs.n = this.lights.n = 0;
    this.place();
  }
  /** Everything drawn after this is turned, enlarged and moved as one. */
  place(o: V3 = [0, 0, 0], q: Quat = NO_TURN, s = 1) {
    this.o = o;
    this.q = q;
    this.s = s;
  }
  /** Where a point of the present group is in the scene. */
  at(x: number, y: number, z: number): V3 {
    const s = this.s;
    const v = rotate(this.q, x * s, y * s, z * s);
    return [v[0] + this.o[0], v[1] + this.o[1], v[2] + this.o[2]];
  }

  private put(
    pile: Pile,
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    c: RGB,
    q: Quat,
    glow: number,
    a: number,
    bevel: number,
  ) {
    if (a < 0.004) return;
    const p = this.at(x, y, z);
    const r = this.q === NO_TURN ? q : q === NO_TURN ? this.q : mulQ(this.q, q);
    const i = pile.room();
    const d = pile.data;
    const s = this.s;
    d[i] = p[0];
    d[i + 1] = p[1];
    d[i + 2] = p[2];
    d[i + 3] = hx * s;
    d[i + 4] = hy * s;
    d[i + 5] = hz * s;
    d[i + 6] = r[0];
    d[i + 7] = r[1];
    d[i + 8] = r[2];
    d[i + 9] = r[3];
    d[i + 10] = c[0];
    d[i + 11] = c[1];
    d[i + 12] = c[2];
    d[i + 13] = a;
    d[i + 14] = glow;
    d[i + 15] = bevel * s;
    d[i + 16] = 0;
  }

  ball(x: number, y: number, z: number, r: number, c: RGB, { glow = 0, a = 1 }: Look = {}) {
    this.put(this.bodies, x, y, z, r, r, r, c, NO_TURN, glow, a, r);
  }
  /** A box given by half its width, height and depth. */
  slab(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    c: RGB,
    { glow = 0, a = 1, bevel = 0.03, q = NO_TURN }: Look = {},
  ) {
    this.put(this.bodies, x, y, z, hx, hy, hz, c, q, glow, a, Math.min(bevel, hx, hy, hz));
  }
  rod(p: V3, e: V3, r: number, c: RGB, { glow = 0, a = 1 }: Look = {}) {
    const x = e[0] - p[0];
    const y = e[1] - p[1];
    const z = e[2] - p[2];
    const l = Math.hypot(x, y, z) || 1e-4;
    this.put(
      this.bodies,
      (p[0] + e[0]) / 2,
      (p[1] + e[1]) / 2,
      (p[2] + e[2]) / 2,
      r,
      l / 2 + r,
      r,
      c,
      upTo(x / l, y / l, z / l),
      glow,
      a,
      r,
    );
  }
  disc(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    c: RGB,
    { glow = 0, a = 1, q = NO_TURN }: Look = {},
  ) {
    this.put(this.discs, x, y, z, r, h, r, c, q, glow, a, 0);
  }
  /** A soft point of light. */
  light(x: number, y: number, z: number, size: number, c: RGB, a = 1) {
    this.put(this.lights, x, y, z, size, 0, 0, c, NO_TURN, 0, a, 0);
  }
}

/* ---------- WebGL ---------- */

const HEAD = "#version 300 es\nprecision highp float;\n";
const BODY = `
layout(location=0) in vec3 aCorner; layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 iPos; layout(location=3) in vec3 iHalf; layout(location=4) in vec4 iTurn;
layout(location=5) in vec4 iColor; layout(location=6) in vec3 iLook;
uniform mat4 uView; uniform float uDisc;
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void place(out vec3 world, out vec3 normal){
  vec3 l = uDisc > .5 ? aCorner*iHalf : aCorner*(iHalf - iLook.y) + aNormal*iLook.y;
  world = rot(iTurn, l) + iPos; normal = rot(iTurn, aNormal);
}`;
const VERT = `${HEAD}${BODY}
out vec3 vWorld; out vec3 vNormal; out vec4 vColor; out float vGlow;
void main(){ place(vWorld, vNormal); vColor = iColor; vGlow = iLook.x; gl_Position = uView*vec4(vWorld,1.); }`;
const SHADE = `${HEAD}${BODY}
void main(){ vec3 w, n; place(w, n); gl_Position = iColor.a < .5 ? vec4(2.,2.,2.,1.) : uView*vec4(w,1.); }`;
const NOTHING = `${HEAD}void main(){}`;
const FRAG = `${HEAD}
precision highp sampler2DShadow;
in vec3 vWorld; in vec3 vNormal; in vec4 vColor; in float vGlow; out vec4 color;
uniform vec3 uEye, uLight, uSky, uGround, uRim; uniform vec2 uFog; uniform mat4 uSun; uniform float uShadow;
uniform sampler2DShadow uMap;
float sun(vec3 n){
  if(uShadow < .5) return 1.;
  vec4 p = uSun*vec4(vWorld + n*.032*uShadow, 1.); vec3 c = p.xyz*.5+.5;
  if(any(lessThan(c, vec3(0.)))||any(greaterThan(c, vec3(1.)))) return 1.;
  float s = 0.; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) s += texture(uMap, vec3(c.xy + vec2(x,y)*1.4/1024., c.z - .002));
  return s/9.;
}
// A photo studio: light from the ceiling, two long soft lamps, a dark floor.
vec3 room(vec3 r){
  vec3 c = mix(uGround, uSky, smoothstep(-.6,.9,r.y));
  float lampA = smoothstep(.12,.0,abs(r.x*.8+r.z*.35-.55))*smoothstep(-.35,.25,r.y);
  float lampB = smoothstep(.09,.0,abs(r.x*.5-r.z*.7+.62))*smoothstep(-.1,.5,r.y);
  return c + vec3(1.5)*lampA + uRim*1.4*lampB;
}
void main(){
  vec3 n = normalize(vNormal), v = normalize(uEye - vWorld), l = normalize(uLight), h = normalize(l+v);
  float d = max(dot(n,l),0.), lit = d*sun(n), nv = max(dot(n,v),0.), edge = pow(1.-nv,3.);
  vec3 a = vColor.rgb;
  vec3 c = a*(mix(uGround,uSky,n.y*.5+.5)*.75 + vec3(1.55)*lit);
  c += room(reflect(-v,n))*(.05 + .5*edge)*(.45+.55*lit);
  c += vec3(.75)*pow(max(dot(n,h),0.),70.)*lit;
  c += uRim*edge*.35 + a*vGlow;
  float far = 1.-smoothstep(uFog.x,uFog.y,distance(uEye,vWorld)), alpha = vColor.a*far;
  c = (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  color = vec4(pow(clamp(c,0.,1.),vec3(1./2.2))*alpha, alpha);
}`;
const LIGHT_V = `${HEAD}
layout(location=2) in vec3 iPos; layout(location=3) in vec3 iHalf; layout(location=5) in vec4 iColor;
uniform mat4 uView; uniform float uPx; uniform vec2 uFog; uniform vec3 uEye; out vec4 vColor;
void main(){ gl_Position = uView*vec4(iPos,1.); gl_PointSize = min(iHalf.x*uPx/gl_Position.w, 512.);
  vColor = vec4(iColor.rgb, iColor.a*(1.-smoothstep(uFog.x,uFog.y,distance(uEye,iPos)))); }`;
const LIGHT_F = `${HEAD}
in vec4 vColor; out vec4 color;
void main(){ float r = length(gl_PointCoord-.5)*2.; float g = pow(max(1.-r,0.),2.2);
  vec3 c = pow(vColor.rgb,vec3(1./2.2))*g*vColor.a; color = vec4(c, max(c.r,max(c.g,c.b))*.6); }`;

/** Rounded box: a ball cut into eight corners that can be pulled apart. */
function bodyMesh(rings: number, slices: number) {
  const v: number[] = [];
  const f: number[] = [];
  const rows: [number, number][] = [];
  for (let i = 0; i <= rings; i++) rows.push([(i / rings) * (Math.PI / 2), 1]);
  for (let i = 0; i <= rings; i++) rows.push([Math.PI / 2 + (i / rings) * (Math.PI / 2), -1]);
  const cols: [number, number, number][] = [];
  for (let q = 0; q < 4; q++)
    for (let j = 0; j <= slices; j++)
      cols.push([((q + j / slices) * Math.PI) / 2, q === 0 || q === 3 ? 1 : -1, q < 2 ? 1 : -1]);
  for (const [th, sy] of rows)
    for (const [ph, sx, sz] of cols)
      v.push(sx, sy, sz, Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
  const w = cols.length;
  for (let r = 0; r + 1 < rows.length; r++)
    for (let c = 0; c < w; c++) {
      const a = r * w + c;
      const b = r * w + ((c + 1) % w);
      f.push(a, b, a + w, b, b + w, a + w);
    }
  const s = slices + 1;
  const last = (rows.length - 1) * w;
  f.push(
    0,
    2 * s,
    s,
    0,
    3 * s,
    2 * s,
    last,
    last + s,
    last + 2 * s,
    last,
    last + 2 * s,
    last + 3 * s,
  );
  return { v: new Float32Array(v), f: new Uint16Array(f) };
}
function discMesh(n: number) {
  const v: number[] = [];
  const f: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = Math.cos((i / n) * TAU);
    const z = Math.sin((i / n) * TAU);
    v.push(x, 1, z, x, 0, z, x, -1, z, x, 0, z, x, 1, z, 0, 1, 0, x, -1, z, 0, -1, 0);
    if (i < n) {
      const a = i * 4;
      f.push(a, a + 4, a + 1, a + 4, a + 5, a + 1);
      if (i > 0) f.push(2, a + 6, a + 2, 3, a + 3, a + 7);
    }
  }
  return { v: new Float32Array(v), f: new Uint16Array(f) };
}

type Program = { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };
type Mesh = { vao: WebGLVertexArrayObject; n: number };
const SHADOW = 1024;

class Renderer {
  canvas = document.createElement("canvas");
  gl: WebGL2RenderingContext;
  lost = false;
  private body: Program;
  private shade: Program;
  private spark: Program;
  private meshes: { fine: Mesh; coarse: Mesh; disc: Mesh };
  private items: WebGLBuffer;
  private map: WebGLTexture;
  private frame: WebGLFramebuffer;

  constructor() {
    const gl = this.canvas.getContext("webgl2", {
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("WebGL 2 is not available");
    this.gl = gl;
    this.canvas.addEventListener("webglcontextlost", () => (this.lost = true));
    this.body = this.program(VERT, FRAG);
    this.shade = this.program(SHADE, NOTHING);
    this.spark = this.program(LIGHT_V, LIGHT_F);
    this.items = gl.createBuffer()!;
    this.meshes = {
      fine: this.mesh(bodyMesh(6, 5)),
      coarse: this.mesh(bodyMesh(3, 2)),
      disc: this.mesh(discMesh(40)),
    };
    this.map = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
    ] as const)
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.map, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST);
  }

  private program(vert: string, frag: string): Program {
    const gl = this.gl;
    const p = gl.createProgram()!;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag],
    ] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(p) ?? "program");
    const known = new Map<string, WebGLUniformLocation | null>();
    return {
      p,
      u: (n) => {
        if (!known.has(n)) known.set(n, gl.getUniformLocation(p, n));
        return known.get(n) ?? null;
      },
    };
  }

  private mesh({ v, f }: { v: Float32Array<ArrayBuffer>; f: Uint16Array<ArrayBuffer> }): Mesh {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, f, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.items);
    let at = 0;
    [3, 3, 4, 4, 3].forEach((n, i) => {
      gl.enableVertexAttribArray(i + 2);
      gl.vertexAttribPointer(i + 2, n, gl.FLOAT, false, STRIDE * 4, at);
      gl.vertexAttribDivisor(i + 2, 1);
      at += n * 4;
    });
    gl.bindVertexArray(null);
    return { vao, n: f.length };
  }

  private items2(p: Pile, mesh: Mesh) {
    const gl = this.gl;
    if (!p.n) return;
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.items);
    gl.bufferData(gl.ARRAY_BUFFER, p.data.subarray(0, p.n * STRIDE), gl.DYNAMIC_DRAW);
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0, p.n);
  }

  /** Lets a film draw into the lower left corner, then puts the settings of WebGL back. */
  film(paint: ReturnType<Film["film"]>, f: Frame, w: number, h: number) {
    this.room(w, h);
    const done = paint(f, w, h);
    this.reset();
    return done;
  }
  reset() {
    const gl = this.gl;
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST);
  }
  private room(w: number, h: number) {
    if (this.canvas.width < w) this.canvas.width = w;
    if (this.canvas.height < h) this.canvas.height = h;
  }

  /** Draws into the lower left corner of the hidden canvas, w by h pixels. */
  render(d: Draw, cam: Camera, w: number, h: number, detail: "fine" | "coarse"): Project {
    const gl = this.gl;
    this.room(w, h);
    const mesh = this.meshes[detail];
    const L = cam.light ?? [0.45, 1, 0.55];
    const ll = Math.hypot(L[0], L[1], L[2]);
    const wider = Math.max(1, (cam.fit ?? 0) / (w / h));
    const fov = (Math.atan(Math.tan((cam.fov * Math.PI) / 360) * wider) * 360) / Math.PI;
    const lens = perspective(fov, w / h, 0.3, 120);
    if (cam.shift) {
      lens[8] = -cam.shift[0];
      lens[9] = -cam.shift[1];
    }
    const view = times(lens, lookAt(cam.eye, cam.at));
    let sun: M4 | null = null;

    gl.disable(gl.BLEND);
    if (cam.shadow) {
      const { at, r } = cam.shadow;
      const k = (2 * r) / ll;
      sun = times(box(r), lookAt([at[0] + L[0] * k, at[1] + L[1] * k, at[2] + L[2] * k], at));
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
      gl.viewport(0, 0, SHADOW, SHADOW);
      gl.scissor(0, 0, SHADOW, SHADOW);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.shade.p);
      gl.uniformMatrix4fv(this.shade.u("uView"), false, sun);
      gl.uniform1f(this.shade.u("uDisc"), 0);
      this.items2(d.bodies, this.meshes.coarse);
      gl.uniform1f(this.shade.u("uDisc"), 1);
      this.items2(d.discs, this.meshes.disc);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.viewport(0, 0, w, h);
    gl.scissor(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const { p, u } = this.body;
    const fog = cam.fog ?? [90, 110];
    gl.useProgram(p);
    gl.bindTexture(gl.TEXTURE_2D, this.map);
    gl.uniformMatrix4fv(u("uView"), false, view);
    if (sun) gl.uniformMatrix4fv(u("uSun"), false, sun);
    gl.uniform1f(u("uShadow"), cam.shadow ? Math.max(1, cam.shadow.r / 3) : 0);
    gl.uniform3fv(u("uEye"), cam.eye);
    gl.uniform3fv(u("uLight"), L);
    gl.uniform3fv(u("uSky"), cam.sky ?? [0.62, 0.72, 1.1]);
    gl.uniform3fv(u("uGround"), cam.ground ?? [0.05, 0.08, 0.3]);
    gl.uniform3fv(u("uRim"), cam.rim ?? [0.35, 0.55, 1.2]);
    gl.uniform2f(u("uFog"), fog[0], fog[1]);
    gl.uniform1f(u("uDisc"), 0);
    this.items2(d.bodies, mesh);
    gl.uniform1f(u("uDisc"), 1);
    this.items2(d.discs, this.meshes.disc);

    if (d.lights.n) {
      const s = this.spark;
      gl.useProgram(s.p);
      gl.depthMask(false);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniformMatrix4fv(s.u("uView"), false, view);
      gl.uniform1f(s.u("uPx"), h / Math.tan((fov * Math.PI) / 360));
      gl.uniform2f(s.u("uFog"), fog[0], fog[1]);
      gl.uniform3fv(s.u("uEye"), cam.eye);
      gl.bindVertexArray(mesh.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.items);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        d.lights.data.subarray(0, d.lights.n * STRIDE),
        gl.DYNAMIC_DRAW,
      );
      for (let i = 2; i < 7; i++) gl.vertexAttribDivisor(i, 0);
      gl.disableVertexAttribArray(0);
      gl.disableVertexAttribArray(1);
      gl.drawArrays(gl.POINTS, 0, d.lights.n);
      for (let i = 2; i < 7; i++) gl.vertexAttribDivisor(i, 1);
      gl.enableVertexAttribArray(0);
      gl.enableVertexAttribArray(1);
      gl.depthMask(true);
    }
    gl.bindVertexArray(null);

    return ([x, y, z]) => {
      const q = 1 / (view[3]! * x + view[7]! * y + view[11]! * z + view[15]!);
      return {
        x: ((view[0]! * x + view[4]! * y + view[8]! * z + view[12]!) * q * 0.5 + 0.5) * w,
        y: (0.5 - (view[1]! * x + view[5]! * y + view[9]! * z + view[13]!) * q * 0.5) * h,
        z: 1 / q,
      };
    };
  }
}

/* ---------- motion on or off ---------- */

const KEY = "akahelix-motion";
const listeners = new Set<() => void>();
let paused = false;
let calm = false;

/** Motion stands still: the visitor's system asks for it, or the visitor paused it here. */
export const motionOff = () => calm || paused;
export const motionPaused = () => paused;
export function setMotionPaused(on: boolean) {
  paused = on;
  try {
    if (on) localStorage.setItem(KEY, "off");
    else localStorage.removeItem(KEY);
  } catch {
    // storage can be closed; the choice then lasts for this page
  }
  tell();
}
export function onMotionChange(f: () => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}
function tell() {
  document.documentElement.toggleAttribute("data-still", motionOff());
  listeners.forEach((f) => f());
  views.forEach((v) => (v.stale = true));
  wake();
}
let begun = false;
export function startMotion() {
  if (begun) return;
  begun = true;
  const q = window.matchMedia("(prefers-reduced-motion: reduce)");
  calm = q.matches;
  try {
    paused = localStorage.getItem(KEY) === "off";
  } catch {
    paused = false;
  }
  q.addEventListener("change", () => {
    calm = q.matches;
    tell();
  });
  tell();
}

/* ---------- one clock for every scene ---------- */

type View = {
  scene: Scene | null;
  film: ReturnType<Film["film"]> | null;
  pen: Draw;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  seen: boolean;
  stale: boolean;
  drawn: boolean;
  t: number;
  age: number;
  px: number;
  py: number;
  goal: [number, number];
  mouse: [number, number] | null;
  onFirst: () => void;
};
const views = new Set<View>();
let renderer: Renderer | null | undefined;
let ticking = 0;
let before = 0;
let sharp = 2;
let slow = 0;

/** Stops every scene of the page while something covers it. */
let held = false;
export function hold(on: boolean) {
  held = on;
  if (!on) wake();
}

const wake = () => {
  if (!ticking) {
    before = 0;
    ticking = requestAnimationFrame(tick);
  }
};

function tick(now: number) {
  ticking = 0;
  if (held) return;
  const gap = before ? (now - before) / 1000 : 1 / 60;
  before = now;
  const dt = Math.min(gap, 0.05);
  const off = motionOff();
  // A slow device gets fewer pixels rather than a jerky picture.
  if (!off && gap < 0.4) {
    slow = damp(slow, gap, 1.5, dt);
    if (slow > 0.034 && sharp > 1) {
      sharp = Math.max(1, sharp - 0.25);
      slow = 0.016;
    }
  }
  let more = false;
  for (const v of views) {
    if (!v.seen) continue;
    if (off && !v.stale) continue;
    paint(v, off ? 0 : dt, off);
    v.stale = false;
    if (!off) more = true;
  }
  if (more && !held && !document.hidden) ticking = requestAnimationFrame(tick);
}

function paint(v: View, dt: number, still: boolean) {
  const r = renderer;
  if (!r || r.lost) return;
  const box = v.canvas.getBoundingClientRect();
  if (box.width < 2 || box.height < 2) return;
  const scale = Math.min(
    window.devicePixelRatio || 1,
    box.width < 700 ? Math.min(sharp, 1.75) : sharp,
    // a film works harder for each pixel, so it gets a budget of them
    v.film ? Math.sqrt((0.8e6 * sharp * sharp) / (box.width * box.height)) : Infinity,
  );
  const w = Math.round(box.width * scale);
  const h = Math.round(box.height * scale);
  if (v.canvas.width !== w || v.canvas.height !== h) {
    v.canvas.width = w;
    v.canvas.height = h;
  }
  v.t += dt;
  v.age += dt;
  v.px = still ? 0 : damp(v.px, v.goal[0], 4, dt);
  v.py = still ? 0 : damp(v.py, v.goal[1], 4, dt);
  const f: Frame = {
    t: still && !v.t ? 6 : v.t,
    dt: still ? 1000 : dt,
    age: still ? 1000 : v.age,
    w: box.width,
    h: box.height,
    px: v.px,
    py: v.py,
    mouse: v.mouse,
    scroll: clamp((window.innerHeight - box.top) / (window.innerHeight + box.height)),
    still,
  };
  const copy = () => {
    v.ctx.clearRect(0, 0, w, h);
    v.ctx.drawImage(r.canvas, 0, r.canvas.height - h, w, h, 0, 0, w, h);
  };
  if (v.film) {
    if (r.film(v.film, f, w, h) === false) {
      v.age = 0;
      return;
    }
    copy();
  }
  if (v.scene) {
    const d = v.pen;
    d.clear();
    const cam = v.scene.draw(d, f);
    const project = r.render(d, cam, w, h, v.scene.detail ?? "fine");
    copy();
    v.scene.after?.((p) => {
      const o = project(p);
      return { x: o.x / scale, y: o.y / scale, z: o.z };
    }, f);
  }
  if (!v.drawn) {
    v.drawn = true;
    v.onFirst();
  }
}

export type Handle = { redraw: () => void; stop: () => void };

/** Shows a scene in a canvas. Returns null when this browser has no WebGL 2. */
export function show(
  canvas: HTMLCanvasElement,
  what: Scene | Film,
  onFirst: () => void,
): Handle | null {
  startMotion();
  if (renderer === undefined || renderer?.lost) {
    try {
      renderer = new Renderer();
    } catch (e) {
      console.warn("The 3D drawings are off:", e);
      renderer = null;
    }
  }
  const ctx = canvas.getContext("2d");
  if (!renderer || !ctx) return null;
  const scene = "film" in what ? null : what;
  const answers = "film" in what ? what.hover : what.after;
  let film: View["film"] = null;
  if ("film" in what) {
    try {
      film = what.film(renderer.gl, () => redraw());
    } catch (e) {
      console.warn("This 3D drawing is off:", e);
      return null;
    } finally {
      renderer.reset();
    }
  }
  const v: View = {
    scene,
    film,
    pen: new Draw(),
    canvas,
    ctx,
    seen: false,
    stale: true,
    drawn: false,
    t: 0,
    age: 0,
    px: 0,
    py: 0,
    goal: [0, 0],
    mouse: null,
    onFirst,
  };
  views.add(v);
  const redraw = () => {
    v.stale = true;
    wake();
  };
  const near = new IntersectionObserver(
    ([e]) => {
      v.seen = !!e?.isIntersecting;
      if (v.seen) redraw();
    },
    { rootMargin: "80px" },
  );
  near.observe(canvas);
  const size = new ResizeObserver(redraw);
  size.observe(canvas);
  const move = (e: PointerEvent) => {
    if (e.pointerType === "touch" && e.type !== "pointerdown") return;
    const b = canvas.getBoundingClientRect();
    const x = e.clientX - b.left;
    const y = e.clientY - b.top;
    const inside = x >= 0 && y >= 0 && x <= b.width && y <= b.height;
    v.mouse = inside ? [x, y] : null;
    v.goal = inside ? [(x / b.width) * 2 - 1, (y / b.height) * 2 - 1] : [0, 0];
    if (motionOff() && answers) redraw();
  };
  const back = () => !document.hidden && wake();
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerdown", move, { passive: true });
  document.addEventListener("visibilitychange", back);
  return {
    redraw,
    stop: () => {
      views.delete(v);
      near.disconnect();
      size.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
      document.removeEventListener("visibilitychange", back);
    },
  };
}
