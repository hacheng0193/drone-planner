import {
  Cartesian2,
  Cartesian3,
  Cartographic,
  DynamicAtmosphereLightingType,
  JulianDate,
  Math as CesiumMath,
  Matrix3,
  Matrix4,
  PostProcessStage,
  PostProcessStageComposite,
  PostProcessStageSampleMode,
  Transforms,
  type Viewer,
} from 'cesium';
import { offsetLonLat } from './geo';
import { groundHeightAt, sceneSettled } from './scene';
import { sunPosition } from './sun';

export type Rgb = readonly [number, number, number];

/** What the grade does to a frame for one sun height; every field blends smoothly between keyframes. */
export interface LookParams {
  /** Overall brightness of everything that is not sky. */
  exposure: number;
  /** Colour cast of the light on the scene. */
  tint: Rgb;
  saturation: number;
  contrast: number;
  /** Colour distance fades into, away from the sun and toward it. */
  haze: Rgb;
  sunHaze: Rgb;
  /** Distance (m) at which about 63% of `hazeMax` is reached. */
  visibility: number;
  hazeMax: number;
  /** How strongly surfaces facing the sun are lit differently from those facing away (0 = not at all). */
  relight: number;
  key: Rgb;
  fill: Rgb;
  /** Colour cast of the sky away from the sun; the low-sun sky is otherwise a dull olive there. */
  sky: Rgb;
  /** How far the city's own lights have come on: 0 by day, 1 once it is dark. */
  lights: number;
  /** How far the sky has gone to night: 0 by day, 1 once it is black and the stars are out. */
  night: number;
}

type Keyframe = LookParams & { alt: number };

// The photogrammetry textures are baked in daylight and do not react to the scene light, so the
// time of day is put back by grading: warm low light, a cool dusk, a dim blue night. After dark the
// haze is the dull orange-grey of a lit city's sky, and the city's own lights come on (see cityLights).
const KEYFRAMES: readonly Keyframe[] = [
  { alt: -18, exposure: 0.3, tint: [0.5, 0.62, 1], saturation: 0.6, contrast: 1.04, haze: [0.085, 0.07, 0.075], sunHaze: [0.085, 0.07, 0.075], visibility: 16000, hazeMax: 0.7, relight: 0, key: [1, 1, 1], fill: [1, 1, 1], sky: [1, 1, 1], lights: 1, night: 1 },
  { alt: -9, exposure: 0.4, tint: [0.56, 0.69, 1], saturation: 0.68, contrast: 1.04, haze: [0.1, 0.11, 0.17], sunHaze: [0.17, 0.15, 0.22], visibility: 15000, hazeMax: 0.75, relight: 0, key: [1, 1, 1], fill: [1, 1, 1], sky: [0.96, 0.98, 1.06], lights: 1, night: 0.85 },
  { alt: -4, exposure: 0.56, tint: [0.76, 0.84, 1.06], saturation: 0.86, contrast: 1.04, haze: [0.3, 0.37, 0.54], sunHaze: [0.78, 0.5, 0.42], visibility: 12000, hazeMax: 0.85, relight: 0.1, key: [1.1, 0.95, 0.85], fill: [0.85, 0.9, 1.05], sky: [0.94, 0.97, 1.12], lights: 0.65, night: 0.15 },
  { alt: 0, exposure: 0.86, tint: [1.05, 0.93, 0.83], saturation: 1.02, contrast: 1.06, haze: [0.8, 0.64, 0.58], sunHaze: [1, 0.58, 0.32], visibility: 13000, hazeMax: 0.85, relight: 0.42, key: [1.3, 0.92, 0.62], fill: [0.64, 0.72, 0.96], sky: [0.9, 0.96, 1.18], lights: 0.1, night: 0 },
  { alt: 4, exposure: 0.97, tint: [1.07, 0.97, 0.85], saturation: 1.06, contrast: 1.06, haze: [0.9, 0.78, 0.66], sunHaze: [1, 0.74, 0.46], visibility: 15000, hazeMax: 0.82, relight: 0.45, key: [1.26, 1.02, 0.74], fill: [0.72, 0.8, 0.98], sky: [0.91, 0.97, 1.16], lights: 0, night: 0 },
  { alt: 12, exposure: 1, tint: [1.03, 1, 0.95], saturation: 1.06, contrast: 1.06, haze: [0.8, 0.83, 0.88], sunHaze: [1, 0.9, 0.76], visibility: 18000, hazeMax: 0.8, relight: 0.24, key: [1.12, 1.03, 0.9], fill: [0.88, 0.92, 1], sky: [0.97, 0.99, 1.05], lights: 0, night: 0 },
  { alt: 30, exposure: 1, tint: [1, 1, 1], saturation: 1.06, contrast: 1.06, haze: [0.74, 0.82, 0.92], sunHaze: [1, 0.96, 0.88], visibility: 20000, hazeMax: 0.8, relight: 0.08, key: [1.06, 1.03, 0.98], fill: [0.95, 0.97, 1], sky: [1, 1, 1], lights: 0, night: 0 },
];

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerp3 = (a: Rgb, b: Rgb, k: number): Rgb => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

