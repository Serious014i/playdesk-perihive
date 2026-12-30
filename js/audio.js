/* All sound is synthesized here. Nothing starts before the first user gesture. */
(function () {
  "use strict";
  var PH = window.PH;

  function Sound() {
    this.ctx = null;
    this.muted = false;
    this.music = true;
    this.held = false;
    this.last = {};
    this.timer = 0;
    this.beat = 0;
    this.nextAt = 0;
    this.heat = 0;
    this.boss = false;
    this.playing = false;
  }

  var P = Sound.prototype;

  P.unlock = function () {
    if (!this.ctx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch (err) {
        return;
      }
      var c = this.ctx;
      this.squash = c.createDynamicsCompressor();
      this.squash.threshold.value = -16;
      this.squash.ratio.value = 6;
      this.master = c.createGain();
      this.master.gain.value = 0;
      this.squash.connect(this.master);
      this.master.connect(c.destination);
      this.sfx = c.createGain();
      this.sfx.gain.value = 0.55;
      this.sfx.connect(this.squash);
      this.song = c.createGain();
      this.song.gain.value = 0;
      this.song.connect(this.squash);
      var len = c.sampleRate;
      this.noise = c.createBuffer(1, len, c.sampleRate);
      var d = this.noise.getChannelData(0);
      for (var i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") {
      var wake = this.ctx.resume();
      if (wake && wake.catch) wake.catch(function () { return undefined; });
    }
    this.apply();
  };

  P.apply = function () {
    if (!this.ctx) return;
    var now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted || this.held ? 0 : 0.8, now, 0.03);
    this.song.gain.setTargetAtTime(this.music && this.playing ? 0.2 : 0, now, 0.25);
  };

  /* Silences everything during pauses and ad breaks. */
  P.hold = function (on) {
    this.held = on;
    this.apply();
  };

  P.ready = function (key, gap) {
    if (!this.ctx || this.muted || this.held || this.ctx.state !== "running") return false;
    var now = this.ctx.currentTime;
    if (this.last[key] !== undefined && now - this.last[key] < gap) return false;
    this.last[key] = now;
    return true;
  };

  P.tone = function (o) {
    var c = this.ctx;
    var t = o.at || c.currentTime + (o.wait || 0);
    var osc = c.createOscillator();
    var env = c.createGain();
    osc.type = o.wave || "sine";
    osc.frequency.setValueAtTime(o.from, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + o.len);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(o.vol, t + (o.rise || 0.005));
    env.gain.exponentialRampToValueAtTime(0.0001, t + o.len);
    osc.connect(env);
    env.connect(o.out || this.sfx);
    osc.start(t);
    osc.stop(t + o.len + 0.02);
  };

  P.hiss = function (o) {
    var c = this.ctx;
    var t = o.at || c.currentTime + (o.wait || 0);
    var src = c.createBufferSource();
    src.buffer = this.noise;
    var filter = c.createBiquadFilter();
    filter.type = o.type || "lowpass";
    filter.frequency.setValueAtTime(o.from, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t + o.len);
    filter.Q.value = o.q || 0.8;
    var env = c.createGain();
    env.gain.setValueAtTime(o.vol, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + o.len);
    src.connect(filter);
    filter.connect(env);
    env.connect(o.out || this.sfx);
    src.start(t, Math.random() * 0.5, o.len + 0.05);
  };

  P.chord = function (notes, step, len, wave, vol) {
    for (var i = 0; i < notes.length; i += 1) this.tone({ from: notes[i], len: len, wave: wave, vol: vol, wait: i * step });
  };

  P.react = function (e) {
    if (!this.ctx) return;
    switch (e.k) {
      case "shot":
        if (e.kind === "arc") {
          if (this.ready("arc", 0.11)) this.tone({ from: 1300 + Math.random() * 500, to: 300, len: 0.09, wave: "sawtooth", vol: 0.05 });
        } else if (e.kind === "lance") {
          if (this.ready("lance", 0.1)) {
            this.tone({ from: 1500, to: 180, len: 0.2, wave: "sawtooth", vol: 0.1 });
            this.tone({ from: 220, to: 70, len: 0.16, wave: "square", vol: 0.07 });
          }
        } else if (e.kind === "fan") {
          if (this.ready("fan", 0.08)) this.hiss({ from: 2600, to: 400, len: 0.12, vol: 0.2 });
        } else if (e.kind === "disc") {
          if (this.ready("disc", 0.1)) this.tone({ from: 420, to: 900, len: 0.13, wave: "triangle", vol: 0.14 });
        } else if (this.ready("shot", 0.085)) {
          this.tone({ from: 820 + Math.random() * 60, to: 240, len: 0.075, wave: "triangle", vol: 0.12 });
        }
        break;
      case "hit":
        if (this.ready("hit", 0.05)) this.hiss({ from: 3800, to: 1500, len: 0.035, vol: 0.07, type: "bandpass" });
        break;
      case "deflect":
        if (this.ready("deflect", 0.08)) this.tone({ from: 2300, to: 1700, len: 0.07, wave: "square", vol: 0.035 });
        break;
      case "kill":
        if (e.type === "mite") {
          if (this.ready("pop", 0.035)) {
            this.tone({ from: 300 + Math.random() * 180, to: 70, len: 0.1, wave: "square", vol: 0.075 });
            this.hiss({ from: 2400, to: 300, len: 0.09, vol: 0.12 });
          }
        } else if (this.ready("boom", 0.05)) {
          this.hiss({ from: 1800, to: 90, len: 0.34, vol: 0.34 });
          this.tone({ from: 170, to: 38, len: 0.3, wave: "sine", vol: 0.32 });
        }
        break;
      case "bomb":
        this.hiss({ from: 5200, to: 60, len: 1.15, vol: 0.75 });
        this.tone({ from: 130, to: 26, len: 1, vol: 0.7 });
        this.tone({ from: 700, to: 60, len: 0.5, wave: "sawtooth", vol: 0.14 });
        break;
      case "bossDown":
        this.hiss({ from: 4200, to: 50, len: 1.8, vol: 0.8 });
        this.tone({ from: 110, to: 24, len: 1.5, vol: 0.7 });
        this.chord([392, 494, 587, 784, 988], 0.11, 0.5, "triangle", 0.18);
        break;
      case "shield":
        this.tone({ from: 940, to: 170, len: 0.32, wave: "sawtooth", vol: 0.18 });
        this.hiss({ from: 3200, to: 500, len: 0.25, vol: 0.3, type: "bandpass" });
        break;
      case "charged":
        this.chord([520, 780], 0.06, 0.16, "sine", 0.12);
        break;
      case "die":
        this.hiss({ from: 3000, to: 60, len: 0.9, vol: 0.6 });
        this.tone({ from: 420, to: 36, len: 0.9, wave: "sawtooth", vol: 0.26 });
        break;
      case "respawn":
        this.chord([260, 390, 520], 0.07, 0.2, "triangle", 0.14);
        break;
      case "pickup":
        this.chord(e.type === "core" ? [440, 554, 659, 880] : [523, 659, 784], 0.055, 0.17, "triangle", 0.19);
        break;
      case "life":
        this.chord([523, 659, 784, 1047, 1319], 0.08, 0.28, "square", 0.07);
        break;
      case "mult":
        if (this.ready("mult", 0.05)) this.tone({ from: 420 * Math.pow(2, e.m / 9), to: 520 * Math.pow(2, e.m / 9), len: 0.11, wave: "sine", vol: 0.15 });
        break;
      case "graze":
        if (this.ready("graze", 0.05)) this.tone({ from: 2500, to: 3300, len: 0.045, vol: 0.05 });
        break;
      case "tell":
        if (this.ready("tell", 0.09)) this.tone({ from: 480, to: 1150, len: 0.24, wave: "sine", vol: 0.09 });
        break;
      case "dash":
        if (this.ready("dash", 0.07)) this.hiss({ from: 700, to: 3400, len: 0.2, vol: 0.18, type: "bandpass" });
        break;
      case "charge":
        if (this.ready("charge", 0.15)) this.tone({ from: 160, to: 900, len: 0.8, wave: "sine", vol: 0.08, rise: 0.4 });
        break;
      case "beam":
        if (this.ready("beam", 0.12)) this.tone({ from: 210, to: 120, len: 0.45, wave: "sawtooth", vol: 0.16 });
        break;
      case "enemyShot":
      case "bossShot":
        if (this.ready("foe", 0.09)) this.tone({ from: 360, to: 190, len: 0.12, wave: "triangle", vol: 0.11 });
        break;
      case "wave":
        if (e.boss) {
          for (var i = 0; i < 3; i += 1) this.tone({ from: 196, to: 185, len: 0.36, wave: "sawtooth", vol: 0.14, wait: i * 0.46 });
        } else {
          this.chord([330, 440, 554], 0.09, 0.24, "triangle", 0.12);
        }
        break;
      case "clear":
        this.chord(e.clean ? [440, 554, 659, 880] : [440, 554, 659], 0.08, 0.26, "triangle", 0.14);
        break;
      case "won":
        this.chord([392, 494, 587, 784, 988, 1175], 0.14, 0.7, "triangle", 0.18);
        break;
      case "over":
        this.chord([392, 330, 262, 196], 0.17, 0.5, "triangle", 0.16);
        break;
      case "ui":
        if (this.ready("ui", 0.04)) this.tone({ from: 620, to: 840, len: 0.07, wave: "sine", vol: 0.12 });
        break;
      default:
        break;
    }
  };

  /* A small generative loop. Layers join as the fight heats up. */
  var ROOTS = [55, 55, 65.41, 49, 55, 55, 73.42, 65.41];
  var SCALE = [0, 3, 5, 7, 10, 12, 15, 17];

  P.score = function (heat, boss) {
    this.heat = PH.lerp(this.heat, heat, 0.02);
    this.boss = boss;
    var c = this.ctx;
    if (!c || !this.playing || !this.music || this.muted || this.held || c.state !== "running") return;
    var stepLen = 60 / (boss ? 132 : 116) / 4;
    if (this.nextAt < c.currentTime) this.nextAt = c.currentTime + 0.05;
    while (this.nextAt < c.currentTime + 0.14) {
      this.sound(this.beat, this.nextAt, stepLen);
      this.beat = (this.beat + 1) % 256;
      this.nextAt += stepLen;
    }
  };

  P.sound = function (n, at, stepLen) {
    var root = ROOTS[Math.floor(n / 32) % ROOTS.length];
    var s = n % 16;
    var out = this.song;
    if (s % 4 === 0) this.tone({ at: at, from: 125, to: 42, len: 0.2, vol: 0.75, out: out });
    if (s % 8 === 4 && this.heat > 0.2) this.hiss({ at: at, from: 3600, to: 900, len: 0.13, vol: 0.32, type: "bandpass", out: out });
    if (s % 2 === 0 || this.boss) {
      this.tone({ at: at, from: root * (s % 8 === 6 ? 2 : 1) * 2, len: stepLen * 1.6, wave: "sawtooth", vol: s % 4 === 0 ? 0.12 : 0.22, out: out });
    }
    if (this.heat > 0.12 || this.boss) {
      var note = SCALE[(n * 5 + Math.floor(n / 16) * 3) % SCALE.length];
      if ((n * 7) % 5 < 3) this.tone({ at: at, from: root * 8 * Math.pow(2, note / 12), len: stepLen * 1.9, wave: "triangle", vol: 0.13 + this.heat * 0.08, out: out });
    }
    if (this.heat > 0.4 && s % 2 === 1) this.hiss({ at: at, from: 9000, to: 6500, len: 0.04, vol: 0.16, type: "highpass", out: out });
    if (n % 32 === 0) {
      for (var i = 0; i < 3; i += 1) {
        this.tone({ at: at, from: root * 4 * Math.pow(2, [0, 7, 15][i] / 12), len: stepLen * 30, wave: "sine", vol: 0.12, rise: stepLen * 9, out: out });
      }
    }
  };

  P.setPlaying = function (on) {
    this.playing = on;
    this.apply();
  };

  PH.Sound = Sound;
})();
