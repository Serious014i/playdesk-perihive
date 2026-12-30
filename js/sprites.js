/*
 * Vector art, painted once per resolution. The neon glow is baked into each
 * sprite here, so a frame only copies images and never blurs anything.
 */
(function () {
  "use strict";
  var PH = window.PH;
  var TAU = PH.TAU;
  var S = (PH.sprites = { map: {}, res: 0 });

  function canvas(w, h) {
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  PH.makeCanvas = canvas;

  /* Paints `draw` in world units around the origin, with a halo of `glow` units. */
  function bake(name, half, glow, color, draw, flash, aura) {
    var pad = half + glow * 1.6;
    var res = Math.min(S.res, 900 / pad);
    var size = Math.ceil(pad * 2 * res);
    var body = canvas(size, size);
    var b = body.getContext("2d");
    b.translate(size / 2, size / 2);
    b.scale(res, res);
    b.lineJoin = "round";
    b.lineCap = "round";
    draw(b);

    var out = canvas(size, size);
    var o = out.getContext("2d");
    if (aura) {
      var wide = o.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      wide.addColorStop(0, fade(color, 0.34));
      wide.addColorStop(0.45, fade(color, 0.13));
      wide.addColorStop(1, fade(color, 0));
      o.fillStyle = wide;
      o.fillRect(0, 0, size, size);
    }
    if (glow > 0) {
      o.shadowColor = color;
      o.shadowBlur = glow * res;
      o.globalAlpha = 0.85;
      o.drawImage(body, 0, 0);
      o.shadowBlur = glow * res * 0.35;
      o.globalAlpha = 0.6;
      o.drawImage(body, 0, 0);
      o.shadowBlur = 0;
      o.shadowColor = "transparent";
      o.globalAlpha = 1;
    }
    o.drawImage(body, 0, 0);
    S.map[name] = { img: out, half: size / res / 2 };

    if (flash) {
      var f = canvas(size, size);
      var g = f.getContext("2d");
      g.drawImage(body, 0, 0);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, size, size);
      S.map[name + "!"] = { img: f, half: size / res / 2 };
    }
  }

  /* A soft radial light, used for every particle, muzzle and halo. */
  function light(name, color, core) {
    var size = 64;
    var c = canvas(size, size);
    var g = c.getContext("2d");
    var grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, core || "#ffffff");
    grad.addColorStop(0.16, color);
    grad.addColorStop(0.45, fade(color, 0.28));
    grad.addColorStop(1, fade(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    S.map[name] = { img: c, half: 1 };
  }

  /* The same light without a hot centre, for wide ambient glows. */
  function halo(name, color) {
    var c = canvas(64, 64);
    var g = c.getContext("2d");
    var grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, fade(color, 0.75));
    grad.addColorStop(0.35, fade(color, 0.34));
    grad.addColorStop(0.7, fade(color, 0.08));
    grad.addColorStop(1, fade(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    S.map[name] = { img: c, half: 1 };
  }

  function fade(hex, alpha) {
    var n = parseInt(hex.slice(1), 16);
    return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
  }
  PH.fade = fade;

  function blob(g, points) {
    var n = points.length;
    g.beginPath();
    for (var i = 0; i < n; i += 1) {
      var a = points[i];
      var b = points[(i + 1) % n];
      var mx = (a[0] + b[0]) / 2;
      var my = (a[1] + b[1]) / 2;
      if (i === 0) {
        var z = points[n - 1];
        g.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2);
      }
      g.quadraticCurveTo(a[0], a[1], mx, my);
    }
    g.closePath();
  }

  function oval(g, x, y, rx, ry, turn) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn || 0, 0, TAU);
  }

  function shade(g, x, y, r, inner, outer) {
    var grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    return grad;
  }

  function wing(g, x, y, length, width, angle, color, alpha) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    var grad = g.createLinearGradient(0, 0, length, 0);
    grad.addColorStop(0, fade(color, alpha));
    grad.addColorStop(1, fade(color, alpha * 0.25));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(length * 0.35, -width, length, -width * 0.9, length, 0);
    g.bezierCurveTo(length * 0.9, width * 0.55, length * 0.35, width * 0.5, 0, 0);
    g.fill();
    g.strokeStyle = fade(color, Math.min(1, alpha * 2));
    g.lineWidth = Math.max(0.8, width * 0.09);
    g.stroke();
    g.beginPath();
    g.moveTo(length * 0.1, 0);
    g.quadraticCurveTo(length * 0.5, -width * 0.35, length * 0.86, -width * 0.2);
    g.stroke();
    g.restore();
  }

  function eyes(g, x, y, r, color) {
    g.fillStyle = color;
    oval(g, x, -y, r, r);
    g.fill();
    oval(g, x, y, r, r);
    g.fill();
  }

  /* ---------- the ship: a lantern glider ---------- */

  function ship(g) {
    var hull = g.createLinearGradient(-16, 0, 18, 0);
    hull.addColorStop(0, "#1b5f86");
    hull.addColorStop(0.55, "#d8f7ff");
    hull.addColorStop(1, "#ffffff");
    var side;
    for (side = -1; side <= 1; side += 2) {
      g.fillStyle = "#0f3350";
      g.strokeStyle = "#8feaff";
      g.lineWidth = 1.7;
      g.beginPath();
      g.moveTo(3, 4 * side);
      g.bezierCurveTo(-2, 14 * side, -6, 19 * side, 7, 21 * side);
      g.bezierCurveTo(-8, 23 * side, -17, 17 * side, -13, 5 * side);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.fillStyle = hull;
    g.beginPath();
    g.moveTo(19, 0);
    g.bezierCurveTo(9, -7, -3, -8, -14, -4);
    g.quadraticCurveTo(-10, 0, -14, 4);
    g.bezierCurveTo(-3, 8, 9, 7, 19, 0);
    g.fill();
    g.fillStyle = shade(g, 2, 0, 6, "#fff7d6", "#ffb43b");
    oval(g, 2, 0, 5.4, 3.4);
    g.fill();
  }

  /* ---------- the swarm ---------- */

  /* Mites come by the hundred, so their ambient light is part of the sprite. */
  function mite(frame) {
    return function (g) {
      var beat = frame ? 0.5 : 1.15;
      wing(g, 1, -2, 13, 6, -Math.PI / 2 - beat * 0.55, "#ffe9b0", 0.5);
      wing(g, 1, 2, 13, -6, Math.PI / 2 + beat * 0.55, "#ffe9b0", 0.5);
      g.fillStyle = "#2a1406";
      g.strokeStyle = "#ffb43b";
      g.lineWidth = 1.8;
      oval(g, -2, 0, 8.5, 5.2);
      g.fill();
      g.stroke();
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-4.5, -4.4);
      g.lineTo(-4.5, 4.4);
      g.moveTo(-0.5, -4.8);
      g.lineTo(-0.5, 4.8);
      g.stroke();
      g.fillStyle = "#ffd98a";
      oval(g, 7, 0, 3.6, 3.8);
      g.fill();
    };
  }

  function darter(frame) {
    return function (g) {
      var k = frame ? 0.12 : -0.12;
      for (var s = -1; s <= 1; s += 2) {
        wing(g, 5, 2 * s, 23, 6 * s, (1.2 + k) * s, "#d8ff8a", 0.42);
        wing(g, 0, 2 * s, 21, 6 * s, (1.85 - k) * s, "#d8ff8a", 0.34);
      }
      g.fillStyle = "#16270a";
      g.strokeStyle = "#b7f34a";
      g.lineWidth = 1.8;
      blob(g, [[17, 0], [11, -5], [3, -4.5], [-8, -2.4], [-22, -1.6], [-24, 0], [-22, 1.6], [-8, 2.4], [3, 4.5], [11, 5]]);
      g.fill();
      g.stroke();
      eyes(g, 12, 3.6, 2.7, "#f6ffd0");
    };
  }

  function puffer(g) {
    g.strokeStyle = "#ff6fb5";
    g.lineWidth = 2;
    var i;
    for (i = 0; i < 9; i += 1) {
      var a = (i / 9) * TAU;
      g.fillStyle = "#4b1235";
      oval(g, Math.cos(a) * 17, Math.sin(a) * 17, 6.4, 5, a);
      g.fill();
      g.stroke();
    }
    g.fillStyle = shade(g, 0, 0, 18, "#ffd0e8", "#7a1c52");
    oval(g, 0, 0, 16, 16);
    g.fill();
    g.stroke();
    g.fillStyle = "#fff1f8";
    for (i = 0; i < 6; i += 1) {
      var b = (i / 6) * TAU + 0.3;
      oval(g, Math.cos(b) * 8.5, Math.sin(b) * 8.5, 2, 2);
      g.fill();
    }
    oval(g, 0, 0, 3.4, 3.4);
    g.fill();
  }

  function weaver(frame) {
    return function (g) {
      var s;
      g.strokeStyle = "#a77bff";
      g.lineWidth = 2;
      for (s = -1; s <= 1; s += 2) {
        for (var i = 0; i < 4; i += 1) {
          var a = (0.55 + i * 0.52 + (frame ? 0.08 : -0.08) * (i % 2 ? 1 : -1)) * s;
          g.beginPath();
          g.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
          g.quadraticCurveTo(Math.cos(a) * 20, Math.sin(a) * 20, Math.cos(a + 0.35 * s) * 25, Math.sin(a + 0.35 * s) * 25);
          g.stroke();
        }
      }
      g.fillStyle = shade(g, -4, 0, 15, "#7a4bd6", "#1c0d3d");
      oval(g, -5, 0, 11, 9.5);
      g.fill();
      g.stroke();
      g.fillStyle = "#2a1459";
      oval(g, 8, 0, 6.5, 6);
      g.fill();
      g.stroke();
      eyes(g, 11, 2.4, 1.9, "#f1e6ff");
      g.fillStyle = "#e2d0ff";
      blob(g, [[-10, 0], [-5, -4], [0, 0], [-5, 4]]);
      g.fill();
    };
  }

  function carapace(g) {
    g.fillStyle = shade(g, -14, 0, 18, "#fff0c0", "#ff7a2b");
    g.strokeStyle = "#ffb27a";
    g.lineWidth = 2;
    oval(g, -10, 0, 17, 18);
    g.fill();
    g.stroke();
    g.fillStyle = "#172338";
    g.strokeStyle = "#9cc3ff";
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(1, -27);
    g.bezierCurveTo(23, -26, 31, -12, 31, 0);
    g.bezierCurveTo(31, 12, 23, 26, 1, 27);
    g.bezierCurveTo(8, 14, 8, -14, 1, -27);
    g.fill();
    g.stroke();
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(9, -19);
    g.bezierCurveTo(19, -14, 21, -6, 21, 0);
    g.bezierCurveTo(21, 6, 19, 14, 9, 19);
    g.stroke();
    g.beginPath();
    g.moveTo(10, 0);
    g.lineTo(29, 0);
    g.stroke();
  }

  function wormHead(g) {
    g.strokeStyle = "#35e0a1";
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(9, -7);
    g.quadraticCurveTo(20, -13, 22, -4);
    g.moveTo(9, 7);
    g.quadraticCurveTo(20, 13, 22, 4);
    g.stroke();
    g.fillStyle = shade(g, 0, 0, 16, "#1c7a57", "#06281c");
    oval(g, 0, 0, 14, 12.5);
    g.fill();
    g.stroke();
    eyes(g, 6, 5, 2.6, "#eafff5");
  }

  function wormSeg(g) {
    g.strokeStyle = "#35e0a1";
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(0, -10);
    g.lineTo(-5, -17);
    g.moveTo(0, 10);
    g.lineTo(-5, 17);
    g.stroke();
    g.fillStyle = shade(g, 0, 0, 12, "#24996c", "#06281c");
    oval(g, 0, 0, 10.5, 11);
    g.fill();
    g.stroke();
    g.fillStyle = "#b9ffe2";
    oval(g, 0, 0, 3, 4);
    g.fill();
  }

  function siphon(frame) {
    return function (g) {
      g.strokeStyle = "#5b8cff";
      g.lineWidth = 2;
      for (var i = -2; i <= 2; i += 1) {
        var k = frame ? 5 : -5;
        g.beginPath();
        g.moveTo(-6, i * 7);
        g.bezierCurveTo(-18, i * 7 + k, -22, i * 8 - k, -33, i * 8 + k * 0.6);
        g.stroke();
      }
      g.fillStyle = shade(g, 4, 0, 24, "#7ea5ff", "#0d1d52");
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(-8, -22);
      g.bezierCurveTo(28, -24, 28, 24, -8, 22);
      g.bezierCurveTo(-1, 10, -1, -10, -8, -22);
      g.fill();
      g.stroke();
      g.fillStyle = "#e6eeff";
      oval(g, 9, 0, 5, 7);
      g.fill();
      g.fillStyle = "#0d1d52";
      oval(g, 11, 0, 2.2, 3.6);
      g.fill();
    };
  }

  function hexagon(g, x, y, r) {
    g.beginPath();
    for (var i = 0; i < 6; i += 1) {
      var a = (i / 6) * TAU + Math.PI / 6;
      g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.closePath();
  }

  function comb(g, r, edge, dark, glowIn) {
    var i;
    g.lineWidth = r * 0.16;
    for (i = -1; i < 6; i += 1) {
      var a = (i / 6) * TAU;
      var x = i < 0 ? 0 : Math.cos(a) * r * 1.72;
      var y = i < 0 ? 0 : Math.sin(a) * r * 1.72;
      hexagon(g, x, y, r);
      g.fillStyle = dark;
      g.fill();
      g.strokeStyle = edge;
      g.stroke();
      g.fillStyle = shade(g, x, y, r * 0.66, "#fff6d0", glowIn);
      oval(g, x, y, r * (i % 2 ? 0.5 : 0.36), r * (i % 2 ? 0.5 : 0.36));
      g.fill();
    }
  }

  function moth(g, scale, body, tint, beat) {
    g.save();
    g.scale(scale, scale);
    for (var s = -1; s <= 1; s += 2) {
      wing(g, 3, 2 * s, 27, 14 * s, (1.35 + beat) * s, tint, 0.55);
      wing(g, -2, 2 * s, 20, 12 * s, (2.2 - beat) * s, tint, 0.4);
      g.fillStyle = fade("#ffffff", 0.75);
      var a = (1.3 + beat) * s;
      oval(g, 3 + Math.cos(a) * 16, Math.sin(a) * 18, 2.6, 2.6);
      g.fill();
      g.strokeStyle = tint;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(11, 2 * s);
      g.quadraticCurveTo(18, 3 * s, 20, 9 * s);
      g.stroke();
    }
    g.fillStyle = body;
    g.strokeStyle = tint;
    g.lineWidth = 1.5;
    blob(g, [[14, 0], [9, -5], [-2, -5], [-13, -3], [-16, 0], [-13, 3], [-2, 5], [9, 5]]);
    g.fill();
    g.stroke();
    eyes(g, 9, 2.8, 1.8, "#ffffff");
    g.restore();
  }

  function lancer(frame) {
    return function (g) {
      for (var s = -1; s <= 1; s += 2) {
        wing(g, -2, 2 * s, 20, 7 * s, (1.9 + (frame ? 0.15 : -0.15)) * s, "#ffb0b8", 0.45);
      }
      g.fillStyle = "#33070e";
      g.strokeStyle = "#ff4d5e";
      g.lineWidth = 2;
      blob(g, [[8, 0], [4, -6], [-6, -8], [-18, -4], [-20, 0], [-18, 4], [-6, 8], [4, 6]]);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(-6, -7);
      g.lineTo(-6, 7);
      g.moveTo(-12, -6);
      g.lineTo(-12, 6);
      g.stroke();
      g.fillStyle = "#ffe1e4";
      g.beginPath();
      g.moveTo(31, 0);
      g.lineTo(6, -3.4);
      g.lineTo(6, 3.4);
      g.closePath();
      g.fill();
      eyes(g, 2, 4, 1.9, "#ffd5d9");
    };
  }

  /* ---------- bosses ---------- */

  function matron(frame) {
    return function (g) {
      for (var s = -1; s <= 1; s += 2) {
        wing(g, 14, 12 * s, 84, 34 * s, (1.45 + (frame ? 0.14 : -0.1)) * s, "#ffe2a0", 0.42);
        wing(g, 0, 12 * s, 66, 28 * s, (2.05 - (frame ? 0.1 : -0.1)) * s, "#ffe2a0", 0.32);
      }
      g.strokeStyle = "#ffb43b";
      g.lineWidth = 3.4;
      g.fillStyle = shade(g, -30, 0, 60, "#b45a10", "#250e03");
      blob(g, [[14, 0], [6, -32], [-30, -40], [-68, -20], [-84, 0], [-68, 20], [-30, 40], [6, 32]]);
      g.fill();
      g.stroke();
      for (var i = 0; i < 4; i += 1) {
        g.beginPath();
        g.ellipse(-60 + i * 17, 0, 7, 18 + i * 5, 0, -1.3, 1.3);
        g.stroke();
      }
      g.fillStyle = shade(g, 24, 0, 28, "#8a4510", "#2a1005");
      oval(g, 22, 0, 26, 24);
      g.fill();
      g.stroke();
      oval(g, 50, 0, 17, 19);
      g.fill();
      g.stroke();
      eyes(g, 56, 10, 6.5, "#fff3c8");
      g.beginPath();
      g.moveTo(62, -7);
      g.quadraticCurveTo(84, -20, 88, -4);
      g.moveTo(62, 7);
      g.quadraticCurveTo(84, 20, 88, 4);
      g.stroke();
      g.fillStyle = "#ffe79c";
      for (var c = -1; c <= 1; c += 1) {
        g.beginPath();
        g.moveTo(34, c * 11 - 4);
        g.lineTo(18, c * 13);
        g.lineTo(34, c * 11 + 4);
        g.fill();
      }
    };
  }

  function loom(g) {
    var i;
    g.strokeStyle = "#a77bff";
    for (i = 0; i < 8; i += 1) {
      var a = (i / 8) * TAU + 0.2;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
      g.quadraticCurveTo(Math.cos(a - 0.3) * 78, Math.sin(a - 0.3) * 78, Math.cos(a + 0.12) * 104, Math.sin(a + 0.12) * 104);
      g.stroke();
      g.fillStyle = "#e9dcff";
      oval(g, Math.cos(a - 0.17) * 72, Math.sin(a - 0.17) * 72, 6, 6);
      g.fill();
    }
    g.lineWidth = 3.4;
    g.fillStyle = shade(g, 0, 0, 58, "#5b2fb0", "#150930");
    blob(g, ring(12, 56, 48));
    g.fill();
    g.stroke();
    g.lineWidth = 1.8;
    for (i = 1; i <= 3; i += 1) {
      blob(g, ring(12, 15 * i, 12 * i));
      g.stroke();
    }
    for (i = 0; i < 6; i += 1) {
      var b = (i / 6) * TAU;
      g.fillStyle = "#fff1ff";
      oval(g, Math.cos(b) * 29, Math.sin(b) * 29, 4.6, 4.6);
      g.fill();
    }
    g.fillStyle = shade(g, 0, 0, 14, "#ffffff", "#d18bff");
    oval(g, 0, 0, 12, 12);
    g.fill();
  }

  function ring(n, outer, inner) {
    var pts = [];
    for (var i = 0; i < n; i += 1) {
      var a = (i / n) * TAU;
      var r = i % 2 ? inner : outer;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return pts;
  }

  function crown(g) {
    var i;
    g.strokeStyle = "#ffd257";
    g.lineWidth = 3;
    for (i = 0; i < 12; i += 1) {
      var a = (i / 12) * TAU;
      g.save();
      g.rotate(a);
      g.fillStyle = i % 2 ? "#5a2a08" : "#7a3d0c";
      g.beginPath();
      g.moveTo(48, -15);
      g.quadraticCurveTo(78, -14, i % 2 ? 84 : 98, 0);
      g.quadraticCurveTo(78, 14, 48, 15);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
    g.fillStyle = shade(g, 0, 0, 66, "#a35a12", "#210c02");
    oval(g, 0, 0, 62, 62);
    g.fill();
    g.stroke();
    comb(g, 16, "#ffd257", "#3a1804", "#ff9a2b");
    g.fillStyle = "#ffffff";
    oval(g, 0, 0, 7, 7);
    g.fill();
  }

  /* ---------- shots, bullets, pickups ---------- */

  function streak(name, length, width, color) {
    bake(name, length, width * 2.4, color, function (g) {
      g.fillStyle = color;
      oval(g, 0, 0, length * 0.8, width);
      g.fill();
      g.fillStyle = "#ffffff";
      oval(g, length * 0.12, 0, length * 0.55, width * 0.52);
      g.fill();
    });
  }

  function hostile(name, r, color, spikes) {
    bake(name, r + 3, r * 0.9, color, function (g) {
      if (spikes) {
        g.fillStyle = color;
        g.beginPath();
        for (var i = 0; i < 16; i += 1) {
          var a = (i / 16) * TAU;
          var d = i % 2 ? r * 0.72 : r + 3;
          g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        }
        g.fill();
      }
      g.fillStyle = color;
      oval(g, 0, 0, r, r);
      g.fill();
      g.fillStyle = "#3a0414";
      oval(g, 0, 0, r * 0.72, r * 0.72);
      g.fill();
      g.fillStyle = "#fff4ee";
      oval(g, 0, 0, r * 0.5, r * 0.5);
      g.fill();
    });
  }

  /* Small line icons shared by pickups and the weapon readout. */
  PH.drawIcon = function (g, type) {
    var i;
    g.lineWidth = 2.2;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    if (type === "fan") {
      for (i = -1; i <= 1; i += 1) {
        g.moveTo(0, 7);
        g.lineTo(i * 7, -7 + Math.abs(i) * 2);
      }
    } else if (type === "lance") {
      g.moveTo(0, 9);
      g.lineTo(0, -9);
      g.moveTo(-4, -4);
      g.lineTo(0, -9);
      g.lineTo(4, -4);
    } else if (type === "seeker") {
      g.moveTo(-6, 7);
      g.bezierCurveTo(-8, -4, 6, 3, 5, -7);
      g.moveTo(1, -4);
      g.lineTo(5, -8);
      g.lineTo(8, -3);
    } else if (type === "arc") {
      g.moveTo(3, -9);
      g.lineTo(-4, 1);
      g.lineTo(3, 0);
      g.lineTo(-3, 9);
    } else if (type === "disc") {
      g.arc(0, 0, 7, 0, TAU);
      g.moveTo(3, 0);
      g.arc(0, 0, 3, 0, TAU);
    } else if (type === "core") {
      g.moveTo(-6, 1);
      g.lineTo(0, -5);
      g.lineTo(6, 1);
      g.moveTo(-6, 7);
      g.lineTo(0, 1);
      g.lineTo(6, 7);
    } else if (type === "bomb") {
      g.arc(0, 0, 3, 0, TAU);
      for (i = 0; i < 8; i += 1) {
        var a = (i / 8) * TAU;
        g.moveTo(Math.cos(a) * 5.5, Math.sin(a) * 5.5);
        g.lineTo(Math.cos(a) * 9, Math.sin(a) * 9);
      }
    } else if (type === "cell") {
      g.moveTo(0, -8);
      g.lineTo(7, -5);
      g.quadraticCurveTo(7, 4, 0, 8);
      g.quadraticCurveTo(-7, 4, -7, -5);
      g.closePath();
    } else {
      g.moveTo(-3, 7);
      g.lineTo(-3, -7);
      g.moveTo(3, 7);
      g.lineTo(3, -7);
    }
    g.stroke();
  };

  PH.pickupColor = function (type) {
    if (PH.WEAPON[type]) return PH.WEAPON[type].col;
    return { core: "#ffffff", bomb: "#ff9d5c", cell: "#6fd9ff" }[type];
  };

  function capsule(type) {
    var color = PH.pickupColor(type);
    bake("pick-" + type, 21, 9, color, function (g) {
      hexagon(g, 0, 0, 19);
      g.fillStyle = "#081120";
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 2.4;
      g.stroke();
      g.strokeStyle = "#ffffff";
      PH.drawIcon(g, type);
    });
  }

  var TINTS = {
    amber: "#ffb43b", lime: "#b7f34a", pink: "#ff6fb5", violet: "#a77bff", orange: "#ff8a4a", mint: "#35e0a1",
    blue: "#5b8cff", gold: "#ffd257", lilac: "#d9c8ff", red: "#ff4d5e", cyan: "#7fe9ff", white: "#ffffff"
  };
  PH.TINTS = TINTS;
  var tintOf = {};
  Object.keys(TINTS).forEach(function (k) { tintOf[TINTS[k]] = k; });
  PH.tintName = function (hex) {
    return tintOf[hex] || (hex === "#5fd6ff" ? "cyan" : hex === "#ffcf4a" ? "gold" : "white");
  };

  /* Paints everything for a given number of device pixels per world unit. */
  S.build = function (res) {
    if (Math.abs(res - S.res) < 0.02) return;
    S.res = Math.max(0.75, res);
    S.map = {};
    Object.keys(TINTS).forEach(function (k) {
      light("glow-" + k, TINTS[k]);
      halo("halo-" + k, TINTS[k]);
    });

    bake("ship", 25, 9, "#5fdcff", ship);
    bake("mite0", 17, 8, "#ff9a1f", mite(0), true, true);
    bake("mite1", 17, 8, "#ff9a1f", mite(1), true, true);
    bake("darter0", 28, 9, "#9be02c", darter(0), true);
    bake("darter1", 28, 9, "#9be02c", darter(1), true);
    bake("puffer0", 25, 11, "#ff4fa5", puffer, true);
    bake("weaver0", 28, 10, "#8f5bff", weaver(0), true);
    bake("weaver1", 28, 10, "#8f5bff", weaver(1), true);
    bake("carapace0", 34, 10, "#ff7a2b", carapace, true);
    bake("worm0", 26, 9, "#1fd592", wormHead, true);
    bake("wormseg", 20, 8, "#1fd592", wormSeg, true);
    bake("siphon0", 36, 11, "#3f74ff", siphon(0), true);
    bake("siphon1", 36, 11, "#3f74ff", siphon(1), true);
    bake("brood0", 36, 12, "#ffb52b", function (g) { comb(g, 12, "#ffd257", "#3a2006", "#ff8f1f"); }, true);
    bake("cell0", 34, 13, "#ffb52b", function (g) {
      hexagon(g, 0, 0, 30);
      g.fillStyle = "#3a1c04";
      g.fill();
      g.strokeStyle = "#ffcf4a";
      g.lineWidth = 3.4;
      g.stroke();
      hexagon(g, 0, 0, 20);
      g.fillStyle = shade(g, 0, 0, 20, "#fff6d0", "#ff8f1f");
      g.fill();
      g.fillStyle = "#3a1c04";
      oval(g, 0, 0, 5, 11);
      g.fill();
    }, true);
    bake("mirage0", 34, 11, "#b79bff", function (g) { moth(g, 1, "#1e1638", "#d9c8ff", 0.1); }, true);
    bake("mirage1", 34, 11, "#b79bff", function (g) { moth(g, 1, "#1e1638", "#d9c8ff", -0.12); }, true);
    bake("lancer0", 34, 10, "#ff2f45", lancer(0), true);
    bake("lancer1", 34, 10, "#ff2f45", lancer(1), true);
    bake("matron0", 104, 22, "#ff9a1f", matron(0), true);
    bake("matron1", 104, 22, "#ff9a1f", matron(1), true);
    bake("loom0", 112, 24, "#8f5bff", loom, true);
    bake("duskwing0", 86, 20, "#ff4fa5", function (g) { moth(g, 2.6, "#3a0c28", "#ff8cc6", 0.1); }, true);
    bake("duskwing1", 86, 20, "#ff4fa5", function (g) { moth(g, 2.6, "#3a0c28", "#ff8cc6", -0.14); }, true);
    bake("dawnwing0", 86, 20, "#2fc4ff", function (g) { moth(g, 2.6, "#06283a", "#8fe4ff", 0.1); }, true);
    bake("dawnwing1", 86, 20, "#2fc4ff", function (g) { moth(g, 2.6, "#06283a", "#8fe4ff", -0.14); }, true);
    bake("crown0", 102, 26, "#ffab1f", crown, true);

    streak("shot-pulse", 15, 3.6, "#5fdcff");
    streak("shot-fan", 11, 4.4, "#ffb92e");
    streak("shot-lance", 46, 6.4, "#ff6fe8");
    streak("shot-seeker", 13, 5, "#7dff52");
    bake("shot-disc", 18, 9, "#2fffc4", function (g) {
      g.strokeStyle = "#d8fff4";
      g.lineWidth = 3;
      for (var i = 0; i < 3; i += 1) {
        g.rotate(TAU / 3);
        g.beginPath();
        g.arc(0, 0, 13, 0, 1.45);
        g.lineTo(18, 9);
        g.stroke();
      }
      g.beginPath();
      g.arc(0, 0, 5, 0, TAU);
      g.stroke();
    });
    hostile("bullet0", 7, "#ff5a4d");
    hostile("bullet1", 11, "#ff3f9d");
    hostile("bullet2", 13, "#c65bff", true);
    PH.SPECIALS.concat(["core", "bomb", "cell"]).forEach(capsule);
  };
})();
