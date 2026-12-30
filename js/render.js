/* Draws the world. Glow comes from sprites baked in sprites.js. */
(function () {
  "use strict";
  var PH = window.PH;
  var TAU = PH.TAU;
  var R = PH.ARENA;
  var AREA = 820000;
  var MAX_PIXELS = 3840 * 2160;
  var FRAMES = { mite: 2, darter: 2, weaver: 2, siphon: 2, mirage: 2, lancer: 2, matron: 2, duskwing: 2, dawnwing: 2 };
  var FLAP = { mite: 22, darter: 26, weaver: 8, siphon: 5, mirage: 11, lancer: 26, matron: 24, duskwing: 9, dawnwing: 9 };

  function View(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d", { alpha: false });
    this.cam = { x: 0, y: 0 };
    this.scale = 1;
    this.dpr = 1;
    this.quality = 1;
    this.autoQuality = true;
    this.slow = 0;
    this.zoom = 1;
    this.w = 1;
    this.h = 1;
    this.sky = null;
    this.stars = [];
    var rand = PH.rng(4242);
    for (var i = 0; i < 230; i += 1) {
      this.stars.push({
        x: rand(), y: rand(), depth: 0.12 + rand() * 0.4, size: 1.6 + rand() * rand() * 7,
        tint: ["glow-white", "glow-cyan", "glow-gold", "glow-lilac"][Math.floor(rand() * 4)], phase: rand() * 6
      });
    }
  }

  var P = View.prototype;

  P.resize = function (cssW, cssH) {
    var ratio = window.devicePixelRatio || 1;
    ratio = Math.min(ratio, 3);
    var pixels = cssW * cssH * ratio * ratio;
    if (pixels > MAX_PIXELS) ratio *= Math.sqrt(MAX_PIXELS / pixels);
    ratio *= this.quality;
    this.dpr = ratio;
    this.w = Math.max(1, Math.round(cssW * ratio));
    this.h = Math.max(1, Math.round(cssH * ratio));
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    /* Equal play area for every shape of screen, within sensible limits. */
    var area = AREA * (Math.min(cssW, cssH) < 460 ? 0.82 : 1);
    var scale = Math.sqrt((this.w * this.h) / area);
    scale = Math.max(scale, Math.max(this.w, this.h) / 1500);
    this.scale = scale;
    PH.sprites.build(scale);
    if (!this.sky) this.paintSky();
  };

  /* Big soft clouds and a low sun, painted once at low resolution. */
  P.paintSky = function () {
    var size = 768;
    var c = PH.makeCanvas(size, size);
    var g = c.getContext("2d");
    var base = g.createLinearGradient(0, 0, size, size);
    base.addColorStop(0, "#060618");
    base.addColorStop(0.5, "#070b20");
    base.addColorStop(1, "#0e061a");
    g.fillStyle = base;
    g.fillRect(0, 0, size, size);
    var rand = PH.rng(77);
    var colors = ["#3b1c6b", "#123f6e", "#6b1f4e", "#0e5560", "#5a2f16"];
    g.globalCompositeOperation = "lighter";
    for (var i = 0; i < 46; i += 1) {
      var a = i * 0.42;
      var d = 40 + i * 9;
      var x = size / 2 + Math.cos(a) * d + (rand() - 0.5) * 120;
      var y = size / 2 + Math.sin(a) * d * 0.7 + (rand() - 0.5) * 120;
      var r = 70 + rand() * 130;
      var cloud = g.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, PH.fade(colors[i % colors.length], 0.15));
      cloud.addColorStop(1, PH.fade(colors[i % colors.length], 0));
      g.fillStyle = cloud;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    this.sky = c;
  };

  /* Drops resolution in steps when a device cannot keep up. */
  P.watch = function (frameMs) {
    if (!this.autoQuality || this.quality <= 0.5 || frameMs > 120) return;
    this.slow = PH.lerp(this.slow || 16, frameMs, 0.03);
    this.samples = (this.samples || 0) + 1;
    if (this.samples > 90 && this.slow > 21) {
      this.samples = 0;
      this.slow = 16;
      this.quality = Math.max(0.5, this.quality - 0.17);
      this.resize(window.innerWidth, window.innerHeight);
    }
  };

  P.follow = function (w, dt, snap) {
    var p = w.player;
    var ahead = p.dead ? 0 : 58;
    var tx = p.x + Math.cos(p.a) * ahead;
    var ty = p.y + Math.sin(p.a) * ahead;
    var k = snap ? 1 : 1 - Math.exp(-5.5 * dt);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
  };

  P.toWorld = function (cssX, cssY) {
    return {
      x: (cssX * this.dpr - this.w / 2) / this.scale + this.cam.x,
      y: (cssY * this.dpr - this.h / 2) / this.scale + this.cam.y
    };
  };

  P.put = function (name, x, y, angle, size) {
    var s = PH.sprites.map[name];
    if (!s) return;
    var k = this.scale * (size === undefined ? 1 : size);
    var c = angle ? Math.cos(angle) * k : k;
    var n = angle ? Math.sin(angle) * k : 0;
    this.g.setTransform(c, n, -n, c, this.ox + x * this.scale, this.oy + y * this.scale);
    this.g.drawImage(s.img, -s.half, -s.half, s.half * 2, s.half * 2);
  };

  P.seen = function (x, y, r) {
    return x + r > this.left && x - r < this.right && y + r > this.top && y - r < this.bottom;
  };

  P.world = function () {
    this.g.setTransform(this.scale, 0, 0, this.scale, this.ox, this.oy);
  };

  P.draw = function (w, fx, time, extra) {
    var g = this.g;
    var sx = 0;
    var sy = 0;
    if (fx.shake > 0) {
      sx = Math.sin(time * 71) * fx.shake;
      sy = Math.cos(time * 83) * fx.shake;
    }
    this.ox = this.w / 2 - (this.cam.x + sx) * this.scale;
    this.oy = this.h / 2 - (this.cam.y + sy) * this.scale;
    var hw = this.w / this.scale / 2;
    var hh = this.h / this.scale / 2;
    this.left = this.cam.x + sx - hw;
    this.right = this.cam.x + sx + hw;
    this.top = this.cam.y + sy - hh;
    this.bottom = this.cam.y + sy + hh;

    this.drawSky(time);
    this.drawArena(time);
    this.drawWarps(w);
    this.drawPickups(w, time);
    this.drawBeams(w, time);
    this.drawTethers(w, time);
    this.drawEnemies(w);
    this.drawParticles(fx);
    this.drawShip(w, fx, time);
    this.drawShots(w, fx, time);
    this.drawBullets(w, time);
    this.drawRings(fx);
    this.drawPointers(w);
    this.drawTexts(fx);
    if (extra && extra.cross) this.drawCross(extra.cross, w);
    if (fx.flash > 0) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = Math.min(0.38, fx.flash);
      g.fillStyle = fx.flashColor;
      g.fillRect(0, 0, this.w, this.h);
      g.globalAlpha = 1;
    }
    if (extra && extra.sticks) this.drawSticks(extra.sticks);
  };

  P.drawSky = function (time) {
    var g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    var side = Math.max(this.w, this.h) * 1.35;
    var drift = side * 0.13;
    g.drawImage(this.sky, (this.w - side) / 2 - (this.cam.x / R) * drift, (this.h - side) / 2 - (this.cam.y / R) * drift, side, side);
    g.globalCompositeOperation = "lighter";
    var s = this.scale;
    var spanX = this.w + 60 * s;
    var spanY = this.h + 60 * s;
    for (var i = 0; i < this.stars.length; i += 1) {
      var t = this.stars[i];
      var x = t.x * spanX - this.cam.x * t.depth * s;
      var y = t.y * spanY - this.cam.y * t.depth * s;
      x = (((x % spanX) + spanX) % spanX) - 30 * s;
      y = (((y % spanY) + spanY) % spanY) - 30 * s;
      var r = t.size * s * (0.5 + t.depth);
      g.globalAlpha = 0.45 + 0.3 * Math.sin(time * 1.3 + t.phase);
      g.drawImage(PH.sprites.map[t.tint].img, x - r, y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  };

  /* The arena is a clearing inside a sun's corona: a ring of light with flares. */
  P.drawArena = function (time) {
    var g = this.g;
    this.world();
    g.lineWidth = 1.5;
    g.strokeStyle = "rgba(150,170,255,0.09)";
    var orbits = [[0, 0, 300, 190, 0.5], [30, -20, 520, 400, 0.9], [-20, 30, 740, 620, 0.2]];
    var i;
    for (i = 0; i < orbits.length; i += 1) {
      var o = orbits[i];
      g.beginPath();
      g.ellipse(o[0], o[1], o[2], o[3], o[4], 0, TAU);
      g.stroke();
      var a = time * (0.05 - i * 0.012) + i * 2;
      var c = Math.cos(o[4]);
      var n = Math.sin(o[4]);
      var px = Math.cos(a) * o[2];
      var py = Math.sin(a) * o[3];
      g.globalAlpha = 0.5;
      this.put(["glow-gold", "glow-violet", "glow-blue"][i], o[0] + px * c - py * n, o[1] + px * n + py * c, 0, 13 + i * 5);
      g.globalAlpha = 1;
      this.world();
    }
    var far = Math.max(Math.abs(this.left), Math.abs(this.right));
    var tall = Math.max(Math.abs(this.top), Math.abs(this.bottom));
    if (far * far + tall * tall > (R - 60) * (R - 60)) {
      g.strokeStyle = "rgba(255,140,60,0.10)";
      g.lineWidth = 70;
      g.beginPath();
      g.arc(0, 0, R + 40, 0, TAU);
      g.stroke();
      g.strokeStyle = "rgba(255,170,80,0.22)";
      g.lineWidth = 16;
      g.beginPath();
      g.arc(0, 0, R + 8, 0, TAU);
      g.stroke();
      g.strokeStyle = "#ffc06a";
      g.lineWidth = 2.2;
      g.beginPath();
      for (i = 0; i <= 180; i += 1) {
        var b = (i / 180) * TAU;
        var r = R + Math.sin(b * 12 + time * 1.4) * 3 + Math.sin(b * 30 - time * 2) * 2;
        g.lineTo(Math.cos(b) * r, Math.sin(b) * r);
      }
      g.stroke();
      for (i = 0; i < 36; i += 1) {
        var f = (i / 36) * TAU + Math.sin(i * 7) * 0.05;
        var fx = Math.cos(f) * (R + 34);
        var fy = Math.sin(f) * (R + 34);
        if (!this.seen(fx, fy, 130)) continue;
        g.globalAlpha = 0.4 + 0.2 * Math.sin(time * 1.1 + i * 2.3);
        this.put(i % 3 ? "halo-orange" : "halo-amber", fx, fy, 0, 120 + 34 * Math.sin(i * 3.7));
      }
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = "source-over";
  };

  P.drawWarps = function (w) {
    var g = this.g;
    g.globalCompositeOperation = "lighter";
    for (var i = 0; i < w.enemies.length; i += 1) {
      var e = w.enemies[i];
      if (e.warp <= 0 || !this.seen(e.x, e.y, 90)) continue;
      var full = e.def.boss ? 1.6 : PH.World.WARP_TIME;
      var k = PH.clamp(1 - e.warp / full, 0, 1);
      g.globalAlpha = 0.25 + k * 0.6;
      this.put("glow-" + PH.tintName(e.def.col), e.x, e.y, 0, e.r * (3.4 - k * 1.6));
      this.world();
      g.strokeStyle = e.def.col;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(e.x, e.y, e.r * (2.6 - k * 1.5), k * 5, k * 5 + TAU * (0.25 + k * 0.7));
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  };

  P.drawPickups = function (w, time) {
    var g = this.g;
    for (var i = 0; i < w.pickups.length; i += 1) {
      var q = w.pickups[i];
      if (q.life < 3 && Math.sin(time * 16) < -0.2) continue;
      var bob = Math.sin(time * 3 + q.seed) * 4;
      var pop = Math.min(1, q.t * 4);
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = 0.35;
      this.put("glow-white", q.x, q.y + bob, 0, 46 + Math.sin(time * 5 + q.seed) * 6);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      this.put("pick-" + q.type, q.x, q.y + bob, 0, pop * (1.02 + Math.sin(time * 5) * 0.05));
    }
  };

  P.drawBeams = function (w, time) {
    var g = this.g;
    if (!w.beams.length) return;
    this.world();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    for (var i = 0; i < w.beams.length; i += 1) {
      var b = w.beams[i];
      var x2 = b.x + Math.cos(b.a) * b.len;
      var y2 = b.y + Math.sin(b.a) * b.len;
      g.beginPath();
      g.moveTo(b.x, b.y);
      g.lineTo(x2, y2);
      if (b.warn > 0) {
        var k = 1 - b.warn / b.warnMax;
        g.strokeStyle = "rgba(255,77,94," + (0.25 + k * 0.5) + ")";
        g.lineWidth = 1.5 + k * 2;
        g.setLineDash([12, 10]);
        g.lineDashOffset = -time * 90;
        g.stroke();
        g.setLineDash([]);
        continue;
      }
      var pulse = 1 + Math.sin(time * 40) * 0.12;
      var thin = Math.min(1, b.live * 6);
      g.strokeStyle = "rgba(255,60,90,0.22)";
      g.lineWidth = b.w * 2.6 * pulse * thin;
      g.stroke();
      g.strokeStyle = "rgba(255,90,110,0.6)";
      g.lineWidth = b.w * thin;
      g.stroke();
      g.strokeStyle = "#fff0ee";
      g.lineWidth = b.w * 0.42 * thin;
      g.stroke();
    }
    g.globalCompositeOperation = "source-over";
  };

  P.drawTethers = function (w, time) {
    var g = this.g;
    var p = w.player;
    this.world();
    g.globalCompositeOperation = "lighter";
    for (var i = 0; i < w.enemies.length; i += 1) {
      var e = w.enemies[i];
      if (e.warp > 0) continue;
      if (e.type === "siphon" && e.s === 1 && !p.dead) {
        var dx = p.x - e.x;
        var dy = p.y - e.y;
        var d = Math.hypot(dx, dy) || 1;
        g.strokeStyle = "rgba(110,150,255,0.55)";
        g.lineWidth = 2.4;
        g.beginPath();
        for (var k = 0; k <= 14; k += 1) {
          var f = k / 14;
          var sway = Math.sin(f * 14 - time * -14) * 9 * Math.sin(f * Math.PI);
          g.lineTo(e.x + dx * f - (dy / d) * sway, e.y + dy * f + (dx / d) * sway);
        }
        g.stroke();
      } else if ((e.type === "darter" && e.s === 1) || e.charging === 1 || (e.type === "carapace" && e.s === 1)) {
        var reach = e.type === "darter" ? 370 : e.type === "carapace" ? 260 : 430;
        g.strokeStyle = PH.fade(e.def.col, 0.55);
        g.lineWidth = e.type === "darter" ? 2.4 : 5;
        g.setLineDash([8, 9]);
        g.beginPath();
        g.moveTo(e.x + Math.cos(e.a) * e.r, e.y + Math.sin(e.a) * e.r);
        g.lineTo(e.x + Math.cos(e.a) * reach, e.y + Math.sin(e.a) * reach);
        g.stroke();
        g.setLineDash([]);
      }
    }
    g.globalCompositeOperation = "source-over";
  };

  P.drawEnemies = function (w) {
    var g = this.g;
    var i;
    var e;
    g.globalCompositeOperation = "lighter";
    for (i = 0; i < w.enemies.length; i += 1) {
      e = w.enemies[i];
      var reach = e.r * (e.def.boss ? 2.8 : 3);
      if (e.warp > 0 || e.type === "mite" || !this.seen(e.x, e.y, reach)) continue;
      g.globalAlpha = 0.4 * e.alpha;
      this.put("halo-" + PH.tintName(e.def.col), e.x, e.y, 0, reach);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    for (i = 0; i < w.enemies.length; i += 1) {
      e = w.enemies[i];
      if (e.warp > 0) continue;
      if (e.segs) this.drawWorm(e);
      if (!this.seen(e.x, e.y, e.r * 2.2)) continue;
      var type = e.type;
      var frame = FRAMES[type] ? Math.floor(e.t * FLAP[type] + e.seed) % 2 : 0;
      var name = type + frame;
      var size = 1;
      if (type === "puffer" || type === "brood") size = 1 + Math.sin(e.t * 4 + e.seed) * 0.05;
      if (type === "mite") size = 1.08;
      if (e.charging === 1 || (type === "darter" && e.s === 1)) size += Math.sin(e.t * 45) * 0.05;
      if (e.alpha < 1) g.globalAlpha = e.alpha;
      this.put(name, e.x, e.y, e.a, size);
      if (e.flash > 0) {
        g.globalAlpha = e.def.boss ? 0.14 : 0.85;
        this.put(name + "!", e.x, e.y, e.a, size);
      }
      g.globalAlpha = 1;
      if (e.armored) {
        this.world();
        g.strokeStyle = "rgba(255,226,150,0.6)";
        g.lineWidth = 3;
        g.beginPath();
        g.arc(e.x, e.y, e.r + 22, e.t, e.t + 5.2);
        g.stroke();
      }
    }
  };

  P.drawWorm = function (e) {
    var shown = PH.wormSegments(e);
    for (var j = shown - 1; j >= 0; j -= 1) {
      var s = e.segs[j];
      if (!this.seen(s.x, s.y, 30)) continue;
      this.put("wormseg", s.x, s.y, s.a, 1 - j * 0.03);
      if (e.flash > 0) {
        this.g.globalAlpha = 0.7;
        this.put("wormseg!", s.x, s.y, s.a, 1 - j * 0.03);
        this.g.globalAlpha = 1;
      }
    }
  };

  P.drawParticles = function (fx) {
    var g = this.g;
    g.globalCompositeOperation = "lighter";
    for (var i = 0; i < fx.count; i += 1) {
      var p = fx.pool[i];
      if (!this.seen(p.x, p.y, p.size)) continue;
      var k = p.life / p.max;
      g.globalAlpha = Math.min(1, k * 1.6);
      var s = PH.sprites.map[p.tint];
      var size = p.size * (0.4 + k * 0.6) * this.scale;
      if (p.streak) {
        var v = Math.hypot(p.vx, p.vy) || 1;
        var stretch = 1 + v * 0.011;
        var c = p.vx / v;
        var n = p.vy / v;
        g.setTransform(c * size * stretch, n * size * stretch, -n * size * 0.62, c * size * 0.62, this.ox + p.x * this.scale, this.oy + p.y * this.scale);
      } else {
        g.setTransform(size, 0, 0, size, this.ox + p.x * this.scale, this.oy + p.y * this.scale);
      }
      g.drawImage(s.img, -1, -1, 2, 2);
    }
    g.globalAlpha = 1;
    for (i = 0; i < fx.arcs.length; i += 1) this.drawArc(fx.arcs[i]);
    g.globalCompositeOperation = "source-over";
  };

  P.drawArc = function (arc) {
    var g = this.g;
    this.world();
    g.lineJoin = "round";
    for (var pass = 0; pass < 2; pass += 1) {
      g.strokeStyle = pass ? "#eef3ff" : "rgba(110,140,255,0.5)";
      g.lineWidth = pass ? 2.2 : 9;
      g.beginPath();
      g.moveTo(arc.pts[0].x, arc.pts[0].y);
      for (var i = 1; i < arc.pts.length; i += 1) {
        var a = arc.pts[i - 1];
        var b = arc.pts[i];
        var d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        var steps = Math.max(2, Math.floor(d / 24));
        for (var k = 1; k < steps; k += 1) {
          var f = k / steps;
          var off = Math.sin(arc.seed * 13 + i * 7 + k * 47.3) * 13;
          g.lineTo(PH.lerp(a.x, b.x, f) - ((b.y - a.y) / d) * off, PH.lerp(a.y, b.y, f) + ((b.x - a.x) / d) * off);
        }
        g.lineTo(b.x, b.y);
      }
      g.stroke();
    }
  };

  P.drawShip = function (w, fx, time) {
    var g = this.g;
    var p = w.player;
    if (p.dead) return;
    var blinkOff = p.inv > 0 && p.shield === 0 && Math.sin(time * 34) < -0.35;
    var move = Math.atan2(p.vy, p.vx);
    var speed = Math.hypot(p.vx, p.vy) / 335;
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 0.5;
    this.put("glow-cyan", p.x, p.y, 0, 48);
    if (speed > 0.1) {
      g.globalAlpha = Math.min(1, speed);
      for (var i = 0; i < 3; i += 1) {
        this.put(i ? "glow-orange" : "glow-gold", p.x - Math.cos(move) * (15 + i * 9), p.y - Math.sin(move) * (15 + i * 9), 0, (15 - i * 4) * (0.85 + Math.sin(time * 60 + i) * 0.15));
      }
    }
    if (fx.muzzle > 0) {
      g.globalAlpha = 0.9;
      this.put("glow-" + (p.weapon ? "white" : "cyan"), p.x + Math.cos(p.a) * 22, p.y + Math.sin(p.a) * 22, 0, 17);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    if (!blinkOff) this.put("ship", p.x, p.y, p.a, 1);
    this.world();
    var full = PH.World.SHIELD_MAX;
    for (var s = 0; s < full; s += 1) {
      var from = -Math.PI / 2 + (s / full) * TAU + 0.12;
      var span = TAU / full - 0.24;
      var fill = s < p.shield ? 1 : s === p.shield ? p.shieldT / PH.World.SHIELD_DELAY : 0;
      g.lineWidth = 2.4;
      g.strokeStyle = "rgba(127,233,255,0.13)";
      g.beginPath();
      g.arc(p.x, p.y, 30, from, from + span);
      g.stroke();
      if (fill <= 0) continue;
      g.strokeStyle = fill === 1 ? "rgba(150,240,255,0.85)" : "rgba(127,233,255,0.4)";
      g.beginPath();
      g.arc(p.x, p.y, 30, from, from + span * fill);
      g.stroke();
    }
    if (p.inv > 0) {
      g.strokeStyle = "rgba(255,255,255," + (0.35 + Math.sin(time * 24) * 0.2) + ")";
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(p.x, p.y, 36, 0, TAU);
      g.stroke();
    }
  };

  P.drawShots = function (w, fx, time) {
    var g = this.g;
    g.globalCompositeOperation = "lighter";
    for (var i = 0; i < w.shots.length; i += 1) {
      var s = w.shots[i];
      if (!this.seen(s.x, s.y, 50)) continue;
      if (s.life < 0.12) g.globalAlpha = Math.max(0, s.life / 0.12);
      this.put("shot-" + s.kind, s.x, s.y, s.a, s.kind === "disc" ? 1.05 : 1);
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = "source-over";
  };

  P.drawBullets = function (w, time) {
    for (var i = 0; i < w.bullets.length; i += 1) {
      var b = w.bullets[i];
      if (!this.seen(b.x, b.y, 24)) continue;
      var pop = Math.min(1, 0.4 + b.t * 5);
      if (b.kind === 2) {
        var hot = b.t > 2.5 ? 1 + Math.sin(b.t * 40) * 0.18 : 1;
        this.put("bullet2", b.x, b.y, b.t * 2, pop * hot);
      } else {
        this.put("bullet" + b.kind, b.x, b.y, 0, pop * (1 + Math.sin(time * 14 + i) * 0.06));
      }
    }
  };

  P.drawRings = function (fx) {
    var g = this.g;
    if (!fx.rings.length) return;
    this.world();
    g.globalCompositeOperation = "lighter";
    for (var i = 0; i < fx.rings.length; i += 1) {
      var r = fx.rings[i];
      var k = r.t / r.life;
      var ease = 1 - (1 - k) * (1 - k);
      g.globalAlpha = (1 - k) * 0.9;
      g.strokeStyle = r.color;
      g.lineWidth = r.width * (1 - k * 0.6);
      g.beginPath();
      g.arc(r.x, r.y, Math.max(0.1, PH.lerp(r.a, r.b, ease)), 0, TAU);
      g.stroke();
      g.globalAlpha = (1 - k) * 0.2;
      g.lineWidth = r.width * 4;
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  };

  /* Small arrows at the edge for bosses, shooters and pickups outside the view. */
  P.drawPointers = function (w) {
    var g = this.g;
    var self = this;
    var shown = 0;
    this.world();
    var cx = (this.left + this.right) / 2;
    var cy = (this.top + this.bottom) / 2;
    var hw = (this.right - this.left) / 2 - 22;
    var hh = (this.bottom - this.top) / 2 - 22;
    function arrow(x, y, color, size) {
      var dx = x - cx;
      var dy = y - cy;
      var k = Math.min(hw / Math.abs(dx || 1), hh / Math.abs(dy || 1));
      if (k >= 1) return;
      var a = Math.atan2(dy, dx);
      g.save();
      g.translate(cx + dx * k, cy + dy * k);
      g.rotate(a);
      g.fillStyle = color;
      g.globalAlpha = 0.85;
      g.beginPath();
      g.moveTo(size, 0);
      g.lineTo(-size * 0.7, -size * 0.8);
      g.lineTo(-size * 0.25, 0);
      g.lineTo(-size * 0.7, size * 0.8);
      g.closePath();
      g.fill();
      g.restore();
      shown += 1;
    }
    var i;
    for (i = 0; i < w.bosses.length; i += 1) arrow(w.bosses[i].x, w.bosses[i].y, w.bosses[i].def.col, 17);
    for (i = 0; i < w.pickups.length; i += 1) arrow(w.pickups[i].x, w.pickups[i].y, "#ffffff", 10);
    for (i = 0; i < w.enemies.length && shown < 12; i += 1) {
      var e = w.enemies[i];
      if (!e.def.boss && (e.type !== "mite" || w.enemies.length < 8)) arrow(e.x, e.y, PH.fade(e.def.col, 0.75), 9);
    }
    self.g.globalAlpha = 1;
  };

  P.drawTexts = function (fx) {
    var g = this.g;
    if (!fx.texts.length) return;
    this.world();
    g.textAlign = "center";
    g.textBaseline = "middle";
    var boost = PH.clamp(0.85 / (this.scale / this.dpr), 1, 1.7);
    for (var i = 0; i < fx.texts.length; i += 1) {
      var t = fx.texts[i];
      var k = t.t / 0.95;
      g.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      g.font = "800 " + t.size * boost * (1 + Math.max(0, 0.25 - t.t) * 1.6) + "px system-ui, sans-serif";
      g.lineWidth = 4;
      g.strokeStyle = "rgba(6,8,24,0.75)";
      g.strokeText(t.label, t.x, t.y - 34 * (1 - (1 - k) * (1 - k)));
      g.fillStyle = t.color;
      g.fillText(t.label, t.x, t.y - 34 * (1 - (1 - k) * (1 - k)));
    }
    g.globalAlpha = 1;
  };

  P.drawCross = function (pt, w) {
    var g = this.g;
    var u = this.dpr * PH.clamp(Math.min(window.innerWidth, window.innerHeight) / 620, 0.8, 2.4);
    g.setTransform(u, 0, 0, u, pt.x * this.dpr, pt.y * this.dpr);
    var color = w.player.weapon ? PH.WEAPON[w.player.weapon].col : "#ffffff";
    for (var pass = 0; pass < 2; pass += 1) {
      g.strokeStyle = pass ? color : "rgba(4,6,20,0.7)";
      g.lineWidth = pass ? 2 : 4.5;
      g.beginPath();
      for (var i = 0; i < 3; i += 1) {
        var a = (i / 3) * TAU - Math.PI / 2;
        g.moveTo(Math.cos(a + 0.35) * 12, Math.sin(a + 0.35) * 12);
        g.arc(0, 0, 12, a + 0.35, a + TAU / 3 - 0.35);
      }
      g.moveTo(1.4, 0);
      g.arc(0, 0, 1.4, 0, TAU);
      g.stroke();
    }
  };

  P.drawSticks = function (sticks) {
    var g = this.g;
    for (var i = 0; i < sticks.length; i += 1) {
      var s = sticks[i];
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.globalAlpha = s.on ? 0.85 : 0.34;
      g.strokeStyle = s.color;
      g.lineWidth = 2;
      g.fillStyle = "rgba(12,18,44,0.35)";
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = s.color;
      g.globalAlpha = s.on ? 0.7 : 0.26;
      g.beginPath();
      g.arc(s.x + s.dx * s.r, s.y + s.dy * s.r, s.r * 0.42, 0, TAU);
      g.fill();
      if (!s.on) {
        g.globalAlpha = 0.75;
        g.fillStyle = "#ffffff";
        g.font = "700 11px system-ui, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(s.label, s.x, s.y + s.r * 0.72);
      }
    }
    g.globalAlpha = 1;
  };

  PH.View = View;
})();
