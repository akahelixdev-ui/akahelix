/**
 * The molecule of the first screen: B-DNA atom by atom, photographed.
 *
 * Every ball is one atom at its real place and real size. The bases follow the standard reference
 * frame of nucleic acids, the backbone has true bond lengths, 3.38 Å between pairs and 10.5 pairs a
 * turn. A film (see engine.ts) of its own: the atoms are exact spheres worked out on the graphics
 * card, with soft shadow, light lost in the grooves, and the shallow focus of a real lens.
 */
import {
  clamp,
  easeOut,
  mix,
  mulQ,
  random,
  rgb,
  rotate,
  smooth,
  TAU,
  turn,
  type Film,
  type Frame,
  type V3,
} from "./engine";
import { FULL, HEAD, programs } from "./gl";

/* ---------- the molecule, in ångström ---------- */

const RISE = 3.38;
const TWIST = TAU / 10.5;
const PAIRS = 72;

type Atom = readonly [element: "C" | "N" | "O" | "P", x: number, y: number, z?: number];
const BACKBONE: Atom[] = [
  ["P", 0.29, 9.43, -2.32],
  ["O", 0.11, 10.61, -1.44],
  ["O", -0.13, 9.78, -3.69],
  ["O", -0.63, 8.24, -1.77],
  ["C", -2.05, 8.31, -1.99],
  ["C", -2.83, 7.45, -1.04],
  ["O", -2.53, 6.06, -1.23],
  ["C", -2.52, 7.75, 0.41],
  ["O", -3.56, 8.46, 1.06],
  ["C", -2.29, 6.42, 1.08],
  ["C", -2.48, 5.37, 0],
];
// prettier-ignore
const BASES = {
  A: [["N", -1.29, 4.5], ["C", 0.02, 4.9], ["N", 0.88, 3.9], ["C", 0.07, 2.77], ["C", 0.37, 1.4], ["N", 1.61, 0.91], ["N", -0.67, 0.53], ["C", -1.91, 1.02], ["N", -2.32, 2.29], ["C", -1.27, 3.12]],
  G: [["N", -1.29, 4.55], ["C", 0.02, 4.96], ["N", 0.87, 3.97], ["C", 0.07, 2.83], ["C", 0.42, 1.46], ["O", 1.55, 0.96], ["N", -0.7, 0.64], ["C", -2, 1.09], ["N", -2.95, 0.14], ["N", -2.34, 2.36], ["C", -1.27, 3.18]],
  C: [["N", -1.29, 4.54], ["C", -1.47, 3.16], ["O", -2.63, 2.71], ["N", -0.39, 2.34], ["C", 0.84, 2.87], ["N", 1.88, 2.03], ["C", 1.06, 4.28], ["C", -0.02, 5.07]],
  T: [["N", -1.28, 4.5], ["C", -1.46, 3.14], ["O", -2.56, 2.61], ["N", -0.3, 2.41], ["C", 0.99, 2.9], ["O", 1.94, 2.12], ["C", 1.11, 4.34], ["C", 2.47, 4.96], ["C", -0.02, 5.06]],
} satisfies Record<string, Atom[]>;
const PARTNER = { A: "T", T: "A", G: "C", C: "G" } as const;

const SIZE = { C: 1.85, N: 1.68, O: 1.62, P: 1.95 };
const BACK = { C: rgb(0xc4c6cf), N: rgb(0x8fa6d8), O: rgb(0xa9b3cc), P: rgb(0xc99a68) };
const BASE = { C: rgb(0x7f93bd), N: rgb(0x3f63c4), O: rgb(0xa9b6d6), P: rgb(0xffffff) };

const FLOATS = 12;

