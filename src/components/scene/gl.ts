/** Small WebGL helpers for films (see `Film` in engine.ts). */

export const HEAD = "#version 300 es\nprecision highp float;\n";
/** One triangle over the whole picture. */
export const FULL = `${HEAD}out vec2 uv;
void main(){ uv = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(uv*2.-1., 0., 1.); }`;

/** Builds shader programs whose values are set by name. */
export const programs = (gl: WebGL2RenderingContext) => (vert: string, frag: string) => {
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
  const u = (n: string) => {
    if (!known.has(n)) known.set(n, gl.getUniformLocation(p, n));
    return known.get(n)!;
  };
  return {
    use: () => gl.useProgram(p),
    f: (n: string, ...v: number[]) =>
      [gl.uniform1fv, gl.uniform2fv, gl.uniform3fv, gl.uniform4fv][v.length - 1]!.call(gl, u(n), v),
    m: (n: string, v: Float32Array) => gl.uniformMatrix4fv(u(n), false, v),
    list: (n: string, size: 2 | 3, v: Float32Array) =>
      size === 2 ? gl.uniform2fv(u(n), v) : gl.uniform3fv(u(n), v),
    i: (n: string, v: number) => gl.uniform1i(u(n), v),
  };
};

/**
 * Loads pictures into textures, once for each `key` and drawing surface. Returns undefined while they
 * are on their way and calls `again` when all have arrived. `exact` keeps the values of a map as they are.
 */
export function pictures(
  gl: WebGL2RenderingContext,
  key: string,
  sources: readonly { src: string; exact?: boolean }[],
  again: () => void,
): WebGLTexture[] | undefined {
  const shelf = shelves.get(gl) ?? new Map<string, WebGLTexture[] | "coming">();
  shelves.set(gl, shelf);
  const have = shelf.get(key);
  if (have) return have === "coming" ? undefined : have;
  shelf.set(key, "coming");
  Promise.all(
    sources.map(async ({ src }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    }),
  )
    .then((all) => {
      const made = all.map((img, i) => {
        const exact = sources[i]!.exact;
        const t = gl.createTexture()!;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        if (!exact) gl.generateMipmap(gl.TEXTURE_2D);
        const small = exact ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, exact ? gl.NEAREST : gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      });
      shelf.set(key, made);
      again();
    })
    .catch((e) => console.warn("A picture did not arrive:", e));
  return undefined;
}
const shelves = new WeakMap<WebGL2RenderingContext, Map<string, WebGLTexture[] | "coming">>();

/** Paints one triangle over a frame of w by h pixels with these textures as uPic0, uPic1 and so on. */
export function paint(
  gl: WebGL2RenderingContext,
  program: ReturnType<ReturnType<typeof programs>>,
  textures: WebGLTexture[],
  w: number,
  h: number,
  set: () => void,
) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h);
  gl.scissor(0, 0, w, h);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.bindVertexArray(null);
  program.use();
  textures.forEach((t, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, t);
    program.i(`uPic${i}`, i);
  });
  set();
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