/** The grade for a sun height in degrees above the horizon (negative: below). */
export function lookForSun(altitudeDeg: number): LookParams {
  const first = KEYFRAMES[0];
  const last = KEYFRAMES[KEYFRAMES.length - 1];
  const { alt: _a, ...low } = first;
  const { alt: _b, ...high } = last;
  if (!(altitudeDeg > first.alt)) return low;
  if (altitudeDeg >= last.alt) return high;
  const i = KEYFRAMES.findIndex((f) => f.alt > altitudeDeg);
  const a = KEYFRAMES[i - 1];
  const b = KEYFRAMES[i];
  const t = (altitudeDeg - a.alt) / (b.alt - a.alt);
  // Smoothstep, so the grade never changes speed abruptly while the time slider is dragged.
  const k = t * t * (3 - 2 * t);
  return {
    exposure: lerp(a.exposure, b.exposure, k),
    tint: lerp3(a.tint, b.tint, k),
    saturation: lerp(a.saturation, b.saturation, k),
    contrast: lerp(a.contrast, b.contrast, k),
    haze: lerp3(a.haze, b.haze, k),
    sunHaze: lerp3(a.sunHaze, b.sunHaze, k),
    visibility: lerp(a.visibility, b.visibility, k),
    hazeMax: lerp(a.hazeMax, b.hazeMax, k),
    relight: lerp(a.relight, b.relight, k),
    key: lerp3(a.key, b.key, k),
    fill: lerp3(a.fill, b.fill, k),
    sky: lerp3(a.sky, b.sky, k),
    lights: lerp(a.lights, b.lights, k),
    night: lerp(a.night, b.night, k),
  };
}

