/**
 * Dynamic resolution governor: trades render pixels for frame rate when the GPU is saturated.
 * The avatar renderer shares the GPU with in-browser WebGPU speech synthesis, so holding the
 * frame rate near the display refresh also keeps the synthesis worker from being starved.
 *
 * It steers on frame rate alone: WebGL timer queries report wall time (not GPU busy time) on
 * Chrome/Metal, so they cannot tell how much headroom is left under the refresh rate.
 */
export class ResolutionGovernor {
  constructor({ minScale = 0.55, step = 0.1, targetFps = 57, windowMs = 1000 } = {}) {
    this.minScale = minScale;
    this.step = step;
    this.targetFps = targetFps;
    this.windowMs = windowMs;
    this.scale = 1;
    this.fps = 0;
    this.paused = false; // set while the frame rate is throttled on purpose

    this._last = 0;
    this._winStart = 0;
    this._frames = 0;
    this._holdUntil = 0;
    this._slowWindows = 0;
    this._fastWindows = 0;
    this._ceiling = 1;
    this._ceilingUntil = 0;
    this._raisedAt = -Infinity;
  }

  /**
   * Call once per rendered frame with performance.now().
   * Returns the new resolution scale (0..1] when it changed, otherwise null.
   */
  update(now) {
    const frameMs = this._last ? now - this._last : 0;
    this._last = now;
    if (!this._winStart || frameMs > 250 || this.paused) {
      // First frame, shader-compile hitch, tab switch or deliberate throttling: discard the window
      this._winStart = now;
      this._frames = 0;
      this._holdUntil = Math.max(this._holdUntil, now + 1500);
      return null;
    }
    this._frames++;
    const elapsed = now - this._winStart;
    if (elapsed < this.windowMs) return null;

    this.fps = (this._frames * 1000) / elapsed;
    this._frames = 0;
    this._winStart = now;
    if (now < this._holdUntil) return null;
    if (now > this._ceilingUntil) this._ceiling = 1;

    if (this.fps < this.targetFps * 0.9) {
      this._fastWindows = 0;
      if (++this._slowWindows < 2 || this.scale <= this.minScale) return null;
      const drop = this.fps < this.targetFps * 0.7 ? 2 * this.step : this.step;
      this.scale = Math.max(this.minScale, this.scale - drop);
      // A drop right after a raise means the raise overshot: don't retry it for a while
      if (now - this._raisedAt < 8000) {
        this._ceiling = this.scale;
        this._ceilingUntil = now + 30000;
      }
      return this._changed(now);
    }

    this._slowWindows = 0;
    if (this.fps >= this.targetFps && this.scale < this._ceiling) {
      if (++this._fastWindows < 5) return null;
      this.scale = Math.min(this._ceiling, this.scale + this.step);
      this._raisedAt = now;
      return this._changed(now);
    }
    return null;
  }

  _changed(now) {
    this._slowWindows = 0;
    this._fastWindows = 0;
    this._holdUntil = now + 2000;
    return this.scale;
  }
}
