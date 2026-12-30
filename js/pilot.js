/*
 * The autopilot that flies the ship behind the title screen. It samples a ring
 * of headings, scores how dangerous each one looks, and takes the safest.
 */
(function () {
  "use strict";
  var PH = window.PH;
  var DIRS = 16;
  var TIMES = [0.1, 0.22, 0.38, 0.58, 0.85];
  var SPEED = 320;

  function Pilot(options) {
    var o = options || {};
    this.delay = o.delay === undefined ? 0.07 : o.delay;
    this.wobble = o.wobble === undefined ? 0.06 : o.wobble;
    this.useBombs = o.bombs !== false;
    this.wait = 0;
    this.out = { mx: 0, my: 0, ax: 0, ay: -1, fire: false, bomb: false };
    this.t = 0;
    this.aim = -Math.PI / 2;
  }

  /* Only what is close enough to matter soon is worth scoring. */
  function threats(w) {
    var p = w.player;
    var list = [];
    var i;
    for (i = 0; i < w.bullets.length; i += 1) {
      var b = w.bullets[i];
      if (Math.abs(b.x - p.x) < 330 && Math.abs(b.y - p.y) < 330) {
        list.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r + 9, soft: 30, hard: 60 });
      }
    }
    for (i = 0; i < w.enemies.length; i += 1) {
      var e = w.enemies[i];
      var near = 380 + e.r;
      if (Math.abs(e.x - p.x) > near || Math.abs(e.y - p.y) > near) continue;
      var vx = e.warp > 0 ? 0 : e.vx;
      var vy = e.warp > 0 ? 0 : e.vy;
      if ((e.type === "darter" && e.s === 1) || e.charging === 1) {
        vx = Math.cos(e.a) * 600;
        vy = Math.sin(e.a) * 600;
      }
      list.push({ x: e.x, y: e.y, vx: vx, vy: vy, r: e.r + 11, soft: e.def.boss ? 120 : 62, hard: 50 });
      if (e.segs) {
        for (var j = 1; j < e.segs.length; j += 2) {
          list.push({ x: e.segs[j].x, y: e.segs[j].y, vx: e.vx * 0.6, vy: e.vy * 0.6, r: 24, soft: 40, hard: 50 });
        }
      }
    }
    return list;
  }

  function risk(w, list, dx, dy) {
    var p = w.player;
    var total = 0;
    for (var k = 0; k < TIMES.length; k += 1) {
      var t = TIMES[k];
      var weight = 1.3 - t;
      var px = p.x + dx * SPEED * t;
      var py = p.y + dy * SPEED * t;
      for (var i = 0; i < list.length; i += 1) {
        var h = list[i];
        var ex = h.x + h.vx * t - px;
        var ey = h.y + h.vy * t - py;
        var d = Math.sqrt(ex * ex + ey * ey) - h.r;
        if (d < 0) total += h.hard * weight;
        else if (d < h.soft) total += (1 - d / h.soft) * (1 - d / h.soft) * 9 * weight;
      }
      for (var j = 0; j < w.beams.length; j += 1) {
        var b = w.beams[j];
        if (b.warn > 0.7) continue;
        var a = b.a + b.spin * t;
        var rx = px - b.x;
        var ry = py - b.y;
        var along = rx * Math.cos(a) + ry * Math.sin(a);
        if (along < 0) continue;
        var side = Math.abs(rx * Math.sin(a) - ry * Math.cos(a)) - b.w / 2 - 9;
        if (side < 0) total += 70 * weight;
        else if (side < 50) total += (1 - side / 50) * 10 * weight;
      }
      var edge = Math.sqrt(px * px + py * py) - (PH.ARENA - 170);
      if (edge > 0) total += (edge / 170) * (edge / 170) * 5;
    }
    return total;
  }

  function wants(w, dx, dy) {
    var p = w.player;
    var px = p.x + dx * 120;
    var py = p.y + dy * 120;
    var cost = 0;
    var i;
    for (i = 0; i < w.pickups.length; i += 1) {
      cost += Math.min(6, Math.hypot(w.pickups[i].x - px, w.pickups[i].y - py) / 130);
    }
    for (i = 0; i < w.bosses.length; i += 1) {
      cost += Math.abs(Math.hypot(w.bosses[i].x - px, w.bosses[i].y - py) - 330) / 160;
    }
    if (!w.pickups.length && !w.bosses.length) cost += Math.hypot(px, py) / 500;
    return cost;
  }

  function pickTarget(w) {
    var p = w.player;
    var best = null;
    var low = Infinity;
    for (var i = 0; i < w.enemies.length; i += 1) {
      var e = w.enemies[i];
      if (e.warp > 0 || e.alpha < 0.3) continue;
      var d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > 760) continue;
      if (e.type === "mite" && d > 200) d += 120;
      if (e.type === "brood" || e.type === "siphon" || e.type === "lancer") d -= 90;
      if (e.type === "cell") d -= 200;
      if (e.armored) d += 400;
      if (e.type === "carapace" && Math.abs(PH.angDiff(e.a, Math.atan2(p.y - e.y, p.x - e.x))) < 0.95) d += 300;
      if (d < low) {
        low = d;
        best = e;
      }
    }
    return best;
  }

  Pilot.prototype.fly = function (w, dt) {
    var out = this.out;
    this.t += dt;
    this.wait -= dt;
    out.bomb = false;
    if (this.wait > 0) return out;
    this.wait = this.delay;
    var p = w.player;
    var list = threats(w);
    var stay = risk(w, list, 0, 0) + wants(w, 0, 0) + 0.4;
    var best = stay;
    out.mx = 0;
    out.my = 0;
    for (var i = 0; i < DIRS; i += 1) {
      var a = (i / DIRS) * PH.TAU;
      var dx = Math.cos(a);
      var dy = Math.sin(a);
      var cost = risk(w, list, dx, dy) + wants(w, dx, dy);
      if (cost < best) {
        best = cost;
        out.mx = dx;
        out.my = dy;
      }
    }
    var target = pickTarget(w);
    out.fire = Boolean(target);
    if (target) {
      var d = Math.hypot(target.x - p.x, target.y - p.y);
      var lead = d / 980;
      this.aim = Math.atan2(target.y + target.vy * lead - p.y, target.x + target.vx * lead - p.x);
      this.aim += Math.sin(this.t * 2.7) * this.wobble;
      out.ax = Math.cos(this.aim);
      out.ay = Math.sin(this.aim);
    }
    if (this.useBombs && p.bombs > 0 && p.inv <= 0 && !p.dead && best > 75) out.bomb = true;
    return out;
  };

  PH.Pilot = Pilot;
})();