/** Place, size, colour and lost light of each atom, ready for the graphics card. */
function molecule() {
  const r = random(11);
  const rows: number[][] = [];
  for (let i = 0; i < PAIRS; i++) {
    const s = (i - PAIRS / 2) * RISE;
    const a = i * TWIST;
    const one = (["A", "T", "G", "C"] as const)[Math.floor(r() * 4)]!;
    for (const [name, side] of [
      [one, 1],
      [PARTNER[one], -1],
    ] as const) {
      const add = ([e, x, y, z = 0]: Atom, base: number) => {
        const v = rotate(turn("z", a), x, y * side, z * side);
        const c = base ? BASE[e] : BACK[e];
        const k = 0.94 + r() * 0.12;
        rows.push([v[0], v[1], v[2] + s, SIZE[e], c[0] * k, c[1] * k, c[2] * k, base, 0, 0, 0, 0]);
      };
      BACKBONE.forEach((atom) => add(atom, 0));
      BASES[name].forEach((atom) => add(atom as Atom, 1));
    }
  }
  // Neighbours take light away: from which side, and how much.
  for (let i = 0; i < rows.length; i++) {
    const p = rows[i]!;
    for (let j = Math.max(0, i - 190); j < Math.min(rows.length, i + 190); j++) {
      if (i === j) continue;
      const q = rows[j]!;
      const x = q[0]! - p[0]!;
      const y = q[1]! - p[1]!;
      const z = q[2]! - p[2]!;
      const l = Math.hypot(x, y, z);
      if (l > 11) continue;
      const w = (q[3]! * q[3]!) / (l * l + 1.5) / l;
      p[8]! += x * w;
      p[9]! += y * w;
      p[10]! += z * w;
      p[11]! += w * l;
    }
  }
  return new Float32Array(rows.flat());
}

/* ---------- drawing ---------- */

/** The water around the molecule: a deep blue with one far lamp and slow clouds. */
const WATER = `
uniform float uTime; uniform vec2 uGlow; uniform float uShape;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float cloud(vec2 p){ return noise(p)*.55 + noise(p*2.1+7.)*.3 + noise(p*4.3+3.)*.15; }
vec3 water(vec2 uv){
  vec2 p = (uv-uGlow)*vec2(uShape,1.);
  float c = cloud(uv*vec2(uShape,1.)*1.7 + vec2(uTime*.018, -uTime*.03) + cloud(uv*2.+uTime*.02));
  float near = exp(-dot(p,p)*2.6), wide = exp(-dot(p,p)*.62);
  float beam = exp(-pow((p.x*.82 - p.y*.57)*2.3, 2.)) * smoothstep(-.9,.7,p.y);
  vec3 col = vec3(.0032,.0075,.030) + vec3(.003,.018,.085)*wide*(.4+1.1*c);
  col += vec3(.007,.042,.150)*near*(.15+1.3*c) + vec3(.008,.040,.115)*beam*(.2+1.2*c)*.8;
  return col * mix(.55, 1., smoothstep(-.05,.5,uv.y));
}`;
const WATER_F = `${HEAD}in vec2 uv; out vec4 color; ${WATER}
void main(){ color = vec4(water(uv), 1.); }`;

