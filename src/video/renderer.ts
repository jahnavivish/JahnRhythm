import { styleUrl } from '../content/load';
import type { Fx, StylePack, Target } from '../content/types';
import type { Take } from '../take';
import { hexToRgb, LOOKS, MODE_INDEX, type Look } from './looks';
import { IMAGE_FS, QUAD_VS, TARGET_FS } from './shaders';
import type { StageFrame, Tile } from './stage';

export const STAGE_WIDTH = 1024;
export const STAGE_HEIGHT = 768;

type Uniforms = Record<string, WebGLUniformLocation>;

interface Program {
  program: WebGLProgram;
  u: Uniforms;
}

const num = (fx: Fx | undefined, key: string, fallback: number) => {
  const v = fx?.params[key];
  return typeof v === 'number' ? v : fallback;
};

export class Renderer {
  private gl: WebGL2RenderingContext;
  private image: Program;
  private target: Program;
  private quad: WebGLVertexArrayObject;
  private noise: WebGLTexture;

  private style?: StylePack;
  private look: Look = LOOKS[0];
  private images = new Map<string, WebGLTexture>();
  // absent/missing art goes through the target shader too, so it gets the mask
  private imageArrays = new Map<string, WebGLTexture>();
  private takeTextures = new Map<Take, WebGLTexture>();
  private partTextures: (WebGLTexture | undefined)[] = [];
  private loading = 0;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = STAGE_WIDTH;
    canvas.height = STAGE_HEIGHT;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
    if (!gl) throw new Error('webgl2 not available');
    this.gl = gl;

    this.image = this.link(QUAD_VS, IMAGE_FS);
    this.target = this.link(QUAD_VS, TARGET_FS);

    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
    for (const p of [this.image, this.target]) {
      const loc = gl.getAttribLocation(p.program, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    }

    // fallback for horizontal_displace when a style has no static texture
    const noise = new Uint8Array(256 * 4).map(() => Math.random() * 255);
    this.noise = this.texture2d(1, 256, noise);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  private link(vs: string, fs: string): Program {
    const { gl } = this;
    const program = gl.createProgram()!;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader error');
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link error');

    const u: Uniforms = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(program, i)!.name;
      u[name] = gl.getUniformLocation(program, name)!;
    }
    gl.useProgram(program);
    gl.uniform2f(u.u_stage, STAGE_WIDTH, STAGE_HEIGHT);
    return { program, u };
  }

