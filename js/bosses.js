/* The boss creatures. Every pattern leaves a gap wider than the ship. */
(function () {
  "use strict";
  var PH = window.PH;
  var TAU = PH.TAU;
  var T = PH.THINK;

  function hpPart(e) {
    return e.hp / e.max;
  }

  /* Moves on to the next attack in the list. */
  function next(e, list, rest) {
    e.idx = ((e.idx === undefined ? -1 : e.idx) + 1) % list.length;
    e.s = list[e.idx];
    e.st = 0;
    e.n = 0;
    e.cd = rest;
  }

  function every(e, dt, gap) {
    e.tick = (e.tick || 0) + dt;
    if (e.tick >= gap) {
      e.tick -= gap;
      return true;
    }
    return false;
  }

  /* ---------- wave 5: the Matron ---------- */

  T.matron = function (w, e, dt) {
    var p = w.player;
    var angry = hpPart(e) < 0.5;
    var list = angry ? ["spiral", "charge", "charge", "fans", "hatch"] : ["rings", "fans", "charge", "hatch"];
    if (e.s === 0) {
      e.idx = -1;
      next(e, list, 0.8);
    }
    if (e.cd > 0) {
      e.cd -= dt;
      hover(w, e, 340, 120, dt);
      e.tick = 0;
      return;
    }
    e.st += dt;
    if (e.s === "rings") {
      hover(w, e, 360, 60, dt);
      if (every(e, dt, 0.85)) {
        w.fireRing(e.x, e.y, 14, 130, e.n * 0.2, 0);
        w.emit("bossShot", e.x, e.y);
        e.n += 1;
        if (e.n >= 4) next(e, list, 1.1);
      }
    } else if (e.s === "fans") {
      hover(w, e, 320, 110, dt);
      if (every(e, dt, 0.5)) {
        w.fireFan(e.x, e.y, PH.aimAt(w, e), e.n % 2 ? 4 : 5, 0.9, 175, 0);
        w.emit("bossShot", e.x, e.y);
        e.n += 1;
        if (e.n >= 5) next(e, list, 1);
      }
    } else if (e.s === "charge") {
      if (e.n === 0) {
        e.n = 1;
        w.emit("tell", e.x, e.y);
      }
      if (e.st < 0.85) {
        PH.drive(e, 0, 0, 6, dt);
        if (e.st < 0.6) e.a = PH.turnTo(e.a, PH.aimAt(w, e), 5 * dt);
        e.charging = 1;
      } else if (e.st < 1.5) {
        if (e.n === 1) {
          e.n = 2;
          w.emit("dash", e.x, e.y);
        }
        PH.drive(e, e.a, 640, 12, dt);
        e.charging = 2;
      } else {
        e.charging = 0;
        w.fireRing(e.x, e.y, 10, 120, e.a, 0);
        next(e, list, 0.9);
      }
    } else if (e.s === "hatch") {
      hover(w, e, 400, 70, dt);
      if (every(e, dt, 0.22)) {
        if (w.enemies.length < 40) {
          var a = e.n * 0.9;
          var m = w.addEnemy("mite", e.x + Math.cos(a) * 70, e.y + Math.sin(a) * 70, 0.35);
          m.vx = Math.cos(a) * 280;
          m.vy = Math.sin(a) * 280;
        }
        e.n += 1;
        if (e.n >= 10) next(e, list, 1.2);
      }
    } else {
      hover(w, e, 300, 50, dt);
      if (every(e, dt, 0.13)) {
        w.fire(e.x, e.y, e.n * 0.37, 150, 0);
        w.fire(e.x, e.y, e.n * 0.37 + Math.PI, 150, 0);
        if (e.n % 4 === 0) w.emit("bossShot", e.x, e.y);
        e.n += 1;
        if (e.n >= 34) next(e, list, 1.1);
      }
    }
    if (p.dead) e.charging = 0;
  };

  function hover(w, e, want, speed, dt) {
    var d = PH.gapTo(w, e);
    var heading = PH.aimAt(w, e) + (d > want + 40 ? 0.3 : d < want - 40 ? 2.7 : 1.5);
    PH.drive(e, heading, speed, 2.5, dt);
    e.a = PH.turnTo(e.a, PH.aimAt(w, e), 3 * dt);
  }

  /* ---------- wave 10: the Loom ---------- */

  T.loom = function (w, e, dt) {
    var angry = hpPart(e) < 0.5;
    var list = angry ? ["beams", "weave", "mines", "fans"] : ["beams", "mines", "weave"];
    PH.drive(e, Math.atan2(-e.y, -e.x), Math.min(70, Math.hypot(e.x, e.y)), 1.5, dt);
    e.a += dt * 0.22;
    if (e.s === 0) {
      e.idx = -1;
      next(e, list, 0.8);
    }
    if (e.cd > 0) {
      e.cd -= dt;
      e.tick = 0;
      return;
    }
    e.st += dt;
    var aim = PH.aimAt(w, e);
    var k;
    if (e.s === "beams") {
      if (e.n === 0) {
        e.n = 1;
        var arms = angry ? 4 : 3;
        e.dir = e.dir === 1 ? -1 : 1;
        for (k = 0; k < arms; k += 1) {
          w.addBeam(e, aim + (TAU / arms) * (k + 0.5), 20, 1.4, 5.5, 0.27 * e.dir);
        }
      }
      if (e.st > 2 && every(e, dt, 0.9)) {
        w.fireFan(e.x, e.y, aim, 3, 0.5, 130, 0);
        w.emit("bossShot", e.x, e.y);
      }
      if (e.st > 7.1) next(e, list, 0.8);
    } else if (e.s === "mines") {
      if (every(e, dt, 0.45)) {
        w.fireFan(e.x, e.y, aim + Math.sin(e.n * 2.1) * 0.7, 3, 1.3, 330 + (e.n % 3) * 80, 2);
        w.emit("bossShot", e.x, e.y);
        e.n += 1;
        if (e.n >= 6) next(e, list, 1.6);
      }
    } else if (e.s === "weave") {
      if (every(e, dt, 0.16)) {
        for (k = 0; k < 4; k += 1) {
          w.fire(e.x, e.y, (k / 4) * TAU + Math.sin(e.n * 0.16) * 1.3, 145, 0);
        }
        if (e.n % 4 === 0) w.emit("bossShot", e.x, e.y);
        e.n += 1;
        if (e.n >= 36) next(e, list, 1.2);
      }
    } else if (every(e, dt, 0.42)) {
      w.fireFan(e.x, e.y, aim, 7, 1.25, 180, 0);
      w.emit("bossShot", e.x, e.y);
      e.n += 1;
      if (e.n >= 7) next(e, list, 1);
    }
  };

  /* ---------- wave 15: Dusk and Dawn, a mirrored pair ---------- */

  function moth(sign) {
    return function (w, e, dt) {
      var alone = w.bosses.length < 2;
      var list = alone ? ["dash", "dash", "dash", "petals", "fans"] : sign > 0 ? ["fans", "dash", "petals"] : ["dash", "petals", "fans"];
      if (e.s === 0) {
        e.idx = -1;
        next(e, list, sign > 0 ? 0.6 : 1.3);
      }
      if (e.cd > 0) {
        e.cd -= dt;
        orbit(w, e, sign, 330, 230, dt);
        e.tick = 0;
        return;
      }
      e.st += dt;
      if (e.s === "fans") {
        orbit(w, e, sign, 350, 170, dt);
        if (every(e, dt, 0.55)) {
          w.fireFan(e.x, e.y, PH.aimAt(w, e), e.n % 2 ? 3 : 4, 0.75, 185, 0);
          w.emit("bossShot", e.x, e.y);
          e.n += 1;
          if (e.n >= 5) next(e, list, 1);
        }
      } else if (e.s === "petals") {
        orbit(w, e, sign, 380, 110, dt);
        if (every(e, dt, 0.7)) {
          w.fireRing(e.x, e.y, 9, 115, e.n * 0.35, 0);
          w.fireRing(e.x, e.y, 9, 150, e.n * 0.35 + 0.18, 0);
          w.emit("bossShot", e.x, e.y);
          e.n += 1;
          if (e.n >= 4) next(e, list, 1);
        }
      } else if (e.st < 0.9) {
        if (e.n === 0) {
          e.n = 1;
          w.emit("tell", e.x, e.y);
        }
        PH.drive(e, 0, 0, 7, dt);
        if (e.st < 0.6) e.a = PH.turnTo(e.a, PH.aimAt(w, e), 7 * dt);
        e.charging = 1;
      } else if (e.st < 1.55) {
        if (e.n === 1) {
          e.n = 2;
          w.emit("dash", e.x, e.y);
        }
        e.charging = 2;
        PH.drive(e, e.a, 690, 12, dt);
        if (every(e, dt, 0.13)) {
          w.fire(e.x, e.y, e.a + Math.PI / 2, 85, 0);
          w.fire(e.x, e.y, e.a - Math.PI / 2, 85, 0);
        }
      } else {
        e.charging = 0;
        next(e, list, alone ? 0.8 : 1.2);
      }
    };
  }

  function orbit(w, e, sign, want, speed, dt) {
    var d = PH.gapTo(w, e);
    var heading = PH.aimAt(w, e) + sign * (d > want + 40 ? 0.7 : d < want - 40 ? 2.4 : 1.5);
    PH.drive(e, heading, speed, 3, dt);
    e.a = PH.turnTo(e.a, PH.aimAt(w, e), 5 * dt);
  }

  T.duskwing = moth(1);
  T.dawnwing = moth(-1);

  /* ---------- wave 20: the Perihive ---------- */

  function growCells(w, e, count) {
    for (var i = 0; i < count; i += 1) {
      var c = w.addEnemy("cell", e.x, e.y, 0.7);
      c.owner = e;
      c.slot = (i / count) * TAU;
      c.cd = 1.2 + i * 0.45;
    }
  }

  T.cell = function (w, e, dt) {
    var o = e.owner;
    if (!o || o.dead) {
      w.kill(e, "bomb");
      return;
    }
    e.slot += dt * 0.42;
    var reach = Math.min(148, 60 + e.t * 160);
    e.x = o.x + Math.cos(e.slot) * reach;
    e.y = o.y + Math.sin(e.slot) * reach;
    e.a = e.slot;
    e.cd -= dt;
    if (e.cd <= 0 && !w.player.dead) {
      e.cd = 2.7;
      w.fireFan(e.x, e.y, PH.aimAt(w, e), 2, 0.22, 165, 0);
      w.emit("enemyShot", e.x, e.y);
    }
  };

  T.crown = function (w, e, dt) {
    var part = hpPart(e);
    var i;
    PH.drive(e, Math.atan2(-e.y, -e.x), Math.min(60, Math.hypot(e.x, e.y)), 1.5, dt);
    e.a += dt * 0.15;
    if (!e.stage) {
      e.stage = 1;
      growCells(w, e, 6);
    }
    var cells = 0;
    for (i = 0; i < w.enemies.length; i += 1) {
      if (w.enemies[i].type === "cell" && !w.enemies[i].dead) cells += 1;
    }
    e.armored = cells > 0;
    if (e.stage === 1 && part < 0.55 && cells === 0) {
      e.stage = 2;
      growCells(w, e, 4);
      e.idx = -1;
      e.s = 0;
      w.beams.length = 0;
      w.emit("bossShift", e.x, e.y);
    }
    var list;
    if (cells > 0) list = e.stage === 1 ? ["rings", "hatch", "wait"] : ["beams", "hatch", "wait"];
    else if (part < 0.25) list = ["flower", "beams", "spiral"];
    else list = ["spiral", "fans", "beams", "rings"];
    if (e.s === 0 || e.cells !== cells > 0) {
      e.cells = cells > 0;
      e.idx = -1;
      next(e, list, 1.2);
    }
    if (e.cd > 0) {
      e.cd -= dt;
      e.tick = 0;
      return;
    }
    e.st += dt;
    var aim = PH.aimAt(w, e);
    if (e.s === "rings") {
      if (every(e, dt, 1)) {
        w.fireRing(e.x, e.y, 18, 125, e.n * 0.17, e.n % 2 ? 1 : 0);
        w.emit("bossShot", e.x, e.y);
        e.n += 1;
        if (e.n >= 5) next(e, list, 1);
      }
    } else if (e.s === "hatch") {
      if (every(e, dt, 0.18)) {
        if (w.enemies.length < 60) {
          var a = e.n * 0.7;
          var m = w.addEnemy("mite", e.x + Math.cos(a) * 95, e.y + Math.sin(a) * 95, 0.35);
          m.vx = Math.cos(a) * 320;
          m.vy = Math.sin(a) * 320;
        }
        e.n += 1;
        if (e.n >= 14) next(e, list, 2);
      }
    } else if (e.s === "wait") {
      if (e.st > 2.2) next(e, list, 0.4);
    } else if (e.s === "spiral") {
      if (every(e, dt, 0.13)) {
        for (i = 0; i < 3; i += 1) w.fire(e.x, e.y, e.n * 0.21 + (i / 3) * TAU, 140, 0);
        if (e.n % 4 === 0) w.emit("bossShot", e.x, e.y);
        e.n += 1;
        if (e.n >= 44) next(e, list, 1.1);
      }
    } else if (e.s === "fans") {
      if (every(e, dt, 0.5)) {
        w.fireFan(e.x, e.y, aim, e.n % 2 ? 6 : 7, 1.3, 185, 0);
        w.emit("bossShot", e.x, e.y);
        e.n += 1;
        if (e.n >= 6) next(e, list, 1);
      }
    } else if (e.s === "beams") {
      if (e.n === 0) {
        e.n = 1;
        e.dir = e.dir === 1 ? -1 : 1;
        for (i = 0; i < 4; i += 1) w.addBeam(e, aim + (TAU / 4) * (i + 0.5), 22, 1.4, 5, 0.26 * e.dir);
      }
      if (e.st > 1.8 && every(e, dt, 0.8)) {
        w.fireRing(e.x, e.y, 10, 120, e.st, 0);
        w.emit("bossShot", e.x, e.y);
      }
      if (e.st > 6.6) next(e, list, 0.8);
    } else if (every(e, dt, 0.32)) {
      for (i = 0; i < 5; i += 1) {
        w.fire(e.x, e.y, e.n * 0.13 + (i / 5) * TAU, 120, 0);
        w.fire(e.x, e.y, -e.n * 0.13 + (i / 5) * TAU + 0.3, 120, 0);
      }
      w.emit("bossShot", e.x, e.y);
      e.n += 1;
      if (e.n >= 22) next(e, list, 1.2);
    }
  };
})();
