// Canyon Lark — procedural WebAudio: a puttering rotary engine, wind over
// the wires, a two-note ring chime and honest thuds. No audio files.
'use strict';
window.CL = window.CL || {};

CL.audio = {
  ctx: null, engineOsc: null, engineGain: null, windGain: null, muted: false,

  start: function () {
    if (this.ctx) { if (this.ctx.resume) this.ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx = this.ctx = new AC();

    // engine: two detuned saws through a lowpass, putter from an LFO on gain
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0.0;
    var filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 620;
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 62;
    var osc2 = ctx.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 31;
    var putter = ctx.createOscillator(); putter.type = 'sine'; putter.frequency.value = 11;
    var putterGain = ctx.createGain(); putterGain.gain.value = 0.35;
    var putterDepth = ctx.createGain(); putterDepth.gain.value = 0.5;
    putter.connect(putterGain); putterGain.connect(putterDepth.gain);
    this.engineOsc.connect(filter); osc2.connect(filter);
    filter.connect(putterDepth); putterDepth.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start(); osc2.start(); putter.start();
    this.osc2 = osc2; this.putter = putter;

    // wind: filtered noise whose level follows airspeed
    var len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    var band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    noise.connect(band); band.connect(this.windGain); this.windGain.connect(ctx.destination);
    noise.start();
  },

  update: function (throttle, speedKt, running) {
    if (!this.ctx) return;
    var t = this.ctx.currentTime;
    var rpm = running ? 52 + throttle * 78 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.osc2.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.putter.frequency.setTargetAtTime(8 + throttle * 15, t, 0.1);
    this.engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.085 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(Math.min(0.11, speedKt / 1400), t, 0.2);
  },

  tone: function (freq, dur, type, gain, when) {
    if (!this.ctx) return;
    var ctx = this.ctx, t0 = ctx.currentTime + (when || 0);
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(gain || 0.16, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  },

  ringChime: function (combo) {           // rises a step with each ring
    var base = 660 * Math.pow(2, Math.min(combo, 7) / 12);
    this.tone(base, 0.35, 'sine', 0.18, 0);
    this.tone(base * 1.5, 0.5, 'sine', 0.15, 0.09);
  },
  fanfare: function () {
    var notes = [523, 659, 784, 1047];
    for (var i = 0; i < notes.length; i++) this.tone(notes[i], 0.55, 'triangle', 0.17, i * 0.14);
  },
  thud: function (hard) {
    this.tone(hard ? 58 : 84, hard ? 0.6 : 0.3, 'sine', hard ? 0.4 : 0.22, 0);
    this.tone(140, 0.18, 'square', 0.07, 0);
  },
  stallHorn: function () { this.tone(392, 0.22, 'square', 0.06, 0); },
  click: function () { this.tone(880, 0.07, 'triangle', 0.1, 0); }
};