const FRAGMENT_SHADER = `
uniform sampler2D colorTexture;
uniform sampler2D depthTexture;
uniform vec3 u_haze;
uniform vec3 u_sunHaze;
uniform float u_visibility;
uniform float u_hazeMax;
uniform vec3 u_key;
uniform vec3 u_fill;
uniform float u_relight;
uniform float u_exposure;
uniform vec3 u_tint;
uniform vec3 u_sky;
uniform float u_saturation;
uniform float u_contrast;
uniform float u_vignette;
uniform float u_lights;
uniform float u_night;
uniform mat3 u_enu;
uniform vec3 u_camEnu;
uniform float u_ground;
uniform float u_hasGround;
in vec2 v_textureCoordinates;

float hash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// The photogrammetry has no lights of its own, so a night city is made up from what the mesh
// does tell us: walls get lit windows (a share of the rooms on each storey, brightest where the
// daytime texture shows dark glazing), ground-level surfaces get pools of street lighting.
// Positions are in metres east/north/up of a nearby anchor, so the pattern stays put as the
// camera moves. Returns the light to add; glow is how strongly the pixel should bloom.
// One wall's windows, counted along a horizontal axis: x is the light at this point, y a
// per-room random number for its colour. Panes are drawn no sharper than a pixel, and once rooms
// are too small on screen to tell apart the wall takes their average, so nothing shimmers.
vec2 windowsAlong(float along, float up, float seed, float busy) {
  vec2 room = vec2(along / 3.4, up / 3.2);
  vec2 cell = floor(room);
  vec2 f = fract(room);
  vec2 fw = fwidth(room);
  float r = hash3(vec3(cell, seed));
  float lit = step(1.0 - busy, r);
  float ex = max(0.07, fw.x);
  float ey = max(0.1, fw.y);
  float pane = smoothstep(0.04, 0.04 + ex, min(f.x, 1.0 - f.x))
    * smoothstep(0.15 - ey * 0.5, 0.15 + ey * 0.5, f.y) * (1.0 - smoothstep(0.8 - ey * 0.5, 0.8 + ey * 0.5, f.y));
  float resolved = 1.0 - smoothstep(0.2, 0.6, fw.x + fw.y);
  return vec2(mix(busy * 0.42, lit * pane * (0.45 + 0.55 * fract(r * 7.0)), resolved), fract(r * 13.0));
}

vec3 cityLights(vec3 albedo, vec3 p, vec3 n, float steady, out float glow) {
  vec3 w = u_enu * (czm_inverseViewRotation * p) + u_camEnu;
  vec3 nW = u_enu * (czm_inverseViewRotation * n);
  // Height above street level; the second term is the drop of the ground with distance from the anchor.
  float height = w.z + dot(w.xy, w.xy) / 12742000.0 - u_ground;
  float luma = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
  float chroma = max(albedo.r, max(albedo.g, albedo.b)) - min(albedo.r, min(albedo.g, albedo.b));
  // Trees and hillsides are greener than they are red and much greener than they are blue: no
  // rooms, no lamps. Green-tinted glass keeps its blue, so a glass tower still counts as built.
  float built = 1.0 - smoothstep(0.0, 0.05, albedo.g - albedo.r) * smoothstep(0.02, 0.1, albedo.g - albedo.b);
  float wall = smoothstep(0.5, 0.8, 1.0 - abs(nW.z));
  float ground = smoothstep(0.7, 0.92, nW.z);
  vec3 light = vec3(0.0);
  glow = 0.0;

  // Windows. A wall's rooms are counted along whichever compass axis it runs. The mesh is rough
  // and its normals noisy, so the two readings are blended rather than switched between: a hard
  // choice would flip from frame to frame as the camera moves.
  vec2 an = abs(nW.xy);
  float facesEast = smoothstep(-0.25, 0.25, (an.x - an.y) / max(an.x + an.y, 1e-3));
  // Whole blocks differ: offices go dark, flats stay lit.
  float blockSeed = hash2(floor(w.xy / 46.0));
  float busy = mix(0.1, 0.52, blockSeed);
  vec2 alongNorth = windowsAlong(w.y, w.z, 1.0 + step(0.0, nW.x) + blockSeed * 64.0, busy);
  vec2 alongEast = windowsAlong(w.x, w.z, 3.0 + step(0.0, nW.y) + blockSeed * 64.0, busy);
  float pattern = mix(alongEast.x, alongNorth.x, facesEast);
  float tone = facesEast > 0.5 ? alongNorth.y : alongEast.y;
  float glass = 1.0 - smoothstep(0.22, 0.55, luma);
  float aboveStreet = mix(1.0, smoothstep(1.0, 3.5, height), u_hasGround);
  float window = wall * built * aboveStreet * pattern * (0.2 + 0.8 * glass) * steady;
  vec3 windowColor = mix(mix(vec3(1.0, 0.64, 0.34), vec3(1.0, 0.87, 0.68), tone), vec3(0.74, 0.87, 1.0), smoothstep(0.88, 0.92, tone));
  light += windowColor * window * 1.35;
  glow += window;

  // Street level: lamps every 30 m or so, each a pool of light on the road and up the walls beside it.
  float street = u_hasGround * (1.0 - smoothstep(3.0, 8.0, height)) * smoothstep(-40.0, -15.0, height);
  if (street > 0.0) {
    vec2 g = w.xy / 30.0;
    vec2 id = floor(g);
    float pool = 0.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 c = id + vec2(float(i), float(j));
        vec2 lamp = (c + 0.5 + (vec2(hash2(c), hash2(c + 7.3)) - 0.5) * 0.7) * 30.0;
        vec2 d = w.xy - lamp;
        pool += exp(-dot(d, d) / 70.0);
      }
    }
    pool = min(pool, 1.0);
    float road = ground * built * (1.0 - smoothstep(0.14, 0.32, chroma));
    // Districts differ: older sodium lamps or newer, whiter ones.
    vec3 lampColor = mix(vec3(1.0, 0.6, 0.28), vec3(1.0, 0.8, 0.56), hash2(floor(w.xy / 260.0)));
    float lampLight = street * (road * (0.1 + 1.3 * pool) + wall * built * (0.08 + 0.5 * pool));
    // Rolled off, so a pale road under a lamp stays coloured instead of clipping to white.
    light += albedo * lampColor * (1.0 - exp(-lampLight * 1.5)) * 1.5 * steady;
    glow += lampLight * pool * luma * 0.3 * steady;
  }
  return light;
}

// Stars, fixed in the sky's own frame so they turn with the clock. Each is at least a pixel
// and a half across with a soft edge, so it holds still while the camera pans.
vec3 stars(vec3 dir, float pixelAngle) {
  const float GRID = 110.0;
  vec3 q = dir * GRID;
  vec3 cell = floor(q);
  float r = hash3(cell + 17.0);
  vec3 at = cell + 0.25 + 0.5 * vec3(hash3(cell + 1.7), hash3(cell + 5.3), hash3(cell + 9.1));
  float radius = clamp(1.5 * pixelAngle * GRID, 0.07, 0.24);
  float core = 1.0 - smoothstep(radius * 0.3, radius, length(q - at));
  // A few bright ones, many faint.
  float magnitude = 0.22 + 0.78 * pow(hash3(cell + 3.1), 5.0);
  vec3 tint = mix(vec3(1.0, 0.86, 0.72), vec3(0.78, 0.87, 1.0), hash3(cell + 7.7));
  return tint * core * magnitude * step(r, 0.2);
}

vec3 eyePosition(vec2 uv, float depth) {
  vec4 e = czm_inverseProjection * vec4(2.0 * uv - 1.0, 2.0 * depth - 1.0, 1.0);
  return e.xyz / e.w;
}

void main() {
  vec2 uv = v_textureCoordinates;
  vec3 c = texture(colorTexture, uv).rgb;
  float depth = czm_readDepth(depthTexture, uv);
  bool sky = texture(depthTexture, uv).r >= 1.0;
  vec3 p = eyePosition(uv, sky ? 0.0 : depth);
  // The ray through this pixel, from a point on the near plane: the far plane can sit at
  // infinity, where a position has no direction left in it.
  vec3 viewDir = normalize(eyePosition(uv, 0.0));
  // Light scatters forward: the haze glows toward the sun.
  float towardSun = pow(max(dot(viewDir, czm_sunDirectionEC), 0.0), 6.0);
  vec3 haze = mix(u_haze, u_sunHaze, towardSun);
  vec3 up = normalize(czm_viewRotation * normalize(czm_viewerPositionWC));

  float emission = 0.0;
  if (sky) {
    // The same haze sits on the horizon, so distant ground and sky meet without a seam.
    float elevation = max(dot(viewDir, up), 0.0);
    float awayFromSun = 1.0 - smoothstep(-0.2, 0.75, dot(viewDir, czm_sunDirectionEC));
    c *= mix(vec3(1.0), u_sky, awayFromSun);
    if (u_night > 0.0) {
      // Night: the sky goes black, apart from anything bright already in it (the moon), and the stars come out.
      float skyLuma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float dark = u_night * (1.0 - smoothstep(0.82, 0.96, skyLuma));
      c = mix(c, vec3(0.004, 0.006, 0.012), 0.96 * dark);
      vec3 inertial = (czm_inverseViewRotation * viewDir) * czm_temeToPseudoFixed;
      float pixelAngle = length(dFdx(viewDir)) + length(dFdy(viewDir));
      // Fewer near the horizon, where the air is thick and the city glows.
      c += stars(inertial, pixelAngle) * dark * smoothstep(0.03, 0.4, elevation) * 0.9;
    }
    // By night the band on the horizon is only the city's own glow, and a faint one.
    c = mix(c, haze, u_hazeMax * mix(0.75, 0.45, u_night) * exp(-elevation * 14.0));
  } else {
    float dist = length(p);
    vec3 albedo = c;
    // No normals in the photogrammetry mesh: take them from the depth buffer.
    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
    if (dot(n, viewDir) > 0.0) n = -n;
    if (u_relight > 0.0) {
      float lit = smoothstep(-0.35, 0.65, dot(n, czm_sunDirectionEC));
      float amount = u_relight * (1.0 - smoothstep(1200.0, 4500.0, dist));
      c *= mix(vec3(1.0), mix(u_fill, u_key, lit), amount);
    }
    c *= u_exposure * u_tint;
    float hazed = u_hazeMax * (1.0 - exp(-dist / u_visibility));
    if (u_lights > 0.0) {
      // Silhouettes and surfaces seen edge-on have no usable normal or position (the depth jumps
      // between neighbouring pixels); lights there would sparkle, so they get none.
      float pixelAngle = length(dFdx(viewDir)) + length(dFdy(viewDir));
      float slope = (abs(dFdx(dist)) + abs(dFdy(dist))) / max(dist * pixelAngle, 1e-6);
      float steady = 1.0 - smoothstep(4.0, 9.0, slope);
      float glow;
      c += cityLights(albedo, p, n, steady, glow) * u_lights;
      emission = clamp(glow * u_lights * (1.0 - hazed), 0.0, 1.0);
    }
    c = mix(c, haze, hazed);
  }

  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(luma), c, u_saturation);
  c = (c - 0.5) * u_contrast + 0.5;
  vec2 q = uv - 0.5;
  c *= 1.0 - u_vignette * smoothstep(0.2, 0.9, dot(q, q) * 2.0);
  // With the lights on, alpha carries how much of the pixel is a light source, for the glow pass.
  out_FragColor = vec4(clamp(c, 0.0, 1.0), u_lights > 0.0 ? emission : 1.0);
}
`;

