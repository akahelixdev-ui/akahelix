/**
 * The rack of the test menu: 36 glass vials, one for each test.
 *
 * The rack was photographed once with every vial dark and once for the light of each single vial.
 * Light simply adds up, so the film mixes these pictures in any combination and colour: glass,
 * reflections and the glow on the metal are always right. `<shape>.webp` is the dark rack,
 * `-near` holds the light close to each vial, `-far` (small) what it throws on everything else.
 */
import tall from "@/assets/rack/tall.json";
import tallFar from "@/assets/rack/tall-far.webp";
import tallNear from "@/assets/rack/tall-near.webp";
import tallDark from "@/assets/rack/tall.webp";
import wide from "@/assets/rack/wide.json";
import wideFar from "@/assets/rack/wide-far.webp";
import wideNear from "@/assets/rack/wide-near.webp";
import wideDark from "@/assets/rack/wide.webp";

import { damp, smooth, type Film, type Frame, type RGB } from "./engine";
import { FULL, HEAD, programs } from "./gl";

export type RackState = {
  /** tests that fit the search */
  on: Set<string>;
  /** the open test */
  open: string | null;
  vials: { id: string; area: string }[];
};

/** Light of each area: molecular, cytogenetics, anatomic pathology. */
const LIGHT: Record<string, RGB> = {
  MOL: [0.13, 0.34, 1.2],
  CYG: [0.5, 0.65, 0.92],
  AP: [1.2, 0.5, 0.1],
};
const VIALS = 36;
const ACROSS = 6; // vials in a row of the light pictures

const SHAPES = {
  wide: { ...wide, dark: wideDark, nearSrc: wideNear, farSrc: wideFar },
  tall: { ...tall, dark: tallDark, nearSrc: tallNear, farSrc: tallFar },
};
type Shape = keyof typeof SHAPES;

/** One square per vial, showing its own light in its own colour. */
const LIGHT_V = `${HEAD}uniform vec3 uLight[${VIALS}]; uniform vec2 uAt[${VIALS}]; uniform vec2 uSize, uEdge; uniform vec4 uView; uniform float uFar;
out vec2 at; flat out vec3 light;
void main(){
  vec2 c = vec2(gl_VertexID&1, gl_VertexID>>1), cell = vec2(gl_InstanceID%${ACROSS}, gl_InstanceID/${ACROSS});
  light = uLight[gl_InstanceID];
  at = (cell + mix(uEdge, 1.-uEdge, c))/float(${ACROSS});
  vec2 p = uFar > .5 ? c : (uAt[gl_InstanceID] + c*uSize - uView.xy)/uView.zw;
  gl_Position = vec4(uFar > .5 ? p*2.-1. : vec2(p.x*2.-1., 1.-p.y*2.), 0., 1.);
}`;
const LIGHT_F = `${HEAD}in vec2 at; flat in vec3 light; out vec4 color; uniform sampler2D uPic; uniform float uMost;
void main(){ float l = texture(uPic,at).r; color = vec4(light*l*l*uMost, 0.); }`;
const DARK_F = `${HEAD}in vec2 uv; out vec4 color; uniform sampler2D uPic, uFarPic; uniform vec4 uView;
void main(){ vec2 p = uView.xy + vec2(uv.x,1.-uv.y)*uView.zw;
  color = vec4(pow(texture(uPic,p).rgb, vec3(2.2))*2. + texture(uFarPic,p).rgb, 1.); }`;
/** Develops the picture; the finest grain keeps the dark blues from banding. */
const PRINT_F = `${HEAD}in vec2 uv; out vec4 color; uniform sampler2D uPic; uniform float uTime;
void main(){
  vec3 c = texture(uPic,uv).rgb; c = (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c = pow(clamp(c,0.,1.), vec3(1./2.2));
  float n = fract(sin(dot(gl_FragCoord.xy+mod(floor(uTime*12.),64.)*17.,vec2(12.9898,78.233)))*43758.5453);
  color = vec4(c + (n-.5)*.014, 1.);
}`;