/** One square per atom; the ball itself is worked out for each pixel. */
const ATOM_V = `${HEAD}
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 iPos; layout(location=2) in vec4 iColor; layout(location=3) in vec4 iLost;
uniform mat4 uPlace; uniform mat4 uSun; uniform vec4 uLens; uniform vec2 uSpin; uniform vec3 uBend; uniform float uShade;
out vec3 vAt; flat out vec4 vBall; flat out vec4 vColor; flat out vec4 vLost; flat out float vAlong; out vec2 vCorner;
void main(){
  float s = iPos.z, c = cos(uSpin.x), d = sin(uSpin.x);
  mat2 m = mat2(c,d,-d,c);
  // a real molecule is never straight: its axis bends, and the pairs turn with it
  vec2 k = vec2(.021,.034), ph = uBend.xy;
  vec2 o = uBend.z*vec2(sin(s*k.x+ph.x), sin(s*k.y+ph.y)*.55), g = uBend.z*vec2(cos(s*k.x+ph.x)*k.x, cos(s*k.y+ph.y)*.55*k.y);
  vec3 T = normalize(vec3(g,1.)), X = normalize(vec3(1.,0.,0.)-T*T.x), Y = cross(T,X);
  vec2 q = m*iPos.xy, l = m*iLost.xy;
  vec3 v = (uPlace*vec4(vec3(o,s) + X*q.x + Y*q.y, 1.)).xyz;
  vLost = vec4(mat3(uPlace)*(X*l.x + Y*l.y + T*iLost.z), iLost.w);
  vBall = vec4(v, iPos.w); vColor = iColor; vAlong = s; vCorner = aCorner;
  if(uShade > .5){ vec4 w = uSun*vec4(v,1.); w.xy += aCorner*iPos.w*uSpin.y; vAt = w.xyz; gl_Position = w; return; }
  // the square faces the eye, a little nearer than the middle of the ball
  vec3 e = normalize(-v), sx = normalize(cross(vec3(0.,1.,0.),e)), sy = cross(e,sx);
  vAt = v + (sx*aCorner.x + sy*aCorner.y)*iPos.w*1.06;
  gl_Position = vec4(vAt.xy*uLens.xy - uLens.zw*vAt.z, 0., -vAt.z);
}`;
const SHADE_F = `${HEAD}in vec2 vCorner; in vec3 vAt; flat in vec4 vBall; uniform vec2 uSpin;
void main(){ float r = dot(vCorner,vCorner); if(r>1.) discard; gl_FragDepth = clamp((vAt.z - sqrt(1.-r)*vBall.w*uSpin.y)*.5+.5, 0., 1.); }`;
const ATOM_F = `${HEAD}precision highp sampler2DShadow;
in vec3 vAt; flat in vec4 vBall; flat in vec4 vColor; flat in vec4 vLost; flat in float vAlong; out vec4 color;
uniform mat4 uSun; uniform sampler2DShadow uMap; uniform vec2 uSize; uniform vec4 uFocus; uniform vec2 uFog; uniform float uMain; uniform vec2 uRead;
${WATER}
float sun(vec3 p, vec3 n){
  if(uMain < .5) return .8;
  vec3 c = (uSun*vec4(p + n*.7, 1.)).xyz*.5+.5;
  float a = hash(gl_FragCoord.xy)*6.283, s = 0.;
  for(int i=0;i<10;i++){ float k = (float(i)+.5)/10.; a += 2.4; s += texture(uMap, vec3(c.xy + sqrt(k)*vec2(cos(a),sin(a))*.0065, c.z-.0035)); }
  return s*.1;
}
void main(){
  vec3 ray = normalize(vAt), C = vBall.xyz; float b = dot(ray,C), h = b*b - dot(C,C) + vBall.w*vBall.w;
  if(h < 0.) discard;
  float dist = b - sqrt(h); vec3 p = ray*dist, n = (p-C)/vBall.w, v = -ray;
  gl_FragDepth = clamp(-p.z/600., 0., 1.);
  float lost = vLost.w*.1 + dot(n,vLost.xyz)*.17, open = clamp(1.14 - lost*.94, .10, 1.); open *= open;
  float nv = max(dot(n,v),0.), rough = mix(.42,.5,vColor.a);
  vec3 a = vColor.rgb;
  vec3 key = normalize(vec3(-.50,.62,.60)), back = normalize(vec3(.80,.30,-.52));
  float shade = sun(p,n), kd = dot(n,key), lit = max(kd,0.)*shade;
  // light travels a little way inside, so its edge is soft and warm
  float soft = max((kd+.45)/1.45,0.)*mix(.35,1.,shade)*open;
  vec3 c = a*(vec3(1.62,1.50,1.38)*lit*mix(.55,1.,open) + vec3(.30,.25,.23)*soft);
  c += a*mix(vec3(.020,.050,.16), vec3(.13,.20,.38), n.y*.5+.5)*(open*.9+.1);
  float bd = max(dot(n,back)*.75+.25,0.);
  c += (a*.6+.15)*vec3(.16,.42,1.35)*bd*bd*open*1.5;
  vec3 hk = normalize(key+v); float nh = max(dot(n,hk),0.), m2 = rough*rough*rough*rough;
  float D = m2/(3.1416*pow(nh*nh*(m2-1.)+1.,2.)), F = .04 + .96*pow(1.-max(dot(v,hk),0.),5.);
  c += vec3(1.2,1.15,1.1)*min(D,12.)*F*lit*.9*open;
  float edge = pow(1.-nv,4.);
  c += edge*open*(vec3(.10,.22,.62)*(.5+bd*1.6) + vec3(.25)*max(n.y,0.)*.5);
  // the pair being read glows from inside
  float near = exp(-pow((vAlong-uRead.x)/7.5,2.))*uRead.y;
  c += near*vColor.a*(a+.06)*vec3(.12,.75,1.9)*(.25+.75*nv*nv) + near*(1.-vColor.a)*a*vec3(.03,.16,.42)*(1.-open*.7);
  float far = 1.-exp(-pow(max(dist-uFog.x,0.)/uFog.y,1.5));
  c = mix(c, water(gl_FragCoord.xy/uSize)*1.25, far);
  color = vec4(c, clamp((1.-uFocus.x/dist)*uFocus.y, -1., 1.));
}`;

