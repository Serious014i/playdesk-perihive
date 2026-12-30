/*
 * Keyboard, mouse, touch and gamepad, merged into one input object.
 * Aiming follows whichever device was used last.
 */
(function () {
  "use strict";
  var PH = window.PH;

  var MOVE = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
  var AIM = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    KeyI: [0, -1], KeyK: [0, 1], KeyJ: [-1, 0], KeyL: [1, 0]
  };
  var ASSIST = { touch: 0.24, keys: 0.3, pad: 0.2 };

  function Input(surface) {
    this.surface = surface;
    this.keys = {};
    this.mode = "mouse";
    this.mouse = { x: 0, y: 0, down: false, seen: false };
    this.left = stick("MOVE", "#7fe9ff");
    this.right = stick("AIM + FIRE", "#ffb43b");
    this.bomb = false;
    this.enabled = false;
    this.aim = -Math.PI / 2;
    this.padBomb = false;
    this.padStart = false;
    this.onGesture = null;
    this.out = { mx: 0, my: 0, ax: 0, ay: -1, fire: false, bomb: false };
    this.bind();
  }

  function stick(label, color) {
    return { id: null, x: 0, y: 0, dx: 0, dy: 0, r: 52, on: false, label: label, color: color };
  }

  var P = Input.prototype;

  P.bind = function () {
    var self = this;
    var el = this.surface;

    window.addEventListener("keydown", function (e) {
      if (self.onGesture) self.onGesture();
      if (!self.enabled) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (MOVE[e.code] || AIM[e.code] || e.code === "Space" || e.code === "ShiftRight") e.preventDefault();
      if (AIM[e.code]) self.mode = "keys";
      if ((e.code === "Space" || e.code === "ShiftRight" || e.code === "KeyE") && !e.repeat) self.bomb = true;
      self.keys[e.code] = true;
    });
    window.addEventListener("keyup", function (e) {
      self.keys[e.code] = false;
    });
    window.addEventListener("blur", function () {
      self.release();
    });

    el.addEventListener("pointerdown", function (e) {
      if (self.onGesture) self.onGesture();
      if (!self.enabled) return;
      e.preventDefault();
      try {
        window.focus();
        el.setPointerCapture(e.pointerId);
      } catch (err) {
        /* capture is optional */
      }
      if (e.pointerType === "touch") {
        self.mode = "touch";
        self.grab(e);
        return;
      }
      self.mode = "mouse";
      self.track(e);
      if (e.button === 0) self.mouse.down = true;
      if (e.button === 2) self.bomb = true;
    });
    el.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") {
        self.drag(e);
        return;
      }
      /* Ignore the tiny jitters a resting mouse can send while aiming by keys. */
      if (self.mode !== "mouse" && Math.abs(e.movementX) + Math.abs(e.movementY) < 3) return;
      self.mode = "mouse";
      self.track(e);
    });
    function lift(e) {
      if (e.pointerType === "touch") self.drop(e);
      else if (e.button === 0 || e.type === "pointercancel") self.mouse.down = false;
    }
    el.addEventListener("pointerup", lift);
    el.addEventListener("pointercancel", lift);
    el.addEventListener("contextmenu", function (e) {
      e.preventDefault();
    });
    el.addEventListener("touchstart", function (e) {
      e.preventDefault();
    }, { passive: false });
  };

  P.track = function (e) {
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    this.mouse.seen = true;
  };

  /* Where the sticks rest, and how big they are, for the current screen. */
  P.layout = function (w, h) {
    var r = PH.clamp(Math.min(w, h) * 0.13, 36, 84);
    var y = h - r - PH.clamp(h * 0.06, 14, 70);
    var inset = r + PH.clamp(w * 0.03, 12, 60);
    this.left.r = this.right.r = r;
    this.home = [{ x: inset, y: y }, { x: w - inset, y: y }];
    this.width = w;
    this.rest(this.left, 0);
    this.rest(this.right, 1);
  };

  P.rest = function (s, side) {
    if (s.on) return;
    s.x = this.home[side].x;
    s.y = this.home[side].y;
    s.dx = 0;
    s.dy = 0;
  };

  P.grab = function (e) {
    var side = e.clientX < this.width / 2 ? 0 : 1;
    var s = side ? this.right : this.left;
    if (s.on) return;
    s.on = true;
    s.id = e.pointerId;
    s.x = e.clientX;
    s.y = e.clientY;
    s.dx = 0;
    s.dy = 0;
  };

  P.drag = function (e) {
    var s = this.left.id === e.pointerId ? this.left : this.right.id === e.pointerId ? this.right : null;
    if (!s) return;
    var dx = (e.clientX - s.x) / s.r;
    var dy = (e.clientY - s.y) / s.r;
    var d = Math.hypot(dx, dy);
    if (d > 1) {
      /* The base trails a long drag, so reversing direction stays instant. */
      s.x += ((dx * (d - 1)) / d) * s.r;
      s.y += ((dy * (d - 1)) / d) * s.r;
      dx /= d;
      dy /= d;
    }
    s.dx = dx;
    s.dy = dy;
  };

  P.drop = function (e) {
    if (this.left.id === e.pointerId) this.free(this.left, 0);
    if (this.right.id === e.pointerId) this.free(this.right, 1);
  };

  P.free = function (s, side) {
    s.on = false;
    s.id = null;
    this.rest(s, side);
  };

  P.release = function () {
    this.keys = {};
    this.mouse.down = false;
    this.bomb = false;
    if (this.home) {
      this.free(this.left, 0);
      this.free(this.right, 1);
    }
  };

  P.readPad = function () {
    var pads = null;
    try {
      pads = navigator.getGamepads ? navigator.getGamepads() : null;
    } catch (err) {
      return null;
    }
    if (!pads) return null;
    for (var i = 0; i < pads.length; i += 1) {
      if (pads[i] && pads[i].connected && pads[i].axes.length >= 4) return pads[i];
    }
    return null;
  };

  /* True once per press of the Start button, on any screen. */
  P.startPressed = function () {
    var pad = this.readPad();
    var down = Boolean(pad && pad.buttons[9] && pad.buttons[9].pressed);
    var fresh = down && !this.padStart;
    this.padStart = down;
    return fresh;
  };

  P.sum = function (table) {
    var x = 0;
    var y = 0;
    for (var code in table) {
      if (this.keys[code]) {
        x += table[code][0];
        y += table[code][1];
      }
    }
    return { x: PH.clamp(x, -1, 1), y: PH.clamp(y, -1, 1) };
  };

  P.read = function (w, view, dt, settings) {
    var out = this.out;
    var p = w.player;
    var move = this.sum(MOVE);
    var firing = false;
    var want = null;
    out.mx = move.x;
    out.my = move.y;

    var pad = this.readPad();
    if (pad) {
      var lx = pad.axes[0];
      var ly = pad.axes[1];
      var rx = pad.axes[2];
      var ry = pad.axes[3];
      if (Math.hypot(lx, ly) > 0.2) {
        out.mx = lx;
        out.my = ly;
        this.mode = "pad";
      }
      if (Math.hypot(rx, ry) > 0.35) {
        this.mode = "pad";
        want = Math.atan2(ry, rx);
        firing = true;
      }
      var press = false;
      for (var b = 0; b < 8; b += 1) if (pad.buttons[b] && pad.buttons[b].pressed) press = true;
      if (press && !this.padBomb) this.bomb = true;
      this.padBomb = press;
    }

    if (this.mode === "touch") {
      if (this.left.on) {
        var l = Math.hypot(this.left.dx, this.left.dy);
        var k = l < 0.14 ? 0 : Math.min(1, (l - 0.14) / 0.6) / l;
        out.mx = this.left.dx * k;
        out.my = this.left.dy * k;
      }
      if (this.right.on && Math.hypot(this.right.dx, this.right.dy) > 0.22) {
        want = Math.atan2(this.right.dy, this.right.dx);
        firing = true;
      }
    } else if (this.mode === "mouse") {
      if (this.mouse.seen) {
        var pt = view.toWorld(this.mouse.x, this.mouse.y);
        if (Math.hypot(pt.x - p.x, pt.y - p.y) > 6) this.aim = Math.atan2(pt.y - p.y, pt.x - p.x);
      }
      firing = this.mouse.down;
    }

    var keysAim = this.sum(AIM);
    if (this.mode === "keys" && (keysAim.x || keysAim.y)) {
      want = Math.atan2(keysAim.y, keysAim.x);
      firing = true;
    }

    if (want !== null) {
      if (settings.assist) want += this.nudge(w, want, ASSIST[this.mode] || 0);
      /* Keys sweep between directions, which gives fine control when tapped. */
      this.aim = PH.turnTo(this.aim, want, (this.mode === "keys" ? 13 : 30) * dt);
    }
    out.ax = Math.cos(this.aim);
    out.ay = Math.sin(this.aim);
    out.fire = firing || Boolean(settings.autoFire);
    out.bomb = this.bomb;
    this.bomb = false;
    return out;
  };

  /* Bends stick and key aim toward the closest creature near the aim line. */
  P.nudge = function (w, angle, cone) {
    var p = w.player;
    var best = 0;
    var low = Infinity;
    for (var i = 0; i < w.enemies.length; i += 1) {
      var e = w.enemies[i];
      if (e.warp > 0 || e.alpha < 0.3) continue;
      var dx = e.x - p.x;
      var dy = e.y - p.y;
      var d = Math.hypot(dx, dy);
      if (d > 640) continue;
      var lead = d / 980;
      var off = PH.angDiff(angle, Math.atan2(dy + e.vy * lead, dx + e.vx * lead));
      if (Math.abs(off) > cone) continue;
      var cost = d + Math.abs(off) * 900;
      if (cost < low) {
        low = cost;
        best = off;
      }
    }
    return best;
  };

  PH.Input = Input;
})();