// The glow around the lights: the lit share of the frame (alpha, above), blurred at half
// resolution and added back. Runs only while the lights are on.
const GLOW_SOURCE_SHADER = `
uniform sampler2D colorTexture;
uniform vec2 u_texel;
in vec2 v_textureCoordinates;
vec3 lit(vec2 uv) {
  vec4 c = texture(colorTexture, uv);
  return c.rgb * c.a;
}
void main() {
  // Four bilinear taps cover a 4 by 4 block of the frame, so a window one pixel wide still
  // counts every frame instead of blinking in and out of the half-resolution grid.
  vec2 uv = v_textureCoordinates;
  vec3 c = lit(uv + u_texel * vec2(-1.0, -1.0)) + lit(uv + u_texel * vec2(1.0, -1.0)) + lit(uv + u_texel * vec2(-1.0, 1.0)) + lit(uv + u_texel * vec2(1.0, 1.0));
  out_FragColor = vec4(c * 0.25, 1.0);
}
`;

const GLOW_BLUR_SHADER = `
uniform sampler2D colorTexture;
uniform vec2 u_step;
in vec2 v_textureCoordinates;
void main() {
  vec2 uv = v_textureCoordinates;
  // Nine-tap Gaussian folded into five bilinear fetches.
  vec3 c = texture(colorTexture, uv).rgb * 0.227027;
  c += (texture(colorTexture, uv + u_step * 1.384615).rgb + texture(colorTexture, uv - u_step * 1.384615).rgb) * 0.316216;
  c += (texture(colorTexture, uv + u_step * 3.230769).rgb + texture(colorTexture, uv - u_step * 3.230769).rgb) * 0.070270;
  out_FragColor = vec4(c, 1.0);
}
`;