function darkroom(gl: WebGL2RenderingContext) {
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float"))
    throw new Error("no room for bright light in this browser's pictures");
  const program = programs(gl);
  const dark = program(FULL, DARK_F);
  const light = program(LIGHT_V, LIGHT_F);
  const print = program(FULL, PRINT_F);
  const nothing = gl.createVertexArray()!;

  const texture = () => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const)
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const target = () => {
    const pic = texture();
    const frame = gl.createFramebuffer()!;
    let size = "";
    return {
      pic,
      onto(w: number, h: number) {
        if (size !== `${w} ${h}`) {
          size = `${w} ${h}`;
          gl.bindTexture(gl.TEXTURE_2D, pic);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic, 0);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.viewport(0, 0, w, h);
        gl.scissor(0, 0, w, h);
      },
    };
  };
  const glow = target();
  const scene = target();

  type Pictures = { dark: WebGLTexture; near: WebGLTexture; far: WebGLTexture };
  const kept: Partial<Record<Shape, Pictures | "coming">> = {};
  /** The pictures of one shape; undefined while they are on their way. */
  const pictures = (shape: Shape, again: () => void) => {
    const have = kept[shape];
    if (have) return have === "coming" ? undefined : have;
    kept[shape] = "coming";
    const s = SHAPES[shape];
    const load = async (src: string) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    };
    Promise.all([s.dark, s.nearSrc, s.farSrc].map(load))
      .then((all) => {
        const [a, b, c] = all.map((img) => {
          gl.activeTexture(gl.TEXTURE0);
          const t = texture();
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          return t;
        });
        kept[shape] = { dark: a!, near: b!, far: c! };
        again();
      })
      .catch((e) => console.warn("The pictures of the rack did not arrive:", e));
    return undefined;
  };

  const see = (slot: number, t: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, t);
  };
  /** `view` is the part of the picture on screen: left, top, width, height. */
  return (
    shape: Shape,
    view: readonly [number, number, number, number],
    lights: Float32Array,
    time: number,
    w: number,
    h: number,
    again: () => void,
  ) => {
    const pic = pictures(shape, again);
    if (!pic) return false;
    const s = SHAPES[shape];
    const [fw, fh] = [Math.floor(s.size[0]! / 5), Math.floor(s.size[1]! / 5)];
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(nothing);
    const vials = (far: boolean) => {
      see(0, far ? pic.far : pic.near);
      light.use();
      light.i("uPic", 0);
      light.f("uFar", far ? 1 : 0);
      light.f("uMost", far ? 1 : 4);
      light.f("uView", ...view);
      light.f("uSize", s.near[0]!, s.near[1]!);
      if (far) light.f("uEdge", 0.5 / fw, 0.5 / fh);
      else light.f("uEdge", 0, 0);
      light.list("uLight", 3, lights);
      light.list("uAt", 2, new Float32Array(s.at.flat()));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, VIALS);
      gl.disable(gl.BLEND);
    };
    glow.onto(fw, fh);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    vials(true);
    scene.onto(w, h);
    see(0, pic.dark);
    see(1, glow.pic);
    dark.use();
    dark.i("uPic", 0);
    dark.i("uFarPic", 1);
    dark.f("uView", ...view);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    vials(false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.scissor(0, 0, w, h);
    see(0, scene.pic);
    print.use();
    print.i("uPic", 0);
    print.f("uTime", time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };
}
const darkrooms = new WeakMap<WebGL2RenderingContext, ReturnType<typeof darkroom>>();

/** Vials that fit the search glow; the open test shines, the one under the pointer brightens. */
export function rackFilm(
  state: RackState,
  hover: (id: string | null, x: number, y: number) => void,
): Film {
  const level = state.vials.map(() => 0);
  const near = state.vials.map(() => 0);
  const lights = new Float32Array(VIALS * 3);
  let over = -1;

  const point = (f: Frame, spots: number[][]) => {
    over = -1;
    if (f.mouse) {
      let far = Math.max(26, f.w * 0.045);
      spots.forEach(([x, y], i) => {
        // a vial is taller than wide
        const m = Math.hypot(x! - f.mouse![0], (y! - f.mouse![1]) * 0.62);
        if (m < far) {
          far = m;
          over = i;
        }
      });
    }
    const at = spots[over];
    hover(at ? state.vials[over]!.id : null, at?.[0] ?? 0, at?.[1] ?? 0);
  };

  return {
    hover: true,
    film: (gl, again) => {
      const develop = darkrooms.get(gl) ?? darkroom(gl);
      darkrooms.set(gl, develop);
      return (f, w, h) => {
        const shape = f.w / f.h < 1.08 ? "tall" : "wide";
        const s = SHAPES[shape];
        // fill the frame, and follow the pointer a little
        const ratio = f.w / f.h / (s.size[0]! / s.size[1]!);
        const vw = Math.min(1, ratio) * 0.985;
        const vh = Math.min(1, 1 / ratio) * 0.985;
        const view = [(1 - vw) / 2 + f.px * 0.0075, (1 - vh) / 2 + f.py * 0.0075, vw, vh] as const;
        const spots = s.vial.map(([x, y]) => [
          ((x! - view[0]) / vw) * f.w,
          ((y! - view[1]) / vh) * f.h,
        ]);
        point(f, spots);
        state.vials.forEach((v, i) => {
          const on = state.on.has(v.id);
          const goal = v.id === state.open ? 2 : on ? (state.open ? 0.4 : 1) : 0.015;
          level[i] = damp(level[i]!, goal, 5, f.dt);
          near[i] = damp(near[i]!, over === i ? (on ? 0.9 : 0.35) : 0, 9, f.dt);
          const [col, row] = [i % 9, Math.floor(i / 9)];
          const born = smooth(0, 0.7, f.age - 0.25 - (col + row) * 0.09);
          const wave = 0.9 + 0.22 * Math.sin(f.t * 1.05 - col * 0.62 - row * 0.5);
          const k = (level[i]! * wave + near[i]!) * born;
          const c = LIGHT[v.area] ?? LIGHT["MOL"]!;
          lights.set([c[0] * k, c[1] * k, c[2] * k], i * 3);
        });
        return develop(shape, view, lights, f.t, w, h, again) ? undefined : false;
      };
    },
  };
}
