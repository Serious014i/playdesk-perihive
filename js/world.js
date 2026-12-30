/*
 * The simulation. It knows nothing about drawing, sound or input devices:
 * it takes an input object, advances by dt, and pushes effects onto `ev`.
 */
(function () {
  "use strict";
  var PH = window.PH;
  var TAU = PH.TAU;
  var R = PH.ARENA;

  var CELL = 64;
  var SIDE = 32;
  var HALF = (CELL * SIDE) / 2;
  var MAX_ALIVE = 360;
  var WARP_TIME = 0.8;

  var SHIP_SPEED = 335;
  var SHIP_HIT = 7;
  var SHIELD_MAX = 2;
  var SHIELD_DELAY = 5.5;
  var BOMB_MAX = 6;
  var MULT_MAX = 16;
  var CHAIN_TIME = 4;
  var GRAZE = 34;
  var TOW_MAX = 170;

  function World(options) {
    var o = options || {};
    this.seed = o.seed === undefined ? 1 : o.seed;
    this.rand = PH.rng(this.seed);
    this.startWave = o.startWave || 1;
    this.demo = Boolean(o.demo);
    this.time = 0;
    this.state = "play";
    this.score = 0;
    this.mult = 1;
    this.bestMult = 1;
    this.heat = 0;
    this.chainT = 0;
    this.kills = 0;
    this.grazes = 0;
    this.continued = false;
    this.won = false;
    this.nextLife = 60000;
    this.lifeStep = 140000;
    this.enemies = [];
    this.shots = [];
    this.bullets = [];
    this.beams = [];
    this.pickups = [];
    this.ev = [];
    this.nextId = 1;
    this.bag = [];
    this.lift = 0;
    this.waveNo = this.startWave - 1;
    this.wave = null;
    this.groupIndex = 0;
    this.groupT = 0;
    this.pending = [];
    this.breakT = 1.6;
    this.inBreak = true;
    this.waveHit = false;
    this.bosses = [];
    this.bombWave = null;
    this.towX = 0;
    this.towY = 0;
    this.head = new Int16Array(SIDE * SIDE);
    this.next = new Int16Array(4096);
    this.boxE = new Array(4096);
    this.boxX = new Float32Array(4096);
    this.boxY = new Float32Array(4096);
    this.boxR = new Float32Array(4096);
    this.boxP = new Int16Array(4096);
    this.boxCount = 0;
    this.bigs = [];
    this.player = {
      x: 0, y: 0, vx: 0, vy: 0, a: -Math.PI / 2, thrust: 0,
      shield: SHIELD_MAX, shieldT: 0, inv: 2, lives: 3, bombs: 3,
      level: Math.min(5, 1 + Math.floor((this.startWave - 1) / 4)),
      weapon: null, weaponT: 0, cool: 0, dead: false, respawn: 0
    };
  }

  World.SHIELD_MAX = SHIELD_MAX;
  World.SHIELD_DELAY = SHIELD_DELAY;
  World.MULT_MAX = MULT_MAX;
  World.CHAIN_TIME = CHAIN_TIME;
  World.BOMB_MAX = BOMB_MAX;
  World.WARP_TIME = WARP_TIME;
  World.GRAZE = GRAZE;

  var P = World.prototype;

  P.emit = function (kind, x, y, extra) {
    var e = extra || {};
    e.k = kind;
    e.x = x;
    e.y = y;
    this.ev.push(e);
    return e;
  };

  P.heatNeed = function () {
    return 5 + this.mult * 3;
  };

  P.bulletRate = function () {
    return 1 + PH.clamp((this.waveNo - 6) * 0.012, 0, 0.3);
  };

  P.addScore = function (base) {
    var gain = Math.round(base * this.mult);
    this.score += gain;
    while (this.score >= this.nextLife) {
      this.nextLife += this.lifeStep;
      this.lifeStep *= 1.5;
      if (this.player.lives < 6) this.player.lives += 1;
      this.emit("life", this.player.x, this.player.y);
    }
    return gain;
  };

  /* ---------- spawning ---------- */

  P.addEnemy = function (type, x, y, warp) {
    var def = PH.ENEMY[type];
    var n = this.waveNo;
    var tough = 1;
    if (type !== "mite") tough = 1 + Math.max(0, n - 1) * 0.02;
    if (n > PH.FINAL_WAVE) tough += (n - PH.FINAL_WAVE) * 0.04;
    if (def.boss) tough = n > PH.FINAL_WAVE ? 1 + (n - PH.FINAL_WAVE) * 0.05 : 1;
    var e = {
      id: this.nextId++, type: type, def: def, x: x, y: y, vx: 0, vy: 0,
      a: Math.atan2(this.player.y - y, this.player.x - x),
      r: def.r, hp: def.hp * tough, max: def.hp * tough,
      t: 0, s: 0, st: 0, cd: 0.8 + this.rand() * 1.4, seed: this.rand() * 1000,
      warp: warp === undefined ? WARP_TIME : warp,
      flash: 0, discT: 0, dead: false, alpha: 1, segs: null, owner: null, big: def.r > 40
    };
    e.speed = 0.88 + this.rand() * 0.24;
    if (n > PH.FINAL_WAVE) e.speed *= 1 + Math.min(0.18, (n - PH.FINAL_WAVE) * 0.01);
    if (type === "worm") {
      e.segs = [];
      for (var i = 0; i < 9; i += 1) e.segs.push({ x: x, y: y, a: 0 });
    }
    if (def.boss) {
      e.warp = 1.6;
      this.bosses.push(e);
    }
    this.enemies.push(e);
    this.emit("warp", x, y, { r: def.r, col: def.col, boss: Boolean(def.boss) });
    return e;
  };

  P.clampPoint = function (pt, margin) {
    var limit = R - margin;
    var d = Math.sqrt(pt.x * pt.x + pt.y * pt.y);
    if (d > limit) {
      pt.x *= limit / d;
      pt.y *= limit / d;
    }
    return pt;
  };

  /* Keeps spawn points inside the arena and at a fair distance from the ship. */
  P.spawnPoint = function (angle, dist) {
    var p = this.player;
    var best = null;
    var bestGap = -1;
    for (var i = 0; i < 8; i += 1) {
      var a = angle + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.55;
      var pt = this.clampPoint({ x: p.x + Math.cos(a) * dist, y: p.y + Math.sin(a) * dist }, 40);
      var gap = Math.hypot(pt.x - p.x, pt.y - p.y);
      if (gap > 300) return pt;
      if (gap > bestGap) {
        bestGap = gap;
        best = pt;
      }
    }
    return best;
  };

  P.launchGroup = function (group) {
    var type = group[1];
    var count = group[2];
    var form = group[3];
    var base = this.rand() * TAU;
    var p = this.player;
    var i;
    if (form === "boss") {
      var away = Math.hypot(p.x, p.y) > 60 ? Math.atan2(-p.y, -p.x) : -Math.PI / 2;
      var off = type === "duskwing" ? 0.5 : type === "dawnwing" ? -0.5 : 0;
      var spot = this.spawnPoint(away + off, 480);
      this.addEnemy(type, spot.x, spot.y);
      this.emit("boss", spot.x, spot.y, { name: PH.ENEMY[type].boss });
      return;
    }
    for (i = 0; i < count; i += 1) {
      var a = base;
      var d = 520;
      var wait = 0;
      if (form === "arc") {
        a = base + (i / Math.max(1, count - 1) - 0.5) * 1.1;
        d = 470 + this.rand() * 170;
      } else if (form === "pincer") {
        a = base + (i % 2) * Math.PI + (this.rand() - 0.5) * 0.8;
        d = 450 + this.rand() * 190;
      } else if (form === "ring") {
        a = base + (i / count) * TAU;
        d = 470 + (i % 3) * 60;
      } else if (form === "scatter") {
        a = this.rand() * TAU;
        d = 380 + this.rand() * 280;
      } else if (form === "stream") {
        a = base + Math.sin(i * 0.35) * 0.16;
        d = 560;
        wait = i * 0.09;
      }
      this.pending.push({ t: wait, type: type, a: a, d: d });
    }
  };

  P.updateWaves = function (dt) {
    var i;
    if (this.inBreak) {
      this.breakT -= dt;
      if (this.breakT > 0) return;
      this.inBreak = false;
      this.waveNo += 1;
      this.wave = PH.buildWave(this.waveNo, this.rand);
      this.groupIndex = 0;
      this.groupT = this.wave.groups[0][0] + 0.5;
      this.waveHit = false;
      this.emit("wave", 0, 0, { n: this.waveNo, name: this.wave.name, tip: this.wave.tip, boss: Boolean(this.wave.boss) });
    }

    for (i = this.pending.length - 1; i >= 0; i -= 1) {
      var q = this.pending[i];
      q.t -= dt;
      if (q.t <= 0 && this.enemies.length < MAX_ALIVE && !this.player.dead) {
        var pt = this.spawnPoint(q.a, q.d);
        this.addEnemy(q.type, pt.x, pt.y);
        this.pending[i] = this.pending[this.pending.length - 1];
        this.pending.pop();
      }
    }

    var groups = this.wave.groups;
    if (this.groupIndex < groups.length) {
      if (!this.player.dead) this.groupT -= dt;
      var quiet = !this.wave.boss && this.groupIndex > 0 && this.enemies.length <= 4 && this.pending.length === 0;
      if (this.groupT <= 0 || quiet) {
        this.launchGroup(groups[this.groupIndex]);
        this.groupIndex += 1;
        if (this.groupIndex < groups.length) this.groupT = groups[this.groupIndex][0];
      }
      return;
    }
    if (this.pending.length === 0 && this.enemies.length === 0 && !this.player.dead) this.finishWave();
  };

  P.finishWave = function () {
    var n = this.waveNo;
    var bonus = 250 * n;
    var clean = !this.waveHit;
    if (clean) bonus *= 2;
    this.score += bonus;
    this.addScore(0);
    this.bullets.length = 0;
    this.beams.length = 0;
    this.inBreak = true;
    this.breakT = this.wave.boss ? 3.4 : 2.4;
    this.emit("clear", 0, 0, { n: n, bonus: bonus, clean: clean });
    if (n === PH.FINAL_WAVE && !this.won) {
      this.won = true;
      this.state = "won";
      this.emit("won", 0, 0);
    }
  };

  /* ---------- hostile fire ---------- */

  P.fire = function (x, y, angle, speed, kind) {
    if (this.bullets.length > 700) return null;
    var v = speed * this.bulletRate();
    var b = {
      x: x, y: y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
      kind: kind || 0, r: kind === 1 ? 10 : kind === 2 ? 14 : 6, t: 0, grazed: false, dead: false
    };
    this.bullets.push(b);
    return b;
  };

  P.fireRing = function (x, y, count, speed, offset, kind) {
    for (var i = 0; i < count; i += 1) this.fire(x, y, offset + (i / count) * TAU, speed, kind);
  };

  P.fireFan = function (x, y, angle, count, spread, speed, kind) {
    for (var i = 0; i < count; i += 1) {
      var f = count === 1 ? 0 : i / (count - 1) - 0.5;
      this.fire(x, y, angle + f * spread, speed, kind);
    }
  };

  P.addBeam = function (owner, angle, width, warn, live, spin) {
    var b = { owner: owner, x: owner.x, y: owner.y, a: angle, w: width, warn: warn, warnMax: warn, live: live, spin: spin || 0, off: 0, len: 0, dead: false };
    this.beams.push(b);
    this.emit("charge", owner.x, owner.y);
    return b;
  };

  P.updateBullets = function (dt) {
    var p = this.player;
    var list = this.bullets;
    for (var i = list.length - 1; i >= 0; i -= 1) {
      var b = list[i];
      b.t += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === 2) {
        var drag = Math.exp(-1.1 * dt);
        b.vx *= drag;
        b.vy *= drag;
        if (b.t > 3.2) {
          b.dead = true;
          this.fireRing(b.x, b.y, 6, 130, b.t * 7 + b.x, 0);
          this.emit("mine", b.x, b.y);
        }
      }
      var out = b.x * b.x + b.y * b.y > (R + 10) * (R + 10);
      if (!b.dead && !p.dead) {
        var dx = b.x - p.x;
        var dy = b.y - p.y;
        var dd = dx * dx + dy * dy;
        var hit = b.r + SHIP_HIT;
        if (dd < hit * hit) {
          b.dead = true;
          this.hurt();
        } else if (!b.grazed && p.inv <= 0 && dd < GRAZE * GRAZE) {
          b.grazed = true;
          this.grazes += 1;
          this.addScore(5);
          this.chainT = Math.max(this.chainT, Math.min(CHAIN_TIME, this.chainT + 0.35));
          this.emit("graze", (b.x + p.x) / 2, (b.y + p.y) / 2);
        }
      }
      if (b.dead || out) {
        list[i] = list[list.length - 1];
        list.pop();
      }
    }
  };

  P.updateBeams = function (dt) {
    var p = this.player;
    for (var i = this.beams.length - 1; i >= 0; i -= 1) {
      var b = this.beams[i];
      if (b.owner.dead) b.dead = true;
      b.x = b.owner.x;
      b.y = b.owner.y;
      if (b.warn > 0) {
        b.warn -= dt;
        if (b.warn <= 0) this.emit("beam", b.x, b.y);
      } else {
        b.live -= dt;
        if (b.live <= 0) b.dead = true;
      }
      b.a += b.spin * dt * (b.warn > 0 ? 0.35 : 1);
      var cx = Math.cos(b.a);
      var cy = Math.sin(b.a);
      var dot = b.x * cx + b.y * cy;
      b.len = -dot + Math.sqrt(Math.max(0, dot * dot - (b.x * b.x + b.y * b.y - R * R)));
      if (!b.dead && b.warn <= 0 && !p.dead) {
        var rx = p.x - b.x;
        var ry = p.y - b.y;
        var along = rx * cx + ry * cy;
        var side = Math.abs(rx * cy - ry * cx);
        if (along > 0 && along < b.len && side < b.w / 2 + SHIP_HIT) this.hurt();
      }
      if (b.dead) this.beams.splice(i, 1);
    }
  };

  /* ---------- the ship ---------- */

  P.pushBack = function (radius, damage) {
    var p = this.player;
    var i;
    for (i = this.bullets.length - 1; i >= 0; i -= 1) {
      var b = this.bullets[i];
      if (Math.hypot(b.x - p.x, b.y - p.y) < radius) b.dead = true;
    }
    this.bullets = this.bullets.filter(function (b) { return !b.dead; });
    for (i = 0; i < this.enemies.length; i += 1) {
      var e = this.enemies[i];
      if (e.dead || e.warp > 0 || e.def.boss) continue;
      var dx = e.x - p.x;
      var dy = e.y - p.y;
      var d = Math.hypot(dx, dy) || 1;
      if (d < radius) {
        var shove = (1 - d / radius) * 90 + 30;
        e.x += (dx / d) * shove;
        e.y += (dy / d) * shove;
        this.clampPoint(e, e.r);
        this.damage(e, damage, "blast");
      }
    }
  };

  P.hurt = function () {
    var p = this.player;
    if (p.inv > 0 || p.dead || this.state !== "play") return;
    this.waveHit = true;
    p.shieldT = 0;
    if (p.shield > 0) {
      p.shield -= 1;
      p.inv = 1.3;
      this.mult = Math.max(1, Math.ceil(this.mult * 0.75));
      this.heat = 0;
      this.emit("shield", p.x, p.y, { left: p.shield });
      this.pushBack(150, 12);
      return;
    }
    p.lives -= 1;
    p.dead = true;
    p.respawn = 1.5;
    p.level = Math.max(1, p.level - 1);
    p.weapon = null;
    p.vx = 0;
    p.vy = 0;
    this.mult = Math.max(1, Math.ceil(this.mult / 2));
    this.heat = 0;
    this.emit("die", p.x, p.y);
    this.pushBack(300, 60);
    this.bullets.length = 0;
  };

  /* Brings the ship back after a rewarded continue. */
  P.revive = function () {
    var p = this.player;
    this.continued = true;
    this.state = "play";
    p.lives = 2;
    p.bombs = Math.max(p.bombs, 2);
    p.dead = true;
    p.respawn = 0.4;
    this.bullets.length = 0;
    this.beams.length = 0;
  };

  P.updatePlayer = function (dt, input) {
    var p = this.player;
    if (p.dead) {
      p.respawn -= dt;
      if (p.respawn <= 0) {
        if (p.lives <= 0) {
          this.state = "over";
          this.emit("over", p.x, p.y);
          return;
        }
        p.dead = false;
        p.inv = 2.8;
        p.shield = SHIELD_MAX;
        p.shieldT = 0;
        p.bombs = Math.max(p.bombs, 2);
        this.pushBack(260, 40);
        this.emit("respawn", p.x, p.y);
      }
      return;
    }
    var m = Math.hypot(input.mx, input.my);
    var k = m > 1 ? 1 / m : 1;
    var ease = 1 - Math.exp(-13 * dt);
    p.vx += (input.mx * k * SHIP_SPEED - p.vx) * ease;
    p.vy += (input.my * k * SHIP_SPEED - p.vy) * ease;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.thrust = Math.min(1, m);
    var d = Math.hypot(p.x, p.y);
    if (d > R - 18) {
      var nx = p.x / d;
      var ny = p.y / d;
      p.x = nx * (R - 18);
      p.y = ny * (R - 18);
      var push = p.vx * nx + p.vy * ny;
      if (push > 0) {
        p.vx -= push * nx;
        p.vy -= push * ny;
      }
    }
    if (input.ax || input.ay) p.a = Math.atan2(input.ay, input.ax);
    if (p.inv > 0) p.inv -= dt;
    if (p.shield < SHIELD_MAX) {
      p.shieldT += dt;
      if (p.shieldT >= SHIELD_DELAY) {
        p.shieldT = 0;
        p.shield += 1;
        this.emit("charged", p.x, p.y);
      }
    }
    if (p.weapon) {
      p.weaponT -= dt;
      if (p.weaponT <= 0) {
        p.weapon = null;
        this.emit("weaponEnd", p.x, p.y);
      }
    }
    if (p.cool > 0) p.cool -= dt;
    if (input.fire && p.cool <= 0) PH.shoot(this);
    if (input.bomb && p.bombs > 0 && !this.bombWave) this.detonate();
  };

  P.detonate = function () {
    var p = this.player;
    p.bombs -= 1;
    p.inv = Math.max(p.inv, 1.4);
    this.bombWave = { x: p.x, y: p.y, r: 20, done: {} };
    this.beams = this.beams.filter(function (b) { return b.owner.def.boss; });
    this.emit("bomb", p.x, p.y);
  };

  P.updateBomb = function (dt) {
    var w = this.bombWave;
    if (!w) return;
    w.r += 1700 * dt;
    var i;
    var rr = w.r * w.r;
    for (i = this.bullets.length - 1; i >= 0; i -= 1) {
      var b = this.bullets[i];
      if ((b.x - w.x) * (b.x - w.x) + (b.y - w.y) * (b.y - w.y) < rr) {
        this.bullets[i] = this.bullets[this.bullets.length - 1];
        this.bullets.pop();
      }
    }
    for (i = 0; i < this.enemies.length; i += 1) {
      var e = this.enemies[i];
      if (e.dead || w.done[e.id] || e.warp > 0) continue;
      if ((e.x - w.x) * (e.x - w.x) + (e.y - w.y) * (e.y - w.y) < rr) {
        w.done[e.id] = true;
        this.damage(e, e.def.boss ? e.max * 0.05 : e.type === "cell" ? e.max * 0.35 : e.type === "brood" ? 400 : 260, "bomb");
      }
    }
    if (w.r > 1300) this.bombWave = null;
  };

  /* ---------- damage and rewards ---------- */

  P.damage = function (e, amount, source) {
    if (e.dead || e.warp > 0 || this.state !== "play") return;
    if (e.type === "crown" && e.armored) amount *= 0.12;
    e.hp -= amount;
    e.flash = 0.08;
    if (e.def.boss) {
      this.chainT = Math.max(this.chainT, 2);
      this.bossHeat = (this.bossHeat || 0) + amount;
      if (this.bossHeat > 260) {
        this.bossHeat -= 260;
        this.gainHeat(1);
      }
      /* Long fights drop supplies at two thirds and one third health. */
      var mark = Math.ceil((e.hp / e.max) * 3);
      if (e.hp > 0 && mark < (e.mark || 3)) {
        e.mark = mark;
        this.dropPickup(e.x, e.y, mark === 2 || this.player.weapon ? "cell" : this.nextDrop());
      }
    }
    if (e.hp <= 0) this.kill(e, source);
  };

  P.gainHeat = function (n) {
    this.heat += n;
    while (this.heat >= this.heatNeed() && this.mult < MULT_MAX) {
      this.heat -= this.heatNeed();
      this.mult += 1;
      if (this.mult > this.bestMult) this.bestMult = this.mult;
      this.emit("mult", this.player.x, this.player.y, { m: this.mult });
    }
    if (this.mult === MULT_MAX) this.heat = Math.min(this.heat, this.heatNeed());
  };

  P.kill = function (e, source) {
    if (e.dead) return;
    e.dead = true;
    this.kills += 1;
    this.chainT = CHAIN_TIME;
    if (source !== "bomb") this.gainHeat(e.def.heat);
    var gain = this.addScore(e.def.score);
    this.emit("kill", e.x, e.y, { type: e.type, r: e.r, col: e.def.col, gain: gain, big: e.big, segs: e.segs, a: e.a });
    PH.onDeath(this, e, source);
    if (e.def.boss) {
      this.bossDown(e);
      return;
    }
    if (this.demo) return;
    this.lift += e.def.lift;
    var need = 46 + Math.min(this.waveNo, 24) * 5;
    if (this.lift >= need && this.pickups.length < 4) {
      this.lift = 0;
      this.dropPickup(e.x, e.y, this.nextDrop());
    }
  };

  P.bossDown = function (e) {
    var i;
    this.beams.length = 0;
    this.bosses = this.bosses.filter(function (b) { return b !== e; });
    if (this.bosses.length > 0) return;
    this.bullets.length = 0;
    this.pending.length = 0;
    this.groupIndex = this.wave.groups.length;
    for (i = 0; i < this.enemies.length; i += 1) {
      var other = this.enemies[i];
      other.warp = 0;
      if (!other.dead) this.kill(other, "bomb");
    }
    this.dropPickup(e.x - 34, e.y, "core");
    this.dropPickup(e.x + 34, e.y, "bomb");
    this.emit("bossDown", e.x, e.y, { col: e.def.col });
  };

  /* A shuffled bag keeps drops varied without droughts. */
  P.nextDrop = function () {
    var p = this.player;
    if (p.level < Math.min(5, 1 + Math.floor((this.waveNo + 1) / 4)) && this.rand() < 0.5) return "core";
    if (this.bag.length === 0) {
      this.bag = PH.SPECIALS.concat(["bomb", "cell"]);
      for (var i = this.bag.length - 1; i > 0; i -= 1) {
        var j = Math.floor(this.rand() * (i + 1));
        var hold = this.bag[i];
        this.bag[i] = this.bag[j];
        this.bag[j] = hold;
      }
    }
    return this.bag.pop();
  };

  P.dropPickup = function (x, y, type) {
    var pt = this.clampPoint({ x: x, y: y }, 60);
    this.pickups.push({ x: pt.x, y: pt.y, type: type, t: 0, life: 13, seed: this.rand() * 6 });
    this.emit("drop", pt.x, pt.y, { type: type });
  };

  P.updatePickups = function (dt) {
    var p = this.player;
    for (var i = this.pickups.length - 1; i >= 0; i -= 1) {
      var q = this.pickups[i];
      q.t += dt;
      if (!this.inBreak) q.life -= dt;
      var d = Math.hypot(p.x - q.x, p.y - q.y);
      if (!p.dead && d < 140) {
        var pull = (1 - d / 140) * 520 + 90;
        q.x += ((p.x - q.x) / (d || 1)) * pull * dt;
        q.y += ((p.y - q.y) / (d || 1)) * pull * dt;
      }
      if (!p.dead && d < 30) {
        this.collect(q);
        this.pickups.splice(i, 1);
      } else if (q.life <= 0) {
        this.pickups.splice(i, 1);
      }
    }
  };

  P.collect = function (q) {
    var p = this.player;
    var label = "";
    if (PH.WEAPON[q.type]) {
      p.weaponT = Math.min(24, (p.weapon === q.type ? p.weaponT : 0) + PH.WEAPON[q.type].time);
      p.weapon = q.type;
      p.cool = 0;
      label = PH.WEAPON[q.type].name;
    } else if (q.type === "core") {
      if (p.level < 5) {
        p.level += 1;
        label = "Power " + p.level;
      } else {
        this.addScore(500);
        label = "Bonus";
      }
    } else if (q.type === "bomb") {
      if (p.bombs < BOMB_MAX) {
        p.bombs += 1;
        label = "+1 bomb";
      } else {
        this.addScore(500);
        label = "Bonus";
      }
    } else {
      p.shield = SHIELD_MAX;
      p.inv = Math.max(p.inv, 2);
      label = "Shield full";
    }
    this.addScore(50);
    this.emit("pickup", q.x, q.y, { type: q.type, label: label });
  };

  /* ---------- broad phase ---------- */

  P.addBox = function (e, x, y, r, part) {
    if (r > 60) {
      this.bigs.push({ e: e, x: x, y: y, r: r, part: part });
      return;
    }
    var n = this.boxCount;
    if (n >= 4095) return;
    this.boxCount = n + 1;
    this.boxE[n] = e;
    this.boxX[n] = x;
    this.boxY[n] = y;
    this.boxR[n] = r;
    this.boxP[n] = part;
    var cx = PH.clamp(Math.floor((x + HALF) / CELL), 0, SIDE - 1);
    var cy = PH.clamp(Math.floor((y + HALF) / CELL), 0, SIDE - 1);
    var c = cy * SIDE + cx;
    this.next[n] = this.head[c];
    this.head[c] = n;
  };

  P.buildGrid = function () {
    this.head.fill(-1);
    this.boxCount = 0;
    this.bigs.length = 0;
    for (var i = 0; i < this.enemies.length; i += 1) {
      var e = this.enemies[i];
      if (e.dead || e.warp > 0 || e.alpha < 0.3) continue;
      this.addBox(e, e.x, e.y, e.r, 0);
      if (e.segs) {
        var shown = PH.wormSegments(e);
        for (var j = 0; j < shown; j += 1) this.addBox(e, e.segs[j].x, e.segs[j].y, 13, j + 1);
      }
    }
  };

  /* Calls fn(enemy, x, y, r) for each hitbox overlapping the circle. Stops when fn returns true. */
  P.query = function (x, y, r, fn) {
    var i;
    for (i = 0; i < this.bigs.length; i += 1) {
      var b = this.bigs[i];
      var reach = b.r + r;
      if (!b.e.dead && (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) < reach * reach) {
        if (fn(b.e, b.x, b.y, b.r)) return;
      }
    }
    var span = r + 60;
    var x0 = PH.clamp(Math.floor((x - span + HALF) / CELL), 0, SIDE - 1);
    var x1 = PH.clamp(Math.floor((x + span + HALF) / CELL), 0, SIDE - 1);
    var y0 = PH.clamp(Math.floor((y - span + HALF) / CELL), 0, SIDE - 1);
    var y1 = PH.clamp(Math.floor((y + span + HALF) / CELL), 0, SIDE - 1);
    for (var cy = y0; cy <= y1; cy += 1) {
      for (var cx = x0; cx <= x1; cx += 1) {
        for (i = this.head[cy * SIDE + cx]; i >= 0; i = this.next[i]) {
          var e = this.boxE[i];
          if (e.dead) continue;
          var dx = this.boxX[i] - x;
          var dy = this.boxY[i] - y;
          var rr = this.boxR[i] + r;
          if (dx * dx + dy * dy < rr * rr) {
            if (fn(e, this.boxX[i], this.boxY[i], this.boxR[i])) return;
          }
        }
      }
    }
  };

  /* Keeps the swarm from stacking into one point. */
  P.separate = function (dt) {
    var push = Math.min(1, dt * 9);
    for (var cy = 0; cy < SIDE; cy += 1) {
      for (var cx = 0; cx < SIDE; cx += 1) {
        for (var i = this.head[cy * SIDE + cx]; i >= 0; i = this.next[i]) {
          if (this.boxP[i] !== 0) continue;
          var a = this.boxE[i];
          this.separateFrom(a, i, this.next[i], push);
          if (cx + 1 < SIDE) this.separateFrom(a, i, this.head[cy * SIDE + cx + 1], push);
          if (cy + 1 < SIDE) {
            this.separateFrom(a, i, this.head[(cy + 1) * SIDE + cx], push);
            if (cx + 1 < SIDE) this.separateFrom(a, i, this.head[(cy + 1) * SIDE + cx + 1], push);
            if (cx > 0) this.separateFrom(a, i, this.head[(cy + 1) * SIDE + cx - 1], push);
          }
        }
      }
    }
  };

  P.separateFrom = function (a, i, j, push) {
    for (; j >= 0; j = this.next[j]) {
      if (this.boxP[j] !== 0) continue;
      var b = this.boxE[j];
      var dx = this.boxX[j] - this.boxX[i];
      var dy = this.boxY[j] - this.boxY[i];
      var want = this.boxR[i] + this.boxR[j];
      var dd = dx * dx + dy * dy;
      if (dd >= want * want || dd < 0.0001) continue;
      var d = Math.sqrt(dd);
      var f = ((want - d) / d) * push;
      var total = a.r + b.r;
      var shareA = a.def.boss || a.type === "cell" ? 0 : b.r / total;
      var shareB = b.def.boss || b.type === "cell" ? 0 : a.r / total;
      a.x -= dx * f * shareA;
      a.y -= dy * f * shareA;
      b.x += dx * f * shareB;
      b.y += dy * f * shareB;
    }
  };

  /* ---------- the step ---------- */

  P.updateEnemies = function (dt) {
    var i;
    var e;
    var count = this.enemies.length;
    this.towX = 0;
    this.towY = 0;
    for (i = 0; i < count; i += 1) {
      e = this.enemies[i];
      if (e.dead) continue;
      if (e.flash > 0) e.flash -= dt;
      if (e.warp > 0) {
        e.warp -= dt;
        continue;
      }
      e.t += dt;
      PH.think(this, e, dt);
      var d = Math.hypot(e.x, e.y);
      var limit = R - e.r;
      if (d > limit) {
        e.x *= limit / d;
        e.y *= limit / d;
      }
    }
    this.tow(dt);
  };

  /* Siphons add up, but never beat the ship's own engine. */
  P.tow = function (dt) {
    var force = Math.hypot(this.towX, this.towY);
    if (force < 1 || this.player.dead) return;
    var k = Math.min(1, TOW_MAX / force) * dt;
    this.player.x += this.towX * k;
    this.player.y += this.towY * k;
    this.clampPoint(this.player, 18);
  };

  P.touch = function () {
    var p = this.player;
    if (p.dead || p.inv > 0) return;
    var self = this;
    this.query(p.x, p.y, SHIP_HIT + 1, function (e, x, y, r) {
      if (e.alpha < 0.9) return false;
      if (Math.hypot(x - p.x, y - p.y) > r * 0.85 + SHIP_HIT) return false;
      self.hurt();
      return true;
    });
  };

  P.sweep = function () {
    var out = 0;
    for (var i = 0; i < this.enemies.length; i += 1) {
      var e = this.enemies[i];
      if (!e.dead) this.enemies[out++] = e;
    }
    this.enemies.length = out;
  };

  P.updateChain = function (dt) {
    if (this.inBreak) return;
    if (this.chainT > 0) {
      this.chainT -= dt;
      return;
    }
    if (this.mult > 1) {
      this.mult -= 1;
      this.chainT = 1;
      this.emit("multDown", this.player.x, this.player.y);
    }
    this.heat = 0;
  };

  P.step = function (dt, input) {
    if (this.state !== "play") return;
    this.time += dt;
    this.updatePlayer(dt, input);
    if (this.state !== "play") return;
    this.updateWaves(dt);
    if (this.state !== "play") return;
    this.updateEnemies(dt);
    this.buildGrid();
    this.separate(dt);
    PH.updateShots(this, dt);
    this.updateBomb(dt);
    this.updateBeams(dt);
    this.updateBullets(dt);
    this.touch();
    this.updatePickups(dt);
    this.updateChain(dt);
    this.sweep();
  };

  /* Splits a long frame so behaviour is the same at any refresh rate. */
  P.advance = function (dt, input) {
    var steps = Math.max(1, Math.ceil(dt / (1 / 60 + 0.0008)));
    for (var i = 0; i < steps; i += 1) {
      this.step(dt / steps, input);
      input.bomb = false;
    }
  };

  PH.World = World;
})();