/** Specks in the water, near and far, each as sharp or as soft as the lens makes it. */
const SPECK_V = `${HEAD}layout(location=0) in vec4 aAt; uniform vec4 uLens; uniform vec2 uSize; uniform vec4 uFocus; uniform float uTime;
out float vA; out float vSoft;
void main(){
  vec3 p = aAt.xyz; float k = aAt.w*6.283;
  p.y = mod(p.y + uTime*(.6+aAt.w*1.1) + 70., 140.) - 70.; p.x += sin(uTime*.21+k)*4.; p.z += sin(uTime*.13+k*2.)*5.;
  p.z -= uFocus.x;
  gl_Position = vec4(p.xy*uLens.xy - uLens.zw*p.z, 0., -p.z); gl_Position.z = (clamp(-p.z/600.,0.,1.)*2.-1.)*gl_Position.w;
  float blur = abs((1.-uFocus.x/-p.z)*uFocus.y)*uFocus.z, size = (.16+.34*aAt.w)*uLens.y*uSize.y*.5/-p.z;
  gl_PointSize = clamp((size + blur)*2., 1.5, 200.);
  vA = (.35+.65*aAt.w)*min(1., 1.6*size*size/pow(size+blur*.6,2.)+.012)*(.75+.25*sin(uTime*.7+k*3.));
  vSoft = clamp(blur/(size+blur),0.,1.);
}`;
const SPECK_F = `${HEAD}in float vA; in float vSoft; out vec4 color;
void main(){ float r = length(gl_PointCoord-.5)*2.; float disc = smoothstep(1.,.78,r)*(.72+.28*smoothstep(.4,.95,r)), dot_ = exp(-r*r*4.);
  color = vec4(vec3(.55,.80,1.25)*mix(dot_,disc,vSoft)*vA, 0.); }`;

