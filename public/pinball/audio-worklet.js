// AudioWorkletProcessor: 32768 Hz interleaved stereo float32 -> browser sampleRate
class TallViewAudioProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.srcRate = (options.processorOptions && options.processorOptions.srcRate) || 32768;
    this.dstRate = sampleRate;
    this.step = this.srcRate / this.dstRate;

    // Ring buffer of interleaved stereo frames (power of 2)
    this.capFrames = 16384; // ~0.5s at 32768 Hz
    this.mask = this.capFrames - 1;
    this.bufL = new Float32Array(this.capFrames);
    this.bufR = new Float32Array(this.capFrames);
    this.readPos = 0;   // integer frame index
    this.writePos = 0;  // integer frame index
    this.frac = 0;      // fractional read position in [0, 1)
    this.lastL = 0;
    this.lastR = 0;
    this.muted = false;

    this.port.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === 'samples') {
        const data = msg.data; // Float32Array interleaved L, R, L, R...
        const frames = data.length >> 1;
        // If buffer is getting too full (> ~100ms), drop oldest to keep latency low
        const maxQueued = Math.floor(this.srcRate * 0.12);
        let avail = (this.writePos - this.readPos) >>> 0;
        if (avail + frames > maxQueued) {
          this.readPos = (this.writePos + frames - maxQueued) >>> 0;
        }
        for (let i = 0; i < frames; i++) {
          const idx = this.writePos & this.mask;
          this.bufL[idx] = data[i * 2];
          this.bufR[idx] = data[i * 2 + 1];
          this.writePos = (this.writePos + 1) >>> 0;
        }
      } else if (msg.type === 'mute') {
        this.muted = !!msg.muted;
      } else if (msg.type === 'clear') {
        this.readPos = this.writePos;
        this.frac = 0;
      }
    };
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    const outL = out[0];
    const outR = out[1] || out[0];
    const n = outL.length;

    for (let i = 0; i < n; i++) {
      const avail = (this.writePos - this.readPos) >>> 0;
      if (avail < 2) {
        // Hold last sample on underrun to avoid zero-fill click
        outL[i] = this.muted ? 0 : this.lastL;
        outR[i] = this.muted ? 0 : this.lastR;
        continue;
      }

      const i0 = this.readPos & this.mask;
      const i1 = (this.readPos + 1) & this.mask;
      const f = this.frac;
      const l = this.bufL[i0] + (this.bufL[i1] - this.bufL[i0]) * f;
      const r = this.bufR[i0] + (this.bufR[i1] - this.bufR[i0]) * f;

      this.lastL = l;
      this.lastR = r;
      outL[i] = this.muted ? 0 : l;
      outR[i] = this.muted ? 0 : r;

      this.frac += this.step;
      const adv = this.frac | 0;
      if (adv > 0) {
        this.readPos = (this.readPos + adv) >>> 0;
        this.frac -= adv;
      }
    }
    return true;
  }
}

registerProcessor('tallview-audio', TallViewAudioProcessor);
