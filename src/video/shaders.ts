// stage coords are the original's: 1024x768, origin bottom left, quads placed by center.
// images are uploaded top row first, hence the flipped v

export const QUAD_VS = `#version 300 es
in vec2 a_pos;
uniform vec2 u_center;
uniform vec2 u_size;
uniform float u_rotation;
uniform vec2 u_stage;
out vec2 v_uv;

void main() {
  float c = cos(u_rotation);
  float s = sin(u_rotation);
  vec2 p = a_pos * u_size;
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + u_center;
  gl_Position = vec4(p / u_stage * 2.0 - 1.0, 0.0, 1.0);
  v_uv = vec2(a_pos.x + 0.5, 0.5 - a_pos.y);
}`;

export const IMAGE_FS = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_tex;
out vec4 o;

void main() {
  o = texture(u_tex, v_uv);
}`;

// SampleTargetShader.fsh from the app bundle, with its #ifdef variants turned into uniforms.
// frames live in a texture array, one layer per camera frame.
// mask: original reads .r only, the png masks here also carry alpha so it's r * a.
// shade() is their levels + colorize. look() and the grain are mine (looks.ts)
export const TARGET_FS = `#version 300 es
precision highp float;
precision mediump sampler2DArray;
in vec2 v_uv;

uniform sampler2DArray u_frames;
uniform float u_layer;
uniform float u_alpha;
uniform bool u_hasMask;
uniform sampler2D u_mask;

uniform bool u_levels;
uniform float u_brightness;
uniform float u_contrast;

uniform bool u_colorize;
uniform vec3 u_colorizeColor;

uniform float u_displace;
uniform sampler2D u_noise;
uniform float u_progress;

// the look (looks.ts). 0 none, 1 dither, 2 halftone, 3 lines
uniform int u_mode;
uniform vec2 u_tileSize;
uniform float u_cell;
uniform float u_steps;
uniform float u_lookContrast;
uniform vec3 u_shadow;
uniform vec3 u_light;
uniform float u_grain;
uniform float u_kick;
uniform float u_pulse;
uniform float u_time;

out vec4 o;

const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);

vec4 shade(vec2 uv) {
  vec4 c = texture(u_frames, vec3(uv, u_layer));
  if (u_levels) {
    if (u_brightness < 0.0) c *= 1.0 + u_brightness;
    else c += (1.0 - c) * u_brightness;
    c = u_contrast * (c - 0.5) + 0.5;
  }
  if (u_colorize) {
    float luma = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
    c.rgb = luma * u_colorizeColor;
  }
  return c;
}

float lum(vec2 uv) {
  vec3 c = clamp(shade(uv).rgb, 0.0, 1.0);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return clamp((l - 0.5) * u_lookContrast + 0.5, 0.0, 1.0);
}

// 0 = shadow, 1 = light. the grid is in tile pixels so it sticks to the tile
float look(vec2 uv) {
  float cell = u_cell * (1.0 + u_kick * u_pulse);
  vec2 p = uv * u_tileSize / cell;
  vec2 center = (floor(p) + 0.5) * cell / u_tileSize;

  if (u_mode == 1) {
    ivec2 b = ivec2(mod(floor(p), 4.0));
    float t = (BAYER[b.y * 4 + b.x] + 0.5) / 16.0 - 0.5;
    return clamp(floor(lum(center) * u_steps + t + 0.5) / u_steps, 0.0, 1.0);
  }
  if (u_mode == 2) {
    float r = 0.56 * sqrt(lum(center));
    float d = length(fract(p) - 0.5);
    float aa = fwidth(d);
    return 1.0 - smoothstep(r - aa, r + aa, d);
  }
  float w = 0.475 * lum(vec2(center.x, uv.y));
  float d = abs(fract(p.x) - 0.5);
  float aa = fwidth(d);
  return 1.0 - smoothstep(w - aa, w + aa, d);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 uv = v_uv;

  if (u_displace > 0.0) {
    float offset = texture(u_noise, vec2(0.0, uv.y)).r - 0.5;
    float mixAmt = 1.0 - smoothstep(0.0, 0.3, u_progress);
    uv.x += mixAmt * offset * u_displace;
  }

  float maskAlpha = 1.0;
  if (u_hasMask) {
    vec4 m = texture(u_mask, uv);
    maskAlpha = m.r * m.a;
  }

  vec4 c = shade(uv);
  if (u_mode > 0) {
    c.rgb = mix(u_shadow, u_light, look(uv));
    c.rgb += (hash(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * u_grain;
  }

  o = vec4(c.rgb, u_alpha * maskAlpha);
}`;
