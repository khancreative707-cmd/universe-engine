import { Scene, Material, SURF } from './scene';
import { OrbitCamera } from './camera';
import * as G from './geometry';
import * as S from './shaders';
import { M4, compose } from '../math/mat4';
import { V3, norm, cross, sub } from '../math/vec';

interface Program { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }
interface Mesh { vao: WebGLVertexArrayObject; count: number; buffers: WebGLBuffer[] }
interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }
export interface Viewport { scene: Scene; camera: OrbitCamera }

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  private programs: Record<string, Program> = {};
  private meshes = new Map<string, Mesh>();
  private dyn = new Map<string, Mesh>();
  private cube!: WebGLTexture;
  private msaa: { fb: WebGLFramebuffer; color: WebGLRenderbuffer; depth: WebGLRenderbuffer } | null = null;
  private resolve: Target | null = null;
  private bloom: Target[] = [];
  private lineVao!: WebGLVertexArrayObject; private lineBuf!: WebGLBuffer;
  private spriteVao!: WebGLVertexArrayObject; private spriteBuf!: WebGLBuffer;
  private instanceBuf!: WebGLBuffer;
  private emptyVao!: WebGLVertexArrayObject;
  private hdr: boolean;
  width = 1; height = 1; pixelRatio = 1; samples = 4; bloomEnabled = true; holeSteps = 260;
  stats = { draws: 0 };

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL 2 is not available in this browser.');
    this.gl = gl;
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.init();
  }

  private init() {
    const gl = this.gl;
    const P = (name: string, vs: string, fs: string) => (this.programs[name] = this.program(name, vs, fs));
    P('mesh', S.MESH_VS, S.MESH_FS); P('line', S.LINE_VS, S.LINE_FS); P('sprite', S.SPRITE_VS, S.SPRITE_FS);
    P('sky', S.FULL_VS, S.SKY_FS); P('hole', S.FULL_VS, S.HOLE_FS); P('bake', S.FULL_VS, S.BAKE_FS);
    P('bright', S.FULL_VS, S.BRIGHT_FS); P('up', S.FULL_VS, S.BLUR_UP_FS); P('composite', S.FULL_VS, S.COMPOSITE_FS);
    const geos: Record<string, G.Geometry> = {
      sphere: G.sphere(), sphereLo: G.sphere(18, 12), box: G.box(), cylinder: G.cylinder(), cone: G.cylinder(1, 0), torus: G.torus(0.07), torusThin: G.torus(0.012, 128, 8),
      plane: G.plane(), ring: G.annulus(0.55), disc: G.annulus(0.001, 48), rock: G.rock(),
    };
    for (const [k, g] of Object.entries(geos)) this.meshes.set(k, this.upload(g, false));
    this.emptyVao = gl.createVertexArray()!;
    this.instanceBuf = gl.createBuffer()!;
    [this.lineVao, this.lineBuf] = this.instanced([[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 1, 10]], 11);
    [this.spriteVao, this.spriteBuf] = this.instanced([[0, 3, 0], [1, 4, 3], [2, 1, 7]], 8);
    this.bakeSky();
  }

  private program(name: string, vs: string, fs: string): Program {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Shader ${name}: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s); gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Link ${name}: ${gl.getProgramInfoLog(p)}`);
    const cache = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n) => { if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n)); return cache.get(n)!; } };
  }
  private upload(g: G.Geometry, dynamic: boolean): Mesh {
    const gl = this.gl, vao = gl.createVertexArray()!, buffers: WebGLBuffer[] = [];
    gl.bindVertexArray(vao);
    const usage = dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
    [g.positions, g.normals, g.colors].forEach((data, i) => {
      if (!data) return;
      const b = gl.createBuffer()!; buffers[i] = b;
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0);
    });
    const ib = gl.createBuffer()!; buffers[3] = ib;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.indices, usage);
    gl.bindVertexArray(null);
    return { vao, count: g.indices.length, buffers };
  }
  private instanced(attrs: number[][], stride: number): [WebGLVertexArrayObject, WebGLBuffer] {
    const gl = this.gl, vao = gl.createVertexArray()!, buf = gl.createBuffer()!;
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (const [loc, size, off] of attrs) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(loc, 1); }
    gl.bindVertexArray(null);
    return [vao, buf];
  }
  private bakeSky() {
    const gl = this.gl, size = 1024;
    this.cube = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.cube);
    const type = this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, internal = this.hdr ? gl.RGBA16F : gl.RGBA8;
    for (let f = 0; f < 6; f++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, internal, size, size, 0, gl.RGBA, type, null);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, w, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, size, size);
    const prog = this.programs.bake; gl.useProgram(prog.p); gl.bindVertexArray(this.emptyVao);
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.cube, 0);
      gl.uniform1i(prog.u('uFace'), f); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.deleteFramebuffer(fb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private target(w: number, h: number): Target {
    const gl = this.gl, tex = gl.createTexture()!, fb = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.hdr ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }
  resize(cssW: number, cssH: number, ratio: number, samples: number) {
    const w = Math.max(2, Math.round(cssW * ratio)), h = Math.max(2, Math.round(cssH * ratio));
    this.pixelRatio = ratio;
    samples = Math.min(samples, this.gl.getParameter(this.gl.MAX_SAMPLES));
    if (w === this.width && h === this.height && samples === this.samples && this.resolve) return;
    this.width = w; this.height = h; this.samples = samples;
    this.canvas.width = w; this.canvas.height = h;
    const gl = this.gl;
    if (this.msaa) { gl.deleteFramebuffer(this.msaa.fb); gl.deleteRenderbuffer(this.msaa.color); gl.deleteRenderbuffer(this.msaa.depth); }
    for (const t of [this.resolve, ...this.bloom]) if (t) { gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex); }
    const fb = gl.createFramebuffer()!, color = gl.createRenderbuffer()!, depth = gl.createRenderbuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, color); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, this.hdr ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    this.msaa = { fb, color, depth };
    this.resolve = this.target(w, h);
    this.bloom = [2, 4, 8, 16, 32].map((d) => this.target(Math.max(1, Math.floor(w / d)), Math.max(1, Math.floor(h / d))));
  }

  /** Frees GPU buffers for procedurally updated meshes (called when the experiment changes). */
  disposeDynamic() {
    for (const m of this.dyn.values()) { this.gl.deleteVertexArray(m.vao); for (const b of m.buffers) if (b) this.gl.deleteBuffer(b); }
    this.dyn.clear();
  }
  get dynamicCount() { return this.dyn.size; }

  private syncDynamic(scene: Scene) {
    const gl = this.gl;
    for (const [key, g] of scene.dynamic) {
      const id = 'dyn:' + key, m = this.dyn.get(id);
      if (!m || m.count !== g.indices.length || (!!g.colors !== !!m.buffers[2])) {
        if (m) { gl.deleteVertexArray(m.vao); for (const b of m.buffers) if (b) gl.deleteBuffer(b); }
        this.dyn.set(id, this.upload(g, true));
      } else {
        gl.bindVertexArray(null);
        [g.positions, g.normals, g.colors].forEach((d, i) => { if (d) { gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); } });
        gl.bindVertexArray(m.vao); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.indices, gl.DYNAMIC_DRAW); gl.bindVertexArray(null);
      }
    }
  }
  private material(p: Program, m: Material) {
    const gl = this.gl;
    gl.uniform3fv(p.u('uColor'), m.color); gl.uniform3fv(p.u('uColor2'), m.color2 ?? m.color);
    gl.uniform1f(p.u('uEmissive'), m.emissive ?? 0); gl.uniform1f(p.u('uMetal'), m.metal ?? 0.05); gl.uniform1f(p.u('uRough'), m.rough ?? 0.55);
    gl.uniform1f(p.u('uOpacity'), m.opacity ?? 1); gl.uniform1f(p.u('uSeed'), m.seed ?? 0); gl.uniform1i(p.u('uSurface'), m.surface ?? 0);
    gl.uniform3fv(p.u('uRim'), m.rim ?? [0, 0, 0]); gl.uniform4fv(p.u('uOcc'), m.occ ?? [0, 0, 0, 0]);
  }

  render(views: Viewport[], time: number, warp: number) {
    const gl = this.gl;
    if (!this.msaa || !this.resolve || gl.isContextLost()) return;
    this.stats.draws = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaa.fb);
    gl.enable(gl.SCISSOR_TEST);
    const n = views.length;
    // Side by side on landscape screens, stacked on portrait ones.
    const stacked = n === 2 && this.width < this.height;
    views.forEach((v, i) => {
      const w = stacked ? this.width : Math.floor(this.width / n), h = stacked ? Math.floor(this.height / 2) : this.height;
      const x = stacked ? 0 : i * w, y = stacked ? (1 - i) * h : 0;
      gl.viewport(x, y, w, h); gl.scissor(x, y, w, h);
      this.draw(v.scene, v.camera, w / h, w, h, time);
    });
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaa.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.resolve.fb);
    gl.blitFramebuffer(0, 0, this.width, this.height, 0, 0, this.width, this.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    this.post(views[0].scene.bloom, time, warp);
  }

  private draw(scene: Scene, cam: OrbitCamera, aspect: number, w: number, h: number, time: number) {
    const gl = this.gl;
    const vp = cam.viewProj(aspect), eye = cam.eye(aspect);
    gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const hole = scene.sky === 'hole';
    const sky = this.programs[hole ? 'hole' : 'sky'];
    gl.useProgram(sky.p); gl.bindVertexArray(this.emptyVao);
    gl.uniformMatrix4fv(sky.u('uInvViewProj'), false, invert(vp));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.cube); gl.uniform1i(sky.u('uCube'), 0);
    gl.uniform1f(sky.u('uTime'), time);
    if (hole) { gl.uniform1f(sky.u('uScale'), scene.hole.scale); gl.uniform1f(sky.u('uDisk'), scene.hole.disk); gl.uniform1f(sky.u('uLens'), scene.hole.lens); gl.uniform1f(sky.u('uSteps'), this.holeSteps); }
    else { gl.uniform1i(sky.u('uMode'), scene.sky === 'space' ? 0 : 1); gl.uniform3fv(sky.u('uTint'), scene.tint); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    this.syncDynamic(scene);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const mp = this.programs.mesh;
    gl.useProgram(mp.p);
    gl.uniformMatrix4fv(mp.u('uViewProj'), false, vp); gl.uniform3fv(mp.u('uCam'), eye); gl.uniform1f(mp.u('uTime'), time);
    gl.uniform3fv(mp.u('uAmbSky'), scene.ambientSky); gl.uniform3fv(mp.u('uAmbGround'), scene.ambientGround);
    const lights = scene.lights.slice(0, 3);
    gl.uniform1i(mp.u('uLights'), lights.length);
    if (lights.length) {
      const pos = new Float32Array(12), col = new Float32Array(9);
      lights.forEach((l, i) => { pos.set(l.v, i * 4); col.set(l.color, i * 3); });
      gl.uniform4fv(mp.u('uLightPos[0]'), pos); gl.uniform3fv(mp.u('uLightColor[0]'), col);
    }
    const isClear = (m: Material) => !m.additive && ((m.opacity ?? 1) < 1 || m.surface === SURF.floor);
    const one = (it: { mesh: string; matrix: M4; mat: Material }) => {
      const mesh = this.meshes.get(it.mesh) ?? this.dyn.get(it.mesh);
      if (!mesh) return;
      this.material(mp, it.mat); gl.uniformMatrix4fv(mp.u('uModel'), false, it.matrix);
      gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0); this.stats.draws++;
    };
    gl.uniform1i(mp.u('uInstanced'), 0);
    for (const it of scene.meshes) if (!isClear(it.mat) && !it.mat.additive) one(it);
    // instanced meshes
    if (scene.instances.length) {
      gl.uniform1i(mp.u('uInstanced'), 1);
      for (const it of scene.instances) {
        const mesh = this.meshes.get(it.mesh)!;
        gl.bindVertexArray(mesh.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuf); gl.bufferData(gl.ARRAY_BUFFER, it.data, gl.STREAM_DRAW);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(3, 1);
        gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(4, 1);
        this.material(mp, it.mat); gl.uniformMatrix4fv(mp.u('uModel'), false, IDENTITY);
        gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0, it.count); this.stats.draws++;
        gl.disableVertexAttribArray(3); gl.disableVertexAttribArray(4);
      }
      gl.uniform1i(mp.u('uInstanced'), 0);
    }
    // translucent, back to front
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    const depth = (m: M4) => (m[12] - eye[0]) ** 2 + (m[13] - eye[1]) ** 2 + (m[14] - eye[2]) ** 2;
    const clear = scene.meshes.filter((m) => isClear(m.mat)).sort((a, b) => (a.mat.surface === SURF.floor ? -1 : b.mat.surface === SURF.floor ? 1 : depth(b.matrix) - depth(a.matrix)));
    // Floors and contact shadows first, then everything else.
    for (const it of clear.filter((m) => m.mat.surface === SURF.floor)) one(it);
    for (const it of clear.filter((m) => m.mat.surface !== SURF.floor)) one(it);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
    for (const it of scene.meshes) if (it.mat.additive) one(it);
    gl.disable(gl.CULL_FACE);
    // lines
    const lp = this.programs.line;
    gl.useProgram(lp.p); gl.uniformMatrix4fv(lp.u('uViewProj'), false, vp); gl.uniform2f(lp.u('uViewport'), w, h); gl.uniform1f(lp.u('uPx'), this.pixelRatio);
    gl.bindVertexArray(this.lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    for (const [data, additive] of [[scene.lines, false], [scene.glowLines, true]] as const) {
      if (!data.length) continue;
      gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STREAM_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.length / 11); this.stats.draws++;
    }
    if (scene.sprites.length) {
      const sp = this.programs.sprite;
      gl.useProgram(sp.p); gl.uniformMatrix4fv(sp.u('uViewProj'), false, vp);
      const f = norm(sub(cam.target, eye)), r = norm(cross(f, [0, 1, 0])), u: V3 = cross(r, f);
      gl.uniform3fv(sp.u('uRight'), r); gl.uniform3fv(sp.u('uUp'), u); gl.uniform1f(sp.u('uTime'), time);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.bindVertexArray(this.spriteVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(scene.sprites), gl.STREAM_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, scene.sprites.length / 8); this.stats.draws++;
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }

  private post(bloomK: number, time: number, warp: number) {
    const gl = this.gl, res = this.resolve!;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.emptyVao); gl.activeTexture(gl.TEXTURE0);
    const pass = (prog: Program, dst: Target | null, src: Target) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst?.fb ?? null); gl.viewport(0, 0, dst?.w ?? this.width, dst?.h ?? this.height);
      gl.bindTexture(gl.TEXTURE_2D, src.tex); gl.uniform1i(prog.u('uTex'), 0); gl.uniform2f(prog.u('uTexel'), 1 / src.w, 1 / src.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    if (this.bloomEnabled) {
      const b = this.programs.bright; gl.useProgram(b.p);
      this.bloom.forEach((t, i) => { gl.uniform1i(b.u('uFirst'), i === 0 ? 1 : 0); pass(b, t, i === 0 ? res : this.bloom[i - 1]); });
      const up = this.programs.up; gl.useProgram(up.p);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = this.bloom.length - 1; i > 0; i--) pass(up, this.bloom[i - 1], this.bloom[i]);
      gl.disable(gl.BLEND);
    }
    const c = this.programs.composite; gl.useProgram(c.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.width, this.height);
    gl.bindTexture(gl.TEXTURE_2D, res.tex); gl.uniform1i(c.u('uScene'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bloom[0].tex); gl.uniform1i(c.u('uBloom'), 1);
    gl.uniform1f(c.u('uBloomK'), this.bloomEnabled ? bloomK * 0.34 : 0); gl.uniform1f(c.u('uWarp'), warp); gl.uniform1f(c.u('uTime'), time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }
}
const IDENTITY = compose([0, 0, 0], [0, 0, 0], [1, 1, 1]);
export function invert(m: M4): M4 {
  const o = new Float32Array(16);
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  det = det ? 1 / det : 0;
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det; o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det; o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det; o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det; o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return o;
}