const GLOW_COMBINE_SHADER = `
uniform sampler2D colorTexture;
uniform sampler2D glowTexture;
uniform float u_strength;
uniform vec2 u_texel;
in vec2 v_textureCoordinates;
void main() {
  vec2 uv = v_textureCoordinates;
  vec3 c = texture(colorTexture, uv).rgb;
  // The glow is half resolution: averaging across its texels hides the blocks.
  vec3 g = 0.25 * (texture(glowTexture, uv + u_texel * vec2(-1.0, -1.0)).rgb + texture(glowTexture, uv + u_texel * vec2(1.0, -1.0)).rgb
    + texture(glowTexture, uv + u_texel * vec2(-1.0, 1.0)).rgb + texture(glowTexture, uv + u_texel * vec2(1.0, 1.0)).rgb);
  out_FragColor = vec4(c + g * u_strength, 1.0);
}
`;

const VIGNETTE = 0.2;
const GLOW_STRENGTH = 1.1;
/** How far the blur reaches, in half-resolution texels per tap step. */
const GLOW_SPREAD = 1.7;
/** The lights are laid out around an anchor; a new one is taken when the camera has gone this far (m). */
const REANCHOR_M = 15000;
/** Street level is re-read after this much movement (m) or time (ms), from the lowest of a few spots nearby. */
const GROUND_MOVE_M = 50;
const GROUND_INTERVAL_MS = 1500;
const GROUND_PROBE_M = 70;