/** The lens: gathers the light of each blurred point over its circle, at half size. */
const LENS_F = `${HEAD}in vec2 uv; out vec4 color; uniform sampler2D uPic; uniform vec2 uSize; uniform float uMax;
void main(){
  vec4 c = texture(uPic,uv); float own = abs(c.a)*uMax, n = fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;
  vec3 sum = c.rgb; float all = 1., front = max(-c.a,0.)*uMax*.5;
  for(int i=1;i<56;i++){
    float d = sqrt(float(i)/56.)*uMax, a = float(i)*2.39996+n;
    vec4 s = texture(uPic, uv + vec2(cos(a),sin(a))*d/uSize); float r = abs(s.a)*uMax;
    if(s.a > c.a) r = min(r, own*1.5);
    float w = smoothstep(d-1.5,d+1.5,r); sum += s.rgb*w; all += w;
    if(s.a < 0.) front += w*r*.045;
  }
  color = vec4(sum/all, clamp(front/4.,0.,1.));
}`;
/** Puts sharp and blurred together and develops the picture. */
const PRINT_F = `${HEAD}in vec2 uv; out vec4 color; uniform sampler2D uPic, uSoft; uniform vec2 uSize; uniform float uMax;
void main(){
  vec4 s = texture(uPic,uv); vec2 t = 1.6/uSize; vec4 b = texture(uSoft,uv)*.25;
  for(int i=0;i<4;i++){ vec2 o = vec2(i<2?1.:-1., (i&1)==0?1.:-1.)*t; b += texture(uSoft,uv+o)*.1875; }
  vec3 c = mix(s.rgb, b.rgb, max(smoothstep(.6,2.6,abs(s.a)*uMax), b.a));
  c *= 1.12; c = (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  c = pow(clamp(c,0.,1.), vec3(1./2.2)); color = vec4(c, dot(c,vec3(.3,.59,.11)));
}`;
/** Smooths the stair steps of edges and adds the finest grain, so that dark blues do not band. */
const FINISH_F = `${HEAD}in vec2 uv; out vec4 color; uniform sampler2D uPic; uniform vec2 uSize; uniform float uTime;
void main(){
  vec2 p = 1./uSize; vec4 m = texture(uPic,uv);
  float a = texture(uPic,uv+vec2(-1,-1)*p).a, b = texture(uPic,uv+vec2(1,-1)*p).a, c = texture(uPic,uv+vec2(-1,1)*p).a, d = texture(uPic,uv+vec2(1,1)*p).a;
  float lo = min(m.a,min(min(a,b),min(c,d))), hi = max(m.a,max(max(a,b),max(c,d)));
  vec3 o = m.rgb;
  if(hi-lo > .05){
    vec2 g = vec2(-((a+b)-(c+d)), (a+c)-(b+d)); g = clamp(g/(min(abs(g.x),abs(g.y))+max((a+b+c+d)*.03,.008)),-6.,6.)*p;
    vec3 x = .5*(texture(uPic,uv+g*(1./3.-.5)).rgb + texture(uPic,uv+g*(2./3.-.5)).rgb);
    vec3 y = x*.5 + .25*(texture(uPic,uv-g*.5).rgb + texture(uPic,uv+g*.5).rgb);
    float l = dot(y,vec3(.3,.59,.11)); o = (l<lo||l>hi) ? x : y;
  }
  float n = fract(sin(dot(gl_FragCoord.xy+mod(floor(uTime*12.),64.)*17.,vec2(12.9898,78.233)))*43758.5453);
  color = vec4(o + (n-.5)*.016, 1.);
}`;

const SHADOW = 1024;
type Target = { frame: WebGLFramebuffer; pic: WebGLTexture };

