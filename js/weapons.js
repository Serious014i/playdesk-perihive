/* The ship's guns. Every one is aimed by hand; only Seekers bend their path. */
(function () {
  "use strict";
  var PH = window.PH;
  var R = PH.ARENA;

  function add(w, angle, speed, damage, options) {
    var p = w.player;
    var side = options.side || 0;
    var fx = Math.cos(p.a);
    var fy = Math.sin(p.a);
    var s = {
      id: w.nextId++,
      x: p.x + fx * 16 - fy * side,
      y: p.y + fy * 16 + fx * side,
      a: angle,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      speed: speed,
      dmg: damage,
      r: options.r || 5,
      life: options.life || 1.1,
      kind: options.kind,
      hits: null,
      target: null,
      dead: false
    };
    if (options.kind === "lance") s.hits = [];
    w.shots.push(s);
  }

  var PULSE_LANES = [2, 3, 3, 4, 5];
  var PULSE_GAP = [0.14, 0.14, 0.12, 0.12, 0.115];

  var GUNS = {
    pulse: function (w, p) {
      var lanes = PULSE_LANES[p.level - 1];
      for (var i = 0; i < lanes; i += 1) {
        var f = i - (lanes - 1) / 2;
        add(w, p.a + f * 0.035, 980, 10, { kind: "pulse", side: f * 9, r: 5, life: 0.95 });
      }
      return PULSE_GAP[p.level - 1];
    },
    fan: function (w, p) {
      var pellets = 6 + p.level;
      for (var i = 0; i < pellets; i += 1) {
        var f = i / (pellets - 1) - 0.5;
        add(w, p.a + f * 0.85, 860 + w.rand() * 160, 14, { kind: "fan", r: 6, life: 0.48 });
      }
      return 0.17;
    },
    lance: function (w, p) {
      add(w, p.a, 1500, 58 + p.level * 14, { kind: "lance", r: 11, life: 0.9 });
      return 0.23;
    },
    seeker: function (w, p) {
      var count = 2 + Math.floor(p.level / 2);
      for (var i = 0; i < count; i += 1) {
        var f = i - (count - 1) / 2;
        add(w, p.a + f * 0.32, 640, 19 + p.level * 1.5, { kind: "seeker", side: f * 8, r: 7, life: 1.5 });
      }
      return 0.135;
    },
    arc: function (w, p) {
      zap(w, p);
      return 0.09;
    },
    disc: function (w, p) {
      add(w, p.a, 620, 20 + p.level * 5, { kind: "disc", r: 15, life: 2.6 });
      return 0.26;
    }
  };

  /* Lightning: finds a target near the aim line, then hops through the crowd. */
  function zap(w, p) {
    var points = [{ x: p.x + Math.cos(p.a) * 18, y: p.y + Math.sin(p.a) * 18 }];
    var seen = {};
    var best = null;
    var bestCost = Infinity;
    var i;
    for (i = 0; i < w.enemies.length; i += 1) {
      var e = w.enemies[i];
      if (e.dead || e.warp > 0 || e.alpha < 0.3) continue;
      var dx = e.x - p.x;
      var dy = e.y - p.y;
      var d = Math.hypot(dx, dy) - e.r;
      if (d > 420) continue;
      var off = Math.abs(PH.angDiff(p.a, Math.atan2(dy, dx)));
      if (off > 0.5 + e.r / Math.max(40, d)) continue;
      var cost = d + off * 260;
      if (cost < bestCost) {
        bestCost = cost;
        best = e;
      }
    }
    if (!best) {
      points.push({ x: p.x + Math.cos(p.a) * 250, y: p.y + Math.sin(p.a) * 250 });
      w.emit("arc", p.x, p.y, { pts: points, miss: true });
      return;
    }
    var jumps = 4 + p.level;
    var damage = 17 + p.level * 3;
    var current = best;
    while (current && jumps > 0) {
      points.push({ x: current.x, y: current.y });
      seen[current.id] = true;
      var from = current;
      w.damage(current, damage, "shot");
      jumps -= 1;
      current = null;
      var near = 150 * 150;
      for (i = 0; i < w.enemies.length; i += 1) {
        var n = w.enemies[i];
        if (n.dead || n.warp > 0 || n.alpha < 0.3 || seen[n.id]) continue;
        var dd = (n.x - from.x) * (n.x - from.x) + (n.y - from.y) * (n.y - from.y);
        if (dd < near) {
          near = dd;
          current = n;
        }
      }
    }
    w.emit("arc", p.x, p.y, { pts: points, miss: false });
  }

  PH.shoot = function (w) {
    var p = w.player;
    var kind = p.weapon || "pulse";
    /* Added, not assigned, so the fire rate holds when frames are uneven. */
    p.cool += GUNS[kind](w, p);
    w.emit("shot", p.x, p.y, { kind: kind });
  };

  function steer(w, s, dt) {
    var t = s.target;
    if (!t || t.dead || t.alpha < 0.3) {
      s.target = null;
      var best = 380 * 380;
      for (var i = 0; i < w.enemies.length; i += 1) {
        var e = w.enemies[i];
        if (e.dead || e.warp > 0 || e.alpha < 0.3) continue;
        var dx = e.x - s.x;
        var dy = e.y - s.y;
        var dd = dx * dx + dy * dy;
        if (dd < best && Math.abs(PH.angDiff(s.a, Math.atan2(dy, dx))) < 1.1) {
          best = dd;
          s.target = e;
        }
      }
      t = s.target;
    }
    if (t) {
      s.a = PH.turnTo(s.a, Math.atan2(t.y - s.y, t.x - s.x), 7.5 * dt);
      s.vx = Math.cos(s.a) * s.speed;
      s.vy = Math.sin(s.a) * s.speed;
    }
  }

  PH.updateShots = function (w, dt) {
    var list = w.shots;
    var s;
    function strike(e, x, y) {
      if (s.kind === "lance") {
        if (s.hits.indexOf(e.id) >= 0) return false;
        s.hits.push(e.id);
        w.damage(e, s.dmg, "shot");
        w.emit("hit", s.x, s.y, { col: e.def.col });
        return false;
      }
      if (PH.deflects(e, s)) {
        s.dead = true;
        w.emit("deflect", s.x, s.y, { a: Math.atan2(s.y - y, s.x - x) });
        return true;
      }
      if (s.kind === "disc") {
        if (e.discT > w.time) return false;
        e.discT = w.time + 0.12;
        w.damage(e, s.dmg, "shot");
        w.emit("hit", s.x, s.y, { col: e.def.col });
        return false;
      }
      s.dead = true;
      w.damage(e, s.dmg, "shot");
      w.emit("hit", s.x, s.y, { col: e.def.col });
      return true;
    }
    for (var i = list.length - 1; i >= 0; i -= 1) {
      s = list[i];
      s.life -= dt;
      if (s.kind === "seeker") steer(w, s, dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      var d = Math.hypot(s.x, s.y);
      if (s.kind === "disc") {
        s.a += dt * 16;
        if (d > R - s.r) {
          var nx = s.x / d;
          var ny = s.y / d;
          var out = s.vx * nx + s.vy * ny;
          if (out > 0) {
            s.vx -= 2 * out * nx;
            s.vy -= 2 * out * ny;
            w.emit("bounce", s.x, s.y);
          }
        }
      } else if (d > R) {
        s.dead = true;
        w.emit("wall", s.x, s.y);
      }
      if (s.life <= 0) s.dead = true;
      if (!s.dead) w.query(s.x, s.y, s.r, strike);
      if (s.dead) {
        list[i] = list[list.length - 1];
        list.pop();
      }
    }
  };
})();
