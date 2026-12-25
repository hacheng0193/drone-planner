export class AdaptiveResolution {
  scale = 1;
  private averageFrameMs = 16;
  private observedFrames = 0;
  private lastAdjustment = 0;
  private lastMovement = 0;

  /** `minScale`: the smallest buffer scale allowed while moving. */
  constructor(private readonly minScale = 0.7) {}

  /** Returns a new scale only when the render buffer should be resized. */
  update(now: number, frameMs: number, moving: boolean): number | null {
    if (!moving) {
      this.observedFrames = 0;
      if (this.scale !== 1 && now - this.lastMovement >= 350) {
        this.scale = 1;
        this.averageFrameMs = 16;
        this.lastAdjustment = now;
        return this.scale;
      }
      return null;
    }

    this.lastMovement = now;
    // A tab resume or a scheduler hiccup is not evidence of a slow GPU.
    if (frameMs < 5 || frameMs > 100) return null;
    this.averageFrameMs = this.observedFrames === 0
      ? frameMs
      : this.averageFrameMs * 0.9 + frameMs * 0.1;
    this.observedFrames++;
    if (this.observedFrames < 20 || now - this.lastAdjustment < 750) return null;

    const next = this.averageFrameMs > 26
      ? Math.max(this.minScale, Number((this.scale - 0.15).toFixed(2)))
      : this.averageFrameMs < 19
        ? Math.min(1, Number((this.scale + 0.15).toFixed(2)))
        : this.scale;
    if (next !== this.scale) {
      this.scale = next;
      this.lastAdjustment = now;
      this.observedFrames = 0;
      return next;
    }
    return null;
  }
}

export class GroundSampleGate {
  private lastTime = Number.NEGATIVE_INFINITY;
  private lon = Number.NaN;
  private lat = Number.NaN;
  private settled = false;

  shouldSample(now: number, lon: number, lat: number, settled: boolean, groundKnown: boolean): boolean {
    const still = lon === this.lon && lat === this.lat;
    const interval = still && settled && groundKnown ? 1000 : 100;
    if (settled === this.settled && now - this.lastTime < interval) return false;
    this.lastTime = now;
    this.lon = lon;
    this.lat = lat;
    this.settled = settled;
    return true;
  }
}