function studio(gl: WebGL2RenderingContext) {
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float"))
    throw new Error("no room for bright light in this browser's pictures");

  const program = programs(gl);
  const water = program(FULL, WATER_F);
  const atoms = program(ATOM_V, ATOM_F);
  const shade = program(ATOM_V, SHADE_F);
  const specks = program(SPECK_V, SPECK_F);
  const lens = program(FULL, LENS_F);
  const print = program(FULL, PRINT_F);
  const finish = program(FULL, FINISH_F);

  const upload = (data: Float32Array<ArrayBuffer>) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  };
  const body = molecule();
  const count = body.length / FLOATS;
  const balls = gl.createVertexArray()!;
  gl.bindVertexArray(balls);
  upload(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  upload(body);
  for (const i of [0, 1, 2]) {
    gl.enableVertexAttribArray(i + 1);
    gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
    gl.vertexAttribDivisor(i + 1, 1);
  }
  const r = random(5);
  const SPECKS = 170;
  const motes = gl.createVertexArray()!;
  gl.bindVertexArray(motes);
  upload(
    new Float32Array(
      Array.from({ length: SPECKS }, () => [
        (r() - 0.5) * 190,
        (r() - 0.5) * 140,
        (r() - 0.55) * 170,
        r() * r(),
      ]).flat(),
    ),
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  const nothing = gl.createVertexArray()!;

  const texture = (format: number, w: number, h: number, filter: number) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const target = (format: number, w: number, h: number): Target => {
    const pic = texture(format, w, h, gl.LINEAR);
    const frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic, 0);
    return { frame, pic };
  };
  const map = texture(gl.DEPTH_COMPONENT24, SHADOW, SHADOW, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const dark = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, dark);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);

  let size = "";
  let scene: Target, soft: Target, printed: Target, deep: WebGLRenderbuffer | null;
  const fit = (w: number, h: number) => {
    if (size === `${w} ${h}`) return;
    if (size) {
      for (const t of [scene, soft, printed]) {
        gl.deleteFramebuffer(t.frame);
        gl.deleteTexture(t.pic);
      }
      gl.deleteRenderbuffer(deep);
    }
    size = `${w} ${h}`;
    scene = target(gl.RGBA16F, w, h);
    deep = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, deep);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, deep);
    soft = target(gl.RGBA16F, w >> 1, h >> 1);
    printed = target(gl.RGBA8, w, h);
  };
  const onto = (frame: WebGLFramebuffer | null, w: number, h: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, w, h);
    gl.scissor(0, 0, w, h);
  };
  const see = (slot: number, t: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, t);
  };
  const sheet = () => {
    gl.bindVertexArray(nothing);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  return (f: Frame, w: number, h: number) => {
    const shape = w / h;
    const small = shape < 0.95;
    fit(w, h);
    gl.disable(gl.BLEND);

    // the camera
    const FAR = 150;
    const fov = small ? mix(34, 29, clamp((shape - 0.45) / 0.4)) : 29.5;
    const g = 1 / Math.tan((fov * Math.PI) / 360);
    const shift: [number, number] = small
      ? [0.12, -0.52]
      : [mix(0.52, 0.44, clamp((shape - 1.2) / 0.8)), 0.02];
    const cam = [g / shape, g, shift[0], shift[1]] as const;
    // focus arrives once, then wanders gently along the molecule
    const arrive = easeOut(f.age / 3.2);
    const focus = FAR - 7 + Math.sin(f.t * 0.19) * 3.5 - (1 - arrive) * 34;
    const most = Math.round(clamp(h * 0.026, 10, 34));
    const sight = [focus, 3.1, most, 0] as const;
    const glow = small ? [0.66, 0.24] : [0.74, 0.6];
    const sky = (p: typeof water) => {
      p.f("uTime", f.t);
      p.f("uGlow", glow[0]!, glow[1]!);
      p.f("uShape", shape);
    };

    // the molecules: one in focus, the others far behind it
    const rise = (f.scroll - 0.5) * 34;
    const tilt = small ? -1.08 : -0.5;
    const place = (o: V3, z: number, x: number) => {
      const q = mulQ(mulQ(turn("z", z), turn("x", x)), turn("x", -Math.PI / 2));
      const [a, b, c] = [rotate(q, 1, 0, 0), rotate(q, 0, 1, 0), rotate(q, 0, 0, 1)];
      return new Float32Array([...a, 0, ...b, 0, ...c, 0, o[0], o[1], o[2] - FAR, 1]);
    };
    const come = (1 - arrive) * 10;
    const molecules = [
      {
        place: place(
          [f.px * -1.6, rise + f.py * 1.2 - come, 0],
          tilt + f.px * 0.035 + Math.sin(f.t * 0.11) * 0.025,
          0.34 + f.py * 0.05 + Math.sin(f.t * 0.09) * 0.03,
        ),
        spin: f.t * 0.16 + f.scroll * 2.2 + f.px * 0.25,
        bend: [f.t * 0.17, f.t * 0.12 + 1.4, 5.5],
      },
      {
        place: place([small ? -34 : 54, 10 + rise * 0.5, -120], 0.72, -0.3),
        spin: f.t * 0.1 + 2,
        bend: [f.t * 0.12 + 2, f.t * 0.1, 8],
      },
      {
        place: place([small ? 40 : -64, -34 + rise * 0.35, -205], -1.15, 0.2),
        spin: f.t * 0.08 + 4,
        bend: [f.t * 0.1 + 4, f.t * 0.13, 9],
      },
    ];

    // shadow of the first molecule, seen from the lamp
    const lamp: V3 = [-0.5, 0.62, 0.6];
    const n = Math.hypot(...lamp);
    const L = lamp.map((x) => x / n) as unknown as V3;
    const R: V3 = [L[2] / Math.hypot(L[0], L[2]), 0, -L[0] / Math.hypot(L[0], L[2])];
    const U: V3 = [L[1] * R[2] - L[2] * R[1], L[2] * R[0] - L[0] * R[2], L[0] * R[1] - L[1] * R[0]];
    const wide = 1 / 74;
    // prettier-ignore
    const sun = new Float32Array([
      R[0]*wide, U[0]*wide, -L[0]*wide, 0, R[1]*wide, U[1]*wide, -L[1]*wide, 0, R[2]*wide, U[2]*wide, -L[2]*wide, 0,
      R[2]*wide*FAR, U[2]*wide*FAR, -L[2]*wide*FAR, 1,
    ]);
    const one = molecules[0]!;
    const pose = (p: typeof atoms, m: typeof one, second: number) => {
      p.m("uPlace", m.place);
      p.f("uSpin", m.spin, second);
      p.f("uBend", m.bend[0]!, m.bend[1]!, m.bend[2]!);
    };
    gl.enable(gl.DEPTH_TEST);
    onto(dark, SHADOW, SHADOW);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    shade.use();
    shade.m("uSun", sun);
    shade.f("uShade", 1);
    pose(shade, one, wide);
    gl.bindVertexArray(balls);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);

    // water, atoms, specks
    onto(scene.frame, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    water.use();
    sky(water);
    sheet();
    gl.enable(gl.DEPTH_TEST);
    see(0, map);
    atoms.use();
    sky(atoms);
    atoms.i("uMap", 0);
    atoms.m("uSun", sun);
    atoms.f("uShade", 0);
    atoms.f("uLens", ...cam);
    atoms.f("uSize", w, h);
    atoms.f("uFocus", ...sight);
    atoms.f("uFog", 150, 82);
    gl.bindVertexArray(balls);
    molecules.forEach((m, i) => {
      const run = ((f.t * 9 + 70) % 170) - 85;
      atoms.f("uMain", i ? 0 : 1);
      atoms.f("uRead", run, i ? 0 : smooth(1.5, 4, f.age) * smooth(0, 22, 85 - Math.abs(run)));
      pose(atoms, m, 0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.colorMask(true, true, true, false);
    gl.depthMask(false);
    specks.use();
    specks.f("uLens", ...cam);
    specks.f("uSize", w, h);
    specks.f("uFocus", FAR, sight[1], most, 0);
    specks.f("uTime", f.t);
    gl.bindVertexArray(motes);
    gl.drawArrays(gl.POINTS, 0, SPECKS);
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    // the lens, the print, the finish
    onto(soft.frame, w >> 1, h >> 1);
    see(0, scene.pic);
    lens.use();
    lens.i("uPic", 0);
    lens.f("uSize", w, h);
    lens.f("uMax", most);
    sheet();
    onto(printed.frame, w, h);
    see(1, soft.pic);
    print.use();
    print.i("uPic", 0);
    print.i("uSoft", 1);
    print.f("uSize", w, h);
    print.f("uMax", most);
    sheet();
    onto(null, w, h);
    see(0, printed.pic);
    finish.use();
    finish.i("uPic", 0);
    finish.f("uSize", w, h);
    finish.f("uTime", f.t);
    sheet();
  };
}

const studios = new WeakMap<WebGL2RenderingContext, ReturnType<typeof studio>>();
/** The studio is built once and kept, so that coming back to the page costs nothing. */
export const dnaFilm = (): Film => ({
  film: (gl) => {
    const ready = studios.get(gl) ?? studio(gl);
    studios.set(gl, ready);
    return ready;
  },
});
