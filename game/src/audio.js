// Senja Flight — synthesised sound, no audio files.
// Everything is WebAudio oscillators and filtered noise, built at run time:
// a low engine drone that follows the throttle, wind that follows speed,
// a bright chime for each ring, a soft thud on touchdown and a noise burst
// for a crash. Created on the first user gesture, so browsers allow it.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    // Engine: two detuned saws through a low-pass, gain follows throttle.
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'sawtooth';
    this.engineOsc2.frequency.value = 93;
    this.engineOsc.connect(engineFilter);
    this.engineOsc2.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    this.engineOsc2.start();
    // Wind: looped noise through a band-pass, gain follows airspeed.
    const noiseLen = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 700;
    this.windFilter.Q.value = 0.6;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.ctx.destination);
    noise.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx) this.ctx.destination.gain = muted ? 0 : 1;
  }

  // Called every frame with the live flight state.
  update(throttle, speed, airborne) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const engineLevel = airborne || throttle > 0.05 ? 0.05 + throttle * 0.11 : 0;
    this.engineGain.gain.setTargetAtTime(engineLevel, t, 0.1);
    this.engineOsc.frequency.setTargetAtTime(52 + throttle * 68, t, 0.1);
    this.engineOsc2.frequency.setTargetAtTime(78 + throttle * 102, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.16, speed * 0.0016), t, 0.15);
    this.windFilter.frequency.setTargetAtTime(500 + speed * 9, t, 0.15);
  }

  _tone(freq, startAt, dur, type, level) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, this.ctx.currentTime + startAt);
    gain.gain.linearRampToValueAtTime(level, this.ctx.currentTime + startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + startAt + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(this.ctx.currentTime + startAt);
    osc.stop(this.ctx.currentTime + startAt + dur + 0.05);
  }

  ring() {
    this._tone(880, 0, 0.5, 'sine', 0.22);
    this._tone(1318, 0.09, 0.6, 'sine', 0.18);
  }

  touchdown() {
    this._tone(70, 0, 0.35, 'sine', 0.4);
    this._tone(140, 0, 0.18, 'triangle', 0.2);
  }

  landed() {
    this._tone(523, 0, 0.4, 'triangle', 0.2);
    this._tone(659, 0.12, 0.4, 'triangle', 0.2);
    this._tone(784, 0.24, 0.7, 'triangle', 0.22);
  }

  crash() {
    if (!this.ctx || this.muted) return;
    const noiseLen = this.ctx.sampleRate * 0.7;
    const buffer = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / noiseLen);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.5;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }
}