  private texture2d(width: number, height: number, data: TexImageSource | Uint8Array) {
    const { gl } = this;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (data instanceof Uint8Array) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, data);
    }
    this.clampLinear(gl.TEXTURE_2D);
    return tex;
  }

  private textureArray(width: number, height: number, layers: TexImageSource[]) {
    const { gl } = this;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, width, height, layers.length);
    layers.forEach((layer, i) =>
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, layer),
    );
    this.clampLinear(gl.TEXTURE_2D_ARRAY);
    return tex;
  }

  private clampLinear(target: GLenum) {
    const { gl } = this;
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  async setStyle(style: StylePack) {
    const token = ++this.loading;
    const names = new Set<string>();
    for (const scene of Object.values(style.scenes)) {
      if (scene.background) names.add(scene.background);
      for (const t of scene.targets) {
        if (t.mask) names.add(t.mask);
        if (t.frame?.image) names.add(t.frame.image);
      }
    }
    const placeholders = [style.absentImage, style.missingImage].filter((n): n is string => !!n);
    if (style.noise) names.add(style.noise);

    const load = async (name: string) => {
      const res = await fetch(styleUrl(style.id, name));
      return createImageBitmap(await res.blob(), { premultiplyAlpha: 'none' });
    };
    const bitmaps = new Map(await Promise.all([...new Set([...names, ...placeholders])].map(async (n) => [n, await load(n)] as const)));
    if (token !== this.loading) {
      for (const b of bitmaps.values()) b.close();
      return;
    }

    const { gl } = this;
    for (const t of [...this.images.values(), ...this.imageArrays.values()]) gl.deleteTexture(t);
    this.images.clear();
    this.imageArrays.clear();
    for (const n of names) {
      const b = bitmaps.get(n)!;
      this.images.set(n, this.texture2d(b.width, b.height, b));
    }
    for (const n of placeholders) {
      const b = bitmaps.get(n)!;
      this.imageArrays.set(n, this.textureArray(b.width, b.height, [b]));
    }
    for (const b of bitmaps.values()) b.close();
    this.style = style;
  }

  setLook(look: Look) {
    this.look = look;
  }

  setTakes(takes: (Take | undefined)[]) {
    const keep = new Set(takes.filter(Boolean));
    for (const [take, tex] of this.takeTextures) {
      if (!keep.has(take)) {
        this.gl.deleteTexture(tex);
        this.takeTextures.delete(take);
      }
    }
    this.partTextures = takes.map((take) => {
      if (!take || take.frames.length === 0) return undefined;
      let tex = this.takeTextures.get(take);
      if (!tex) {
        const { width, height } = take.frames[0];
        tex = this.textureArray(width, height, take.frames);
        this.takeTextures.set(take, tex);
      }
      return tex;
    });
  }

  draw(frame: StageFrame) {
    const { gl, style } = this;
    gl.viewport(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    gl.clearColor(...hexToRgb(style?.backdrop ?? '#000000'), 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!style || !frame.scene) return;

    gl.bindVertexArray(this.quad);
    const bg = frame.scene.background && this.images.get(frame.scene.background);
    if (bg) this.drawImage(bg, STAGE_WIDTH / 2, STAGE_HEIGHT / 2, STAGE_WIDTH, STAGE_HEIGHT, 0);

    for (const target of frame.scene.targets) {
      const tile = frame.tiles[target.slot] ?? { kind: 'absent' };
      const scale = this.tileScale(tile);
      this.drawTile(target, tile, scale);
      const f = target.frame;
      const tex = f?.image && this.images.get(f.image);
      if (f && tex) {
        this.drawImage(tex, target.x + f.dx * scale, target.y + f.dy * scale, f.width * scale, f.height * scale, target.rotation);
      }
    }
  }

  private tileScale(tile: Tile) {
    if (tile.kind !== 'video') return 1;
    const anim = this.style?.animations[tile.part]?.find((a) => a.type === 'scale');
    if (!anim) return 1;
    const min = num(anim, 'min scale', 1);
    const max = num(anim, 'max scale', 1);
    return min + (max - min) * tile.pulse;
  }

  private place(u: Uniforms, x: number, y: number, w: number, h: number, rotationDeg: number) {
    const { gl } = this;
    gl.uniform2f(u.u_center, x, y);
    gl.uniform2f(u.u_size, w, h);
    gl.uniform1f(u.u_rotation, (rotationDeg * Math.PI) / 180);
  }

  private drawImage(tex: WebGLTexture, x: number, y: number, w: number, h: number, rotation: number) {
    const { gl } = this;
    const { program, u } = this.image;
    gl.useProgram(program);
    this.place(u, x, y, w, h, rotation);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(u.u_tex, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private drawTile(target: Target, tile: Tile, scale: number) {
    const { gl, style } = this;
    let frames: WebGLTexture | undefined;
    let layer = 0;
    if (tile.kind === 'video') {
      frames = this.partTextures[tile.part];
      layer = tile.frame;
    } else {
      const name = tile.kind === 'absent' ? style?.absentImage : style?.missingImage;
      frames = name ? this.imageArrays.get(name) : undefined;
    }
    if (!frames) return;

    const { program, u } = this.target;
    gl.useProgram(program);
    this.place(u, target.x, target.y, target.width * scale, target.height * scale, target.rotation);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, frames);
    gl.uniform1i(u.u_frames, 0);
    gl.uniform1f(u.u_layer, layer);
    gl.uniform1f(u.u_alpha, 1);

    const mask = target.mask && this.images.get(target.mask);
    gl.uniform1i(u.u_hasMask, mask ? 1 : 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mask || null);
    gl.uniform1i(u.u_mask, 1);

    const post = tile.kind === 'video' ? (style?.postprocs[tile.part] ?? []) : [];
    const levels = post.find((p) => p.type === 'levels');
    const colorize = post.find((p) => p.type === 'colorize');
    const displace = post.find((p) => p.type === 'horizontal_displace');

    gl.uniform1i(u.u_levels, levels ? 1 : 0);
    gl.uniform1f(u.u_brightness, num(levels, 'brightness', 0));
    // the original passes contrast "partially precomputed", this is the usual (1+c)/(1-c)
    const c = Math.min(0.99, num(levels, 'contrast', 0));
    gl.uniform1f(u.u_contrast, (1 + c) / (1 - c));

    gl.uniform1i(u.u_colorize, colorize ? 1 : 0);
    gl.uniform3f(u.u_colorizeColor, num(colorize, 'red', 1), num(colorize, 'green', 1), num(colorize, 'blue', 1));

    gl.uniform1f(u.u_displace, num(displace, 'magnitude', 0));
    gl.uniform1f(u.u_progress, tile.kind === 'video' ? tile.progress : 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, (style?.noise && this.images.get(style.noise)) || this.noise);
    gl.uniform1i(u.u_noise, 2);

    const { look } = this;
    const mode = look.modes[tile.kind === 'video' ? tile.part % look.modes.length : 0];
    gl.uniform1i(u.u_mode, MODE_INDEX[mode]);
    gl.uniform2f(u.u_tileSize, target.width * scale, target.height * scale);
    gl.uniform1f(u.u_cell, look.cell);
    gl.uniform1f(u.u_steps, Math.max(1, look.levels - 1));
    gl.uniform1f(u.u_lookContrast, look.contrast);
    gl.uniform3f(u.u_shadow, ...hexToRgb(look.shadow));
    gl.uniform3f(u.u_light, ...hexToRgb(look.light));
    gl.uniform1f(u.u_grain, look.grain);
    gl.uniform1f(u.u_kick, look.kick);
    gl.uniform1f(u.u_pulse, tile.kind === 'video' ? tile.pulse : 0);
    gl.uniform1f(u.u_time, performance.now() / 1000);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // frees textures only. the canvas keeps its context, react can mount a new renderer on it
  dispose() {
    const { gl } = this;
    for (const t of [...this.images.values(), ...this.imageArrays.values(), ...this.takeTextures.values(), this.noise]) {
      gl.deleteTexture(t);
    }
    this.images.clear();
    this.imageArrays.clear();
    this.takeTextures.clear();
    this.loading++;
  }
}
