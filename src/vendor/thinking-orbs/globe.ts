// The "searching" globe of thinking-orbs (https://libraries.dev/orbs), trimmed to what this app
// draws: the shared projection and painter, the globe geometry and its three shipped tunings.
// Copied from packages/thinking-orbs/src (engine/core.ts, engine/lattice.ts, engine/profiles.ts,
// presets.ts) of https://github.com/Jakubantalik/Libraries.dev, which publishes the package for
// React only; this geometry is its framework-free engine. MIT, Copyright (c) 2026 Jakub Antalik —
// see LICENSE beside this file. Keep changes here to the minimum, so it can be re-synced.

export interface Dot {
  x: number;
  y: number;
  z: number;
  r: number;
  /** Ink value: 0 = darkest ink on paper. Mirrored on dark themes. */
  white: number;
  a?: number;
}

export interface GlobeOpts {
  latRings: number;
  lonDensity: number;
  rBase: number;
  rDepth: number;
  rBoost: number;
  inkFar: number;
  inkSpan: number;
  rsPow: number;
  rMin: number;
  scanMul: number;
  dimBase: number;
}

export type OrbSize = 64 | 32 | 20;

export interface OrbTint {
  r: number;
  g: number;
  b: number;
}

type Projector = (x: number, y: number, z: number) => [number, number, number];

/** Shortest signed angular distance, wrapped to (-π, π]. */
function angleDelta(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/** Shared spin + tilt + orthographic projection. */
function makeProj(yaw: number, tilt: number, cx: number, cy: number, scale: number): Projector {
  const st = Math.sin(tilt);
  const ct = Math.cos(tilt);
  const sy = Math.sin(yaw);
  const cyw = Math.cos(yaw);
  return (x, y, z) => {
    const x1 = x * cyw + z * sy;
    const z1 = -x * sy + z * cyw;
    const y1 = y * ct - z1 * st;
    const z2 = y * st + z1 * ct;
    return [cx + x1 * scale, cy - y1 * scale, z2];
  };
}

/** Dot radii were tuned for a 300pt frame; sub-linear scaling keeps small spinners legible. */
function radiusScale(size: number, pow: number): number {
  return (size / 300) ** pow;
}

const BASE = { latRings: 17, lonDensity: 44, rBase: 0.6, rDepth: 1.7, rBoost: 1.0, inkFar: 0.62, inkSpan: 0.54, rsPow: 0.6, rMin: 0.3 };

/** The shipped tunings: `count` and `size` are multipliers over the base profile; `speed` multiplies the clock. */
const PRESETS: Record<OrbSize, { speed: number; count: number; size: number; scanMul: number; dimBase: number }> = {
  64: { speed: 2.015, count: 0.42, size: 1.15, scanMul: 4.08, dimBase: 0.45 },
  32: { speed: 2.3803, count: 0.1839, size: 1.4769, scanMul: 4.2301, dimBase: 0.45 },
  20: { speed: 2.665, count: 0.105, size: 1.75, scanMul: 4.335, dimBase: 0.45 },
};

/** Resolve a size to the clock speed and the fully scaled draw options. */
export function resolveGlobe(size: OrbSize): { speed: number; opts: GlobeOpts } {
  const p = PRESETS[size];
  // A 2-D lattice: each side takes √scale so the total dot count scales by `count`.
  const rt = Math.sqrt(p.count);
  return {
    speed: p.speed,
    opts: {
      ...BASE,
      latRings: Math.max(2, Math.round(BASE.latRings * rt)),
      lonDensity: Math.max(2, Math.round(BASE.lonDensity * rt)),
      rBase: BASE.rBase * p.size,
      rDepth: BASE.rDepth * p.size,
      scanMul: p.scanMul,
      dimBase: p.dimBase,
    },
  };
}

/** Globe: a lat/long dot field with a scan meridian sweeping round it. Z-sorted, ready to draw in order. */
export function frameGlobe(size: number, t: number, o: GlobeOpts): Dot[] {
  const spin = 0.5;
  const cx = size / 2;
  const cy = size / 2;
  const radius = (size / 2) * 0.82;
  const tilt = 0.4 + 0.06 * Math.sin(t * 0.35);
  const pt = makeProj(t * spin, tilt, cx, cy, radius);
  // scan sweeps relative to the spin; scanMul scales that relative rate
  const scan = t * (spin + (1.7 - spin) * o.scanMul);
  const rs = radiusScale(size, o.rsPow);

  const dots: Dot[] = [];
  for (let li = 0; li <= o.latRings; li++) {
    const lat = -Math.PI / 2 + (li / o.latRings) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);
    const lonCount = Math.max(1, Math.round(Math.abs(cosLat) * o.lonDensity));
    for (let lj = 0; lj < lonCount; lj++) {
      const lon = (lj / lonCount) * 2 * Math.PI;
      const [px, py, z] = pt(cosLat * Math.cos(lon), sinLat, cosLat * Math.sin(lon));
      const depth = (z + 1) / 2;
      // the scan: a moving meridian read as a size ripple, not a shine
      const d = angleDelta(lon + t * spin, scan);
      const boost = Math.exp(-(d * d) / 0.18) * Math.max(0, z);
      // dimBase < 1 fades un-scanned dots so the meridian reads clearly
      const a = o.dimBase + (1 - o.dimBase) * Math.min(1, boost);
      if (a < 0.02) continue;
      dots.push({ x: px, y: py, z, r: Math.max(o.rMin, (o.rBase + o.rDepth * depth + o.rBoost * boost) * rs), white: o.inkFar - o.inkSpan * depth, a });
    }
  }
  return dots.sort((p, q) => p.z - q.z);
}

/**
 * Map one ink value to a CSS color. Grayscale by default; with a tint the ink ramp is kept as a
 * ramp on the tint itself, fading toward black with depth on a dark substrate.
 */
function inkColor(w: number, alpha: number, dark: boolean, tint?: OrbTint): string {
  if (!tint) {
    const g = Math.round((dark ? 1 - w : w) * 255);
    return `rgba(${g},${g},${g},${alpha})`;
  }
  const ramp = (c: number) => Math.round(dark ? c * (1 - w) : c + (255 - c) * w);
  return `rgba(${ramp(tint.r)},${ramp(tint.g)},${ramp(tint.b)},${alpha})`;
}

/** Painter: matte dots far→near. On dark substrates the ink is mirrored so near dots read bright. */
export function paintDots(ctx: CanvasRenderingContext2D, dots: readonly Dot[], dark: boolean, tint?: OrbTint): void {
  for (const d of dots) {
    ctx.fillStyle = inkColor(Math.min(1, Math.max(0, d.white)), d.a ?? 1, dark, tint);
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
}
