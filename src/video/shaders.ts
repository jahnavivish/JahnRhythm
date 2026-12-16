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
// mask: original reads .r only, the png masks here also carry alpha so it's r * a
export const TARGET_FS = `#version 300 es
precision mediump float;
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

out vec4 o;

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

  o = vec4(c.rgb, u_alpha * maskAlpha);
}`;