export interface Look {
  readonly enabled: boolean;
  setEnabled(enabled: boolean): void;
}

/**
 * Atmosphere and grading for the main view: a sky lit by the real sun position, distance haze,
 * and a colour grade that follows the sun height at the camera.
 */
export function installLook(viewer: Viewer, enabled = true): Look {
  const { scene } = viewer;
  let params = lookForSun(90);
  const vec = (pick: () => Rgb) => {
    const out = new Cartesian3();
    return () => {
      const [r, g, b] = pick();
      return Cartesian3.fromElements(r, g, b, out);
    };
  };
  const stage = scene.postProcessStages.add(
    new PostProcessStage({
      name: 'dp_look',
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        u_haze: vec(() => params.haze),
        u_sunHaze: vec(() => params.sunHaze),
        u_visibility: () => params.visibility,
        u_hazeMax: () => params.hazeMax,
        u_key: vec(() => params.key),
        u_fill: vec(() => params.fill),
        u_relight: () => params.relight,
        u_exposure: () => params.exposure,
        u_tint: vec(() => params.tint),
        u_sky: vec(() => params.sky),
        u_saturation: () => params.saturation,
        u_contrast: () => params.contrast,
        u_vignette: () => VIGNETTE,
        u_lights: () => params.lights,
        u_night: () => params.night,
        u_enu: () => enuRotation,
        u_camEnu: () => cameraEnu,
        u_ground: () => groundShown ?? 0,
        u_hasGround: () => (groundShown === undefined ? 0 : 1),
      },
    }),
  );

  const texelStep = (x: number, y: number) => {
    const out = new Cartesian2();
    // The blur runs at half resolution: one of its texels is two of the drawing buffer's.
    return () => Cartesian2.fromElements((x * GLOW_SPREAD * 2) / scene.drawingBufferWidth, (y * GLOW_SPREAD * 2) / scene.drawingBufferHeight, out);
  };
  const texel = (() => {
    const out = new Cartesian2();
    return () => Cartesian2.fromElements(1 / scene.drawingBufferWidth, 1 / scene.drawingBufferHeight, out);
  })();
  const LINEAR = PostProcessStageSampleMode.LINEAR;
  const glowBlurred = new PostProcessStageComposite({
    name: 'dp_glow_blurred',
    stages: [
      new PostProcessStage({ name: 'dp_glow_source', fragmentShader: GLOW_SOURCE_SHADER, textureScale: 0.5, sampleMode: LINEAR, uniforms: { u_texel: texel } }),
      new PostProcessStage({ name: 'dp_glow_blur_x', fragmentShader: GLOW_BLUR_SHADER, textureScale: 0.5, sampleMode: LINEAR, uniforms: { u_step: texelStep(1, 0) } }),
      new PostProcessStage({ name: 'dp_glow_blur_y', fragmentShader: GLOW_BLUR_SHADER, textureScale: 0.5, sampleMode: LINEAR, uniforms: { u_step: texelStep(0, 1) } }),
    ],
  });
  const glow = scene.postProcessStages.add(
    new PostProcessStageComposite({
      name: 'dp_glow',
      inputPreviousStageTexture: false,
      stages: [
        glowBlurred,
        new PostProcessStage({ name: 'dp_glow_combine', fragmentShader: GLOW_COMBINE_SHADER, uniforms: { glowTexture: glowBlurred.name, u_strength: () => GLOW_STRENGTH, u_texel: texel } }),
      ],
    }),
  );
  glow.enabled = false;

  // Where the lights are laid out: metres east/north/up of an anchor on the ellipsoid near the camera.
  let anchor: Cartesian3 | undefined;
  const ecefToEnu = new Matrix4();
  const enuRotation = new Matrix3();
  const cameraEnu = new Cartesian3();
  const placeLights = () => {
    const position = viewer.camera.positionWC;
    if (!anchor || Cartesian3.distance(position, anchor) > REANCHOR_M) {
      const c = viewer.camera.positionCartographic;
      anchor = Cartesian3.fromRadians(c.longitude, c.latitude, 0);
      Matrix4.inverseTransformation(Transforms.eastNorthUpToFixedFrame(anchor), ecefToEnu);
      Matrix4.getMatrix3(ecefToEnu, enuRotation);
    }
    Matrix4.multiplyByPoint(ecefToEnu, position, cameraEnu);
  };

  // Street level near the camera. The spot straight below may be a roof, so a few spots around
  // it are read too and the lowest wins. Read between frames: a height query is a render of its own.
  let ground: number | undefined;
  /** What the shader uses: it eases toward each new reading, so the street lights never jump. */
  let groundShown: number | undefined;
  let groundEased = performance.now();
  const easeGround = () => {
    const now = performance.now();
    const dt = Math.min((now - groundEased) / 1000, 0.25);
    groundEased = now;
    if (ground === undefined) return;
    if (groundShown === undefined || Math.abs(ground - groundShown) > 60) groundShown = ground;
    const gap = ground - groundShown;
    if (Math.abs(gap) < 0.02) return;
    groundShown += gap * Math.min(1, dt * 2.5);
    scene.requestRender();
  };
  let groundAt: Cartographic | undefined;
  let groundTime = 0;
  let groundPending = false;
  /** A height read off half-loaded tiles can be far out, so it is taken again once they are in. */
  let groundFinal = false;
  const readGround = () => {
    groundPending = false;
    if (!stage.enabled || viewer.isDestroyed()) return;
    const c = viewer.camera.positionCartographic;
    const lon = CesiumMath.toDegrees(c.longitude);
    const lat = CesiumMath.toDegrees(c.latitude);
    const spots = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([e, n]) => offsetLonLat(lon, lat, e * GROUND_PROBE_M, n * GROUND_PROBE_M));
    const heights = spots.map((s) => groundHeightAt(viewer, s.lon, s.lat)).filter((h): h is number => h !== undefined);
    groundAt = Cartographic.clone(c, groundAt);
    groundTime = performance.now();
    groundFinal = sceneSettled(viewer);
    if (!heights.length) return;
    const lowest = Math.min(...heights);
    if (ground === undefined || Math.abs(lowest - ground) > 0.5) {
      ground = lowest;
      scene.requestRender();
    }
  };
  const scheduleGround = () => {
    if (groundPending) return;
    const c = viewer.camera.positionCartographic;
    const moved = groundAt ? Cartesian3.distance(Cartographic.toCartesian(c), Cartographic.toCartesian(groundAt)) : Infinity;
    const waited = performance.now() - groundTime;
    const due = ground === undefined ? waited > 400 : waited > GROUND_INTERVAL_MS && (moved > GROUND_MOVE_M || !groundFinal);
    if (!due) return;
    groundPending = true;
    setTimeout(readGround, 0);
  };

  scene.preRender.addEventListener(() => {
    if (!stage.enabled) return;
    const c = viewer.camera.positionCartographic;
    const sun = sunPosition(JulianDate.toDate(viewer.clock.currentTime), CesiumMath.toDegrees(c.latitude), CesiumMath.toDegrees(c.longitude));
    params = lookForSun(sun.altitudeDeg);
    const lit = params.lights > 0;
    glow.enabled = lit;
    if (lit) {
      placeLights();
      scheduleGround();
      easeGround();
    }
  });
  // The glow's shaders compile on first use; in request-render mode nothing else would draw the frame that shows them.
  scene.postRender.addEventListener(() => {
    if (glow.enabled && !glow.ready) scene.requestRender();
  });

  const defaults = { lighting: scene.atmosphere.dynamicLighting, fog: scene.fog.renderable };
  const look = {
    enabled: false,
    setEnabled(on: boolean): void {
      look.enabled = on;
      stage.enabled = on;
      if (!on) glow.enabled = false;
      // The sky follows the real sun (sunset colours, a dark night) instead of always being noon.
      scene.atmosphere.dynamicLighting = on ? DynamicAtmosphereLightingType.SUNLIGHT : defaults.lighting;
      // The grade adds its own distance haze; Cesium's fog would stack on top of it.
      scene.fog.renderable = on ? false : defaults.fog;
      scene.requestRender();
    },
  };
  look.setEnabled(enabled);
  return look;
}
