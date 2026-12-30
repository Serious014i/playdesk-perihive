/* Behaviour for the regular swarm. Each function moves one enemy by dt. */
(function () {
  "use strict";
  var PH = window.PH;
  var TAU = PH.TAU;

  PH.THINK = {};

  function drive(e, angle, speed, grip, dt) {
    var k = 1 - Math.exp(-grip * dt);
    e.vx += (Math.cos(angle) * speed - e.vx) * k;
    e.vy += (Math.sin(angle) * speed - e.vy) * k;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
  }
  PH.drive = drive;

  function aim(w, e) {
    return Math.atan2(w.player.y - e.y, w.player.x - e.x);
  }
  PH.aimAt = aim;

  function gap(w, e) {
    return Math.hypot(w.player.x - e.x, w.player.y - e.y);
  }
  PH.gapTo = gap;

  PH.THINK.mite = function (w, e, dt) {
    var pace = Math.min(188, 118 + w.waveNo * 3.4) * e.speed;
    var heading = aim(w, e) + Math.sin(e.t * 3.2 + e.seed) * 0.6;
    if (w.player.dead) heading += Math.PI * 0.6;
    drive(e, heading, pace, 4, dt);
    e.a = PH.turnTo(e.a, Math.atan2(e.vy, e.vx), 9 * dt);
  };

  PH.THINK.darter = function (w, e, dt) {
    e.st -= dt;
    if (e.s === 0) {
      e.cd -= dt;
      var d = gap(w, e);
      var turn = d > 300 ? 0.35 : 1.5;
      drive(e, aim(w, e) + turn * (e.seed % 2 < 1 ? 1 : -1), 190 * e.speed, 4, dt);
      e.a = PH.turnTo(e.a, aim(w, e), 6 * dt);
      if (e.cd <= 0 && d < 430 && !w.player.dead) {
        e.s = 1;
        e.st = 0.6;
        w.emit("tell", e.x, e.y);
      }
    } else if (e.s === 1) {
      drive(e, 0, 0, 7, dt);
      if (e.st > 0.22) e.a = PH.turnTo(e.a, aim(w, e), 8 * dt);
      if (e.st <= 0) {
        e.s = 2;
        e.st = 0.48;
        e.vx = Math.cos(e.a) * 780;
        e.vy = Math.sin(e.a) * 780;
        w.emit("dash", e.x, e.y);
      }
    } else {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.st <= 0) {
        e.s = 0;
        e.cd = 1.3 + w.rand() * 1.3;
        e.vx *= 0.25;
        e.vy *= 0.25;
      }
    }
  };

  PH.THINK.puffer = function (w, e, dt) {
    drive(e, aim(w, e) + Math.sin(e.t * 0.7 + e.seed) * 0.9, 62 * e.speed, 2, dt);
    e.a += dt * 0.5;
  };

  PH.THINK.weaver = function (w, e, dt) {
    var d = gap(w, e);
    var side = e.seed % 2 < 1 ? 1 : -1;
    var heading = aim(w, e) + side * (d > 360 ? 0.5 : d < 240 ? 2.4 : 1.55);
    drive(e, heading, 150 * e.speed, 3, dt);
    e.a = PH.turnTo(e.a, aim(w, e), 5 * dt);
    e.cd -= dt;
    if (e.cd <= 0 && d < 620 && !w.player.dead) {
      e.cd = 2.3 + w.rand() * 0.8;
      if (w.waveNo >= 10) w.fireFan(e.x, e.y, e.a, 3, 0.5, 165, 0);
      else w.fire(e.x, e.y, e.a, 165, 0);
      w.emit("enemyShot", e.x, e.y);
    }
  };

  PH.THINK.carapace = function (w, e, dt) {
    e.st -= dt;
    if (e.s === 0) {
      e.a = PH.turnTo(e.a, aim(w, e), 1.05 * dt);
      drive(e, e.a, 88 * e.speed, 3, dt);
      e.cd -= dt;
      if (e.cd <= 0 && gap(w, e) < 340 && Math.abs(PH.angDiff(e.a, aim(w, e))) < 0.3) {
        e.s = 1;
        e.st = 0.55;
        w.emit("tell", e.x, e.y);
      }
    } else if (e.s === 1) {
      drive(e, e.a + Math.PI, 40, 5, dt);
      if (e.st <= 0) {
        e.s = 2;
        e.st = 0.75;
      }
    } else {
      drive(e, e.a, 400, 6, dt);
      if (e.st <= 0) {
        e.s = 0;
        e.cd = 2.6 + w.rand();
      }
    }
  };

  var SEG_GAP = 21;

  PH.wormSegments = function (e) {
    return Math.max(1, Math.ceil((e.hp / e.max) * e.segs.length));
  };

  PH.THINK.worm = function (w, e, dt) {
    var swing = Math.sin(e.t * 2.1 + e.seed) * 0.95;
    e.a = PH.turnTo(e.a, aim(w, e) + swing, 2.5 * dt);
    drive(e, e.a, 205 * e.speed, 8, dt);
    var px = e.x;
    var py = e.y;
    for (var i = 0; i < e.segs.length; i += 1) {
      var s = e.segs[i];
      var dx = px - s.x;
      var dy = py - s.y;
      var d = Math.hypot(dx, dy);
      if (d > SEG_GAP) {
        s.x += (dx / d) * (d - SEG_GAP);
        s.y += (dy / d) * (d - SEG_GAP);
      }
      s.a = Math.atan2(dy, dx);
      px = s.x;
      py = s.y;
    }
  };

  PH.THINK.siphon = function (w, e, dt) {
    var d = gap(w, e);
    var p = w.player;
    var heading = aim(w, e) + (d < 260 ? Math.PI : d < 380 ? 1.5 : 0);
    drive(e, heading, 105 * e.speed, 2, dt);
    e.a = PH.turnTo(e.a, aim(w, e), 4 * dt);
    e.s = 0;
    if (d < 430 && !p.dead) {
      e.s = 1;
      w.towX += ((e.x - p.x) / (d || 1)) * 95;
      w.towY += ((e.y - p.y) / (d || 1)) * 95;
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = 2.8;
        w.fireFan(e.x, e.y, e.a, 2, 0.6, 125, 0);
        w.emit("enemyShot", e.x, e.y);
      }
    }
  };

  PH.THINK.brood = function (w, e, dt) {
    drive(e, Math.atan2(-e.y, -e.x) + 1.2, Math.min(34, Math.hypot(e.x, e.y) * 0.2), 1, dt);
    e.a += dt * 0.25;
    e.cd -= dt;
    if (e.cd <= 0) {
      e.cd = 2.7;
      if (w.enemies.length < 260) {
        for (var i = 0; i < 4; i += 1) {
          var a = e.a + (i / 4) * TAU;
          var m = w.addEnemy("mite", e.x + Math.cos(a) * 34, e.y + Math.sin(a) * 34, 0.35);
          m.vx = Math.cos(a) * 260;
          m.vy = Math.sin(a) * 260;
          m.hatched = true;
        }
      }
    }
  };

  PH.THINK.mirage = function (w, e, dt) {
    e.st -= dt;
    if (e.s === 0) {
      e.alpha = Math.min(1, e.alpha + dt * 4);
      drive(e, aim(w, e) + 1.4, 60, 3, dt);
      e.a = PH.turnTo(e.a, aim(w, e), 6 * dt);
      e.cd -= dt;
      if (e.cd <= 0) {
        e.s = 1;
        e.st = 0.35;
        w.emit("blink", e.x, e.y);
      }
    } else if (e.s === 1) {
      e.alpha = Math.max(0.1, e.alpha - dt * 5);
      if (e.st <= 0) {
        var p = w.player;
        var a = Math.atan2(e.y - p.y, e.x - p.x) + (w.rand() < 0.5 ? 1 : -1) * (0.9 + w.rand() * 0.8);
        var pt = w.clampPoint({ x: p.x + Math.cos(a) * 300, y: p.y + Math.sin(a) * 300 }, 40);
        if (Math.hypot(pt.x - p.x, pt.y - p.y) < 220) {
          pt = w.clampPoint({ x: p.x - Math.cos(a) * 300, y: p.y - Math.sin(a) * 300 }, 40);
        }
        e.x = pt.x;
        e.y = pt.y;
        e.a = aim(w, e);
        e.vx = 0;
        e.vy = 0;
        e.s = 2;
        e.st = 0.75;
        w.emit("blink", e.x, e.y);
      }
    } else {
      e.alpha = Math.min(1, e.alpha + dt * 3);
      if (e.st <= 0) {
        if (!w.player.dead) {
          w.fireFan(e.x, e.y, aim(w, e), 5, 0.95, 175, 0);
          w.emit("enemyShot", e.x, e.y);
        }
        e.s = 0;
        e.cd = 2.2 + w.rand() * 1.2;
      }
    }
  };

  PH.THINK.lancer = function (w, e, dt) {
    var d = gap(w, e);
    e.st -= dt;
    if (e.s === 0) {
      drive(e, aim(w, e) + (d < 380 ? 2.6 : d > 560 ? 0.2 : 1.55), 125 * e.speed, 3, dt);
      e.a = PH.turnTo(e.a, aim(w, e), 5 * dt);
      e.cd -= dt;
      if (e.cd <= 0 && d < 720 && !w.player.dead) {
        e.s = 1;
        e.st = 1.15;
        e.beam = w.addBeam(e, e.a, 15, 1.15, 0.35, 0);
      }
    } else if (e.s === 1) {
      drive(e, 0, 0, 5, dt);
      if (e.st > 0.38) e.a = PH.turnTo(e.a, aim(w, e), 2.6 * dt);
      e.beam.a = e.a;
      if (e.st <= 0) {
        e.s = 2;
        e.st = 0.5;
      }
    } else {
      drive(e, e.a + Math.PI, 60, 5, dt);
      if (e.st <= 0) {
        e.s = 0;
        e.cd = 2.6 + w.rand() * 1.4;
      }
    }
  };

  PH.think = function (w, e, dt) {
    PH.THINK[e.type](w, e, dt);
  };

  /* A Shellback's front plate stops ordinary shots. */
  PH.deflects = function (e, s) {
    if (e.type !== "carapace") return false;
    var from = Math.atan2(-s.vy, -s.vx);
    return Math.abs(PH.angDiff(e.a, from)) < 0.95;
  };

  PH.onDeath = function (w, e, source) {
    if (e.type === "puffer") {
      w.emit("burst", e.x, e.y, { col: e.def.col });
      for (var i = 0; i < w.enemies.length; i += 1) {
        var o = w.enemies[i];
        if (o === e || o.dead) continue;
        if (Math.hypot(o.x - e.x, o.y - e.y) < 135 + o.r) w.damage(o, 60, "shot");
      }
      if (source !== "bomb") w.fireRing(e.x, e.y, 6, 105, e.a, 0);
    } else if (e.type === "crown") {
      for (var j = 0; j < w.enemies.length; j += 1) {
        if (w.enemies[j].type === "cell") w.kill(w.enemies[j], "bomb");
      }
    }
  };
})();
