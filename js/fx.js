/* Particles, shockwaves, floating numbers and screen shake. Purely visual. */
(function () {
  "use strict";
  var PH = window.PH;
  var TAU = PH.TAU;
  var MAX = 1500;

  function Fx() {
    this.pool = [];
    for (var i = 0; i < MAX; i += 1) {
      this.pool.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, tint: "glow-white", drag: 2, streak: 0 });
    }
    this.count = 0;
    this.rings = [];
    this.texts = [];
    this.arcs = [];
    this.shake = 0;
    this.flash = 0;
    this.flashColor = "#ffffff";
    this.density = 1;
    this.calm = false;
    this.muzzle = 0;
  }

  var P = Fx.prototype;

  P.clear = function () {
    this.count = 0;
    this.rings.length = 0;
    this.texts.length = 0;
    this.arcs.length = 0;
    this.shake = 0;
    this.flash = 0;
  };

  P.spark = function (x, y, angle, speed, life, size, tint, streak) {
    if (this.count >= MAX) return;
    var p = this.pool[this.count++];
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.life = life;
    p.max = life;
    p.size = size;
    p.tint = "glow-" + tint;
    p.drag = 2.6;
    p.streak = streak || 0;
  };

  P.burst = function (x, y, n, speed, life, size, tint, streak) {
    var total = Math.ceil(n * this.density * (this.calm ? 0.5 : 1));
    for (var i = 0; i < total; i += 1) {
      this.spark(x, y, Math.random() * TAU, speed * (0.25 + Math.random()), life * (0.5 + Math.random() * 0.7), size * (0.6 + Math.random() * 0.8), tint, streak);
    }
  };

  P.ring = function (x, y, from, to, life, color, width) {
    if (this.rings.length < 60) this.rings.push({ x: x, y: y, a: from, b: to, t: 0, life: life, color: color, width: width || 3 });
  };

  P.text = function (x, y, label, color, size) {
    if (this.texts.length > 24) this.texts.shift();
    this.texts.push({ x: x, y: y, label: label, color: color, size: size || 15, t: 0 });
  };

  P.kick = function (amount) {
    if (!this.calm) this.shake = Math.min(16, Math.max(this.shake, amount));
  };

  P.blink = function (amount, color) {
    this.flash = Math.max(this.flash, this.calm ? amount * 0.3 : amount);
    this.flashColor = color;
  };

  /* Turns one simulation event into something to look at. */
  P.react = function (e) {
    var tint;
    var i;
    switch (e.k) {
      case "shot":
        this.muzzle = 0.05;
        break;
      case "hit":
        this.burst(e.x, e.y, 2, 170, 0.22, 5, PH.tintName(e.col), 1);
        break;
      case "deflect":
        for (i = 0; i < 3; i += 1) this.spark(e.x, e.y, e.a + (Math.random() - 0.5) * 1.4, 260, 0.22, 5, "white", 1);
        break;
      case "wall":
      case "bounce":
        this.burst(e.x, e.y, 2, 120, 0.25, 5, "cyan", 0);
        break;
      case "arc":
        if (this.arcs.length < 4) this.arcs.push({ pts: e.pts, t: 0.09, seed: Math.random() * 99 });
        if (!e.miss) this.burst(e.pts[e.pts.length - 1].x, e.pts[e.pts.length - 1].y, 2, 150, 0.2, 6, "blue", 1);
        break;
      case "kill":
        tint = PH.tintName(e.col);
        if (e.type === "mite") {
          this.burst(e.x, e.y, 6, 230, 0.42, 6, tint, 1);
          this.spark(e.x, e.y, 0, 0, 0.16, 24, tint, 0);
        } else {
          this.burst(e.x, e.y, 14, 330, 0.65, 8, tint, 1);
          this.burst(e.x, e.y, 5, 110, 0.75, 16, tint, 0);
          this.spark(e.x, e.y, 0, 0, 0.2, e.r * 3.2, "white", 0);
          this.ring(e.x, e.y, e.r * 0.6, e.r * 3, 0.36, e.col, 3);
          this.kick(e.big ? 14 : 3.2);
          this.text(e.x, e.y - e.r, "+" + PH.formatScore(e.gain), e.col, e.big ? 30 : 15);
          if (e.segs) {
            for (i = 0; i < e.segs.length; i += 1) this.burst(e.segs[i].x, e.segs[i].y, 3, 170, 0.5, 7, tint, 0);
          }
        }
        break;
      case "burst":
        this.ring(e.x, e.y, 20, 135, 0.4, e.col, 6);
        this.burst(e.x, e.y, 16, 360, 0.55, 9, "pink", 1);
        break;
      case "bossDown":
        this.burst(e.x, e.y, 130, 620, 1.3, 11, PH.tintName(e.col), 1);
        this.burst(e.x, e.y, 50, 260, 1.6, 26, PH.tintName(e.col), 0);
        this.ring(e.x, e.y, 40, 700, 0.9, "#ffffff", 9);
        this.ring(e.x, e.y, 20, 420, 0.7, e.col, 14);
        this.blink(0.7, "#ffffff");
        this.kick(16);
        break;
      case "bomb":
        this.ring(e.x, e.y, 20, 1300, 0.76, "#ffe0c2", 14);
        this.ring(e.x, e.y, 10, 900, 0.8, "#ff9d5c", 7);
        this.burst(e.x, e.y, 70, 760, 0.8, 10, "orange", 1);
        this.blink(0.5, "#ffd2a8");
        this.kick(12);
        break;
      case "shield":
        this.ring(e.x, e.y, 18, 150, 0.4, "#7fe9ff", 7);
        this.burst(e.x, e.y, 24, 320, 0.5, 8, "cyan", 1);
        this.blink(0.22, "#7fe9ff");
        this.kick(8);
        break;
      case "die":
        this.ring(e.x, e.y, 10, 300, 0.6, "#ffffff", 9);
        this.burst(e.x, e.y, 80, 480, 1.1, 11, "cyan", 1);
        this.burst(e.x, e.y, 24, 150, 1.2, 22, "white", 0);
        this.blink(0.4, "#ff5a4d");
        this.kick(16);
        break;
      case "respawn":
        this.ring(e.x, e.y, 160, 14, 0.4, "#7fe9ff", 4);
        break;
      case "charged":
        this.ring(e.x, e.y, 44, 22, 0.35, "#7fe9ff", 3);
        break;
      case "graze":
        this.spark(e.x, e.y, Math.random() * TAU, 90, 0.25, 7, "white", 1);
        break;
      case "pickup":
        this.ring(e.x, e.y, 12, 74, 0.4, PH.pickupColor(e.type), 4);
        this.burst(e.x, e.y, 14, 220, 0.5, 8, "white", 0);
        this.text(e.x, e.y - 26, e.label, PH.pickupColor(e.type), 19);
        break;
      case "life":
        this.text(e.x, e.y - 40, "Extra ship", "#ffffff", 22);
        break;
      case "warp":
        if (e.boss) this.ring(e.x, e.y, 320, 40, 1.5, e.col, 5);
        break;
      case "blink":
        this.burst(e.x, e.y, 8, 130, 0.4, 9, "lilac", 0);
        break;
      case "mine":
        this.burst(e.x, e.y, 5, 140, 0.35, 8, "violet", 0);
        break;
      case "bossShift":
        this.ring(e.x, e.y, 60, 460, 0.7, "#ffd257", 8);
        this.kick(10);
        break;
      default:
        break;
    }
  };

  P.update = function (dt) {
    var i;
    for (i = this.count - 1; i >= 0; i -= 1) {
      var p = this.pool[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.count -= 1;
        this.pool[i] = this.pool[this.count];
        this.pool[this.count] = p;
        continue;
      }
      var k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (i = this.rings.length - 1; i >= 0; i -= 1) {
      this.rings[i].t += dt;
      if (this.rings[i].t >= this.rings[i].life) this.rings.splice(i, 1);
    }
    for (i = this.texts.length - 1; i >= 0; i -= 1) {
      this.texts[i].t += dt;
      if (this.texts[i].t > 0.95) this.texts.splice(i, 1);
    }
    for (i = this.arcs.length - 1; i >= 0; i -= 1) {
      this.arcs[i].t -= dt;
      if (this.arcs[i].t <= 0) this.arcs.splice(i, 1);
    }
    this.shake *= Math.exp(-7 * dt);
    if (this.shake < 0.15) this.shake = 0;
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.muzzle = Math.max(0, this.muzzle - dt);
  };

  PH.Fx = Fx;
})();
